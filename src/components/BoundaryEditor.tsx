"use client";

import { useMemo, useState } from "react";
import { saveBoundary } from "@/app/boundary-actions";
import { areaSqm, gpsToLines, gpsToPolygon, parseGpsLines, type GpsPoint } from "@/lib/geo";
import { Map } from "./MapLoader";
import type { MapPoint } from "./MapView";
import { useFormSubmit } from "./useFormSubmit";

/** Draw or type a listing's plot boundary (agent portal and admin). */
export function BoundaryEditor({
  listingId,
  point,
  initial,
  source,
  locked,
  listedSqm,
}: {
  listingId: string;
  point: MapPoint;
  initial: GpsPoint[];
  source: string | null;
  locked: boolean;
  listedSqm: number | null;
}) {
  const [text, setText] = useState(gpsToLines(initial));
  const [geo, setGeo] = useState("");
  const [state, onSubmit, pending] = useFormSubmit(saveBoundary);

  const preview = useMemo(() => {
    const parsed = parseGpsLines(text);
    return "points" in parsed && parsed.points.length >= 3 ? parsed.points : null;
  }, [text]);
  const polygon = preview ? gpsToPolygon(preview) : null;
  const sqm = polygon ? areaSqm(polygon) : null;

  const addHere = () => {
    if (!navigator.geolocation) return setGeo("Location isn't available on this device.");
    setGeo("Getting location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setText((t) => {
          const n = t.split("\n").filter((l) => l.trim()).length + 1;
          return `${t.trim() ? `${t.trim()}\n` : ""}${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}, Corner ${n}`;
        });
        setGeo(`Corner added (accuracy about ${Math.round(pos.coords.accuracy)} m).`);
      },
      () => setGeo("Couldn't get your location. Phones only allow this on a secure (https) address."),
      { enableHighAccuracy: true, timeout: 20000 },
    );
  };

  return (
    <div className="space-y-3">
      {source === "SURVEY" && (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          ✓ This boundary was surveyed on site by Gambia Homes.{locked ? " Only our team can change it." : " Changing it will mark it as drawn by our team, not surveyed."}
        </p>
      )}
      <Map
        height={380}
        points={[point]}
        boundary={polygon ? { points: polygon, labels: preview!.map((p) => p.label), verified: source === "SURVEY" } : null}
        defaultLayer="satellite"
        drawable={!locked}
        drawLabels={{ draw: "Draw boundary", redraw: "Redraw boundary", clear: "Remove boundary" }}
        onDrawn={(pts) => setText(gpsToLines(pts.map(([lat, lng], i) => ({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), label: `Corner ${i + 1}` }))))}
        onClear={() => setText("")}
      />
      <form onSubmit={onSubmit} className="space-y-2">
        <input type="hidden" name="id" value={listingId} />
        <label className="block text-sm font-medium text-slate-700" htmlFor={`gps-${listingId}`}>
          Corner GPS points (one per line: latitude, longitude, label)
        </label>
        <textarea
          id={`gps-${listingId}`}
          name="gps"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={locked}
          placeholder="13.274512, -16.651203, NE corner"
          className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-50"
        />
        {!locked && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={addHere} className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium">
              Add my current location
            </button>
            <span className="text-xs text-slate-500">{geo || "Standing on the plot? Walk to each corner and tap this."}</span>
          </div>
        )}
        <p className="text-sm text-slate-600">
          {sqm ? <>About <strong>{sqm.toLocaleString("en-GB")} sqm</strong> inside the boundary{listedSqm ? ` (listed as ${listedSqm.toLocaleString("en-GB")} sqm)` : ""}.</> : "Draw on the map or enter at least 3 corners."}
        </p>
        {state && (
          <p role={state.ok ? "status" : "alert"} className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
            {state.message}
          </p>
        )}
        {!locked && (
          <button disabled={pending} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
            {pending ? "Saving…" : text.trim() ? "Save boundary" : "Save (no boundary)"}
          </button>
        )}
      </form>
      <p className="text-xs text-slate-500">Buyers see this on the listing&apos;s satellite map, labelled as drawn by you unless Gambia Homes surveys it.</p>
    </div>
  );
}
