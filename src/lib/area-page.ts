import type { Prisma } from "@prisma/client";
import { expireBoosts } from "./agent-plans";
import { RANKED_ORDER } from "./search";
import { collapseEstatePlots } from "./estates";
import { db } from "./db";
import { REGIONS } from "./constants";
import { CATEGORIES, areaPath, pageTitle, placeName, placeSlug, type Category, type Place } from "./seo";

function placeWhere(p: Place): Prisma.PropertyWhereInput {
  if (p.kind === "area") return { area: p.name };
  if (p.kind === "region") return { region: p.name };
  return {};
}

function categoryWhere(c: Category): Prisma.PropertyWhereInput {
  return { purpose: c.purpose, ...(c.type ? { type: c.type } : {}) };
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export async function loadAreaPage(c: Category, p: Place) {
  const where: Prisma.PropertyWhereInput = { status: "LIVE", ...categoryWhere(c), ...placeWhere(p) };
  await expireBoosts();
  const listings = collapseEstatePlots(await db.property.findMany({ where, orderBy: RANKED_ORDER, take: 200 })).slice(0, 60);
  const all = await db.property.findMany({ where, select: { priceGmd: true, plotSqm: true, trustLevel: true, rentPeriod: true } });

  // Rentals mix monthly and nightly prices; only compare like with like.
  const priced = c.purpose === "RENT" ? all.filter((r) => r.rentPeriod === (c.type === "SHORT_LET" ? "NIGHT" : "MONTH")) : all;
  const prices = priced.map((r) => r.priceGmd);
  const perSqm = c.type === "LAND" ? all.filter((r) => r.plotSqm).map((r) => Math.round(r.priceGmd / r.plotSqm!)) : [];

  const stats = {
    count: all.length,
    min: prices.length ? Math.min(...prices) : null,
    max: prices.length ? Math.max(...prices) : null,
    median: median(prices),
    medianPerSqm: median(perSqm),
    verified: all.filter((r) => r.trustLevel >= 3).length,
    rentPeriod: c.purpose === "RENT" ? (c.type === "SHORT_LET" ? "NIGHT" : "MONTH") : null,
  };

  // Other kinds of property in the same place (for internal links).
  const placeRows = await db.property.groupBy({ by: ["purpose", "type"], where: { status: "LIVE", ...placeWhere(p) }, _count: true });
  const otherCategories = CATEGORIES.filter((oc) => oc.slug !== c.slug)
    .map((oc) => ({
      category: oc,
      count: placeRows.filter((r) => r.purpose === oc.purpose && (!oc.type || r.type === oc.type)).reduce((s, r) => s + r._count, 0),
    }))
    .filter((x) => x.count > 0);

  // The same category in related places: areas in the region, or regions/areas nationally.
  const areaRows = await db.property.groupBy({ by: ["area", "region"], where: { status: "LIVE", ...categoryWhere(c) }, _count: true });
  const nearby =
    p.kind === "country"
      ? Object.keys(REGIONS).map((r) => ({ name: r === "Banjul" ? r : `${r} Region`, slug: placeSlug(r), count: areaRows.filter((x) => x.region === r).reduce((s, x) => s + x._count, 0) }))
      : (p.kind === "area" ? REGIONS[p.region] : p.areas).filter((a) => a !== p.name).map((a) => ({ name: a, slug: placeSlug(a), count: areaRows.find((x) => x.area === a)?._count ?? 0 }));

  const title = pageTitle(c, p);
  const breadcrumbs = [
    { name: "Home", path: "/" },
    { name: pageTitle(c, { kind: "country", slug: "the-gambia", name: "The Gambia" }), path: areaPath(c, "the-gambia") },
    ...(p.kind === "area" ? [{ name: placeName({ kind: "region", slug: placeSlug(p.region), name: p.region, areas: [] }), path: areaPath(c, placeSlug(p.region)) }] : []),
    ...(p.kind !== "country" ? [{ name: placeName(p), path: areaPath(c, p) }] : []),
  ];

  return { title, listings, stats, otherCategories, nearby: nearby.filter((n) => n.count > 0), breadcrumbs };
}

/** Every area page that has at least one listing (for the sitemap and "popular searches"). */
export async function listAreaPages() {
  const rows = await db.property.groupBy({ by: ["purpose", "type", "area", "region"], where: { status: "LIVE" }, _count: true });
  const pages = new Map<string, number>();
  const add = (path: string, n: number) => pages.set(path, (pages.get(path) ?? 0) + n);
  for (const r of rows) {
    for (const c of CATEGORIES.filter((c) => c.purpose === r.purpose && (!c.type || c.type === r.type))) {
      add(areaPath(c, "the-gambia"), r._count);
      add(areaPath(c, placeSlug(r.region)), r._count);
      if (r.area !== r.region) add(areaPath(c, placeSlug(r.area)), r._count);
    }
  }
  return [...pages.entries()].map(([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count);
}
