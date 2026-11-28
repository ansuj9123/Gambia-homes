import { db } from "./db";

// Nearby places from OpenStreetMap via the public Overpass API, cached for 30 days
// per ~100 m grid cell. OSM data is community-made: coverage in The Gambia varies,
// so the page says where the data comes from and never claims a list is complete.

export type NearbyPlace = { name: string; km: number; kind: string; lat: number; lng: number };
export type NearbyGroup = { key: string; label: string; radiusKm: number; count: number; nearest: NearbyPlace[] };
export type NearbyResult = { groups: NearbyGroup[]; fetchedAt: string };

const OVERPASS_URL = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const CACHE_DAYS = 30;
const RADIUS_M = 3000;
const BEACH_RADIUS_M = 8000;

type Tags = Record<string, string>;

const GROUPS: { key: string; label: string; radiusKm: number; match: (t: Tags) => string | null }[] = [
  { key: "schools", label: "Schools", radiusKm: 3, match: (t) => (["school", "kindergarten", "college", "university"].includes(t.amenity) ? { school: "School", kindergarten: "Nursery", college: "College", university: "University" }[t.amenity]! : null) },
  { key: "health", label: "Health centres and clinics", radiusKm: 3, match: (t) => (["hospital", "clinic", "doctors"].includes(t.amenity) ? { hospital: "Hospital", clinic: "Clinic", doctors: "Doctor" }[t.amenity]! : null) },
  { key: "pharmacies", label: "Pharmacies", radiusKm: 3, match: (t) => (t.amenity === "pharmacy" ? "Pharmacy" : null) },
  { key: "markets", label: "Markets and supermarkets", radiusKm: 3, match: (t) => (t.amenity === "marketplace" ? "Market" : t.shop === "supermarket" ? "Supermarket" : null) },
  { key: "worship", label: "Mosques and churches", radiusKm: 3, match: (t) => (t.amenity === "place_of_worship" ? (t.religion === "muslim" ? "Mosque" : t.religion === "christian" ? "Church" : "Place of worship") : null) },
  { key: "banks", label: "Banks and cash machines", radiusKm: 3, match: (t) => (t.amenity === "bank" ? "Bank" : t.amenity === "atm" ? "Cash machine" : null) },
  { key: "police", label: "Police", radiusKm: 3, match: (t) => (t.amenity === "police" ? "Police station" : null) },
  { key: "beaches", label: "Beaches", radiusKm: 8, match: (t) => (t.natural === "beach" ? "Beach" : null) },
];

function km(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function query(lat: number, lng: number) {
  const around = `(around:${RADIUS_M},${lat},${lng})`;
  return `[out:json][timeout:20];
(
  nwr["amenity"~"^(school|kindergarten|college|university|hospital|clinic|doctors|pharmacy|marketplace|place_of_worship|bank|atm|police)$"]${around};
  nwr["shop"="supermarket"]${around};
  nwr["natural"="beach"](around:${BEACH_RADIUS_M},${lat},${lng});
);
out center tags 400;`;
}

type Element = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Tags };

export function groupElements(elements: Element[], lat: number, lng: number): NearbyGroup[] {
  const groups = GROUPS.map((g) => ({ key: g.key, label: g.label, radiusKm: g.radiusKm, places: [] as NearbyPlace[] }));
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
      groups[i].places.push({ name: tags["name:en"] ?? tags.name ?? `Unnamed ${kind.toLowerCase()}`, kind, km: Math.round(dist * 10) / 10, lat: pLat, lng: pLng });
      break;
    }
  }
  return groups.map((g) => {
    // The same place can be mapped twice (as a point and an outline): keep the closest of each name.
    const seen = new Set<string>();
    const unique = g.places.sort((a, b) => a.km - b.km).filter((p) => (seen.has(p.name) ? false : (seen.add(p.name), true)));
    return { key: g.key, label: g.label, radiusKm: g.radiusKm, count: unique.length, nearest: unique.slice(0, 4) };
  });
}

/** Nearby places for a point: from the cache, or freshly from OpenStreetMap. Null if unavailable right now. */
export async function getNearby(lat: number, lng: number): Promise<NearbyResult | null> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = await db.nearbyCache.findUnique({ where: { key } });
  if (cached && Date.now() - cached.fetchedAt.getTime() < CACHE_DAYS * 86_400_000) {
    return JSON.parse(cached.data) as NearbyResult;
  }
  try {
    const res = await fetch(OVERPASS_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "GambiaHomes/0.1 (property listings; nearby amenities)" },
      body: `data=${encodeURIComponent(query(lat, lng))}`,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Overpass ${res.status}`);
    const json = (await res.json()) as { elements?: Element[] };
    const result: NearbyResult = { groups: groupElements(json.elements ?? [], lat, lng), fetchedAt: new Date().toISOString() };
    await db.nearbyCache.upsert({ where: { key }, update: { data: JSON.stringify(result), fetchedAt: new Date() }, create: { key, data: JSON.stringify(result) } });
    return result;
  } catch (e) {
    console.warn("[nearby] lookup failed:", (e as Error).message);
    // An old cached copy is better than nothing.
    return cached ? (JSON.parse(cached.data) as NearbyResult) : null;
  }
}
