import type { Estate, Prisma } from "@prisma/client";
import { db } from "./db";
import { slugify } from "./format";
import { areaSqm, type GpsPoint, type LatLng } from "./geo";
import { recordPriceEvent } from "./prices";

// Estates (G11): a developer sells a whole estate plot by plot. Each plot is an ordinary LAND
// listing (Property with estateId), so enquiries, viewings, verification reports, saving,
// comparing and assisted purchase all work per plot. The estate page shows every plot on a
// satellite map coloured by status, and the developer tracks reservations and sales.
//
// Plot status uses Property.status: LIVE = available, RESERVED (until reservedUntil), SOLD,
// PENDING (waiting for our team), WITHDRAWN.

export const PLOT_STATUS: Record<string, { label: string; color: string; badge: string }> = {
  LIVE: { label: "Available", color: "#16a34a", badge: "bg-emerald-100 text-emerald-800" },
  RESERVED: { label: "Reserved", color: "#f59e0b", badge: "bg-amber-100 text-amber-900" },
  SOLD: { label: "Sold", color: "#dc2626", badge: "bg-red-100 text-red-800" },
  PENDING: { label: "Not yet approved", color: "#64748b", badge: "bg-slate-200 text-slate-700" },
  WITHDRAWN: { label: "Withdrawn", color: "#94a3b8", badge: "bg-slate-100 text-slate-500" },
  REJECTED: { label: "Rejected", color: "#94a3b8", badge: "bg-slate-100 text-slate-500" },
};

export const ESTATE_STATUS: Record<string, string> = { PENDING: "Waiting for review", LIVE: "Live", REJECTED: "Rejected", CLOSED: "Closed" };

export const MAX_PLOTS_PER_ESTATE = 1000;
export const MAX_PLOT_DISTANCE_KM = 5; // a plot's centre vs the estate location
export const DEFAULT_RESERVATION_DAYS = 14;

