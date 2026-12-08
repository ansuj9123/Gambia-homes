"use client";

import { useEffect, useRef, useState } from "react";
import type { FormState } from "@/app/actions";
import { addRepair, createTenancy, endTenancy, recordPayment, reportRepair, updateRepair, updateTenancy } from "@/app/rental-actions";
import { DEPOSIT_STATUS, PAYMENT_METHODS, REPAIR_STATUS, RENT_PERIODS } from "@/lib/rental-constants";
import { useFormSubmit } from "./useFormSubmit";

const field = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
const label = "mb-1 block text-sm font-medium text-slate-700";
const button = "rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60";

function Status({ state }: { state: FormState }) {
  if (!state) return null;
  return <p role={state.ok ? "status" : "alert"} className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{state.message}</p>;
}

/** Clears the form after each successful save. */
function useResetOnSuccess(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

const today = () => new Date().toISOString().slice(0, 10);

export type TenancyValues = {
  id: string; propertyId: string | null; unitName: string; tenantName: string; tenantPhone: string; tenantEmail: string | null;
  rentGmd: number; period: string; startDate: string; leaseEnd: string; depositGmd: number | null; notes: string | null;
};

export function TenancyForm({ tenancy, listings }: { tenancy?: TenancyValues; listings: { id: string; title: string; area: string; priceGmd: number; status: string }[] }) {
  const [state, onSubmit, pending] = useFormSubmit(tenancy ? updateTenancy : createTenancy);
  const [propertyId, setPropertyId] = useState(tenancy?.propertyId ?? "");
  const chosen = listings.find((l) => l.id === propertyId);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {tenancy && <input type="hidden" name="tenancyId" value={tenancy.id} />}
      <fieldset className="space-y-3">
        <legend className="mb-1 font-semibold">The property</legend>
        {listings.length > 0 && (
          <div>
            <label className={label} htmlFor="propertyId">One of your listings (optional)</label>
            <select id="propertyId" name="propertyId" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className={field}>
              <option value="">Not listed on Gambia Homes</option>
              {listings.map((l) => <option key={l.id} value={l.id}>{l.title}, {l.area}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className={label} htmlFor="unitName">Property / unit name{chosen ? " (optional)" : ""}</label>
          <input id="unitName" name="unitName" defaultValue={tenancy?.unitName} maxLength={120} placeholder={chosen ? `${chosen.title}, ${chosen.area}` : "e.g. Flat 2, 14 Kairaba Avenue, Kololi"} className={field} />
        </div>
        {!tenancy && chosen?.status === "LIVE" && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="markLet" defaultChecked /> Take the listing off the site (mark it let)
          </label>
        )}
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-1 font-semibold">The tenant</legend>
        <div><label className={label} htmlFor="tenantName">Name</label><input id="tenantName" name="tenantName" required defaultValue={tenancy?.tenantName} maxLength={80} className={field} /></div>
        <div><label className={label} htmlFor="tenantPhone">WhatsApp number</label><input id="tenantPhone" name="tenantPhone" required defaultValue={tenancy?.tenantPhone} inputMode="tel" placeholder="e.g. 7123456" className={field} /></div>
        <div><label className={label} htmlFor="tenantEmail">Email (optional)</label><input id="tenantEmail" name="tenantEmail" type="email" defaultValue={tenancy?.tenantEmail ?? ""} className={field} /></div>
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-1 font-semibold">Rent</legend>
        <div><label className={label} htmlFor="rentGmd">Rent (D)</label><input id="rentGmd" name="rentGmd" type="number" min={100} required defaultValue={tenancy?.rentGmd ?? chosen?.priceGmd} className={field} /></div>
        <div>
          <label className={label} htmlFor="period">Paid</label>
          <select id="period" name="period" defaultValue={tenancy?.period ?? "MONTH"} className={field}>
            {RENT_PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>
        <div><label className={label} htmlFor="startDate">First rent due (start date)</label><input id="startDate" name="startDate" type="date" required defaultValue={tenancy?.startDate ?? today()} className={field} /></div>
        <div><label className={label} htmlFor="leaseEnd">Lease ends (optional)</label><input id="leaseEnd" name="leaseEnd" type="date" defaultValue={tenancy?.leaseEnd} className={field} /></div>
        <div><label className={label} htmlFor="depositGmd">Deposit held (D, optional)</label><input id="depositGmd" name="depositGmd" type="number" min={0} defaultValue={tenancy?.depositGmd ?? ""} className={field} /></div>
        {!tenancy && (
          <div>
            <label className={label} htmlFor="openingPaid">Rent already paid so far (D)</label>
            <input id="openingPaid" name="openingPaid" type="number" min={0} placeholder="0" className={field} />
          </div>
        )}
      </fieldset>
      {!tenancy && <p className="text-xs text-slate-500">Rent is charged on the start date and then every period on the same day. If the tenancy started in the past, enter everything they&apos;ve paid since then in &quot;Rent already paid&quot;, or record each payment afterwards.</p>}
      <div><label className={label} htmlFor="notes">Private notes (only you see these)</label><textarea id="notes" name="notes" rows={2} defaultValue={tenancy?.notes ?? ""} maxLength={2000} className={field} /></div>
      <Status state={state} />
      <button disabled={pending} className={button}>{pending ? "Saving…" : tenancy ? "Save changes" : "Add tenancy"}</button>
    </form>
  );
}

export function PaymentForm({ tenancyId, suggested }: { tenancyId: string; suggested: number }) {
  const [state, onSubmit, pending] = useFormSubmit(recordPayment);
  const form = useResetOnSuccess(state);
  return (
    <form ref={form} onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div><label className={label} htmlFor="amountGmd">Amount (D)</label><input id="amountGmd" name="amountGmd" type="number" min={1} required defaultValue={suggested > 0 ? suggested : undefined} className={field} /></div>
        <div><label className={label} htmlFor="paidAt">Date received</label><input id="paidAt" name="paidAt" type="date" defaultValue={today()} className={field} /></div>
        <div>
          <label className={label} htmlFor="method">How</label>
          <select id="method" name="method" defaultValue="CASH" className={field}>
            {PAYMENT_METHODS.filter((m) => m.value !== "OPENING").map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        <div><label className={label} htmlFor="reference">Reference (optional)</label><input id="reference" name="reference" maxLength={80} placeholder="Transaction ID" className={field} /></div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sendReceipt" defaultChecked /> Send the tenant a receipt on WhatsApp</label>
      <Status state={state} />
      <button disabled={pending} className={button}>{pending ? "Saving…" : "Record payment"}</button>
    </form>
  );
}

export function EndTenancyForm({ tenancyId, depositGmd }: { tenancyId: string; depositGmd: number | null }) {
  const [state, onSubmit, pending] = useFormSubmit(endTenancy);
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="rounded-md px-3 py-1.5 text-sm font-medium text-red-700 ring-1 ring-red-300 hover:bg-red-50">End tenancy…</button>;
  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-4">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className={label} htmlFor="endedAt">Moved out on</label><input id="endedAt" name="endedAt" type="date" required defaultValue={today()} className={field} /></div>
        {depositGmd ? (
          <div>
            <label className={label} htmlFor="depositStatus">Deposit (D{depositGmd.toLocaleString("en-GB")})</label>
            <select id="depositStatus" name="depositStatus" required defaultValue="" className={field}>
              <option value="" disabled>Choose</option>
              {Object.entries(DEPOSIT_STATUS).filter(([k]) => k !== "HELD").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        ) : null}
        <div><label className={label} htmlFor="depositNote">Note (optional)</label><input id="depositNote" name="depositNote" maxLength={300} placeholder="e.g. D5,000 kept for a broken window" className={field} /></div>
      </div>
      <p className="text-xs text-slate-600">Rent stops on this day and reminders stop. The statement and tenant link stay available.</p>
      <Status state={state} />
      <div className="flex gap-2">
        <button disabled={pending} className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "End tenancy"}</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md px-3 py-2 text-sm ring-1 ring-slate-300">Cancel</button>
      </div>
    </form>
  );
}

export function AddRepairForm({ tenancyId }: { tenancyId: string }) {
  const [state, onSubmit, pending] = useFormSubmit(addRepair);
  const form = useResetOnSuccess(state);
  return (
    <form ref={form} onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2"><label className={label} htmlFor="repairTitle">What needs fixing</label><input id="repairTitle" name="title" required maxLength={100} placeholder="e.g. Repaint the compound wall" className={field} /></div>
        <div>
          <label className={label} htmlFor="repairPriority">Priority</label>
          <select id="repairPriority" name="priority" defaultValue="NORMAL" className={field}><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="URGENT">Urgent</option></select>
        </div>
        <div><label className={label} htmlFor="repairCost">Cost (D, optional)</label><input id="repairCost" name="costGmd" type="number" min={0} className={field} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={label} htmlFor="repairDetails">Details (optional)</label><input id="repairDetails" name="details" maxLength={2000} className={field} /></div>
        <div><label className={label} htmlFor="repairContractor">Who&apos;s doing it (optional)</label><input id="repairContractor" name="contractor" maxLength={100} placeholder="e.g. Musa the plumber, 7xxxxxx" className={field} /></div>
      </div>
      <Status state={state} />
      <button disabled={pending} className={button}>{pending ? "Saving…" : "Add repair"}</button>
    </form>
  );
}

export function RepairUpdateForm({ repair }: { repair: { id: string; status: string; costGmd: number | null; contractor: string | null; landlordNote: string | null } }) {
  const [state, onSubmit, pending] = useFormSubmit(updateRepair);
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 sm:grid-cols-[150px_120px_1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="repairId" value={repair.id} />
      <select name="status" defaultValue={repair.status} aria-label="Repair status" className={field}>
        {Object.entries(REPAIR_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
      <input name="costGmd" type="number" min={0} defaultValue={repair.costGmd ?? ""} placeholder="Cost (D)" aria-label="Cost in dalasi" className={field} />
      <input name="contractor" defaultValue={repair.contractor ?? ""} maxLength={100} placeholder="Who's doing it" aria-label="Who's doing it" className={field} />
      <input name="landlordNote" defaultValue={repair.landlordNote ?? ""} maxLength={500} placeholder="Note to the tenant" aria-label="Note to the tenant" className={field} />
      <button disabled={pending} className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60">{pending ? "…" : "Update"}</button>
      {state && <div className="sm:col-span-5"><Status state={state} /></div>}
    </form>
  );
}

export function TenantRepairForm({ token }: { token: string }) {
  const [state, onSubmit, pending] = useFormSubmit(reportRepair);
  if (state?.ok) return <Status state={state} />;
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <div><label className={label} htmlFor="title">What needs fixing</label><input id="title" name="title" required maxLength={100} placeholder="e.g. Kitchen tap leaking" className={field} /></div>
      <div><label className={label} htmlFor="details">Details</label><textarea id="details" name="details" required rows={3} maxLength={2000} placeholder="Where it is, what happens, since when" className={field} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="priority" value="URGENT" /> Urgent (no water, no power, unsafe, or water coming in)</label>
      <Status state={state} />
      <button disabled={pending} className={button}>{pending ? "Sending…" : "Report repair"}</button>
    </form>
  );
}

export function CopyButton({ text, label: text2 = "Copy link" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => null);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="rounded-md px-3 py-1.5 text-sm font-medium ring-1 ring-slate-300 hover:bg-slate-50"
    >
      {copied ? "Copied" : text2}
    </button>
  );
}

/** A submit button that asks first. */
export function ConfirmSubmit({ message, children, className }: { message: string; children: React.ReactNode; className?: string }) {
  return (
    <button className={className} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
