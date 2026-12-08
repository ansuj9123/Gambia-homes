import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { D, fmtDay, landlordName, methodLabel } from "@/lib/rentals";
import { PrintButton } from "@/components/PrintButton";

export const metadata: Metadata = { title: "Rent receipt — Gambia Homes", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ReceiptPage({ params }: { params: Promise<{ token: string; receiptNo: string }> }) {
  const { token, receiptNo } = await params;
  const p = await db.rentPayment.findFirst({ where: { receiptNo: decodeURIComponent(receiptNo), tenancy: { token } }, include: { tenancy: { include: { agent: true } } } });
  if (!p) notFound();
  const t = p.tenancy;
  const rows: [string, string][] = [
    ["Receipt number", p.receiptNo],
    ["Received from", t.tenantName],
    ["Amount", D(p.amountGmd)],
    ["Date received", fmtDay(p.paidAt)],
    ["Paid by", methodLabel(p.method)],
    ...(p.reference ? [["Reference", p.reference] as [string, string]] : []),
    ["For", `Rent, ${t.unitName}`],
    ["Received by", `${landlordName(t.agent)}${t.agent.phone ? `, ${t.agent.phone}` : ""}`],
  ];
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <div className="rounded-xl border border-slate-300 bg-white p-8 print:border-0">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Rent receipt</p>
        <h1 className="mt-1 text-3xl font-bold">{D(p.amountGmd)}</h1>
        <dl className="mt-6 divide-y divide-slate-100 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
          ))}
        </dl>
        {p.note && <p className="mt-4 text-sm text-slate-600">{p.note}</p>}
        <p className="mt-6 text-xs text-slate-400">Recorded by the landlord on Gambia Homes on {fmtDay(p.createdAt)}. Gambia Homes did not handle this payment.</p>
      </div>
      <div className="mt-4 text-center print:hidden"><PrintButton /></div>
    </div>
  );
}
