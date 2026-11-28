"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { userWhoCanManage } from "@/lib/permissions";
import { areaSqm, gpsToPolygon, parseGpsLines } from "@/lib/geo";
import type { FormState } from "./actions";

const MAX_DISTANCE_KM = 3; // boundary centre vs listing location
const MAX_AREA_SQM = 5_000_000; // 5 km²

function distanceKm(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Saves (or removes, when empty) a listing's plot boundary. Agents' boundaries are marked as drawn by the lister. */
export async function saveBoundary(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? "");
  const user = await userWhoCanManage(id);
  if (!user) return { ok: false, message: "You can't edit this listing." };
  const property = await db.property.findUnique({ where: { id } });
  if (!property) return { ok: false, message: "Listing not found." };
  const isAdmin = user.role === "ADMIN";
  if (property.boundarySource === "SURVEY" && !isAdmin) {
    return { ok: false, message: "This boundary was surveyed by Gambia Homes and can only be changed by our team." };
  }

  const text = String(fd.get("gps") ?? "").trim();
  if (!text) {
    await db.property.update({ where: { id }, data: { boundary: null, boundarySource: null, boundaryUpdatedAt: null } });
    refresh(property.slug);
    return { ok: true, message: "Boundary removed." };
  }

  const parsed = parseGpsLines(text);
  if ("error" in parsed) return { ok: false, message: parsed.error };
  if (parsed.points.length < 3) return { ok: false, message: "A boundary needs at least 3 corners." };
  const polygon = gpsToPolygon(parsed.points);
  const centre: [number, number] = [polygon.reduce((s, p) => s + p[0], 0) / polygon.length, polygon.reduce((s, p) => s + p[1], 0) / polygon.length];
  if (distanceKm(centre, [property.lat, property.lng]) > MAX_DISTANCE_KM) {
    return { ok: false, message: `The boundary is more than ${MAX_DISTANCE_KM} km from the listing's location. Check the points, or ask us to correct the location.` };
  }
  if (areaSqm(polygon) > MAX_AREA_SQM) return { ok: false, message: "That boundary is larger than 5 km². Check the points." };

  await db.property.update({
    where: { id },
    data: { boundary: JSON.stringify(parsed.points), boundarySource: isAdmin ? "TEAM" : "LISTER", boundaryUpdatedAt: new Date() },
  });
  refresh(property.slug);
  return { ok: true, message: `Boundary saved: ${parsed.points.length} corners, about ${areaSqm(polygon).toLocaleString("en-GB")} sqm.` };
}

function refresh(slug: string) {
  revalidatePath(`/property/${slug}`);
  revalidatePath("/agent", "layout");
  revalidatePath("/admin", "layout");
}
