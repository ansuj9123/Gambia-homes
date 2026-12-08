import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/PasswordResetForms";

export const metadata: Metadata = { title: "Forgot your password? — Gambia Homes", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold">Forgot your password?</h1>
      <p className="mt-1 text-slate-600">Enter the email you signed up with and we&apos;ll send you a link to choose a new one.</p>
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
