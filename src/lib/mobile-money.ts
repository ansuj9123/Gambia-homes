import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { CURRENCIES } from "./constants";
import { markPaymentPaid } from "./payments";
import { send } from "./notify";
import { siteUrl } from "./stripe";
import { loadPayable } from "./payables";
import { tellAgent } from "./agent-plans";

// Paying for a verification report or an agent order (featured listing, Pro plan) with mobile money.
//
// Wave: Wave's Checkout API (docs.wave.com/checkout). We create a checkout session and send the
// customer to Wave's page. A payment only counts once our server has fetched the session from
// Wave and seen it succeed for the right amount, currency and reference. The webhook and the
// return page just trigger that check.
//
// Afrimoney: Africell has no public checkout API, so the customer pays our merchant number with a
// reference and enters the transaction ID; our team checks the Afrimoney account and confirms.

const env = (k: string) => process.env[k]?.trim() || undefined;
const WAVE_BASE = () => env("WAVE_API_BASE") ?? "https://api.wave.com";
export const waveEnabled = () => !!env("WAVE_API_KEY");
export const waveCurrency = () => env("WAVE_CURRENCY") ?? "GMD";
export const afrimoney = () => {
  const number = env("AFRIMONEY_MERCHANT_NUMBER");
  return number ? { number, name: env("AFRIMONEY_MERCHANT_NAME") ?? "Gambia Homes" } : null;
};

/** True when at least one way to pay online is set up: card (Stripe), Wave or Afrimoney. */
export const anyPaymentMethod = () => Boolean(process.env.STRIPE_SECRET_KEY) || waveEnabled() || !!afrimoney();

/** The dalasi price of an order, fixed when the payment starts (whole dalasi). */
export const orderPriceGmd = (priceGbp: number) => Math.round(priceGbp * CURRENCIES.GBP.perUnitGmd);
export const paymentReference = (orderId: string) => `GH-${orderId.slice(-8).toUpperCase()}`;

type WaveSession = { id: string; amount: string; currency: string; client_reference?: string | null; checkout_status: string; payment_status: string; transaction_id?: string | null; wave_launch_url?: string };

