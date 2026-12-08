import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { send } from "./notify";
import { hashPassword } from "./password";

// "Forgot password" by email. The link carries a random token; only its SHA-256 hash is
// stored, so a database leak can't be used to reset passwords. Links work once, for an hour.

const TTL_MS = 60 * 60 * 1000;
const MAX_PER_EMAIL_PER_HOUR = 3;
const MAX_PER_IP_PER_HOUR = 10;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export const emailConfigured = () => !!process.env.SMTP_URL;

export type ResetRequestResult = { ok: true; devLink?: string } | { ok: false; error: string };

/**
 * Emails a reset link if the address belongs to an account. The caller shows the same
 * message either way, so the form can't be used to find out who has an account.
 */
export async function requestPasswordReset(emailInput: string, origin: string, ip: string | null): Promise<ResetRequestResult> {
  const email = emailInput.trim().toLowerCase();
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  if (ip && (await db.passwordReset.count({ where: { ip, createdAt: { gt: hourAgo } } })) >= MAX_PER_IP_PER_HOUR) {
    return { ok: false, error: "Too many reset requests from this device. Please try again in an hour." };
  }
  const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, role: true } });
  if (!user?.email) return { ok: true }; // same answer as success
  if ((await db.passwordReset.count({ where: { userId: user.id, createdAt: { gt: hourAgo } } })) >= MAX_PER_EMAIL_PER_HOUR) {
    return { ok: true }; // quietly stop: don't flood someone's inbox, and don't reveal the account
  }

  const token = randomBytes(32).toString("base64url");
  await db.passwordReset.create({ data: { userId: user.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + TTL_MS), ip } });
  const link = `${origin}/reset-password?token=${token}`;
  const body = (l: string) =>
    [
      `Hello ${user.name?.split(" ")[0] ?? "there"},`,
      ``,
      `Someone (hopefully you) asked to reset the password for your Gambia Homes account.`,
      `Choose a new password here. The link works once, for 1 hour:`,
      l,
      ``,
      `If you didn't ask for this, ignore this email: your password stays the same.`,
      `— Gambia Homes`,
    ].join("\n");
  await send({ channel: "EMAIL", kind: "PASSWORD_RESET", to: user.email, subject: "Reset your Gambia Homes password", body: body(link), storedBody: body("[reset link hidden]") });
  // Development without an email provider: the page shows the link instead. Never for admins, since anyone
  // on the same Wi-Fi could ask for it (use `npm run admin:password`), and never in production.
  const showLink = process.env.NODE_ENV !== "production" && !emailConfigured() && user.role !== "ADMIN";
  return { ok: true, devLink: showLink ? link : undefined };
}

/** The account a reset link belongs to, if the link is still valid. */
export async function findValidReset(token: string) {
  if (!token || token.length > 100) return null;
  const reset = await db.passwordReset.findUnique({ where: { tokenHash: hash(token) }, include: { user: { select: { id: true, email: true, name: true } } } });
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) return null;
  return reset;
}

export async function completePasswordReset(token: string, password: string): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  if (password.length < 8) return { ok: false, error: "Use at least 8 characters for your new password." };
  if (password.length > 200) return { ok: false, error: "That password is too long." };
  const reset = await findValidReset(token);
  if (!reset?.user.email) return { ok: false, error: "This link has expired or was already used. Ask for a new one." };

  const now = new Date();
  const passwordHash = await hashPassword(password);
  // Mark used only if still unused, so the same link can't be used twice at the same moment.
  const claimed = await db.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: now } });
  if (!claimed.count) return { ok: false, error: "This link has expired or was already used. Ask for a new one." };
  await db.$transaction([
    // passwordChangedAt signs out every session that started before now (see the jwt callback in src/auth.ts).
    db.user.update({ where: { id: reset.userId }, data: { passwordHash, passwordChangedAt: now, emailVerified: now } }), // the emailed link proves the address
    db.passwordReset.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: now } }),
  ]);
  await send({
    channel: "EMAIL",
    kind: "PASSWORD_CHANGED",
    to: reset.user.email,
    subject: "Your Gambia Homes password was changed",
    body: [
      `Hello ${reset.user.name?.split(" ")[0] ?? "there"},`,
      ``,
      `The password for your Gambia Homes account was just changed, and you've been signed out on other devices.`,
      `If this wasn't you, reset your password again straight away and contact us.`,
      `— Gambia Homes`,
    ].join("\n"),
  });
  return { ok: true, email: reset.user.email };
}
