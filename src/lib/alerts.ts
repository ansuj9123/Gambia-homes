import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { send } from "./notify";
import { siteUrl } from "./stripe";
import { buildWhere, filterByArea, parseSearch, type SearchParams } from "./search";
import { describeSearch } from "./describe-search";
import { formatMoney, rentSuffix } from "./format";

// Saved-search alerts: new listings (first time live) and price cuts that match a saved
// search since its last alert. Run on a schedule (see README): `npm run alerts:send`, or
// a scheduler calling /api/cron/alerts. Each person gets one email covering all their
// searches that are due, at the frequency they chose for each search.

export const FREQUENCIES = [
  { value: "INSTANT", label: "As soon as possible" },
  { value: "DAILY", label: "Once a day" },
  { value: "WEEKLY", label: "Once a week" },
] as const;

const HOUR = 3_600_000;
// A little under a day / week so a job that runs at the same time each day doesn't skip a day.
const MIN_GAP: Record<string, number> = { INSTANT: 0, DAILY: 23 * HOUR, WEEKLY: 7 * 24 * HOUR - HOUR };
const MAX_LISTED = 8; // per search, per email

const toParams = (query: string): SearchParams => Object.fromEntries(new URLSearchParams(query));

// ---------- unsubscribe links ----------

const sign = (searchId: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "dev").update(`alert:${searchId}`).digest("base64url").slice(0, 32);

export function unsubscribeUrl(searchId: string, origin = siteUrl()) {
  return `${origin}/alerts/unsubscribe?s=${encodeURIComponent(searchId)}&t=${sign(searchId)}`;
}

