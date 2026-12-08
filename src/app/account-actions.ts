"use server";

import { AuthError } from "next-auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { auth, safeRedirect, signIn, signOut, socialProviders, type SocialProvider } from "@/auth";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { maskPhone, normalizePhone } from "@/lib/phone";
import { requestOtp } from "@/lib/otp";
import { clientIp, isLocalRequest, requestOrigin } from "@/lib/request-origin";
import { completePasswordReset, requestPasswordReset } from "@/lib/password-reset";
import { sendEmailVerification } from "@/lib/email-verification";

export type AuthState = { ok: boolean; message: string; devCode?: string; phone?: string; channel?: string } | null;

const fail = (message: string): AuthState => ({ ok: false, message });
const val = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};

async function requireUserId() {
  const session = await auth();
  return session?.user?.id ?? null;
}

// ---------- Email + password ----------

const signUpSchema = z.object({
  name: z.string().min(2, "Please enter your name.").max(100),
  email: z.string().email("Please enter a valid email."),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(200),
  country: z.string().max(60).optional(),
});

export async function signUpWithPassword(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const parsed = signUpSchema.safeParse({
    name: val(fd, "name"),
    email: val(fd, "email").toLowerCase(),
    password: (fd.get("password") as string) ?? "",
    country: val(fd, "country") || undefined,
  });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { name, email, password, country } = parsed.data;

  if (await db.user.findUnique({ where: { email } })) {
    return fail("An account with this email already exists. Sign in instead.");
  }
  const user = await db.user.create({ data: { name, email, country, passwordHash: await hashPassword(password) } });
  const origin = await requestOrigin();
  after(() => sendEmailVerification(user.id, origin));

  // Throws a redirect on success, which Next.js handles.
  await signIn("password", { email, password, redirectTo: safeRedirect(val(fd, "callbackUrl")) });
  return null;
}

export async function signInWithPassword(_prev: AuthState, fd: FormData): Promise<AuthState> {
  try {
    await signIn("password", {
      email: val(fd, "email").toLowerCase(),
      password: (fd.get("password") as string) ?? "",
      redirectTo: safeRedirect(val(fd, "callbackUrl")),
    });
    return null;
  } catch (e) {
    if (e instanceof AuthError) return fail("Wrong email or password.");
    throw e;
  }
}

// ---------- Phone / WhatsApp code ----------

export async function requestPhoneCode(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const phone = normalizePhone(val(fd, "phone"));
  if (!phone) return fail("Please enter your number with country code, e.g. +220 700 0000 or +44 7700 900123.");
  const preferred = val(fd, "channel") === "SMS" ? "SMS" : "WHATSAPP";
  const result = await requestOtp(phone, preferred, await clientIp());
  if (!result.ok) return { ok: false, message: result.error, phone };
  // Never show the development code to someone reaching the site through a public link.
  const devCode = (await isLocalRequest()) ? result.devCode : undefined;
  const how = result.channel === "SMS" ? " by text message (SMS)" : result.channel === "WHATSAPP" ? " on WhatsApp" : "";
  const fellBack = result.channel && result.channel !== preferred ? ` We couldn't use ${preferred === "SMS" ? "SMS" : "WhatsApp"}, so we used ${result.channel === "SMS" ? "SMS" : "WhatsApp"} instead.` : "";
  return { ok: true, message: `We sent a 6-digit code${how} to ${maskPhone(phone)}.${fellBack}`, phone, devCode, channel: result.channel };
}

export async function signInWithPhone(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const phone = normalizePhone(val(fd, "phone"));
  if (!phone) return fail("Please enter your phone number again.");
  try {
    await signIn("phone", {
      phone,
      code: val(fd, "code"),
      name: val(fd, "name"),
      redirectTo: safeRedirect(val(fd, "callbackUrl")),
    });
    return null;
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: "That code is wrong or has expired.", phone };
    throw e;
  }
}

// ---------- Social + sign out ----------

