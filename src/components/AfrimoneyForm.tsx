"use client";

import { payByAfrimoney } from "@/app/payment-actions";
import { useFormSubmit } from "./useFormSubmit";

export function AfrimoneyForm({ orderId, t }: { orderId: string; t: string }) {
  const [state, onSubmit, pending] = useFormSubmit(payByAfrimoney);
  if (state?.ok) return <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>;
  const input = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="t" value={t} />
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="transactionId" placeholder="Transaction ID (from the SMS)" aria-label="Afrimoney transaction ID" required className={`${input} font-mono uppercase`} />
        <input name="phone" placeholder="Number you paid from, e.g. 7123456" aria-label="Afrimoney number you paid from" autoComplete="tel" required className={input} />
      </div>
      {state && !state.ok && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.message}</p>}
      <button disabled={pending} className="rounded-lg bg-[#e30613] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Sending…" : "I've paid with Afrimoney"}</button>
    </form>
  );
}
