"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { ELECTRICITY, REGIONS, ROAD_ACCESS, TENURES, WATER } from "@/lib/constants";
import { normalizePhone } from "@/lib/phone";
import { recordPriceEvent } from "@/lib/prices";
import { DEFAULT_RESERVATION_DAYS, MAX_PLOTS_PER_ESTATE, createPlots, parsePlotLayout, quickPlots, uniqueEstateSlug } from "@/lib/estates";
import type { FormState } from "./actions";

const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const intOf = (v: string) => {
  const n = Number(v.replace(/[^0-9]/g, ""));
  return v && Number.isFinite(n) ? Math.round(n) : null;
};
const oneOf = (list: readonly { value: string }[], v: string) => (list.some((x) => x.value === v) ? v : null);

/** The estate, if the signed-in user may manage it: the developer (agent) who owns it, or an admin. */
async function manageable(estateId: string) {
  const session = await auth();
  if (!session?.user) return null;
  const estate = await db.estate.findUnique({ where: { id: estateId } });
  if (!estate) return null;
  if (session.user.role === "ADMIN") return estate;
  const agent = await currentAgent();
  return agent && agent.id === estate.agentId ? estate : null;
}

function refresh(estate: { id: string; slug: string }) {
  revalidatePath(`/agent/estates/${estate.id}`);
  revalidatePath(`/estates/${estate.slug}`);
  revalidatePath("/estates");
  revalidatePath("/agent");
}

function readDetails(fd: FormData) {
  const name = val(fd, "name").slice(0, 100);
  const region = val(fd, "region");
  const area = val(fd, "area");
  const description = val(fd, "description").slice(0, 4000);
  const lat = Number(val(fd, "lat"));
  const lng = Number(val(fd, "lng"));
  if (name.length < 3) return { error: "Give the estate a name." };
  if (!REGIONS[region] || !REGIONS[region].includes(area)) return { error: "Choose the region and area." };
  if (description.length < 30) return { error: "Describe the estate in a few sentences (30+ characters): location, services, title documents." };
  // The Gambia, roughly, with a margin.
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 13 || lat > 13.9 || lng < -17 || lng > -13.7) {
    return { error: "Enter the estate's GPS location in The Gambia (e.g. 13.3011, -16.7905), or use your phone's location on site." };
  }
  return {
    data: {
      name,
      region,
      area,
      description,
      lat,
      lng,
      tenure: oneOf(TENURES, val(fd, "tenure")),
      roadAccess: oneOf(ROAD_ACCESS, val(fd, "roadAccess")),
      electricity: oneOf(ELECTRICITY, val(fd, "electricity")),
      water: oneOf(WATER, val(fd, "water")),
      facilities: val(fd, "facilities").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20).join(", ").slice(0, 500) || null,
      paymentPlan: val(fd, "paymentPlan").slice(0, 300) || null,
    },
  };
}

export async function createEstate(_prev: FormState, fd: FormData): Promise<FormState> {
  const agent = await currentAgent();
  if (!agent) return { ok: false, message: "Only agents and developers can add an estate. List a property first, or sign in with your agent phone number." };
  const d = readDetails(fd);
  if ("error" in d) return { ok: false, message: d.error! };
  const estate = await db.estate.create({ data: { ...d.data, slug: await uniqueEstateSlug(d.data.name, d.data.area), agentId: agent.id } });
  revalidatePath("/agent");
  redirect(`/agent/estates/${estate.id}?created=1`);
}

export async function updateEstate(_prev: FormState, fd: FormData): Promise<FormState> {
  const estate = await manageable(val(fd, "estateId"));
  if (!estate) return { ok: false, message: "Estate not found." };
  const d = readDetails(fd);
  if ("error" in d) return { ok: false, message: d.error! };
  // Saving a rejected estate sends it back to our team.
  await db.estate.update({ where: { id: estate.id }, data: { ...d.data, ...(estate.status === "REJECTED" ? { status: "PENDING" } : {}) } });
  // Keep the shared details on the plots in step (each plot keeps its own price, size and boundary).
  await db.property.updateMany({
    where: { estateId: estate.id },
    data: { region: d.data.region, area: d.data.area, tenure: d.data.tenure, roadAccess: d.data.roadAccess, electricity: d.data.electricity, water: d.data.water },
  });
  refresh(estate);
  return { ok: true, message: "Estate details saved." };
}

async function plotRoom(estateId: string, adding: number) {
  const count = await db.property.count({ where: { estateId } });
  return count + adding <= MAX_PLOTS_PER_ESTATE ? null : `An estate can have up to ${MAX_PLOTS_PER_ESTATE} plots (this one has ${count}).`;
}

