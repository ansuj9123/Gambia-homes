"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleMarker, LayersControl, MapContainer, Polygon, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import { useCurrency } from "./CurrencyProvider";
import { formatMoney, rentSuffix } from "@/lib/format";
import { MAX_AREA_POINTS, areaKm2, type LatLng } from "@/lib/geo";

export type MapPoint = {
  id: string;
  slug: string;
  title: string;
  lat: number;
  lng: number;
  priceGmd: number;
  rentPeriod: string | null;
  trustLevel: number;
};

/** An estate plot drawn on the estate map, coloured by status. */
export type MapPlot = {
  id: string;
  label: string; // plot number
  status: string; // LIVE | RESERVED | SOLD | PENDING
  statusLabel: string;
  color: string;
  polygon: LatLng[];
  priceGmd: number;
  sqm: number | null;
  href?: string; // listing page, for plots on sale
};

export type MapViewProps = {
  points: MapPoint[];
  height?: number;
  /** A drawn search area to show. */
  polygon?: LatLng[] | null;
  /** Show the "Draw area" tool. */
  drawable?: boolean;
  /** Start in drawing mode (e.g. after "Draw an area" in the filters). */
  startDrawing?: boolean;
  onDrawn?: (polygon: LatLng[]) => void;
  onClear?: () => void;
  /** A plot boundary to outline (yellow), e.g. on a listing page. */
  boundary?: { points: LatLng[]; labels?: (string | undefined)[]; verified: boolean } | null;
  /** Which base layer to start on. */
  defaultLayer?: "map" | "satellite";
  /** Wording for the drawing buttons (defaults suit search areas). */
  drawLabels?: { draw: string; redraw: string; clear: string };
  /** Estate plots to outline, coloured by status, with plot numbers. */
  plots?: MapPlot[];
};

// Satellite imagery: Mapbox when a token is configured, otherwise Esri World Imagery
// (check Esri's terms for commercial use before launch, or add a Mapbox token).
const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
// Satellite photo sources. Photo sharpness varies by place and provider, so when a Mapbox key is
// set both are offered and people pick whichever is clearer where they're looking. maxNativeZoom
// is the closest real photo level; beyond it the map enlarges that photo (it looks soft, but the
// map keeps working instead of showing "no data" squares).
const ESRI = {
  name: "Satellite (Esri)",
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics and the GIS User Community",
  maxNativeZoom: 18,
};
const MAPBOX = MAPBOX_TOKEN
  ? {
      name: "Satellite (Mapbox)",
      url: `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`,
      attribution: '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; Maxar',
      maxNativeZoom: 19,
    }
  : null;
const SATELLITES = MAPBOX ? [MAPBOX, ESRI] : [{ ...ESRI, name: "Satellite" }];

