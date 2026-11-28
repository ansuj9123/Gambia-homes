import { db } from "./db";

// Nearby places from OpenStreetMap. The whole country is imported once into the Place
// table (npm run places:import) and read locally. Until the first import, places are
// looked up live from a public Overpass server and cached for 30 days per ~100 m cell.
// OSM data is community-made: coverage in The Gambia varies, so the page says where the
// data comes from and never claims a list is complete.

export type NearbyPlace = { name: string; km: number; kind: string; lat: number; lng: number };
export type NearbyGroup = { key: string; label: string; radiusKm: number; count: number; nearest: NearbyPlace[] };
export type NearbyResult = { groups: NearbyGroup[]; fetchedAt: string; source?: "imported" | "live" };

/** Public Overpass servers, tried in order. OVERPASS_URL (if set) goes first. */
export const OVERPASS_SERVERS = [
  ...(process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : []),
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const USER_AGENT = "GambiaHomes/0.1 (property listings; nearby amenities)";
const CACHE_DAYS = 30;
const RADIUS_M = 3000;
const BEACH_RADIUS_M = 8000;
/** The Gambia plus a margin (south, west, north, east). Includes nearby Senegal, which is useful near the border. */
export const GAMBIA_BBOX = "13.05,-16.85,13.85,-13.75";
/** Tags kept when importing; everything else is dropped. */
export const KEPT_TAGS = ["name", "name:en", "amenity", "shop", "natural", "religion"];

type Tags = Record<string, string>;

const GROUPS: { key: string; label: string; radiusKm: number; match: (t: Tags) => string | null }[] = [
  { key: "schools", label: "Schools", radiusKm: 3, match: (t) => (["school", "kindergarten", "college", "university"].includes(t.amenity) ? { school: "School", kindergarten: "Nursery", college: "College", university: "University" }[t.amenity]! : null) },
  { key: "health", label: "Health centres and clinics", radiusKm: 3, match: (t) => (["hospital", "clinic", "doctors"].includes(t.amenity) ? { hospital: "Hospital", clinic: "Clinic", doctors: "Doctor" }[t.amenity]! : null) },
  { key: "pharmacies", label: "Pharmacies", radiusKm: 3, match: (t) => (t.amenity === "pharmacy" ? "Pharmacy" : null) },
  { key: "markets", label: "Markets and supermarkets", radiusKm: 3, match: (t) => (t.amenity === "marketplace" ? "Market" : t.shop === "supermarket" ? "Supermarket" : null) },
  { key: "worship", label: "Mosques and churches", radiusKm: 3, match: (t) => (t.amenity === "place_of_worship" ? (t.religion === "muslim" || /mosque|masjid|jama/i.test(t.name ?? "") ? "Mosque" : t.religion === "christian" || /church|chapel|cathedral/i.test(t.name ?? "") ? "Church" : "Place of worship") : null) },
  { key: "banks", label: "Banks and cash machines", radiusKm: 3, match: (t) => (t.amenity === "bank" ? "Bank" : t.amenity === "atm" ? "Cash machine" : null) },
  { key: "police", label: "Police", radiusKm: 3, match: (t) => (t.amenity === "police" ? "Police station" : null) },
  { key: "beaches", label: "Beaches", radiusKm: 8, match: (t) => (t.natural === "beach" ? "Beach" : null) },
];

function km(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Overpass query for the place types we show, inside an Overpass filter such as "(around:3000,lat,lng)" or "(s,w,n,e)". */
export function placesQuery(filter: string, beachFilter = filter, timeout = 20) {
  return `[out:json][timeout:${timeout}];
(
  nwr["amenity"~"^(school|kindergarten|college|university|hospital|clinic|doctors|pharmacy|marketplace|place_of_worship|bank|atm|police)$"]${filter};
  nwr["shop"="supermarket"]${filter};
  nwr["natural"="beach"]${beachFilter};
);
out center tags;`;
}

export type OsmElement = { type?: string; id?: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Tags };

/** Runs an Overpass query, trying each server in turn. Throws if none answer. */
export async function fetchOverpass(q: string, timeoutMs = 15_000): Promise<{ elements: OsmElement[]; server: string; dataTime?: string }> {
  const errors: string[] = [];
  for (const server of OVERPASS_SERVERS) {
    try {
      const res = await fetch(server, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": USER_AGENT, accept: "application/json" },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      // A busy server answers 200 with an HTML error page.
      if (!text.trimStart().startsWith("{")) throw new Error("server busy");
      const json = JSON.parse(text) as { elements?: OsmElement[]; osm3s?: { timestamp_osm_base?: string } };
      return { elements: json.elements ?? [], server, dataTime: json.osm3s?.timestamp_osm_base };
    } catch (e) {
      errors.push(`${new URL(server).host}: ${(e as Error).message}`);
    }
  }
  throw new Error(errors.join("; "));
}

export function groupElements(elements: OsmElement[], lat: number, lng: number): NearbyGroup[] {
  const groups = GROUPS.map((g) => ({ key: g.key, label: g.label, radiusKm: g.radiusKm, places: [] as (NearbyPlace & { unnamed?: boolean })[] }));
  for (const el of elements) {
    const tags = el.tags ?? {};
    const pLat = el.lat ?? el.center?.lat;
    const pLng = el.lon ?? el.center?.lon;
    if (pLat === undefined || pLng === undefined) continue;
    for (const [i, g] of GROUPS.entries()) {
      const kind = g.match(tags);
      if (!kind) continue;
      const dist = km([lat, lng], [pLat, pLng]);
      if (dist > g.radiusKm) continue;
      const name = tags["name:en"] ?? tags.name;
      groups[i].places.push({ name: name ?? `Unnamed ${kind.toLowerCase()}`, kind, km: Math.round(dist * 10) / 10, lat: pLat, lng: pLng, ...(name ? {} : { unnamed: true }) });
      break;
    }
  }
  return groups.map((g) => {
    // The same place can be mapped twice (as a point and an outline): keep the closest of each name.
    // Unnamed places only count as the same when they are within about 100 m of each other.
    const seen = new Set<string>();
    const dedupeKey = (p: NearbyPlace & { unnamed?: boolean }) => (p.unnamed ? `${p.kind}@${p.lat.toFixed(3)},${p.lng.toFixed(3)}` : p.name);
    const unique = g.places
      .sort((a, b) => a.km - b.km)
      .filter((p) => (seen.has(dedupeKey(p)) ? false : (seen.add(dedupeKey(p)), true)));
    // Show the nearest named places; unnamed ones only fill the gaps (a name helps a buyer far more).
    const nearest = [...unique.filter((p) => !p.unnamed), ...unique.filter((p) => p.unnamed)]
      .slice(0, 4)
      .sort((a, b) => a.km - b.km)
      .map((p): NearbyPlace => ({ name: p.name, kind: p.kind, km: p.km, lat: p.lat, lng: p.lng }));
    return { key: g.key, label: g.label, radiusKm: g.radiusKm, count: unique.length, nearest };
  });
}

/** Places from the imported table within the largest group radius of a point. */
async function fromImported(lat: number, lng: number): Promise<NearbyResult | null> {
  const newest = await db.place.findFirst({ orderBy: { importedAt: "desc" }, select: { importedAt: true } });
  if (!newest) return null;
  const radiusKm = BEACH_RADIUS_M / 1000;
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  const rows = await db.place.findMany({
    where: { lat: { gte: lat - dLat, lte: lat + dLat }, lng: { gte: lng - dLng, lte: lng + dLng } },
    select: { lat: true, lng: true, tags: true },
  });
  const elements: OsmElement[] = rows.map((r) => ({ lat: r.lat, lon: r.lng, tags: JSON.parse(r.tags) as Tags }));
  return { groups: groupElements(elements, lat, lng), fetchedAt: newest.importedAt.toISOString(), source: "imported" };
}

/** Nearby places for a point: from the imported table, else from the cache or a live lookup. Null if unavailable right now. */
export async function getNearby(lat: number, lng: number): Promise<NearbyResult | null> {
  const imported = await fromImported(lat, lng);
  if (imported) return imported;

  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = await db.nearbyCache.findUnique({ where: { key } });
  if (cached && Date.now() - cached.fetchedAt.getTime() < CACHE_DAYS * 86_400_000) {
    return JSON.parse(cached.data) as NearbyResult;
  }
  try {
    const { elements } = await fetchOverpass(placesQuery(`(around:${RADIUS_M},${lat},${lng})`, `(around:${BEACH_RADIUS_M},${lat},${lng})`), 8_000);
    const result: NearbyResult = { groups: groupElements(elements, lat, lng), fetchedAt: new Date().toISOString(), source: "live" };
    await db.nearbyCache.upsert({ where: { key }, update: { data: JSON.stringify(result), fetchedAt: new Date() }, create: { key, data: JSON.stringify(result) } });
    return result;
  } catch (e) {
    console.warn("[nearby] lookup failed:", (e as Error).message);
    // An old cached copy is better than nothing.
    return cached ? (JSON.parse(cached.data) as NearbyResult) : null;
  }
}
