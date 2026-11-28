import { Suspense } from "react";
import { ELECTRICITY, ROAD_ACCESS, WATER, labelFor } from "@/lib/constants";
import { getNearby } from "@/lib/nearby";

const distance = (km: number) => (km < 1 ? `about ${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `${km.toFixed(1)} km`);

const BASICS = [
  { key: "road", title: "Road access", list: ROAD_ACCESS, icon: "🛣️" },
  { key: "power", title: "Electricity", list: ELECTRICITY, icon: "⚡" },
  { key: "water", title: "Water", list: WATER, icon: "💧" },
] as const;

const GROUP_ICON: Record<string, string> = {
  schools: "🏫",
  health: "🏥",
  pharmacies: "💊",
  markets: "🛒",
  worship: "🕌",
  banks: "🏦",
  police: "👮",
  beaches: "🏖️",
};

async function NearbyPlaces({ lat, lng }: { lat: number; lng: number }) {
  const result = await getNearby(lat, lng);
  if (!result) {
    return <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Nearby places couldn&apos;t be loaded right now. Try again later.</p>;
  }
  const withPlaces = result.groups.filter((g) => g.count > 0);
  const empty = result.groups.filter((g) => g.count === 0);
  return (
    <div className="space-y-3">
      {withPlaces.length === 0 ? (
        <p className="text-sm text-slate-600">No schools, clinics, markets or beaches are mapped near here yet. That may mean the area isn&apos;t mapped well, not that there&apos;s nothing there. Ask the agent.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {withPlaces.map((g) => (
            <li key={g.key} className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="font-medium">
                {GROUP_ICON[g.key]} {g.label}
                <span className="ml-1 text-sm font-normal text-slate-500">· {g.count} within {g.radiusKm} km</span>
              </p>
              <ul className="mt-1 space-y-0.5 text-sm">
                {g.nearest.map((p) => (
                  <li key={`${p.name}-${p.lat}`} className="flex justify-between gap-3">
                    <span className="truncate" title={p.name}>{p.name}{p.kind !== p.name && !p.name.toLowerCase().includes(p.kind.toLowerCase()) && <span className="text-slate-500"> · {p.kind}</span>}</span>
                    <span className="shrink-0 text-slate-600">{distance(p.km)}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {empty.length > 0 && withPlaces.length > 0 && (
        <p className="text-xs text-slate-500">None mapped nearby: {empty.map((g) => g.label.toLowerCase()).join(", ")}.</p>
      )}
      <p className="text-xs text-slate-500">
        Straight-line distances. Places from{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a>
        {result.fetchedAt && `, updated ${new Date(result.fetchedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}; mapping in The
        Gambia is still growing, so some places may be missing. Ask the agent or your field agent to confirm what matters to you.
      </p>
    </div>
  );
}

export function Neighbourhood({ lat, lng, road, power, water }: { lat: number; lng: number; road: string | null; power: string | null; water: string | null }) {
  const values = { road, power, water };
  const anyBasics = road || power || water;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Neighbourhood</h2>
      <div>
        <div className="grid gap-3 sm:grid-cols-3">
          {BASICS.map((b) => {
            const v = values[b.key];
            return (
              <div key={b.key} className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs uppercase tracking-wide text-slate-500">{b.icon} {b.title}</p>
                <p className={`font-medium ${v ? "" : "text-slate-400"}`}>{v ? labelFor(b.list, v) : "Not stated"}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {anyBasics ? "As described by the lister. A site visit in a full verification report checks this on the ground." : "The lister hasn't described road, power or water yet. Ask them before viewing."}
        </p>
      </div>
      <Suspense fallback={<p className="animate-pulse rounded-lg bg-slate-100 px-3 py-6 text-center text-sm text-slate-500">Finding schools, clinics, markets and beaches nearby…</p>}>
        <NearbyPlaces lat={lat} lng={lng} />
      </Suspense>
    </section>
  );
}
