import { db } from "./db";

// Sends phone sign-in codes. Two providers are supported, chosen by which keys are in .env:
//
//   Twilio (SMS and/or WhatsApp)    TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN,
//                                   TWILIO_SMS_FROM (number or sender ID, e.g. "GambiaHomes"),
//                                   TWILIO_WHATSAPP_FROM (e.g. "whatsapp:+14155238886") and
//                                   TWILIO_WHATSAPP_CONTENT_SID (an approved authentication template)
//   Meta WhatsApp Cloud API         WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE
//                                   (an approved authentication template), WHATSAPP_TEMPLATE_LANG
//
// WhatsApp only allows business-started messages through pre-approved templates, so a
// template is required for WhatsApp codes. The code itself is never logged or stored.

export type Channel = "WHATSAPP" | "SMS";

const env = (k: string) => process.env[k]?.trim() || undefined;
const TWILIO_BASE = () => env("TWILIO_API_BASE") ?? "https://api.twilio.com";
const META_BASE = () => env("WHATSAPP_API_BASE") ?? "https://graph.facebook.com/v21.0";

function twilioAuth() {
  const sid = env("TWILIO_ACCOUNT_SID");
  const token = env("TWILIO_AUTH_TOKEN");
  return sid && token ? { sid, token } : null;
}
const metaConfig = () => {
  const token = env("WHATSAPP_TOKEN");
  const phoneNumberId = env("WHATSAPP_PHONE_NUMBER_ID");
  const template = env("WHATSAPP_TEMPLATE");
  return token && phoneNumberId && template ? { token, phoneNumberId, template, lang: env("WHATSAPP_TEMPLATE_LANG") ?? "en" } : null;
};

const smsProvider = () => (twilioAuth() && env("TWILIO_SMS_FROM") ? "twilio" : null);
const whatsappProvider = () => {
  const preferred = env("WHATSAPP_PROVIDER");
  const twilioOk = !!(twilioAuth() && env("TWILIO_WHATSAPP_FROM") && env("TWILIO_WHATSAPP_CONTENT_SID"));
  const metaOk = !!metaConfig();
  if (preferred === "twilio" && twilioOk) return "twilio";
  if (preferred === "meta" && metaOk) return "meta";
  return metaOk ? "meta" : twilioOk ? "twilio" : null;
};

/** Channels that can really deliver a code right now, WhatsApp first. */
export function configuredChannels(): Channel[] {
  return [...(whatsappProvider() ? (["WHATSAPP"] as const) : []), ...(smsProvider() ? (["SMS"] as const) : [])];
}

/** SMS countries allowed (calling codes, e.g. "220,44,1"). Empty = all. Limits SMS-pumping fraud on expensive routes. */
export function smsAllowed(phone: string) {
  const list = (env("SMS_ALLOWED_COUNTRIES") ?? "").split(",").map((s) => s.trim().replace(/^\+/, "")).filter(Boolean);
  return !list.length || list.some((cc) => phone.startsWith(`+${cc}`));
}

const MESSAGE = (code: string) => `${code} is your Gambia Homes sign-in code. It expires in 10 minutes. Never share it with anyone, including agents.`;

async function post(url: string, init: RequestInit) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`HTTP ${res.status}: ${text.replace(/\d{6}/g, "••••••")}`);
  }
}

async function sendTwilio(to: string, from: string, fields: Record<string, string>) {
  const auth = twilioAuth()!;
  await post(`${TWILIO_BASE()}/2010-04-01/Accounts/${auth.sid}/Messages.json`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${auth.sid}:${auth.token}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: from, ...fields }),
  });
}

async function sendOne(channel: Channel, phone: string, code: string) {
  if (channel === "SMS") {
    if (!smsAllowed(phone)) throw new Error("SMS isn't available for this country");
    return sendTwilio(phone, env("TWILIO_SMS_FROM")!, { Body: MESSAGE(code) });
  }
  if (whatsappProvider() === "meta") {
    const m = metaConfig()!;
    // Authentication templates take the code in the body and in the "copy code" button.
    return post(`${META_BASE()}/${m.phoneNumberId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${m.token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone.replace(/^\+/, ""),
        type: "template",
        template: {
          name: m.template,
          language: { code: m.lang },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
          ],
        },
      }),
    });
  }
  return sendTwilio(`whatsapp:${phone}`, env("TWILIO_WHATSAPP_FROM")!, {
    ContentSid: env("TWILIO_WHATSAPP_CONTENT_SID")!,
    ContentVariables: JSON.stringify({ "1": code }),
  });
}

async function record(channel: Channel, phone: string, status: "SENT" | "FAILED", error?: string) {
  try {
    await db.notification.create({
      // The code is deliberately not stored: only that one was sent.
      data: { channel: channel === "SMS" ? "SMS" : "WHATSAPP", kind: "SIGN_IN_CODE", to: phone, body: "Sign-in code (not stored)", status, error: error?.slice(0, 500) },
    });
  } catch {}
}

export type SendResult = { ok: true; channel: Channel } | { ok: false; error: string };

/**
 * Sends the code on the preferred channel, falling back to the other configured one
 * (WhatsApp → SMS or SMS → WhatsApp) if it fails.
 */
export async function sendSignInCode(phone: string, code: string, preferred: Channel): Promise<SendResult> {
  const channels = configuredChannels();
  if (!channels.length) return { ok: false, error: "No SMS/WhatsApp provider configured" };
  const order = channels.includes(preferred) ? [preferred, ...channels.filter((c) => c !== preferred)] : channels;
  const errors: string[] = [];
  for (const channel of order) {
    try {
      await sendOne(channel, phone, code);
      await record(channel, phone, "SENT");
      return { ok: true, channel };
    } catch (e) {
      const msg = (e as Error).message;
      errors.push(`${channel}: ${msg}`);
      console.error(`[sms] ${channel} sign-in code to ${phone} failed: ${msg}`);
      await record(channel, phone, "FAILED", msg);
    }
  }
  return { ok: false, error: errors.join("; ") };
}