export const splitFacilities = (v: string | null | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/** Natural order for plot numbers: 2 before 10, A2 before A10. */
export const comparePlotNumbers = (a: string | null, b: string | null) => (a ?? "").localeCompare(b ?? "", "en", { numeric: true, sensitivity: "base" });

export async function uniqueEstateSlug(name: string, area: string) {
  const base = slugify(`${name} ${area}`).slice(0, 60) || "estate";
  for (let i = 0; i < 20; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await db.estate.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export type EstateSummary = {
  total: number;
  available: number;
  reserved: number;
  sold: number;
  pending: number;
  fromGmd: number | null;
  soldValueGmd: number; // agreed sale prices where recorded, else the asking price
  availableValueGmd: number; // asking prices of every plot not yet sold (available, reserved or awaiting approval)
};

/** Plot counts and money for one estate, or for many at once. */
export async function estateSummaries(estateIds: string[]): Promise<Map<string, EstateSummary>> {
  const out = new Map<string, EstateSummary>();
  if (!estateIds.length) return out;
  const [plots, sales] = await Promise.all([
    db.property.findMany({ where: { estateId: { in: estateIds }, status: { notIn: ["WITHDRAWN", "REJECTED"] } }, select: { id: true, estateId: true, status: true, priceGmd: true } }),
    db.estateActivity.findMany({ where: { estateId: { in: estateIds }, kind: "SOLD" }, orderBy: { createdAt: "asc" }, select: { propertyId: true, priceGmd: true } }),
  ]);
  const agreed = new Map(sales.filter((s) => s.propertyId && s.priceGmd).map((s) => [s.propertyId!, s.priceGmd!]));
  for (const id of estateIds) out.set(id, { total: 0, available: 0, reserved: 0, sold: 0, pending: 0, fromGmd: null, soldValueGmd: 0, availableValueGmd: 0 });
  for (const p of plots) {
    const s = out.get(p.estateId!)!;
    s.total++;
    if (p.status === "LIVE") {
      s.available++;
      s.availableValueGmd += p.priceGmd;
      s.fromGmd = s.fromGmd === null ? p.priceGmd : Math.min(s.fromGmd, p.priceGmd);
    } else if (p.status === "RESERVED") {
      s.reserved++;
      s.availableValueGmd += p.priceGmd;
    }
    else if (p.status === "SOLD") {
      s.sold++;
      s.soldValueGmd += agreed.get(p.id) ?? p.priceGmd;
    } else if (p.status === "PENDING") {
      s.pending++;
      s.availableValueGmd += p.priceGmd;
    }
  }
  return out;
}

export async function estateSummary(estateId: string) {
  return (await estateSummaries([estateId])).get(estateId)!;
}

/** Puts plots whose reservation has run out back on sale. Called by expireBoosts(). */
export async function releaseExpiredReservations(now = new Date()) {
  const due = await db.property.findMany({ where: { status: "RESERVED", reservedUntil: { lt: now } }, select: { id: true, estateId: true, plotNumber: true, estate: { select: { status: true } } } });
  for (const p of due) {
    await db.property.update({ where: { id: p.id }, data: { status: p.estate?.status === "LIVE" ? "LIVE" : "PENDING", reservedUntil: null } });
    if (p.estateId) await db.estateActivity.create({ data: { estateId: p.estateId, propertyId: p.id, plotNumber: p.plotNumber, kind: "RELEASED", note: "Reservation ran out" } });
  }
  return due.length;
}

// ---------- Creating plots ----------

export type PlotSpec = { plotNumber: string; priceGmd: number; plotSqm: number | null; boundary: GpsPoint[] | null };

const kmBetween = (a: LatLng, b: LatLng) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const centroid = (pts: GpsPoint[]): LatLng => [pts.reduce((s, p) => s + p.lat, 0) / pts.length, pts.reduce((s, p) => s + p.lng, 0) / pts.length];

/** Creates plot listings for an estate. Plot numbers already in the estate are skipped. */
export async function createPlots(estate: Estate, specs: PlotSpec[]) {
  const existing = new Set(
    (await db.property.findMany({ where: { estateId: estate.id }, select: { plotNumber: true } })).map((p) => (p.plotNumber ?? "").toUpperCase()),
  );
  const live = estate.status === "LIVE";
  const now = new Date();
  let created = 0;
  const skipped: string[] = [];
  const stamp = Date.now().toString(36);
  for (const spec of specs) {
    const key = spec.plotNumber.toUpperCase();
    if (existing.has(key)) {
      skipped.push(spec.plotNumber);
      continue;
    }
    existing.add(key);
    const [lat, lng] = spec.boundary ? centroid(spec.boundary) : [estate.lat, estate.lng];
    const title = `Plot ${spec.plotNumber}, ${estate.name}`;
    const data: Prisma.PropertyUncheckedCreateInput = {
      slug: `${slugify(`${estate.name} plot ${spec.plotNumber}`).slice(0, 70)}-${stamp}${created.toString(36)}`,
      title,
      description: `${estate.description}${estate.paymentPlan ? `\n\nPayment plan: ${estate.paymentPlan}` : ""}`,
      purpose: "SALE",
      type: "LAND",
      region: estate.region,
      area: estate.area,
      priceGmd: spec.priceGmd,
      plotSqm: spec.plotSqm ?? (spec.boundary ? areaSqm(spec.boundary.map((p) => [p.lat, p.lng])) : null),
      tenure: estate.tenure,
      lat,
      lng,
      trustLevel: estate.trustLevel,
      status: live ? "LIVE" : "PENDING",
      publishedAt: live ? now : null,
      roadAccess: estate.roadAccess,
      electricity: estate.electricity,
      water: estate.water,
      sample: estate.sample,
      agentId: estate.agentId,
      estateId: estate.id,
      plotNumber: spec.plotNumber,
      ...(spec.boundary ? { boundary: JSON.stringify(spec.boundary), boundarySource: "LISTER", boundaryUpdatedAt: now } : {}),
    };
    const p = await db.property.create({ data });
    await recordPriceEvent(p.id, "LISTED", p.priceGmd, null);
    created++;
  }
  if (created) await db.estateActivity.create({ data: { estateId: estate.id, kind: "ADDED", note: `${created} plot${created === 1 ? "" : "s"} added` } });
  return { created, skipped };
}

/** "Quick add": numbered plots of one size and price, without boundaries (draw them later). */
export function quickPlots(o: { count: number; start: number; prefix: string; plotSqm: number | null; priceGmd: number }): PlotSpec[] {
  return Array.from({ length: o.count }, (_, i) => ({ plotNumber: `${o.prefix}${o.start + i}`, priceGmd: o.priceGmd, plotSqm: o.plotSqm, boundary: null }));
}

const pick = (props: Record<string, unknown>, keys: string[]) => {
  const lower = Object.fromEntries(Object.entries(props).map(([k, v]) => [k.toLowerCase().replace(/[\s_-]/g, ""), v]));
  for (const k of keys) if (lower[k] !== undefined && lower[k] !== null && String(lower[k]).trim() !== "") return lower[k];
  return undefined;
};
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Reads a plot layout exported from QGIS, AutoCAD (via GeoJSON) or geojson.io: a FeatureCollection of
 * Polygons in longitude/latitude (WGS84), with the plot number in a property such as "plot",
 * "plot_no", "number" or "name", and optionally "price" (dalasi) and "sqm"/"area".
 */
export function parsePlotLayout(text: string, estate: { lat: number; lng: number }, defaults: { priceGmd: number | null }): { plots: PlotSpec[]; errors: string[] } | { error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: "That isn't valid GeoJSON. Export the layout as GeoJSON (EPSG:4326 / WGS84) and paste the whole file." };
  }
  const fc = json as { type?: string; features?: unknown[] };
  const features = fc.type === "FeatureCollection" && Array.isArray(fc.features) ? fc.features : fc.type === "Feature" ? [json] : null;
  if (!features?.length) return { error: "No plots found. The file should be a GeoJSON FeatureCollection of polygons." };
  if (features.length > MAX_PLOTS_PER_ESTATE) return { error: `Too many plots (${features.length}). The limit is ${MAX_PLOTS_PER_ESTATE} per estate.` };

  const plots: PlotSpec[] = [];
  const errors: string[] = [];
  features.forEach((f, i) => {
    const feature = f as { geometry?: { type?: string; coordinates?: unknown }; properties?: Record<string, unknown> | null };
    const props = feature.properties ?? {};
    const plotNumber = String(pick(props, ["plot", "plotno", "plotnumber", "plotnum", "number", "no", "name", "label", "id"]) ?? i + 1).trim().slice(0, 20);
    const g = feature.geometry;
    const ring = (g?.type === "Polygon" ? (g.coordinates as number[][][])?.[0] : g?.type === "MultiPolygon" ? (g.coordinates as number[][][][])?.[0]?.[0] : null) ?? null;
    if (!ring || ring.length < 4) return void errors.push(`Plot ${plotNumber}: not a polygon, skipped.`);
    const pts = ring.slice(0, -1).map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }));
    if (pts.some((p) => !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180)) {
      return void errors.push(`Plot ${plotNumber}: coordinates aren't longitude/latitude. Re-export in WGS84 (EPSG:4326).`);
    }
    if (pts.length > 60) return void errors.push(`Plot ${plotNumber}: more than 60 corners, skipped.`);
    if (kmBetween(centroid(pts), [estate.lat, estate.lng]) > MAX_PLOT_DISTANCE_KM) return void errors.push(`Plot ${plotNumber}: more than ${MAX_PLOT_DISTANCE_KM} km from the estate's location, skipped.`);
    const sqm = num(pick(props, ["sqm", "areasqm", "area", "size", "sizesqm", "m2"]));
    const price = num(pick(props, ["price", "pricegmd", "pricedalasi", "gmd", "amount"])) ?? defaults.priceGmd;
    if (!price) return void errors.push(`Plot ${plotNumber}: no price. Add a "price" property or fill in the default price.`);
    const drawn = areaSqm(pts.map((p) => [p.lat, p.lng]));
    if (drawn > 50_000) return void errors.push(`Plot ${plotNumber}: larger than 5 hectares, skipped. Check the file's units.`);
    plots.push({ plotNumber, priceGmd: Math.round(price), plotSqm: sqm ? Math.round(sqm) : drawn, boundary: pts });
  });
  return { plots, errors };
}

/**
 * Search results and listing grids show one card per estate (its first plot in the current order)
 * instead of every plot. Returns the rows to show, in order.
 */
export function collapseEstatePlots<T extends { estateId: string | null }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (!r.estateId) return true;
    if (seen.has(r.estateId)) return false;
    seen.add(r.estateId);
    return true;
  });
}

export type EstateCard = { slug: string; name: string; available: number; total: number; fromGmd: number | null };

/** Name, link and counts for the estates behind a set of listing rows (for the estate cards). */
export async function estateCards(rows: { estateId: string | null }[]): Promise<Record<string, EstateCard>> {
  const ids = [...new Set(rows.map((r) => r.estateId).filter((x): x is string => !!x))];
  if (!ids.length) return {};
  const [estates, sums] = await Promise.all([db.estate.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, name: true } }), estateSummaries(ids)]);
  return Object.fromEntries(estates.map((e) => { const s = sums.get(e.id)!; return [e.id, { slug: e.slug, name: e.name, available: s.available, total: s.total, fromGmd: s.fromGmd }]; }));
}
