import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { REGIONS } from "./constants";

// Price history (PriceEvent rows) and area price guides, built from asking prices of
// live and sold listings. These are asking prices, not valuations or sale prices, and
// the pages say so.

export type PriceEventKind = "LISTED" | "PRICE_CHANGE" | "SOLD" | "WITHDRAWN" | "RELISTED";

type Tx = Prisma.TransactionClient | typeof db;

export async function recordPriceEvent(propertyId: string, kind: PriceEventKind, priceGmd: number, rentPeriod: string | null, tx: Tx = db) {
  await tx.priceEvent.create({ data: { propertyId, kind, priceGmd, rentPeriod } });
}

export type HistoryRow = { kind: PriceEventKind; priceGmd: number; rentPeriod: string | null; date: Date; changePct: number | null };

/** A listing's price history, oldest first. Listings from before history was recorded get a "Listed" row from their creation date. */
export async function getPriceHistory(p: { id: string; createdAt: Date; priceGmd: number; rentPeriod: string | null }): Promise<HistoryRow[]> {
  const events = await db.priceEvent.findMany({ where: { propertyId: p.id }, orderBy: { createdAt: "asc" } });
  const rows = events.length ? events : [{ kind: "LISTED", priceGmd: p.priceGmd, rentPeriod: p.rentPeriod, createdAt: p.createdAt }];
  let last: number | null = null;
  return rows.map((e) => {
    const changePct = e.kind === "PRICE_CHANGE" && last ? Math.round(((e.priceGmd - last) / last) * 1000) / 10 : null;
    last = e.priceGmd;
    return { kind: e.kind as PriceEventKind, priceGmd: e.priceGmd, rentPeriod: e.rentPeriod, date: e.createdAt, changePct };
  });
}

// ---------- statistics ----------

export function percentile(sorted: number[], q: number) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo));
}

/** Prices more than this many times above or below the median are treated as typos (e.g. a plot entered as 1 sqm) and left out. */
const OUTLIER_FACTOR = 4;

export function summarise(values: number[]) {
  const all = [...values].sort((a, b) => a - b);
  const m = percentile(all, 0.5);
  const s = m ? all.filter((v) => v >= m / OUTLIER_FACTOR && v <= m * OUTLIER_FACTOR) : all;
  return { n: s.length, median: percentile(s, 0.5), low: percentile(s, 0.25), high: percentile(s, 0.75) };
}

/** Minimum number of other listings before we compare against a group. */
export const MIN_COMPARABLES = 3;
/** Within this much of the typical price counts as "in line". */
const IN_LINE = 0.15;

const TYPE_PLURAL: Record<string, string> = { LAND: "plots", HOUSE: "houses", COMPOUND: "compounds", APARTMENT: "apartments", COMMERCIAL: "commercial properties", SHORT_LET: "short lets" };

const regionLabel = (r: string) => (r === "Banjul" ? "Banjul" : `${r} Region`);

export type PriceComparison = {
  metric: "PER_SQM" | "PRICE";
  value: number; // this listing, in dalasi (per sqm for land)
  median: number;
  low: number;
  high: number;
  n: number;
  scope: string; // "Brikama", "West Coast Region", "The Gambia"
  what: string; // "3-bedroom houses for sale"
  rentPeriod: string | null;
  diffPct: number;
  verdict: "BELOW" | "IN_LINE" | "ABOVE" | "CHECK";
};

type Subject = { id: string; purpose: string; type: string; region: string; area: string; priceGmd: number; rentPeriod: string | null; bedrooms: number | null; plotSqm: number | null };

