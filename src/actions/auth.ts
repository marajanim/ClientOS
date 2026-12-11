"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, destroySession, getSession, hashPassword, homeFor, verifyPassword } from "@/lib/auth";
import { run, str, required, type ActionState } from "@/lib/action";
import { slugify } from "@/lib/format";

// Very small in-memory rate limit for login attempts (per email, per process).
const attempts = new Map<string, { n: number; until: number }>();

export async function loginAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email").toLowerCase();
  const password = str(fd, "password");
  let dest = "/";
  const res = await run(async () => {
    required(email, "Email");
    required(password, "Password");
    const a = attempts.get(email);
    if (a && a.until > Date.now() && a.n >= 5) throw new Error("Too many attempts. Try again in a few minutes.");
    const user = await db.user.findUnique({ where: { email }, include: { workspace: true } });
    const ok = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !ok) {
      const cur = attempts.get(email);
      attempts.set(email, { n: (cur && cur.until > Date.now() ? cur.n : 0) + 1, until: Date.now() + 10 * 60000 });
      throw new Error("Wrong email or password.");
    }
    if (!user.isActive) throw new Error("This account is disabled.");
    if (user.kind !== "SUPER_ADMIN" && user.workspace?.status === "SUSPENDED") {
      throw new Error("This workspace is suspended. Please contact the provider.");
    }
    attempts.delete(email);
    await createSession(user.id);
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const next = str(fd, "next");
    dest = next.startsWith("/") && !next.startsWith("//") ? next : homeFor(user.kind);
  });
  if (res?.ok) redirect(dest);
  return res;
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

export async function signupAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    if (process.env.ALLOW_SIGNUP !== "true") throw new Error("Sign up is closed. Ask the provider for an account.");
    const company = required(str(fd, "company"), "Company name");
    const name = required(str(fd, "name"), "Your name");
    const email = required(str(fd, "email").toLowerCase(), "Email");
    const password = str(fd, "password");
    if (password.length < 8) throw new Error("Password must be at least 8 characters.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email.");
    if (await db.user.findUnique({ where: { email } })) throw new Error("An account with this email already exists.");
    const plan = await db.plan.findFirst({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { priceMonthly: "asc" }] });
    let slug = slugify(company) || "workspace";
    if (await db.workspace.findUnique({ where: { slug } })) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const trialDays = Number(process.env.TRIAL_DAYS || 14);
    const user = await db.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: { name: company, slug, planId: plan?.id ?? null, status: "TRIAL", trialEndsAt: new Date(Date.now() + trialDays * 86400000) },
      });
      return tx.user.create({
        data: { email, name, passwordHash: await hashPassword(password), kind: "STAFF", role: "OWNER", workspaceId: ws.id },
      });
    });
    await createSession(user.id);
  });
  if (res?.ok) redirect("/app");
  return res;
}

/** Leave "view as" mode and go back to the original account. */
export async function stopImpersonationAction() {
  const s = await getSession();
  if (!s?.impersonatorId) redirect("/");
  const back = s.impersonatorId;
  const kind = s.impersonator?.kind ?? "STAFF";
  await destroySession();
  await createSession(back);
  revalidatePath("/", "layout");
  redirect(homeFor(kind));
}

export async function changePasswordAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await getSession();
    if (!s) throw new Error("Not signed in");
    if (s.impersonatorId) throw new Error("You can't change the password while viewing as someone else.");
    const current = str(fd, "current");
    const next = str(fd, "password");
    if (next.length < 8) throw new Error("New password must be at least 8 characters.");
    if (!(await verifyPassword(current, s.user.passwordHash))) throw new Error("Current password is wrong.");
    await db.user.update({ where: { id: s.user.id }, data: { passwordHash: await hashPassword(next) } });
    // sign out other devices
    await db.session.deleteMany({ where: { userId: s.user.id, NOT: { id: s.id } } });
    return "Password changed.";
  });
}

export async function updateProfileAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await getSession();
    if (!s) throw new Error("Not signed in");
    const name = required(str(fd, "name"), "Name");
    await db.user.update({
      where: { id: s.user.id },
      data: { name, phone: str(fd, "phone") || null, title: str(fd, "title") || null, avatarColor: str(fd, "avatarColor") || s.user.avatarColor },
    });
    revalidatePath("/", "layout");
    return "Profile saved.";
  });
}
