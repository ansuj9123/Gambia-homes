"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { purchaseStep, requestPurchase } from "@/app/purchase-actions";
import type { FormState } from "@/app/actions";
import { CURRENCY_CODES } from "@/lib/constants";
import { useFormSubmit } from "./useFormSubmit";
import { useCurrency } from "./CurrencyProvider";

export const field = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
export const fieldLabel = "mb-1 block text-sm font-medium text-slate-700";

function Status({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p role={state.ok ? "status" : "alert"} className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
      {state.message}
    </p>
  );
}

/** An amount with a currency picker; the server converts it to dalasi. */
export function MoneyField({ name, label, defaultCurrency }: { name: string; label: string; defaultCurrency?: string }) {
  const { currency } = useCurrency();
  return (
    <div>
      <span className={fieldLabel}>{label}</span>
      <div className="flex gap-2">
        <select name={`${name}Currency`} defaultValue={defaultCurrency ?? currency} aria-label={`${label} currency`} className="rounded-md border border-slate-300 px-2 py-2 text-sm">
          {CURRENCY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input name={name} inputMode="decimal" placeholder="Amount" aria-label={label} className={field} />
      </div>
    </div>
  );
}

/** A form that runs one step of a purchase case. */
export function StepForm({ id, step, label, children, tone = "dark", confirm }: { id: string; step: string; label: string; children?: React.ReactNode; tone?: "dark" | "brand" | "danger"; confirm?: string }) {
  const [state, onSubmit, pending] = useFormSubmit(purchaseStep);
  const colour = tone === "brand" ? "bg-brand-600 hover:bg-brand-700" : tone === "danger" ? "bg-red-700 hover:bg-red-800" : "bg-slate-900";
  return (
    <form
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) return e.preventDefault();
        onSubmit(e);
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="step" value={step} />
      {children}
      <Status state={state} />
      <button disabled={pending} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${colour}`}>{pending ? "Saving…" : label}</button>
    </form>
  );
}

export function RequestPurchaseForm({ propertyId, defaults }: { propertyId: string; defaults: { name: string; email: string; phone: string; country: string } }) {
  const [state, onSubmit, pending] = useFormSubmit(requestPurchase);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="propertyId" value={propertyId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className={fieldLabel}>Full name</span><input name="name" defaultValue={defaults.name} autoComplete="name" required className={field} /></label>
        <label className="block"><span className={fieldLabel}>Email</span><input name="email" type="email" defaultValue={defaults.email} autoComplete="email" required className={field} /></label>
        <label className="block"><span className={fieldLabel}>Phone / WhatsApp</span><input name="phone" defaultValue={defaults.phone} autoComplete="tel" required placeholder="+44 7700 900123" className={field} /></label>
        <label className="block"><span className={fieldLabel}>Country you live in</span><input name="country" defaultValue={defaults.country} autoComplete="country-name" className={field} /></label>
      </div>
      <MoneyField name="offer" label="What you'd like to offer (optional)" />
      <label className="block">
        <span className={fieldLabel}>Anything we should know? (optional)</span>
        <textarea name="message" rows={3} placeholder="e.g. I'd like to buy within 3 months; I've already viewed it by video" className={field} />
      </label>
      <Status state={state} />
      <button disabled={pending} className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "Sending…" : "Request assisted purchase"}
      </button>
      <p className="text-xs text-slate-500">Nothing is paid now. A partner lawyer contacts you to agree the price and fees before anything happens.</p>
    </form>
  );
}

/** Upload a case document (PDF or photo). */
export function DocumentUpload({ caseId, kinds }: { caseId: string; kinds: readonly { value: string; label: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kindRef = useRef<HTMLSelectElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.append("kind", kindRef.current?.value ?? "OTHER");
    fd.append("file", file);
    const res = await fetch(`/api/purchases/${caseId}/documents`, { method: "POST", body: fd });
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "Upload failed.");
    router.refresh();
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select ref={kindRef} aria-label="Document type" className="rounded-md border border-slate-300 px-2 py-2 text-sm">
          {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <label className={`cursor-pointer rounded-lg border border-dashed border-slate-400 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 ${busy ? "pointer-events-none opacity-50" : ""}`}>
          <input ref={fileRef} type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => upload(e.target.files)} />
          {busy ? "Uploading…" : "Upload a PDF or photo"}
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
