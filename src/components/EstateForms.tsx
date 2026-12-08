"use client";

import { useState } from "react";
import { addPlotsQuick, createEstate, importPlotLayout, plotAction, updateEstate } from "@/app/estate-actions";
import type { FormState } from "@/app/actions";
import { ELECTRICITY, REGIONS, ROAD_ACCESS, TENURES, WATER } from "@/lib/constants";
import { useFormSubmit } from "./useFormSubmit";

const field = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
const label = "mb-1 block text-sm font-medium text-slate-700";
const small = "rounded-md border border-slate-300 px-2 py-1 text-xs";

function Status({ state }: { state: FormState }) {
  if (!state) return null;
  return <p role={state.ok ? "status" : "alert"} className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{state.message}</p>;
}

type EstateValues = {
  id: string;
  name: string;
  description: string;
  region: string;
  area: string;
  lat: number;
  lng: number;
  tenure: string | null;
  roadAccess: string | null;
  electricity: string | null;
  water: string | null;
  facilities: string | null;
  paymentPlan: string | null;
};

function Select({ name, list, value, placeholder }: { name: string; list: readonly { value: string; label: string }[]; value?: string | null; placeholder: string }) {
  return (
    <select name={name} defaultValue={value ?? ""} className={field}>
      <option value="">{placeholder}</option>
      {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** New estate, or editing one. */
export function EstateDetailsForm({ estate }: { estate?: EstateValues }) {
  const [state, onSubmit, pending] = useFormSubmit(estate ? updateEstate : createEstate);
  const [region, setRegion] = useState(estate?.region ?? "West Coast");
  const [coords, setCoords] = useState({ lat: estate ? String(estate.lat) : "", lng: estate ? String(estate.lng) : "" });
  const [geo, setGeo] = useState("");
  const here = () => {
    if (!navigator.geolocation) return setGeo("Location isn't available on this device.");
    setGeo("Getting location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) });
        setGeo(`Location added (accuracy about ${Math.round(pos.coords.accuracy)} m). Only do this on site.`);
      },
      () => setGeo("Couldn't get your location. Phones only allow this on a secure (https) address. Type the GPS point instead."),
      { enableHighAccuracy: true, timeout: 20000 },
    );
  };
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {estate && <input type="hidden" name="estateId" value={estate.id} />}
      <label className="block">
        <span className={label}>Estate name</span>
        <input name="name" defaultValue={estate?.name} required maxLength={100} placeholder="e.g. Tujereng Palm Gardens" className={field} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Region</span>
          <select name="region" value={region} onChange={(e) => setRegion(e.target.value)} className={field}>
            {Object.keys(REGIONS).map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={label}>Area</span>
          <select name="area" defaultValue={estate?.area} key={region} className={field}>
            {REGIONS[region].map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
      </div>
      <label className="block">
        <span className={label}>Description</span>
        <textarea name="description" rows={5} defaultValue={estate?.description} maxLength={4000} placeholder="Where it is, distance to the main road and beach, what's already built (roads, fence, power, water), and the title documents buyers receive." className={field} />
      </label>
      <div>
        <span className={label}>GPS location of the estate (entrance or centre)</span>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input name="lat" value={coords.lat} onChange={(e) => setCoords((c) => ({ ...c, lat: e.target.value }))} placeholder="Latitude, e.g. 13.3011" aria-label="Latitude" className={field} />
          <input name="lng" value={coords.lng} onChange={(e) => setCoords((c) => ({ ...c, lng: e.target.value }))} placeholder="Longitude, e.g. -16.7905" aria-label="Longitude" className={field} />
          <button type="button" onClick={here} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50">📍 Use my location</button>
        </div>
        <p className="mt-1 text-xs text-slate-500">{geo || "In Google Maps, press and hold on the estate to copy its latitude and longitude."}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className={label}>Title / tenure</span><Select name="tenure" list={TENURES} value={estate?.tenure} placeholder="Choose" /></label>
        <label className="block"><span className={label}>Road access</span><Select name="roadAccess" list={ROAD_ACCESS} value={estate?.roadAccess} placeholder="Choose" /></label>
        <label className="block"><span className={label}>Electricity</span><Select name="electricity" list={ELECTRICITY} value={estate?.electricity} placeholder="Choose" /></label>
        <label className="block"><span className={label}>Water</span><Select name="water" list={WATER} value={estate?.water} placeholder="Choose" /></label>
      </div>
      <label className="block">
        <span className={label}>Facilities (comma-separated)</span>
        <input name="facilities" defaultValue={estate?.facilities ?? ""} placeholder="Perimeter fence, Security gate, Mosque, Street lights" className={field} />
      </label>
      <label className="block">
        <span className={label}>Payment plan (optional)</span>
        <input name="paymentPlan" defaultValue={estate?.paymentPlan ?? ""} maxLength={300} placeholder="e.g. 30% deposit, the rest over 12 months" className={field} />
      </label>
      <Status state={state} />
      <button disabled={pending} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "Saving…" : estate ? "Save details" : "Create estate"}
      </button>
    </form>
  );
}

export function QuickPlotsForm({ estateId, nextNumber }: { estateId: string; nextNumber: number }) {
  const [state, onSubmit, pending] = useFormSubmit(addPlotsQuick);
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="estateId" value={estateId} />
      <div className="grid gap-3 sm:grid-cols-5">
        <label className="block"><span className={label}>How many</span><input name="count" type="number" min={1} max={500} defaultValue={10} className={field} /></label>
        <label className="block"><span className={label}>Prefix</span><input name="prefix" maxLength={5} placeholder="e.g. A" className={field} /></label>
        <label className="block"><span className={label}>First number</span><input name="start" type="number" min={0} defaultValue={nextNumber} className={field} /></label>
        <label className="block"><span className={label}>Size (sqm)</span><input name="plotSqm" type="number" min={1} placeholder="e.g. 450" className={field} /></label>
        <label className="block"><span className={label}>Price (D)</span><input name="priceGmd" type="number" min={1000} placeholder="e.g. 850000" className={field} /></label>
      </div>
      <p className="text-xs text-slate-500">Creates numbered plots (e.g. A1–A10) without boundaries. Draw each plot&apos;s boundary afterwards with <strong>Boundary</strong> in the table, or import the layout file below instead.</p>
      <Status state={state} />
      <button disabled={pending} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Adding…" : "Add plots"}</button>
    </form>
  );
}

export function ImportLayoutForm({ estateId }: { estateId: string }) {
  const [state, onSubmit, pending] = useFormSubmit(importPlotLayout);
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="estateId" value={estateId} />
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <label className="block">
          <span className={label}>Layout file (GeoJSON)</span>
          <input name="file" type="file" accept=".geojson,.json,application/geo+json,application/json" className="block w-full text-sm" />
        </label>
        <label className="block"><span className={label}>Default price (D)</span><input name="priceGmd" type="number" min={1000} placeholder="If not in the file" className={field} /></label>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-slate-600">…or paste the GeoJSON</summary>
        <textarea name="geojson" rows={5} placeholder='{"type":"FeatureCollection","features":[...]}' className={`${field} mt-2 font-mono text-xs`} />
      </details>
      <p className="text-xs text-slate-500">
        Ask your surveyor for the layout plan as <strong>GeoJSON in WGS84 (EPSG:4326)</strong>: one polygon per plot, with the plot number in a field called <code>plot</code>, <code>plot_no</code>, <code>number</code> or <code>name</code>, and optionally <code>price</code> (dalasi) and <code>sqm</code>. QGIS exports this with Layer → Export → Save Features As → GeoJSON.
      </p>
      <Status state={state} />
      <button disabled={pending} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Importing…" : "Import plots"}</button>
    </form>
  );
}

