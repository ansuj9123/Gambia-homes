"use client";

import { saveViewingHours } from "@/app/viewing-actions";
import type { ViewingHours } from "@/lib/viewings";
import { useFormSubmit } from "./useFormSubmit";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function ViewingHoursForm({ hours }: { hours: ViewingHours }) {
  const [state, onSubmit, pending] = useFormSubmit(saveViewingHours);
  const select = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="enabled" defaultChecked={hours.enabled} />
        Let buyers book viewings online
      </label>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Days</legend>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d, i) => (
            <label key={d} className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="checkbox" name="days" value={i} defaultChecked={hours.days.includes(i)} />
              {d}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>
          <span className="block font-medium text-slate-700">From</span>
          <select name="start" defaultValue={hours.start} className={select}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select>
        </label>
        <label>
          <span className="block font-medium text-slate-700">Until</span>
          <select name="end" defaultValue={hours.end} className={select}>
            {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => <option key={h} value={h}>{hourLabel(h % 24)}{h === 24 ? " (midnight)" : ""}</option>)}
          </select>
        </label>
        <label>
          <span className="block font-medium text-slate-700">Each viewing</span>
          <select name="slotMinutes" defaultValue={hours.slotMinutes} className={select}>
            <option value={30}>30 minutes</option>
            <option value={60}>1 hour</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-slate-500">
        Times are Banjul time (GMT). Buyers abroad see them in their own time zone as well. Bookings open up to 14 days ahead and at least 12 hours in advance,
        and booked slots disappear for other buyers.
      </p>
      {state && (
        <p role="status" className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{state.message}</p>
      )}
      <button disabled={pending} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "Saving…" : "Save viewing hours"}
      </button>
    </form>
  );
}