function FitBounds({ points, polygon, boundary, plots }: { points: MapPoint[]; polygon?: LatLng[] | null; boundary?: LatLng[] | null; plots?: MapPlot[] }) {
  const map = useMap();
  const key = JSON.stringify([boundary, polygon, points.map((p) => [p.lat, p.lng]), plots?.length]);
  useEffect(() => {
    // An estate: fit all its plots.
    const corners = plots?.flatMap((p) => p.polygon) ?? [];
    if (corners.length >= 3) return void map.fitBounds(corners as LatLngBoundsExpression, { padding: [30, 30], maxZoom: 19 });
    // A plot boundary wins (zoom right in), then a drawn search area, then the listings.
    if (boundary && boundary.length >= 3) return void map.fitBounds(boundary as LatLngBoundsExpression, { padding: [40, 40], maxZoom: 19 });
    const target: [number, number][] = polygon?.length ? polygon : points.map((p) => [p.lat, p.lng]);
    if (target.length === 1) map.setView(target[0], 14);
    else if (target.length > 1) map.fitBounds(target as LatLngBoundsExpression, { padding: [30, 30] });
  }, [map, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function DrawEvents({ active, onAdd }: { active: boolean; onAdd: (p: LatLng) => void }) {
  const map = useMapEvents({
    click(e) {
      if (active) onAdd([e.latlng.lat, e.latlng.lng]);
    },
  });
  useEffect(() => {
    const el = map.getContainer();
    if (active) {
      map.doubleClickZoom.disable();
      el.style.cursor = "crosshair";
    } else {
      map.doubleClickZoom.enable();
      el.style.cursor = "";
    }
  }, [active, map]);
  return null;
}

const btn = "rounded-lg px-3 py-1.5 text-sm font-semibold shadow";

export default function MapView({
  points,
  height = 520,
  polygon,
  drawable = false,
  startDrawing = false,
  onDrawn,
  onClear,
  boundary,
  defaultLayer = "map",
  drawLabels = { draw: "Draw an area", redraw: "Redraw area", clear: "Clear area" },
  plots,
}: MapViewProps) {
  const { currency } = useCurrency();
  const [drawing, setDrawing] = useState(startDrawing);
  const [draft, setDraft] = useState<LatLng[]>([]);

  const finish = (pts = draft) => {
    if (pts.length < 3) return;
    setDrawing(false);
    setDraft([]);
    onDrawn?.(pts);
  };
  const add = (p: LatLng) => setDraft((d) => (d.length >= MAX_AREA_POINTS ? d : [...d, p]));

  return (
    <div style={{ height }} className="relative isolate overflow-hidden rounded-xl border border-slate-200">
      <MapContainer center={[13.4, -16.4]} zoom={9} maxZoom={19} scrollWheelZoom className="h-full w-full">
        <LayersControl position="bottomleft">
          <LayersControl.BaseLayer checked={defaultLayer === "map"} name="Map">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />
          </LayersControl.BaseLayer>
          {SATELLITES.map((s, i) => (
            <LayersControl.BaseLayer key={s.name} checked={defaultLayer === "satellite" && i === 0} name={s.name}>
              <TileLayer attribution={s.attribution} url={s.url} maxZoom={19} maxNativeZoom={s.maxNativeZoom} />
            </LayersControl.BaseLayer>
          ))}
        </LayersControl>
        <FitBounds points={points} polygon={polygon} boundary={boundary?.points} plots={plots} />

        {plots?.map((p) => (
          <Polygon
            key={p.id}
            positions={p.polygon}
            pathOptions={{ color: "#ffffff", weight: 1.5, fillColor: p.color, fillOpacity: p.status === "LIVE" ? 0.55 : 0.7 }}
          >
            {plots.length <= 150 && (
              <Tooltip permanent direction="center" className="plot-label">
                {p.label}
              </Tooltip>
            )}
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold">Plot {p.label} · {p.statusLabel}</p>
                <p>
                  {formatMoney(p.priceGmd, currency)}
                  {p.sqm ? ` · ${p.sqm.toLocaleString("en-GB")} sqm` : ""}
                </p>
                {p.href && (
                  <Link href={p.href} className="text-blue-700 underline">
                    View plot and enquire
                  </Link>
                )}
              </div>
            </Popup>
          </Polygon>
        ))}

        {boundary && boundary.points.length >= 3 && !drawing && (
          <>
            <Polygon
              positions={boundary.points}
              pathOptions={{ color: "#facc15", weight: 3, dashArray: boundary.verified ? undefined : "8 6", fillColor: "#facc15", fillOpacity: 0.15 }}
            />
            {boundary.points.map((p, i) => (
              <CircleMarker key={`b${i}`} center={p} radius={4} pathOptions={{ color: "#facc15", weight: 2, fillColor: "#0f172a", fillOpacity: 1 }}>
                <Tooltip direction="top">{boundary.labels?.[i] ?? `Corner ${i + 1}`}: {p[0].toFixed(6)}, {p[1].toFixed(6)}</Tooltip>
              </CircleMarker>
            ))}
          </>
        )}
        <DrawEvents active={drawing} onAdd={add} />

        {polygon && !drawing && (
          <Polygon positions={polygon} pathOptions={{ color: "#1b3a8a", weight: 2, dashArray: "6 4", fillColor: "#1b3a8a", fillOpacity: 0.06 }} />
        )}

        {drawing && draft.length > 0 && (
          <>
            <Polyline positions={draft.length >= 3 ? [...draft, draft[0]] : draft} pathOptions={{ color: "#1f7a3a", weight: 2, dashArray: "4 4" }} />
            {draft.map((p, i) => (
              <CircleMarker
                key={i}
                center={p}
                radius={i === 0 ? 8 : 5}
                bubblingMouseEvents={false}
                pathOptions={{ color: "#1f7a3a", weight: 2, fillColor: i === 0 ? "#1f7a3a" : "#ffffff", fillOpacity: 1 }}
                eventHandlers={{ click: () => (i === 0 ? finish() : undefined) }}
              />
            ))}
          </>
        )}

        {points.map((p) => (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lng]}
            radius={9}
            interactive={!drawing}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: p.trustLevel >= 3 ? "#1f7a3a" : p.trustLevel >= 1 ? "#1b3a8a" : "#64748b",
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold">
                  {formatMoney(p.priceGmd, currency)}
                  {rentSuffix(p.rentPeriod)}
                </p>
                <p>{p.title}</p>
                <Link href={`/property/${p.slug}`} className="text-blue-700 underline">
                  View property
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>

      {drawable && (
        <div className="absolute right-3 top-3 z-[1000] flex max-w-[calc(100%-4.5rem)] flex-col items-end gap-2">
          {!drawing ? (
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => { setDraft([]); setDrawing(true); }} className={`${btn} bg-white text-slate-900 hover:bg-slate-50`}>
                ✏️ {polygon || boundary ? drawLabels.redraw : drawLabels.draw}
              </button>
              {(polygon || boundary) && onClear && (
                <button type="button" onClick={onClear} className={`${btn} bg-white text-red-700 hover:bg-slate-50`}>
                  ✕ {drawLabels.clear}
                </button>
              )}
            </div>
          ) : (
            <>
              <p role="status" className="rounded-lg bg-slate-900/85 px-3 py-2 text-right text-sm text-white shadow">
                {draft.length < 3
                  ? `Tap the map to mark each corner (${draft.length} so far, at least 3).`
                  : `${draft.length} corners · about ${areaKm2(draft).toFixed(areaKm2(draft) < 1 ? 2 : 1)} km². Tap the first corner or Finish.`}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" disabled={draft.length === 0} onClick={() => setDraft((d) => d.slice(0, -1))} className={`${btn} bg-white text-slate-900 disabled:opacity-50`}>
                  Undo
                </button>
                <button type="button" onClick={() => { setDrawing(false); setDraft([]); }} className={`${btn} bg-white text-slate-900`}>
                  Cancel
                </button>
                <button type="button" disabled={draft.length < 3} onClick={() => finish()} className={`${btn} bg-brand-600 text-white disabled:opacity-50`}>
                  Finish
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
