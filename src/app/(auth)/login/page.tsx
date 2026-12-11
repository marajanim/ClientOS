import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, homeFor } from "@/lib/auth";
import { loginAction } from "@/actions/auth";
import { ActionForm, SubmitButton } from "@/components/forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const s = await getSession();
  if (s) redirect(homeFor(s.user.kind));
  const { next } = await searchParams;
  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Sign in</h1>
      <p className="mt-1 text-sm text-slate-500">Team members and clients use the same sign-in page.</p>
      <ActionForm action={loginAction} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <label className="block">
          <span className="label">Email</span>
          <input name="email" type="email" required autoComplete="email" className="input" />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input name="password" type="password" required autoComplete="current-password" className="input" />
        </label>
        <SubmitButton className="w-full" pendingText="Signing in…">
          Sign in
        </SubmitButton>
      </ActionForm>
      {process.env.ALLOW_SIGNUP === "true" && (
        <p className="mt-6 text-center text-sm text-slate-500">
          New business?{" "}
          <Link href="/signup" className="link">
            Create a workspace
          </Link>
        </p>
      )}
      <p className="mt-3 text-center text-xs text-slate-400">Forgot your password? Ask your workspace admin to reset it.</p>
    </div>
  );
}