export function validUnsubscribe(searchId: string, token: string) {
  const expected = Buffer.from(sign(searchId));
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// ---------- matching ----------

type Match = { slug: string; title: string; area: string; priceGmd: number; rentPeriod: string | null; wasGmd?: number };

/** New listings and price cuts matching one saved search between `since` and `until`. */
export async function findMatches(query: string, since: Date, until: Date) {
  const s = parseSearch(toParams(query));
  const where = buildWhere(s);
  const select = { id: true, slug: true, title: true, area: true, priceGmd: true, rentPeriod: true, lat: true, lng: true };

  const fresh = filterByArea(
    await db.property.findMany({ where: { ...where, publishedAt: { gt: since, lte: until } }, select, orderBy: { publishedAt: "desc" } }),
    s,
  );

  const changes = await db.priceEvent.findMany({
    where: { kind: "PRICE_CHANGE", createdAt: { gt: since, lte: until }, property: where },
    orderBy: { createdAt: "desc" },
    include: { property: { select } },
  });
  const freshIds = new Set(fresh.map((f) => f.id));
  const seen = new Set<string>();
  const cuts: Match[] = [];
  for (const c of changes) {
    if (seen.has(c.propertyId) || freshIds.has(c.propertyId)) continue;
    seen.add(c.propertyId);
    if (!filterByArea([c.property], s).length) continue;
    const before = await db.priceEvent.findFirst({ where: { propertyId: c.propertyId, createdAt: { lt: c.createdAt } }, orderBy: { createdAt: "desc" } });
    // Only real cuts that are still the current price.
    if (before && c.priceGmd < before.priceGmd && c.priceGmd === c.property.priceGmd) cuts.push({ ...c.property, wasGmd: before.priceGmd });
  }
  return { fresh: fresh as Match[], cuts, title: describeSearch(s), currency: s.cur };
}

// ---------- the job ----------

export type AlertRunSummary = { searches: number; unverified: number; due: number; people: number; emails: number; whatsapp: number; listings: number; cuts: number };

export async function runSavedSearchAlerts({ now = new Date(), origin = siteUrl(), dryRun = false } = {}): Promise<AlertRunSummary> {
  const searches = await db.savedSearch.findMany({
    where: { OR: [{ alertEmail: true }, { alertWhatsApp: true }] },
    include: { user: { select: { id: true, name: true, email: true, emailVerified: true, phone: true } } },
    orderBy: { createdAt: "asc" },
  });
  const summary: AlertRunSummary = { searches: searches.length, unverified: 0, due: 0, people: 0, emails: 0, whatsapp: 0, listings: 0, cuts: 0 };

  const byUser = new Map<string, { user: (typeof searches)[number]["user"]; sections: { search: (typeof searches)[number]; m: Awaited<ReturnType<typeof findMatches>> }[]; dueIds: string[] }>();
  for (const search of searches) {
    // Only email addresses their owner has confirmed, so nobody can sign a stranger up for alerts. The search
    // waits (its window doesn't move), so the first alert after confirming covers what was missed.
    const canEmail = search.alertEmail && search.user.email && search.user.emailVerified;
    const canWhatsApp = search.alertWhatsApp && search.user.phone;
    if (!canEmail && !canWhatsApp) {
      if (search.alertEmail && search.user.email) summary.unverified++;
      continue;
    }
    const since = search.lastAlertedAt ?? search.createdAt;
    if (now.getTime() - since.getTime() < (MIN_GAP[search.frequency] ?? MIN_GAP.DAILY)) continue;
    summary.due++;
    const m = await findMatches(search.query, since, now);
    const entry = byUser.get(search.userId) ?? { user: search.user, sections: [], dueIds: [] };
    entry.dueIds.push(search.id);
    if (m.fresh.length || m.cuts.length) entry.sections.push({ search, m });
    byUser.set(search.userId, entry);
  }

  for (const { user, sections, dueIds } of byUser.values()) {
    if (sections.length) {
      summary.people++;
      const fresh = sections.reduce((n, s) => n + s.m.fresh.length, 0);
      const cuts = sections.reduce((n, s) => n + s.m.cuts.length, 0);
      summary.listings += fresh;
      summary.cuts += cuts;
      const headline = [fresh && `${fresh} new ${fresh === 1 ? "listing" : "listings"}`, cuts && `${cuts} price ${cuts === 1 ? "cut" : "cuts"}`].filter(Boolean).join(" and ");

      const emailSections = sections.filter((s) => s.search.alertEmail);
      if (emailSections.length && user.email && user.emailVerified) {
        summary.emails++;
        if (!dryRun) {
          await send({
            channel: "EMAIL",
            kind: "SEARCH_ALERT",
            to: user.email,
            relatedId: emailSections.map((s) => s.search.id).join(","),
            subject: emailSections.length === 1 ? `${headline}: ${emailSections[0].search.name}` : `${headline} for your saved searches`,
            body: emailBody(user.name, emailSections, origin),
          });
        }
      }
      const waSections = sections.filter((s) => s.search.alertWhatsApp);
      if (waSections.length && user.phone) {
        summary.whatsapp++;
        if (!dryRun) {
          await send({
            channel: "WHATSAPP",
            kind: "SEARCH_ALERT",
            to: user.phone,
            relatedId: waSections.map((s) => s.search.id).join(","),
            body: `Gambia Homes: ${headline} for ${waSections.map((s) => `"${s.search.name}"`).join(", ")}. See them: ${origin}/account#searches`,
          });
        }
      }
    }
    // Move every due search's window on, even with nothing new, so nothing is sent twice.
    if (!dryRun) await db.savedSearch.updateMany({ where: { id: { in: dueIds } }, data: { lastAlertedAt: now } });
  }
  return summary;
}

function emailBody(name: string | null, sections: { search: { id: string; name: string; query: string }; m: Awaited<ReturnType<typeof findMatches>> }[], origin: string) {
  const price = (gmd: number, cur: string, period: string | null) =>
    `${formatMoney(gmd, cur as "GBP")}${rentSuffix(period)}${cur === "GMD" ? "" : ` (${formatMoney(gmd, "GMD")})`}`;
  const lines = [`Hello ${name?.split(" ")[0] ?? "there"},`, ``];
  for (const { search, m } of sections) {
    lines.push(`— ${search.name} —`);
    const all = [...m.fresh.map((l) => ({ l, cut: false })), ...m.cuts.map((l) => ({ l, cut: true }))];
    for (const { l, cut } of all.slice(0, MAX_LISTED)) {
      lines.push(
        `${cut ? "PRICE CUT" : "NEW"}: ${l.title}, ${l.area}`,
        `  ${price(l.priceGmd, m.currency, l.rentPeriod)}${cut && l.wasGmd ? `, was ${formatMoney(l.wasGmd, m.currency)}` : ""}`,
        `  ${origin}/property/${l.slug}`,
      );
    }
    if (all.length > MAX_LISTED) lines.push(`…and ${all.length - MAX_LISTED} more.`);
    lines.push(`See every match: ${origin}/search?${search.query}`, `Stop alerts for this search: ${unsubscribeUrl(search.id, origin)}`, ``);
  }
  lines.push(
    `Change how often you hear from us: ${origin}/account#searches`,
    ``,
    `Stay safe: never pay a deposit before a viewing and verification.`,
    `— Gambia Homes`,
  );
  return lines.join("\n");
}
