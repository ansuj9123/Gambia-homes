// Imports The Gambia's schools, clinics, markets, beaches and similar places from
// OpenStreetMap into the Place table, replacing what was there. Run monthly or so:
//
//   npm run places:import                 download from a public Overpass server
//   npm run places:import -- --file x.json   import a saved Overpass JSON response instead
//
// Map data © OpenStreetMap contributors, available under the Open Database Licence.
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { GAMBIA_BBOX, KEPT_TAGS, fetchOverpass, placesQuery, type OsmElement } from "../src/lib/nearby";

async function load(): Promise<{ elements: OsmElement[]; from: string }> {
  const i = process.argv.indexOf("--file");
  if (i > -1) {
    const path = process.argv[i + 1];
    if (!path) throw new Error("Give a file after --file.");
    const json = JSON.parse(readFileSync(path, "utf8")) as { elements?: OsmElement[] };
    return { elements: json.elements ?? [], from: path };
  }
  console.log("Downloading places for The Gambia from OpenStreetMap (this can take a minute)…");
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetchOverpass(placesQuery(`(${GAMBIA_BBOX})`, `(${GAMBIA_BBOX})`, 180), 200_000);
      return { elements: r.elements, from: `${new URL(r.server).host}${r.dataTime ? `, map data as of ${r.dataTime}` : ""}` };
    } catch (e) {
      console.warn(`Attempt ${attempt} failed: ${(e as Error).message}`);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 10_000 * attempt));
    }
  }
  throw new Error("No OpenStreetMap server answered. Try again later, or set OVERPASS_URL in .env to another Overpass server.");
}

async function main() {
  const { elements, from } = await load();
  const rows = elements.flatMap((el) => {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat === undefined || lng === undefined || !el.type || el.id === undefined) return [];
    const tags = Object.fromEntries(KEPT_TAGS.filter((k) => el.tags?.[k]).map((k) => [k, el.tags![k]]));
    return [{ id: `${el.type[0]}${el.id}`, lat, lng, tags: JSON.stringify(tags) }];
  });
  // Guard against wiping good data with an empty or truncated download.
  const existing = await db.place.count();
  if (rows.length === 0 || (existing > 0 && rows.length < existing * 0.5 && !process.argv.includes("--force"))) {
    throw new Error(`Got ${rows.length} places but the database has ${existing}. Nothing changed. Add --force to import anyway.`);
  }
  const importedAt = new Date();
  await db.$transaction([
    db.place.deleteMany(),
    db.place.createMany({ data: rows.map((r) => ({ ...r, importedAt })) }),
    db.nearbyCache.deleteMany(), // live-lookup cache is no longer used
  ]);
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const t = JSON.parse(r.tags) as Record<string, string>;
    const k = t.amenity ?? t.shop ?? t.natural ?? "other";
    counts[k] = (counts[k] ?? 0) + 1;
  }
  console.log(`Imported ${rows.length} places (from ${from}).`);
  console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${k.replace(/_/g, " ")}: ${n}`).join("\n"));
}

main()
  .catch((e) => {
    console.error((e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
