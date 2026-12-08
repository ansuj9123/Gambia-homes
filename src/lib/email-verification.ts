import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { send } from "./notify";

// Confirms that an account's email address belongs to the person who signed up. The link is
// signed rather than stored: it names the account, the exact address and an expiry, so it
// stops working if the email on the account changes.

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PER_HOUR = 5;

function sign(userId: string, email: string, expires: number) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`verify-email:${userId}:${email}:${expires}`).digest("base64url");
}

export type VerificationSendResult = { ok: true; devLink?: string } | { ok: false; error: string };

export async function sendEmailVerification(userId: string, origin: string): Promise<VerificationSendResult> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { name: true, email: true, emailVerified: true } });
  if (!user?.email) return { ok: false, error: "There's no email address on this account." };
  if (user.emailVerified) return { ok: false, error: "Your email is already verified." };
  const sent = await db.notification.count({ where: { kind: "EMAIL_VERIFY", relatedId: userId, createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } } });
  if (sent >= MAX_PER_HOUR) return { ok: false, error: "We've sent several links already. Check your spam folder, or try again in an hour." };

  const expires = Date.now() + TTL_MS;
  const link = `${origin}/verify-email?token=${userId}.${expires}.${sign(userId, user.email, expires)}`;
  const body = (l: string) =>
    [
      `Hello ${user.name?.split(" ")[0] ?? "there"},`,
      ``,
      `Please confirm that this is your email address for Gambia Homes. The link works for 24 hours:`,
      l,
      ``,
      `If you didn't create this account, don't confirm it. Just ignore this email.`,
      `— Gambia Homes`,
    ].join("\n");
  await send({ channel: "EMAIL", kind: "EMAIL_VERIFY", to: user.email, relatedId: userId, subject: "Confirm your email for Gambia Homes", body: body(link), storedBody: body("[confirmation link hidden]") });
  // Development without an email provider: the account page shows the link instead.
  return { ok: true, devLink: process.env.NODE_ENV !== "production" && !process.env.SMTP_URL ? link : undefined };
}

/** The account a confirmation link belongs to, or null if it's wrong, expired or for an old address. */
export async function findByVerificationToken(token: string) {
  const [userId, exp, sig, ...rest] = token.split(".");
  const expires = Number(exp);
  if (!userId || !sig || rest.length || !Number.isFinite(expires) || expires < Date.now()) return null;
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, emailVerified: true } });
  if (!user?.email) return null;
  const expected = Buffer.from(sign(userId, user.email, expires));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return { id: user.id, email: user.email, emailVerified: user.emailVerified };
}

export async function confirmEmail(token: string) {
  const user = await findByVerificationToken(token);
  if (!user) return false;
  // Matching on the address too, in case it changed since the link was checked.
  await db.user.updateMany({ where: { id: user.id, email: user.email, emailVerified: null }, data: { emailVerified: new Date() } });
  return true;
}