/** The sales actions for one plot in the developer's table. */
export function PlotActions({ plot }: { plot: { id: string; plotNumber: string | null; status: string; priceGmd: number } }) {
  const [state, onSubmit, pending] = useFormSubmit(plotAction);
  const [open, setOpen] = useState<"" | "reserve" | "sold" | "price">("");
  const onSale = plot.status === "LIVE" || plot.status === "PENDING";
  const button = (action: string, text: string, style = "border-slate-300") => (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="plotId" value={plot.id} />
      <input type="hidden" name="action" value={action} />
      <button disabled={pending} className={`rounded border px-2 py-1 text-xs font-medium disabled:opacity-60 ${style}`}>{text}</button>
    </form>
  );
  const toggle = (k: typeof open, text: string, style = "border-slate-300") => (
    <button type="button" onClick={() => setOpen(open === k ? "" : k)} aria-expanded={open === k} className={`rounded border px-2 py-1 text-xs font-medium ${style} ${open === k ? "bg-slate-100" : ""}`}>{text}</button>
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {onSale && toggle("reserve", "Reserve", "border-amber-400 text-amber-800")}
        {(onSale || plot.status === "RESERVED") && toggle("sold", "Sold", "border-red-300 text-red-700")}
        {plot.status === "RESERVED" && button("release", "Release")}
        {plot.status === "SOLD" && button("unsold", "Undo sale")}
        {(onSale || plot.status === "RESERVED") && toggle("price", "Price")}
        {(onSale || plot.status === "RESERVED") && button("withdraw", "Withdraw", "border-slate-300 text-slate-500")}
        {plot.status === "WITHDRAWN" && button("relist", "Put back on sale")}
      </div>
      {open === "reserve" && (
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-1 rounded-md bg-amber-50 p-2">
          <input type="hidden" name="plotId" value={plot.id} />
          <input type="hidden" name="action" value="reserve" />
          <input name="buyerName" required placeholder="Buyer's name" aria-label="Buyer's name" className={small} />
          <input name="buyerPhone" placeholder="Phone (optional)" aria-label="Buyer's phone" className={small} />
          <label className="text-xs">for <input name="days" type="number" min={1} max={90} defaultValue={14} aria-label="Days" className={`${small} w-14`} /> days</label>
          <button disabled={pending} className="rounded bg-amber-500 px-2 py-1 text-xs font-semibold text-white">Reserve</button>
        </form>
      )}
      {open === "sold" && (
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-1 rounded-md bg-red-50 p-2">
          <input type="hidden" name="plotId" value={plot.id} />
          <input type="hidden" name="action" value="sold" />
          <input name="buyerName" placeholder={plot.status === "RESERVED" ? "Buyer (blank = reserved buyer)" : "Buyer's name"} aria-label="Buyer's name" className={small} />
          <input name="buyerPhone" placeholder="Phone (optional)" aria-label="Buyer's phone" className={small} />
          <input name="priceGmd" type="number" defaultValue={plot.priceGmd} aria-label="Agreed price in dalasi" className={`${small} w-28`} />
          <button disabled={pending} className="rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white">Mark sold</button>
        </form>
      )}
      {open === "price" && (
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-1 rounded-md bg-slate-50 p-2">
          <input type="hidden" name="plotId" value={plot.id} />
          <input type="hidden" name="action" value="price" />
          <input name="priceGmd" type="number" min={1000} defaultValue={plot.priceGmd} aria-label="New price in dalasi" className={`${small} w-28`} />
          <button disabled={pending} className="rounded bg-slate-900 px-2 py-1 text-xs font-semibold text-white">Save price</button>
        </form>
      )}
      {state && <p role={state.ok ? "status" : "alert"} className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.message}</p>}
    </div>
  );
}
