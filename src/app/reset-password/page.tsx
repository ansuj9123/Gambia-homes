import Link from "next/link";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/PasswordResetForms";
import { findValidReset } from "@/lib/password-reset";

export const metadata: Metadata = { title: "Choose a new password — Gambia Homes", robots: { index: false }, referrer: "no-referrer" };

type Props = { searchParams: Promise<{ token?: string }> };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const token = (await searchParams).token ?? "";
  const reset = await findValidReset(token);
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      {reset ? (
        <>
          <h1 className="text-2xl font-bold">Choose a new password</h1>
          <p className="mt-1 text-slate-600">For {reset.user.email}. You&apos;ll be signed out on any other devices.</p>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
            <ResetPasswordForm token={token} />
          </div>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">This link has expired</h1>
          <p className="mt-2 text-slate-600">Reset links work once, for 1 hour. Ask for a new one and use the latest email.</p>
          <Link href="/forgot-password" className="mt-6 inline-block rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
            Send a new link
          </Link>
        </>
      )}
    </div>
  );
}
