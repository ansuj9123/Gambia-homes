import Link from "next/link";
import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { confirmEmail, findByVerificationToken } from "@/lib/email-verification";

export const metadata: Metadata = { title: "Confirm your email — Gambia Homes", robots: { index: false }, referrer: "no-referrer" };

type Props = { searchParams: Promise<{ token?: string }> };

async function confirm(fd: FormData) {
  "use server";
  const token = String(fd.get("token") ?? "");
  await confirmEmail(token);
  revalidatePath("/account");
  redirect(`/verify-email?token=${encodeURIComponent(token)}`); // shows "verified", or "doesn't work" if it expired meanwhile
}

// A button rather than confirming on visit: email scanners open links, and must not confirm on someone's behalf.
export default async function VerifyEmailPage({ searchParams }: Props) {
  const { token = "" } = await searchParams;
  const user = await findByVerificationToken(String(token));
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      {!user ? (
        <>
          <h1 className="text-2xl font-bold">This link doesn&apos;t work</h1>
          <p className="mt-2 text-slate-600">Confirmation links last 24 hours. Sign in and ask for a new one from your account.</p>
        </>
      ) : user.emailVerified ? (
        <>
          <h1 className="text-2xl font-bold">✓ Email verified</h1>
          <p className="mt-2 text-slate-600">{user.email} is confirmed. Thank you.</p>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">Is this your email?</h1>
          <p className="mt-2 break-words font-medium">{user.email}</p>
          <p className="mt-2 text-sm text-slate-600">Only confirm if you created this Gambia Homes account yourself.</p>
          <form action={confirm} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <button className="rounded-lg bg-brand-600 px-5 py-2.5 font-semibold text-white hover:bg-brand-700">Yes, confirm my email</button>
          </form>
        </>
      )}
      <p className="mt-6 text-sm">
        <Link href="/account" className="text-brand-700 underline">Go to your account</Link>
      </p>
    </div>
  );
}