/** Compares a listing with similar live or sold listings: same area if there are enough, else the region, else the country. */
export async function compareWithArea(p: Subject): Promise<PriceComparison | null> {
  const perSqm = p.purpose === "SALE" && p.type === "LAND";
  if (perSqm && !p.plotSqm) return null;
  const value = perSqm ? Math.round(p.priceGmd / p.plotSqm!) : p.priceGmd;

  const pool = await db.property.findMany({
    where: {
      id: { not: p.id },
      status: { in: ["LIVE", "SOLD"] },
      purpose: p.purpose,
      type: p.type,
      ...(p.purpose === "RENT" ? { rentPeriod: p.rentPeriod } : {}),
      ...(perSqm ? { plotSqm: { gt: 0 } } : {}),
    },
    select: { region: true, area: true, priceGmd: true, plotSqm: true, bedrooms: true },
  });
  const metricOf = (r: (typeof pool)[number]) => (perSqm ? Math.round(r.priceGmd / r.plotSqm!) : r.priceGmd);

  const plural = TYPE_PLURAL[p.type] ?? "properties";
  const purpose = p.purpose === "RENT" ? "to rent" : "for sale";
  const scopes: { name: string; filter: (r: (typeof pool)[number]) => boolean }[] = [
    { name: p.area, filter: (r) => r.area === p.area },
    ...(p.region !== p.area ? [{ name: regionLabel(p.region), filter: (r: (typeof pool)[number]) => r.region === p.region }] : []),
    { name: "The Gambia", filter: () => true },
  ];

  for (const scope of scopes) {
    const inScope = pool.filter(scope.filter);
    // Prefer the same number of bedrooms when there are enough of them.
    const sameBeds = p.bedrooms && !perSqm ? inScope.filter((r) => r.bedrooms === p.bedrooms) : [];
    const [rows, beds] = sameBeds.length >= MIN_COMPARABLES ? [sameBeds, p.bedrooms] : [inScope, null];
    if (rows.length < MIN_COMPARABLES) continue;
    const s = summarise(rows.map(metricOf));
    if (s.n < MIN_COMPARABLES) continue;
    const diff = (value - s.median!) / s.median!;
    return {
      metric: perSqm ? "PER_SQM" : "PRICE",
      value,
      median: s.median!,
      low: s.low!,
      high: s.high!,
      n: s.n,
      scope: scope.name,
      what: `${beds ? `${beds}-bedroom ` : ""}${plural} ${purpose}`,
      rentPeriod: p.purpose === "RENT" ? p.rentPeriod : null,
      diffPct: Math.round(diff * 100),
      verdict: diff > OUTLIER_FACTOR - 1 || diff < 1 / OUTLIER_FACTOR - 1 ? "CHECK" : diff < -IN_LINE ? "BELOW" : diff > IN_LINE ? "ABOVE" : "IN_LINE",
    };
  }
  return null;
}

// ---------- the national price guide ----------

export type GuideCell = { median: number; low: number; high: number; n: number } | null;
export type GuideRow = { name: string; slug: string; kind: "region" | "area"; land: GuideCell; homes: GuideCell; rent: GuideCell };

const HOME_TYPES = ["HOUSE", "COMPOUND", "APARTMENT"];

function cell(values: number[]): GuideCell {
  if (!values.length) return null;
  const s = summarise(values);
  return { median: s.median!, low: s.low!, high: s.high!, n: s.n };
}

/** Typical asking prices by region and area: land per sqm, homes for sale, homes to rent per month. */
export async function priceGuide() {
  const rows = await db.property.findMany({
    where: { status: { in: ["LIVE", "SOLD"] } },
    select: { region: true, area: true, purpose: true, type: true, priceGmd: true, plotSqm: true, rentPeriod: true },
  });
  type R = (typeof rows)[number];
  const land = (rs: R[]) => cell(rs.filter((r) => r.purpose === "SALE" && r.type === "LAND" && r.plotSqm).map((r) => Math.round(r.priceGmd / r.plotSqm!)));
  const homes = (rs: R[]) => cell(rs.filter((r) => r.purpose === "SALE" && HOME_TYPES.includes(r.type)).map((r) => r.priceGmd));
  const rent = (rs: R[]) => cell(rs.filter((r) => r.purpose === "RENT" && r.rentPeriod === "MONTH" && HOME_TYPES.includes(r.type)).map((r) => r.priceGmd));
  const row = (name: string, kind: "region" | "area", rs: R[]): GuideRow => ({ name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""), kind, land: land(rs), homes: homes(rs), rent: rent(rs) });

  const regions = Object.entries(REGIONS)
    .map(([region, areas]) => {
      const inRegion = rows.filter((r) => r.region === region);
      return {
        region: row(region, "region", inRegion),
        label: regionLabel(region),
        areas: areas
          .filter((a) => a !== region)
          .map((a) => row(a, "area", inRegion.filter((r) => r.area === a)))
          .filter((a) => a.land || a.homes || a.rent),
      };
    })
    .filter((g) => g.region.land || g.region.homes || g.region.rent);

  return { national: row("The Gambia", "region", rows), regions, listings: rows.length };
}

