import type { Metadata } from "next";
import { AuthPage } from "@/components/AuthPage";

export const metadata: Metadata = { title: "Sign in — Gambia Homes" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; reset?: string; error?: string }> }) {
  const sp = await searchParams;
  return <AuthPage mode="signin" callbackUrl={sp.callbackUrl} notice={sp.reset ? "Password changed. Sign in with your new password." : undefined} error={sp.error} />;
}
