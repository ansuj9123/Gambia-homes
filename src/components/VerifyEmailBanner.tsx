"use client";

import { resendEmailVerification } from "@/app/account-actions";
import { useFormSubmit } from "./useFormSubmit";

/** Account page notice for an email address that hasn't been confirmed yet. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, onSubmit, pending] = useFormSubmit(resendEmailVerification);
  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <form onSubmit={onSubmit} className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <strong>Confirm your email.</strong> Open the link we emailed to {email}, or ask for a new one.
        </p>
        <button disabled={pending} className="rounded-lg border border-amber-700 px-3 py-1.5 font-medium disabled:opacity-60">
          {pending ? "Sending…" : "Send a new link"}
        </button>
      </form>
      {state && (
        <p role={state.ok ? "status" : "alert"} className="mt-2 font-medium">
          {state.message}
          {state.devLink && (
            <>
              {" "}While testing on this computer, <a href={state.devLink} className="underline">open the confirmation link here</a>.
            </>
          )}
        </p>
      )}
    </section>
  );
}
