import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { AGENT_PRODUCTS, CREDIT_FEATURE_DAYS, isAgentProduct } from "./constants";
import { send } from "./notify";
import { siteUrl } from "./stripe";
import { releaseExpiredReservations } from "./estates";

// Featured listings and the Pro plan (G10).
//
// - Featuring a listing sets Property.featured and featuredUntil. Featured listings come first in
//   "Recommended" search results, area pages and the home page, with a Featured badge.
// - Pro (prepaid, 1 or 12 months) sets Agent.plan/planRank/planUntil: a Pro badge, listings ranked
//   above free agents' listings (after featured ones), and free 7-day feature credits.
// - Buying again while active extends from the current end date.
// - Nothing renews automatically: expireBoosts() switches expired ones off, and a reminder goes out
//   5 days before a plan ends.

const DAY = 86_400_000;
const addDays = (d: Date, days: number) => new Date(d.getTime() + days * DAY);
const later = (a: Date | null, now: Date) => (a && a > now ? a : now);

export const isPro = (a: { plan: string; planUntil: Date | null }, now = new Date()) => a.plan === "PRO" && !!a.planUntil && a.planUntil > now;
export const featureActive = (p: { featured: boolean; featuredUntil: Date | null }, now = new Date()) => p.featured && (!p.featuredUntil || p.featuredUntil > now);
export const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

let lastSweep = 0;
/**
 * Switches off features and plans that have ended, and puts estate plots whose reservation ran out back on sale. Cheap; called (at most once a minute per server)
 * before pages that rank listings, and by the scheduled job.
 */
export async function expireBoosts(force = false) {
  const now = Date.now();
  if (!force && now - lastSweep < 60_000) return { listings: 0, agents: 0, reservations: 0 };
  lastSweep = now;
  const at = new Date(now);
  const [listings, agents, reservations] = await Promise.all([
    db.property.updateMany({ where: { featured: true, featuredUntil: { lt: at } }, data: { featured: false } }),
    db.agent.updateMany({ where: { plan: { not: "FREE" }, planUntil: { lt: at } }, data: { plan: "FREE", planRank: 0, featureCredits: 0 } }),
    releaseExpiredReservations(at),
  ]);
  return { listings: listings.count, agents: agents.count, reservations };
}

/** Why this agent can't feature this listing right now, or null if they can. */
export function cannotFeature(p: { status: string; featured: boolean; featuredUntil: Date | null }) {
  if (p.status !== "LIVE") return "Only live listings can be featured.";
  if (p.featured && !p.featuredUntil) return "Our team already features this listing.";
  return null;
}

/**
 * Applies a paid order inside the payment transaction. Returns what changed, or null if the order
 * was already applied (so retries and duplicate webhooks do nothing).
 */
export async function fulfilAgentOrder(tx: Prisma.TransactionClient, orderId: string, now: Date) {
  const order = await tx.agentOrder.findUnique({ where: { id: orderId }, include: { agent: true, property: true } });
  if (!order || order.status !== "AWAITING_PAYMENT" || !isAgentProduct(order.product)) return null;
  const product = AGENT_PRODUCTS[order.product];
  let endsAt: Date;
  if (product.kind === "FEATURE") {
    if (!order.property) return null;
    endsAt = addDays(later(order.property.featuredUntil, now), product.days);
    await tx.property.update({ where: { id: order.property.id }, data: { featured: true, featuredUntil: endsAt } });
  } else {
    endsAt = addDays(later(isPro(order.agent, now) ? order.agent.planUntil : null, now), product.days);
    await tx.agent.update({
      where: { id: order.agentId },
      data: { plan: "PRO", planRank: 1, planUntil: endsAt, planReminderAt: null, featureCredits: { increment: product.credits } },
    });
  }
  await tx.agentOrder.update({ where: { id: order.id }, data: { status: "PAID", paidAt: now, endsAt } });
  return { order, product, endsAt };
}

/**
 * Tells an agent something by email (if their account or profile has one) and WhatsApp (to the
 * profile's phone, which every agent has), like lead alerts.
 */
