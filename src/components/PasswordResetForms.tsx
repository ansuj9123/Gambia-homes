"use client";

import Link from "next/link";
import { requestReset, resetPassword } from "@/app/account-actions";
import { useFormSubmit } from "./useFormSubmit";

const input = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
const label = "mb-1 block text-sm font-medium text-slate-700";
const button = "w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60";

export function ForgotPasswordForm() {
  const [state, onSubmit, pending] = useFormSubmit(requestReset);
  if (state?.ok) {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>
        {state.devLink && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            No email was sent, because no email provider is set up yet. While testing on this computer, <a href={state.devLink} className="font-semibold underline">open the reset link</a>.
          </p>
        )}
        <p className="text-sm">
          <Link href="/signin" className="text-brand-700 underline">Back to sign in</Link>
        </p>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <label className={label} htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className={input} />
      </div>
      {state && !state.ok && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.message}</p>}
      <button disabled={pending} className={button}>{pending ? "Sending…" : "Email me a reset link"}</button>
      <p className="text-sm text-slate-600">
        Signed up with your phone number? You don&apos;t need a password: <Link href="/signin" className="text-brand-700 underline">sign in with a code</Link> instead.
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, onSubmit, pending] = useFormSubmit(resetPassword);
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <div>
        <label className={label} htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className={input} />
        <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>
      </div>
      <div>
        <label className={label} htmlFor="confirmPassword">Type it again</label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required className={input} />
      </div>
      {state && !state.ok && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.message}</p>}
      <button disabled={pending} className={button}>{pending ? "Saving…" : "Save new password"}</button>
    </form>
  );
}