export async function addPlotsQuick(_prev: FormState, fd: FormData): Promise<FormState> {
  const estate = await manageable(val(fd, "estateId"));
  if (!estate) return { ok: false, message: "Estate not found." };
  const count = intOf(val(fd, "count")) ?? 0;
  const start = intOf(val(fd, "start")) ?? 1;
  const priceGmd = intOf(val(fd, "priceGmd")) ?? 0;
  const plotSqm = intOf(val(fd, "plotSqm"));
  const prefix = val(fd, "prefix").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 5);
  if (count < 1 || count > 500) return { ok: false, message: "Add between 1 and 500 plots at a time." };
  if (priceGmd < 1000) return { ok: false, message: "Enter the price per plot in dalasi." };
  const full = await plotRoom(estate.id, count);
  if (full) return { ok: false, message: full };
  const r = await createPlots(estate, quickPlots({ count, start, prefix, plotSqm, priceGmd }));
  refresh(estate);
  return { ok: true, message: `${r.created} plot${r.created === 1 ? "" : "s"} added${r.skipped.length ? `; ${r.skipped.length} skipped because the number already exists (${r.skipped.slice(0, 5).join(", ")}${r.skipped.length > 5 ? "…" : ""})` : ""}.${estate.status === "LIVE" ? "" : " They go on sale when we approve the estate."}` };
}

export async function importPlotLayout(_prev: FormState, fd: FormData): Promise<FormState> {
  const estate = await manageable(val(fd, "estateId"));
  if (!estate) return { ok: false, message: "Estate not found." };
  const file = fd.get("file");
  const text = file instanceof File && file.size > 0 ? (file.size > 5_000_000 ? null : await file.text()) : val(fd, "geojson");
  if (text === null) return { ok: false, message: "That file is larger than 5 MB." };
  if (!text) return { ok: false, message: "Choose a GeoJSON file or paste its contents." };
  const parsed = parsePlotLayout(text, estate, { priceGmd: intOf(val(fd, "priceGmd")) });
  if ("error" in parsed) return { ok: false, message: parsed.error };
  if (!parsed.plots.length) return { ok: false, message: `No plots could be imported. ${parsed.errors.slice(0, 5).join(" ")}` };
  const full = await plotRoom(estate.id, parsed.plots.length);
  if (full) return { ok: false, message: full };
  const r = await createPlots(estate, parsed.plots);
  refresh(estate);
  const problems = [...parsed.errors, ...(r.skipped.length ? [`${r.skipped.length} already in the estate: ${r.skipped.slice(0, 5).join(", ")}${r.skipped.length > 5 ? "…" : ""}.`] : [])];
  return { ok: true, message: `${r.created} plot${r.created === 1 ? "" : "s"} imported with boundaries.${problems.length ? ` Not imported: ${problems.slice(0, 6).join(" ")}${problems.length > 6 ? ` (and ${problems.length - 6} more)` : ""}` : ""}` };
}

/**
 * Sales tracking on one plot: reserve for a buyer, release, mark sold (with the agreed price),
 * undo a sale, change the price, withdraw or put back. Each step is logged for the developer.
 */
