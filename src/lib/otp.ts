import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { configuredChannels, sendSignInCode, type Channel } from "./sms";

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const MAX_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

export const isDev = process.env.NODE_ENV !== "production";

const hashCode = (phone: string, code: string) =>
  createHash("sha256").update(`${phone}:${code}:${process.env.AUTH_SECRET ?? ""}`).digest();

const MAX_PER_IP_PER_HOUR = 10; // stops one visitor requesting codes for many numbers (SMS-pumping fraud)

export type OtpRequestResult = { ok: true; devCode?: string; channel?: Channel } | { ok: false; error: string };

/**
 * Creates a code and sends it. With a provider configured (see src/lib/sms.ts) it goes by
 * WhatsApp or SMS; in development without one it is logged and shown on screen instead.
 */
export async function requestOtp(phone: string, preferred: Channel = "WHATSAPP", ip?: string | null): Promise<OtpRequestResult> {
  const now = Date.now();
  const hourAgo = new Date(now - 60 * 60 * 1000);
  const recent = await db.otpCode.findMany({
    where: { phone, createdAt: { gt: hourAgo } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (recent[0] && now - recent[0].createdAt.getTime() < RESEND_AFTER_MS) {
    return { ok: false, error: "Please wait a minute before asking for another code." };
  }
  if (recent.length >= MAX_PER_HOUR) {
    return { ok: false, error: "Too many codes requested. Please try again in an hour." };
  }
  if (ip && (await db.otpCode.count({ where: { ip, createdAt: { gt: hourAgo } } })) >= MAX_PER_IP_PER_HOUR) {
    return { ok: false, error: "Too many codes requested from this device. Please try again in an hour, or sign in with email." };
  }

  const channels = configuredChannels();
  if (!channels.length && !isDev) {
    console.error("[otp] no SMS/WhatsApp provider configured, so sign-in codes can't be sent");
    return { ok: false, error: "We couldn't send a code to that number right now. Please sign in with email, or try again later." };
  }

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const row = await db.otpCode.create({
    data: { phone, ip: ip ?? null, codeHash: hashCode(phone, code).toString("hex"), expiresAt: new Date(now + CODE_TTL_MS) },
  });

  if (!channels.length) {
    // Development without a provider: show the code instead of sending it.
    console.log(`[otp] sign-in code for ${phone}: ${code} (development: no SMS/WhatsApp provider configured)`);
    return { ok: true, devCode: code };
  }
  const sent = await sendSignInCode(phone, code, preferred);
  if (!sent.ok) {
    // Don't leave an unusable code behind, and don't crash the sign-in page.
    await db.otpCode.delete({ where: { id: row.id } }).catch(() => {});
    return { ok: false, error: "We couldn't send a code to that number right now. Please check the number, sign in with email, or try again later." };
  }
  return { ok: true, channel: sent.channel };
}

export async function verifyOtp(phone: string, code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const otp = await db.otpCode.findFirst({
    where: { phone, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.attempts >= MAX_ATTEMPTS) return false;

  const expected = Buffer.from(otp.codeHash, "hex");
  const actual = hashCode(phone, code);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return false;
  }
  await db.otpCode.update({ where: { id: otp.id }, data: { usedAt: new Date() } });
  return true;
}