export async function tellAgent(agentId: string, m: { kind: string; relatedId: string; subject: string; body: (name: string) => string; whatsapp: string }) {
  const a = await db.agent.findUnique({ where: { id: agentId }, include: { user: { select: { email: true } } } });
  if (!a) return false;
  const email = a.user?.email ?? a.email;
  await Promise.all([
    email ? send({ channel: "EMAIL", kind: m.kind, to: email, relatedId: m.relatedId, subject: m.subject, body: m.body(a.agency ?? a.name) }) : null,
    a.phone ? send({ channel: "WHATSAPP", kind: m.kind, to: a.phone, relatedId: m.relatedId, body: m.whatsapp }) : null,
  ]);
  return Boolean(email || a.phone);
}

/** Tells the agent once an order is paid. */
export async function notifyAgentOrderPaid(orderId: string) {
  const o = await db.agentOrder.findUnique({ where: { id: orderId }, include: { property: true, agent: true } });
  if (!o?.endsAt || !isAgentProduct(o.product)) return;
  const product = AGENT_PRODUCTS[o.product];
  const body =
    product.kind === "FEATURE"
      ? `"${o.property?.title}" is now featured until ${fmtDate(o.endsAt)}. It appears first in search results and on the home page, with a Featured badge.`
      : `Your Pro plan is active until ${fmtDate(o.endsAt)}. Your listings now rank above free listings and carry a Pro badge, and you have ${o.agent.featureCredits} free 7-day feature${o.agent.featureCredits === 1 ? "" : "s"} to use in the Agent portal.`;
  await tellAgent(o.agentId, {
    kind: "AGENT_ORDER_PAID",
    relatedId: o.id,
    subject: product.kind === "FEATURE" ? `Your listing is featured until ${fmtDate(o.endsAt)}` : `Pro plan active until ${fmtDate(o.endsAt)}`,
    body: (name) => `Hello ${name},\n\n${body}\n\nSee how your listings are doing: ${siteUrl()}/agent?tab=promote\n\n— Gambia Homes`,
    whatsapp: `Gambia Homes: payment received. ${body} ${siteUrl()}/agent?tab=promote`,
  });
}

/** Features a listing for 7 days using one of the agent's Pro credits. */
export async function spendFeatureCredit(agentId: string, propertyId: string): Promise<{ ok: true; endsAt: Date } | { ok: false; error: string }> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const p = await tx.property.findFirst({ where: { id: propertyId, agentId } });
    if (!p) return { ok: false as const, error: "Listing not found." };
    const blocked = cannotFeature(p);
    if (blocked) return { ok: false as const, error: blocked };
    const took = await tx.agent.updateMany({ where: { id: agentId, plan: "PRO", planUntil: { gt: now }, featureCredits: { gt: 0 } }, data: { featureCredits: { decrement: 1 } } });
    if (took.count === 0) return { ok: false as const, error: "You have no free features left." };
    const endsAt = addDays(later(p.featuredUntil, now), CREDIT_FEATURE_DAYS);
    await tx.property.update({ where: { id: p.id }, data: { featured: true, featuredUntil: endsAt } });
    await tx.agentOrder.create({ data: { agentId, propertyId: p.id, product: "FEATURE_7_CREDIT", priceGbp: 0, status: "PAID", paidAt: now, endsAt } });
    return { ok: true as const, endsAt };
  });
}

/** Reminds agents 5 days before their Pro plan ends (once per end date). */
export async function sendPlanReminders({ dryRun = false } = {}) {
  const now = new Date();
  const due = await db.agent.findMany({ where: { plan: "PRO", planUntil: { gt: now, lte: addDays(now, 5) }, planReminderAt: null } });
  let sent = 0;
  for (const a of due) {
    sent++;
    if (dryRun) continue;
    const ends = fmtDate(a.planUntil!);
    const unused = a.featureCredits ? `, and your ${a.featureCredits} unused free feature${a.featureCredits === 1 ? "" : "s"} will expire` : "";
    await tellAgent(a.id, {
      kind: "PLAN_ENDING",
      relatedId: a.id,
      subject: `Your Pro plan ends on ${ends}`,
      body: (name) => `Hello ${name},\n\nYour Gambia Homes Pro plan ends on ${ends}. After that your listings lose the Pro badge and their higher place in search${unused}.\n\nRenew (it adds to your current end date): ${siteUrl()}/agent?tab=promote\n\n— Gambia Homes`,
      whatsapp: `Gambia Homes: your Pro plan ends on ${ends}${unused}. Renew: ${siteUrl()}/agent?tab=promote`,
    });
    await db.agent.update({ where: { id: a.id }, data: { planReminderAt: now } });
  }
  return { due: due.length, sent };
}