/** Live listings whose latest price change was a reduction, newest first. */
export async function recentReductions(take = 6) {
  const changes = await db.priceEvent.findMany({
    where: { kind: "PRICE_CHANGE", property: { status: "LIVE" } },
    orderBy: { createdAt: "desc" },
    include: { property: { select: { id: true, slug: true, title: true, area: true, priceGmd: true, rentPeriod: true } } },
    take: 50,
  });
  const out: { slug: string; title: string; area: string; priceGmd: number; rentPeriod: string | null; fromGmd: number; date: Date }[] = [];
  const seen = new Set<string>();
  for (const c of changes) {
    if (seen.has(c.propertyId)) continue;
    seen.add(c.propertyId);
    const before = await db.priceEvent.findFirst({ where: { propertyId: c.propertyId, createdAt: { lt: c.createdAt } }, orderBy: { createdAt: "desc" } });
    if (before && before.priceGmd > c.priceGmd && c.priceGmd === c.property.priceGmd) {
      out.push({ slug: c.property.slug, title: c.property.title, area: c.property.area, priceGmd: c.priceGmd, rentPeriod: c.property.rentPeriod, fromGmd: before.priceGmd, date: c.createdAt });
    }
    if (out.length >= take) break;
  }
  return out;
}

// ---------- rent estimates for the investment calculator ----------

export type RentEstimate = { gmd: number; n: number; scope: string; what: string };

/** Typical monthly rent and nightly short-let rate for a property like this one, from live listings. */
export async function estimateRent(p: { type: string; region: string; area: string; bedrooms: number | null }) {
  const types = p.type === "COMPOUND" ? ["COMPOUND", "HOUSE"] : p.type === "APARTMENT" ? ["APARTMENT"] : p.type === "COMMERCIAL" ? ["COMMERCIAL"] : ["HOUSE", "COMPOUND"];
  const rentals = await db.property.findMany({
    where: { status: "LIVE", purpose: "RENT", type: { in: [...types, "SHORT_LET"] } },
    select: { type: true, region: true, area: true, priceGmd: true, rentPeriod: true, bedrooms: true },
  });
  type R = (typeof rentals)[number];
  const scopes: { name: string; f: (r: R) => boolean }[] = [
    { name: p.area, f: (r) => r.area === p.area },
    ...(p.region !== p.area ? [{ name: regionLabel(p.region), f: (r: R) => r.region === p.region }] : []),
    { name: "The Gambia", f: () => true },
  ];
  const pick = (pool: R[], noun: string, minimum: number): RentEstimate | null => {
    for (const s of scopes) {
      const inScope = pool.filter(s.f);
      const sameBeds = p.bedrooms ? inScope.filter((r) => r.bedrooms === p.bedrooms) : [];
      const [rows, beds] = sameBeds.length >= minimum ? [sameBeds, p.bedrooms] : [inScope, null];
      if (rows.length < minimum) continue;
      const sum = summarise(rows.map((r) => r.priceGmd));
      if (sum.n < minimum || !sum.median) continue;
      return { gmd: sum.median, n: sum.n, scope: s.name, what: `${beds ? `${beds}-bedroom ` : ""}${noun}` };
    }
    return null;
  };
  const noun = TYPE_PLURAL[types[0]] ?? "homes";
  return {
    // Fewer comparables are accepted than for price checks: this only pre-fills a box the user can change.
    monthly: pick(rentals.filter((r) => r.rentPeriod === "MONTH" && r.type !== "SHORT_LET"), noun, 2) ?? pick(rentals.filter((r) => r.rentPeriod === "MONTH" && r.type !== "SHORT_LET"), noun, 1),
    nightly: pick(rentals.filter((r) => r.rentPeriod === "NIGHT"), "short lets", 1),
  };
}
