import Link from "next/link";
import { notFound } from "next/navigation";
import { signupAction } from "@/actions/auth";
import { ActionForm, SubmitButton } from "@/components/forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create workspace" };

export default function SignupPage() {
  if (process.env.ALLOW_SIGNUP !== "true") notFound();
  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Create your workspace</h1>
      <p className="mt-1 text-sm text-slate-500">Free trial for {process.env.TRIAL_DAYS || 14} days. No card needed.</p>
      <ActionForm action={signupAction} className="mt-6 space-y-4">
        <label className="block">
          <span className="label">Business / agency name</span>
          <input name="company" required className="input" />
        </label>
        <label className="block">
          <span className="label">Your name</span>
          <input name="name" required className="input" />
        </label>
        <label className="block">
          <span className="label">Email</span>
          <input name="email" type="email" required className="input" />
        </label>
        <label className="block">
          <span className="label">Password (8+ characters)</span>
          <input name="password" type="password" minLength={8} required className="input" />
        </label>
        <SubmitButton className="w-full" pendingText="Creating…">
          Create workspace
        </SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account?{" "}
        <Link href="/login" className="link">
          Sign in
        </Link>
      </p>
    </div>
  );
}
