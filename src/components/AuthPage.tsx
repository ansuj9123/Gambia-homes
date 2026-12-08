import { redirect } from "next/navigation";
import { auth, safeRedirect, socialProviders, type SocialProvider } from "@/auth";
import { signInWithProvider } from "@/app/account-actions";
import { AuthTabs } from "./AuthForms";
import { configuredChannels } from "@/lib/sms";
import { isDev } from "@/lib/otp";

const SOCIAL: { id: SocialProvider; name: string; env: string }[] = [
  { id: "google", name: "Google", env: "AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET" },
  { id: "facebook", name: "Facebook", env: "AUTH_FACEBOOK_ID / AUTH_FACEBOOK_SECRET" },
  { id: "apple", name: "Apple", env: "AUTH_APPLE_ID / AUTH_APPLE_SECRET" },
];

// Error codes Auth.js puts in ?error= when a Google/Facebook/Apple sign-in fails.
const ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "That email address already has a Gambia Homes account. Sign in with your email and password or phone code instead. (Google and Apple can also be used with it; Facebook can't.)",
  AccessDenied: "Sign-in was cancelled or not allowed. Please try again or use your email.",
};

function Logo({ id }: { id: SocialProvider }) {
  if (id === "google")
    return (
      <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
        <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
        <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
        <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
        <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
      </svg>
    );
  if (id === "facebook")
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path fill="#1877F2" d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="currentColor" d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

export async function AuthPage({ mode, callbackUrl: rawCallback, notice, error }: { mode: "signin" | "signup"; callbackUrl?: string; notice?: string; error?: string }) {
  const callbackUrl = safeRedirect(rawCallback);
  if ((await auth())?.user) redirect(callbackUrl);

  // Live: only the services with keys. Development: all of them, so the layout can be seen;
  // ones without keys are greyed out with a note on what to add.
  const social = SOCIAL.filter((s) => socialProviders[s.id] || isDev);
  const missing = social.filter((s) => !socialProviders[s.id]);
  const verb = mode === "signin" ? "Continue" : "Sign up";
  const errorText = error ? (ERRORS[error] ?? "Sign-in with that service didn't work. Please try again or use your email.") : null;
  const button = "flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold";

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold">{mode === "signin" ? "Sign in" : "Create your account"}</h1>
      <p className="mt-1 text-slate-600">
        Save properties and searches, get alerts, and track your verification reports, from home or abroad.
      </p>
      {notice && <p role="status" className="mt-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
      {errorText && <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{errorText}</p>}
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        {social.length > 0 && (
          <div className="mb-5 space-y-2">
            {social.map((s) =>
              socialProviders[s.id] ? (
                <form key={s.id} action={signInWithProvider}>
                  <input type="hidden" name="provider" value={s.id} />
                  <input type="hidden" name="callbackUrl" value={callbackUrl} />
                  <button className={`${button} hover:bg-slate-50`}><Logo id={s.id} /> {verb} with {s.name}</button>
                </form>
              ) : (
                <button key={s.id} type="button" disabled aria-label={`${verb} with ${s.name} (not set up yet)`} title={`Add ${s.env} to .env to switch this on`} className={`${button} cursor-not-allowed opacity-50`}>
                  <Logo id={s.id} /> {verb} with {s.name}
                </button>
              ),
            )}
            {missing.length > 0 && (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Development only: {missing.map((s) => s.name).join(", ")} {missing.length === 1 ? "isn't" : "aren't"} switched on yet. Add {missing.map((s) => s.env).join(", ")} to <code>.env</code> (see README). Live, buttons without keys are hidden.
              </p>
            )}
            <p className="pt-2 text-center text-xs uppercase tracking-wide text-slate-400">or</p>
          </div>
        )}
        {/* In development without a provider both choices are shown, and the code appears on screen. */}
        <AuthTabs callbackUrl={callbackUrl} mode={mode} channels={configuredChannels().length || !isDev ? configuredChannels() : ["WHATSAPP", "SMS"]} />
      </div>
    </div>
  );
}