export async function signInWithProvider(fd: FormData) {
  const provider = val(fd, "provider");
  if (!(provider in socialProviders) || !socialProviders[provider as SocialProvider]) return;
  await signIn(provider, { redirectTo: safeRedirect(val(fd, "callbackUrl")) });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

// ---------- Profile ----------

export async function updateProfile(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const userId = await requireUserId();
  if (!userId) return fail("Please sign in again.");
  const parsed = z
    .object({ name: z.string().min(2, "Please enter your name.").max(100), country: z.string().max(60).optional() })
    .safeParse({ name: val(fd, "name"), country: val(fd, "country") || undefined });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  await db.user.update({ where: { id: userId }, data: { name: parsed.data.name, country: parsed.data.country ?? null } });
  revalidatePath("/account");
  return { ok: true, message: "Profile saved." };
}

export async function changePassword(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const userId = await requireUserId();
  if (!userId) return fail("Please sign in again.");
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
  if (!user?.email) return fail("Add an email to your account before setting a password.");

  const current = (fd.get("currentPassword") as string) ?? "";
  const next = (fd.get("newPassword") as string) ?? "";
  const confirm = (fd.get("confirmPassword") as string) ?? "";

  // Accounts created with Google/Apple have no password yet and can set one without a current password.
  if (user.passwordHash && !(await verifyPassword(current, user.passwordHash))) {
    return fail("Your current password is wrong.");
  }
  if (next.length < 8) return fail("Use at least 8 characters for your new password.");
  if (next.length > 200) return fail("That password is too long.");
  if (next !== confirm) return fail("The new passwords don't match.");
  if (user.passwordHash && current === next) return fail("Choose a password different from your current one.");

  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
  return { ok: true, message: "Password changed. Use it next time you sign in." };
}

// ---------- Saved properties ----------

/** Returns the new saved state, or null when signed out (caller falls back to this device). */
export async function toggleSavedProperty(propertyId: string): Promise<boolean | null> {
  const userId = await requireUserId();
  if (!userId) return null;
  const key = { userId_propertyId: { userId, propertyId } };
  const existing = await db.savedProperty.findUnique({ where: key });
  if (existing) {
    await db.savedProperty.delete({ where: key });
  } else {
    const exists = await db.property.count({ where: { id: propertyId, status: "LIVE" } });
    if (!exists) return false;
    await db.savedProperty.create({ data: { userId, propertyId } });
  }
  revalidatePath("/saved");
  revalidatePath("/account");
  return !existing;
}

/** Moves listings saved on this device into the account after signing in. */
export async function mergeLocalSaved(ids: string[]): Promise<string[]> {
  const userId = await requireUserId();
  if (!userId) return [];
  const live = await db.property.findMany({
    where: { id: { in: ids.slice(0, 200) }, status: "LIVE" },
    select: { id: true },
  });
  for (const { id } of live) {
    await db.savedProperty.upsert({
      where: { userId_propertyId: { userId, propertyId: id } },
      update: {},
      create: { userId, propertyId: id },
    });
  }
  const all = await db.savedProperty.findMany({ where: { userId }, select: { propertyId: true } });
  return all.map((s) => s.propertyId);
}

// ---------- Saved searches ----------

const ALLOWED_PARAMS = ["q", "purpose", "type", "region", "area", "cur", "min", "max", "beds", "minPlot", "trust", "sort", "poly"];

export async function saveSearch(query: string, name: string): Promise<{ ok: boolean; message: string }> {
  const userId = await requireUserId();
  if (!userId) return { ok: false, message: "Please sign in to save searches." };
  const params = new URLSearchParams(query);
  const clean = new URLSearchParams();
  for (const k of ALLOWED_PARAMS) {
    const v = params.get(k);
    if (v) clean.set(k, v.slice(0, k === "poly" ? 1000 : 80));
  }
  const count = await db.savedSearch.count({ where: { userId } });
  if (count >= 20) return { ok: false, message: "You can save up to 20 searches. Delete one first." };
  await db.savedSearch.create({ data: { userId, name: name.slice(0, 120) || "My search", query: clean.toString() } });
  revalidatePath("/account");
  return { ok: true, message: "Search saved. Manage alerts in your account." };
}

export async function updateSavedSearch(fd: FormData) {
  const userId = await requireUserId();
  if (!userId) return;
  const existing = await db.savedSearch.findFirst({ where: { id: val(fd, "id"), userId } });
  if (!existing) return;
  const alertEmail = fd.get("alertEmail") === "on";
  const alertWhatsApp = fd.get("alertWhatsApp") === "on";
  const frequency = ["INSTANT", "DAILY", "WEEKLY"].includes(val(fd, "frequency")) ? val(fd, "frequency") : existing.frequency;
  const turnedOn = !existing.alertEmail && !existing.alertWhatsApp && (alertEmail || alertWhatsApp);
  await db.savedSearch.update({
    where: { id: existing.id },
    // Alerts switched back on start from now, not with everything listed while they were off.
    data: { alertEmail, alertWhatsApp, frequency, ...(turnedOn ? { lastAlertedAt: new Date() } : {}) },
  });
  revalidatePath("/account");
}

export async function deleteSavedSearch(fd: FormData) {
  const userId = await requireUserId();
  if (!userId) return;
  await db.savedSearch.deleteMany({ where: { id: val(fd, "id"), userId } });
  revalidatePath("/account");
}

// ---------- Payments ----------

export async function payVerificationOrder(fd: FormData) {
  const userId = await requireUserId();
  if (!userId) redirect("/signin?callbackUrl=/account");
  const order = await db.verificationOrder.findFirst({
    where: { id: val(fd, "id"), userId, status: "AWAITING_PAYMENT" },
    select: { id: true },
  });
  if (!order) redirect("/account");
  redirect(`/pay/${order.id}`);
}

// ---------- Forgotten password ----------

export type ResetState = (NonNullable<AuthState> & { devLink?: string }) | null;

export async function requestReset(_prev: ResetState, fd: FormData): Promise<ResetState> {
  const email = val(fd, "email");
  if (!z.string().email().safeParse(email).success) return fail("Please enter the email you signed up with.");
  const result = await requestPasswordReset(email, await requestOrigin(), await clientIp());
  if (!result.ok) return fail(result.error);
  // Same message whether or not the account exists. The development link only shows on this computer or the local network.
  const devLink = result.devLink && (await isLocalRequest()) ? result.devLink : undefined;
  return { ok: true, message: `If ${email.toLowerCase()} has a Gambia Homes account, we've emailed it a link to choose a new password. Check your inbox (and spam folder). The link works for 1 hour.`, devLink };
}

export async function resetPassword(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const token = val(fd, "token");
  const password = (fd.get("password") as string) ?? "";
  if (password !== ((fd.get("confirmPassword") as string) ?? "")) return fail("The passwords don't match.");
  const result = await completePasswordReset(token, password);
  if (!result.ok) return fail(result.error);
  redirect(`/signin?reset=1`);
}

// ---------- Email verification ----------

export async function resendEmailVerification(): Promise<ResetState> {
  const userId = await requireUserId();
  if (!userId) return fail("Please sign in again.");
  const result = await sendEmailVerification(userId, await requestOrigin());
  if (!result.ok) return fail(result.error);
  const devLink = result.devLink && (await isLocalRequest()) ? result.devLink : undefined;
  return { ok: true, message: devLink ? "No email was sent, because no email provider is set up yet." : "We've sent a new link. Check your inbox and spam folder.", devLink };
}
