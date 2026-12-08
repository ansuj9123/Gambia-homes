import { areaSqm, googleSatelliteUrl, gpsToPolygon, parseGps } from "@/lib/geo";
import { Map } from "./MapLoader";
import type { MapPoint } from "./MapView";

const SOURCE_TEXT: Record<string, { label: string; detail: string; verified: boolean }> = {
  SURVEY: { label: "Surveyed boundary", detail: "Recorded on site by a Gambia Homes surveyor as part of a verification report.", verified: true },
  TEAM: { label: "Boundary drawn by Gambia Homes", detail: "Drawn by our team from the lister's documents. Not surveyed on site.", verified: false },
  LISTER: { label: "Approximate boundary drawn by the lister", detail: "Not checked by Gambia Homes. Order a verification report to have it surveyed.", verified: false },
};

/** Listing page section: location map, plus the plot boundary on satellite imagery when there is one. */
export function PlotBoundary({
  point,
  boundaryJson,
  source,
  updatedAt,
  listedSqm,
  trustLevel,
}: {
  point: MapPoint;
  boundaryJson: string | null;
  source: string | null;
  updatedAt: Date | null;
  listedSqm: number | null;
  trustLevel: number;
}) {
  const corners = parseGps(boundaryJson);
  const polygon = corners.length >= 3 ? gpsToPolygon(corners) : null;
  const info = SOURCE_TEXT[source ?? ""] ?? SOURCE_TEXT.LISTER;
  const sqm = polygon ? areaSqm(polygon) : null;
  const mismatch = sqm && listedSqm ? Math.abs(sqm - listedSqm) / listedSqm > 0.15 : false;
  const centre = polygon
    ? [polygon.reduce((s, p) => s + p[0], 0) / polygon.length, polygon.reduce((s, p) => s + p[1], 0) / polygon.length]
    : [point.lat, point.lng];

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">{polygon ? "Location and plot boundary" : "Location"}</h2>
      <Map
        height={polygon ? 400 : 320}
        points={[point]}
        boundary={polygon ? { points: polygon, labels: corners.map((c) => c.label), verified: info.verified } : null}
        defaultLayer={polygon ? "satellite" : "map"}
      />
      {polygon ? (
        <div className="mt-3 space-y-2 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${info.verified ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-900"}`}>
              {info.verified ? "✓ " : ""}{info.label}
            </span>
            <span className="text-slate-600">
              {info.detail}
              {updatedAt && ` Updated ${updatedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.`}
            </span>
          </p>
          <p className="text-slate-700">
            Area inside the boundary: about <strong>{sqm!.toLocaleString("en-GB")} sqm</strong>
            {listedSqm ? <> · listed as {listedSqm.toLocaleString("en-GB")} sqm</> : null}
          </p>
          {mismatch && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-900">
              The drawn area differs from the listed plot size by more than 15%. Ask the agent why, and check the survey plan before paying.
            </p>
          )}
          <details className="rounded-lg border border-slate-200 bg-white p-3">
            <summary className="cursor-pointer font-medium">Corner GPS points ({corners.length})</summary>
            <ol className="mt-2 grid gap-1 font-mono text-xs sm:grid-cols-2">
              {corners.map((c, i) => (
                <li key={i}>{c.label ?? `Corner ${i + 1}`}: {c.lat.toFixed(6)}, {c.lng.toFixed(6)}</li>
              ))}
            </ol>
          </details>
          <p className="text-xs text-slate-500">
            Switch between <strong>Map</strong> and <strong>Satellite</strong> at the bottom left of the map. Satellite photos can be months or years old, and
            blurry in some areas.{" "}
            <a href={googleSatelliteUrl(centre[0], centre[1])} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline">
              Open in Google Maps (satellite)
            </a>{" "}
            for another, often sharper, photo.
          </p>
        </div>
      ) : (
        <p className="mt-1 text-xs text-slate-500">
          {trustLevel >= 3 ? "GPS point recorded on site by a field agent." : "Approximate location provided by the lister."} No plot boundary has been drawn yet.
          Switch to <strong>Satellite</strong> at the bottom left of the map to see the area, or{" "}
          <a href={googleSatelliteUrl(point.lat, point.lng, 18)} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline">
            open it in Google Maps (satellite)
          </a>{" "}
          for another, often sharper, photo.
        </p>
      )}
    </section>
  );
}