async function wave<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${WAVE_BASE()}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${env("WAVE_API_KEY")}`, "content-type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Wave ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as T;
}

type Result = { ok: true; url: string } | { ok: false; error: string };

export async function createWaveCheckout(orderId: string, origin = siteUrl()): Promise<Result> {
  if (!waveEnabled()) return { ok: false, error: "Wave payments aren't set up yet." };
  // Wave only returns customers to https addresses.
  if (!origin.startsWith("https://")) return { ok: false, error: "Wave needs a secure (https) web address. Use the live site or the tunnel, or pay another way." };
  const order = await loadPayable(orderId);
  if (!order) return { ok: false, error: "Order not found." };
  if (!order.unpaid) return { ok: false, error: "This order is already paid." };

  const dalasi = orderPriceGmd(order.priceGbp);
  const payment = await db.payment.create({
    data: { kind: order.kind, provider: "wave", amount: dalasi * 100, currency: "gmd", reference: paymentReference(order.id), userId: order.userId, ...order.link },
  });
  try {
    const session = await wave<WaveSession>("/v1/checkout/sessions", {
      method: "POST",
      body: JSON.stringify({
        amount: String(dalasi),
        currency: waveCurrency(),
        client_reference: payment.id,
        success_url: `${origin}/payments/wave?ref=${payment.id}`,
        error_url: `${origin}/pay/${order.id}?${order.accessToken ? `t=${order.accessToken}&` : ""}wave=cancelled`,
      }),
    });
    if (!session.wave_launch_url || !session.id) throw new Error("No launch URL returned");
    await db.payment.update({ where: { id: payment.id }, data: { providerSessionId: session.id } });
    return { ok: true, url: session.wave_launch_url };
  } catch (e) {
    console.error("[wave] checkout failed:", (e as Error).message);
    await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    return { ok: false, error: "We couldn't start the Wave payment. Please try again, or pay another way." };
  }
}

/**
 * Asks Wave for the session and marks the payment paid only if Wave says it succeeded for
 * exactly this payment's amount, currency and reference. Safe to call repeatedly.
 */
export async function confirmWavePayment(paymentId: string): Promise<{ paid: boolean; reason: string }> {
  const payment = await db.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.provider !== "wave" || !payment.providerSessionId) return { paid: false, reason: "unknown payment" };
  if (payment.status === "PAID") return { paid: true, reason: "already paid" };
  let s: WaveSession;
  try {
    s = await wave<WaveSession>(`/v1/checkout/sessions/${encodeURIComponent(payment.providerSessionId)}`);
  } catch (e) {
    console.error("[wave] lookup failed:", (e as Error).message);
    return { paid: false, reason: "lookup failed" };
  }
  if (s.payment_status !== "succeeded" || s.checkout_status !== "complete") return { paid: false, reason: s.payment_status };
  const amountOk = Math.round(Number(s.amount) * 100) === payment.amount && s.currency.toUpperCase() === waveCurrency().toUpperCase();
  if (!amountOk || s.client_reference !== payment.id || s.id !== payment.providerSessionId) {
    console.error("[wave] session doesn't match payment", { paymentId, session: s.id, amount: s.amount, currency: s.currency, ref: s.client_reference });
    return { paid: false, reason: "mismatch" };
  }
  await markPaymentPaid(payment.id, { providerPaymentId: s.transaction_id ?? null });
  return { paid: true, reason: "paid" };
}

/**
 * Checks a Wave webhook signature: header "t=<unix seconds>,v1=<hex>", HMAC-SHA256 of
 * timestamp + raw body with the webhook secret, at most 5 minutes old (docs.wave.com/webhook).
 */
export function validWaveSignature(header: string | null, rawBody: string, secret: string, now = Date.now()) {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.trim());
  const t = parts.find((p) => p.startsWith("t="))?.slice(2);
  const sigs = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || !/^\d+$/.test(t) || Math.abs(now / 1000 - Number(t)) > 300) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(t + rawBody).digest("hex"));
  return sigs.some((s) => s.length === expected.length && timingSafeEqual(Buffer.from(s), expected));
}

// ---------- Afrimoney (manual check) ----------

export async function submitAfrimoney(orderId: string, transactionId: string, phone: string) {
  const merchant = afrimoney();
  if (!merchant) return { ok: false as const, error: "Afrimoney payments aren't set up yet." };
  const order = await loadPayable(orderId);
  if (!order || !order.unpaid) return { ok: false as const, error: "This order is already paid." };
  const txn = transactionId.trim().toUpperCase();
  if (!/^[A-Z0-9.\-]{4,40}$/.test(txn)) return { ok: false as const, error: "Enter the transaction ID from your Afrimoney confirmation SMS." };
  const used = await db.payment.findFirst({ where: { provider: "afrimoney", providerPaymentId: txn, status: { in: ["PENDING", "PAID"] } } });
  if (used) return { ok: false as const, error: "That transaction ID has already been submitted." };
  const waiting = await db.payment.findFirst({ where: { ...order.link, provider: "afrimoney", status: "PENDING" } });
  if (waiting) return { ok: false as const, error: "You've already sent an Afrimoney payment for this order. We're checking it." };
  const dalasi = orderPriceGmd(order.priceGbp);
  const payment = await db.payment.create({
    data: { kind: order.kind, provider: "afrimoney", amount: dalasi * 100, currency: "gmd", providerPaymentId: txn, payerPhone: phone, reference: paymentReference(order.id), userId: order.userId, ...order.link },
  });
  const admins = await db.user.findMany({ where: { role: "ADMIN", email: { not: null } }, select: { email: true } });
  await Promise.all(
    admins.map((a) =>
      send({
        channel: "EMAIL",
        kind: "AFRIMONEY_TO_CHECK",
        to: a.email!,
        relatedId: payment.id,
        subject: `Check Afrimoney payment ${txn} (D${dalasi.toLocaleString("en-GB")})`,
        body: `${order.name} says they paid D${dalasi.toLocaleString("en-GB")} by Afrimoney from ${phone} for "${order.label}: ${order.title}", transaction ${txn}, reference ${paymentReference(order.id)}.\nCheck the Afrimoney merchant account, then confirm or reject it in Admin → ${order.kind === "VERIFICATION_REPORT" ? "Verification orders" : "Agent plans"}.`,
      }),
    ),
  );
  return { ok: true as const };
}

/** Admin decision on an Afrimoney payment after checking the merchant account. */
export async function decideAfrimoney(paymentId: string, accept: boolean) {
  const payment = await db.payment.findUnique({ where: { id: paymentId }, include: { verificationOrder: { include: { property: true } } } });
  if (!payment || payment.provider !== "afrimoney" || payment.status !== "PENDING") return false;
  if (accept) await markPaymentPaid(payment.id);
  else await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
  // Agent orders: a paid one is announced by markPaymentPaid; a rejected one gets this note.
  if (payment.agentOrderId && !accept) {
    const order = await loadPayable(payment.agentOrderId);
    const agentOrder = await db.agentOrder.findUnique({ where: { id: payment.agentOrderId }, select: { agentId: true } });
    if (order && agentOrder) {
      await tellAgent(agentOrder.agentId, {
        kind: "PAYMENT_NOT_FOUND",
        relatedId: payment.id,
        subject: "We couldn't find your Afrimoney payment",
        body: (name) => `Hello ${name},\n\nWe couldn't find an Afrimoney payment with transaction ${payment.providerPaymentId} for "${order.label}". Please check the ID in your confirmation SMS and try again from the Agent portal (Promote → Your orders → Pay now), or reply to this email.\n\n— Gambia Homes`,
        whatsapp: `Gambia Homes: we couldn't find Afrimoney transaction ${payment.providerPaymentId} for "${order.label}". Please check the ID in your SMS and try again: ${siteUrl()}/agent?tab=promote`,
      });
    }
  }
  const o = payment.verificationOrder;
  if (o) {
    await send({
      channel: "EMAIL",
      kind: accept ? "PAYMENT_RECEIVED" : "PAYMENT_NOT_FOUND",
      to: o.email,
      relatedId: payment.id,
      subject: accept ? `Payment received: ${o.property.title}` : `We couldn't find your Afrimoney payment`,
      body: accept
        ? `Hello ${o.name.split(" ")[0]},\n\nWe've received your Afrimoney payment of D${(payment.amount / 100).toLocaleString("en-GB")} (transaction ${payment.providerPaymentId}). Checks on "${o.property.title}" have started.\n\n— Gambia Homes`
        : `Hello ${o.name.split(" ")[0]},\n\nWe couldn't find an Afrimoney payment with transaction ${payment.providerPaymentId}. Please check the ID in your confirmation SMS and try again from your account, or reply to this email.\n\n— Gambia Homes`,
    });
  }
  return true;
}