export async function plotAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const plot = await db.property.findUnique({ where: { id: val(fd, "plotId") }, include: { estate: true } });
  if (!plot?.estate) return { ok: false, message: "Plot not found." };
  const estate = await manageable(plot.estate.id);
  if (!estate) return { ok: false, message: "Plot not found." };
  const action = val(fd, "action");
  const backOnSale = estate.status === "LIVE" ? "LIVE" : "PENDING";
  const log = (kind: string, extra: { buyerName?: string | null; buyerPhone?: string | null; priceGmd?: number | null; note?: string | null } = {}) =>
    db.estateActivity.create({ data: { estateId: estate.id, propertyId: plot.id, plotNumber: plot.plotNumber, kind, ...extra } });
  const buyerName = val(fd, "buyerName").slice(0, 100) || null;
  const rawPhone = val(fd, "buyerPhone");
  const buyerPhone = rawPhone ? normalizePhone(rawPhone) : null;
  if (rawPhone && !buyerPhone) return { ok: false, message: "That phone number doesn't look right." };
  const note = val(fd, "note").slice(0, 300) || null;
  let message = "";

  switch (action) {
    case "reserve": {
      if (!["LIVE", "PENDING"].includes(plot.status)) return { ok: false, message: "Only plots on sale can be reserved." };
      if (!buyerName) return { ok: false, message: "Enter who the plot is reserved for." };
      const days = Math.min(Math.max(intOf(val(fd, "days")) ?? DEFAULT_RESERVATION_DAYS, 1), 90);
      const until = new Date(Date.now() + days * 86_400_000);
      await db.property.update({ where: { id: plot.id }, data: { status: "RESERVED", reservedUntil: until } });
      await log("RESERVED", { buyerName, buyerPhone, note: note ?? `For ${days} days` });
      message = `Plot ${plot.plotNumber} reserved for ${buyerName} until ${until.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.`;
      break;
    }
    case "release": {
      if (plot.status !== "RESERVED") return { ok: false, message: "This plot isn't reserved." };
      await db.property.update({ where: { id: plot.id }, data: { status: backOnSale, reservedUntil: null } });
      await log("RELEASED", { note });
      message = `Plot ${plot.plotNumber} is back on sale.`;
      break;
    }
    case "sold": {
      if (!["LIVE", "PENDING", "RESERVED"].includes(plot.status)) return { ok: false, message: "This plot can't be marked sold." };
      const price = intOf(val(fd, "priceGmd")) ?? plot.priceGmd;
      // Reserved buyer becomes the default buyer.
      const reservedFor = plot.status === "RESERVED" ? await db.estateActivity.findFirst({ where: { propertyId: plot.id, kind: "RESERVED" }, orderBy: { createdAt: "desc" } }) : null;
      await db.property.update({ where: { id: plot.id }, data: { status: "SOLD", reservedUntil: null } });
      await recordPriceEvent(plot.id, "SOLD", price, null);
      await log("SOLD", { buyerName: buyerName ?? reservedFor?.buyerName ?? null, buyerPhone: buyerPhone ?? reservedFor?.buyerPhone ?? null, priceGmd: price, note });
      message = `Plot ${plot.plotNumber} marked sold for D${price.toLocaleString("en-GB")}.`;
      break;
    }
    case "unsold": {
      if (plot.status !== "SOLD") return { ok: false, message: "This plot isn't sold." };
      await db.property.update({ where: { id: plot.id }, data: { status: backOnSale } });
      await recordPriceEvent(plot.id, "RELISTED", plot.priceGmd, null);
      await log("UNSOLD", { note: note ?? "Sale cancelled" });
      message = `Plot ${plot.plotNumber} is back on sale.`;
      break;
    }
    case "price": {
      const price = intOf(val(fd, "priceGmd"));
      if (!price || price < 1000) return { ok: false, message: "Enter the new price in dalasi." };
      if (price === plot.priceGmd) return { ok: true, message: "Price unchanged." };
      await db.property.update({ where: { id: plot.id }, data: { priceGmd: price } });
      await recordPriceEvent(plot.id, "PRICE_CHANGE", price, null);
      await log("PRICE", { priceGmd: price, note: `Was D${plot.priceGmd.toLocaleString("en-GB")}` });
      message = `Plot ${plot.plotNumber} now D${price.toLocaleString("en-GB")}.`;
      break;
    }
    case "withdraw": {
      if (!["LIVE", "PENDING", "RESERVED"].includes(plot.status)) return { ok: false, message: "This plot can't be withdrawn." };
      await db.property.update({ where: { id: plot.id }, data: { status: "WITHDRAWN", reservedUntil: null } });
      await recordPriceEvent(plot.id, "WITHDRAWN", plot.priceGmd, null);
      await log("WITHDRAWN", { note });
      message = `Plot ${plot.plotNumber} withdrawn from sale.`;
      break;
    }
    case "relist": {
      if (plot.status !== "WITHDRAWN") return { ok: false, message: "This plot isn't withdrawn." };
      await db.property.update({ where: { id: plot.id }, data: { status: backOnSale } });
      await recordPriceEvent(plot.id, "RELISTED", plot.priceGmd, null);
      await log("RELISTED", { note });
      message = `Plot ${plot.plotNumber} is back on sale.`;
      break;
    }
    default:
      return { ok: false, message: "Unknown action." };
  }
  refresh(estate);
  revalidatePath(`/property/${plot.slug}`);
  return { ok: true, message };
}

// ---------- Our team ----------

export async function decideEstate(fd: FormData) {
  if ((await auth())?.user?.role !== "ADMIN") return;
  const estate = await db.estate.findUnique({ where: { id: val(fd, "estateId") } });
  if (!estate) return;
  const decision = val(fd, "decision");
  const now = new Date();
  if (decision === "approve") {
    const trustLevel = Math.min(Math.max(intOf(val(fd, "trustLevel")) ?? estate.trustLevel, 0), 4);
    await db.estate.update({ where: { id: estate.id }, data: { status: "LIVE", trustLevel, publishedAt: estate.publishedAt ?? now } });
    // All plots waiting for review go on sale with the estate's trust level.
    await db.property.updateMany({ where: { estateId: estate.id, status: "PENDING" }, data: { status: "LIVE", publishedAt: now } });
    await db.property.updateMany({ where: { estateId: estate.id }, data: { trustLevel } });
    await db.property.updateMany({ where: { estateId: estate.id, publishedAt: null, status: { in: ["LIVE", "RESERVED", "SOLD"] } }, data: { publishedAt: now } });
  } else if (decision === "reject") {
    await db.estate.update({ where: { id: estate.id }, data: { status: "REJECTED" } });
    await db.property.updateMany({ where: { estateId: estate.id, status: { in: ["PENDING", "LIVE"] } }, data: { status: "PENDING" } });
  } else if (decision === "close") {
    await db.estate.update({ where: { id: estate.id }, data: { status: "CLOSED" } });
    await db.property.updateMany({ where: { estateId: estate.id, status: { in: ["PENDING", "LIVE", "RESERVED"] } }, data: { status: "WITHDRAWN", reservedUntil: null } });
  }
  refresh(estate);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/search");
}
