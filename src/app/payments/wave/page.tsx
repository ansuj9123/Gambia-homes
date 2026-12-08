import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { confirmWavePayment } from "@/lib/mobile-money";
import { loadPayable } from "@/lib/payables";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Wave payment — Gambia Homes", robots: { index: false } };

// Where Wave sends the customer back. Arriving here proves nothing: we ask Wave ourselves.
export default async function WaveReturnPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const ref = (await searchParams).ref ?? "";
  const result = ref ? await confirmWavePayment(ref) : { paid: false, reason: "missing" };
  const payment = ref ? await db.payment.findUnique({ where: { id: ref }, include: { verificationOrder: { include: { property: true } } } }) : null;
  const order = payment?.verificationOrder;
  const agentOrder = payment?.agentOrderId ? await loadPayable(payment.agentOrderId) : null;
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      {result.paid && agentOrder ? (
        <>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-2xl text-white">✓</div>
          <h1 className="text-2xl font-bold">Payment received</h1>
          <p className="mt-2 text-slate-600">Thank you. D{(payment!.amount / 100).toLocaleString("en-GB")} paid with Wave. <strong>{agentOrder.label}</strong> for {agentOrder.title} is now switched on.</p>
        </>
      ) : result.paid && order ? (
        <>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-2xl text-white">✓</div>
          <h1 className="text-2xl font-bold">Payment received</h1>
          <p className="mt-2 text-slate-600">
            Thank you. D{(payment!.amount / 100).toLocaleString("en-GB")} paid with Wave. Checks on <strong>{order.property.title}</strong> have started, and we&apos;ll email {order.email} when your report is ready.
          </p>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">Confirming your Wave payment</h1>
          <p className="mt-2 text-slate-600">We haven&apos;t had confirmation from Wave yet. If you completed the payment, you don&apos;t need to pay again: we&apos;ll update your order and email you as soon as Wave confirms it.</p>
        </>
      )}
      <Link href={agentOrder ? agentOrder.donePath : "/account"} className="mt-8 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">{agentOrder ? "Back to the Agent portal" : "Go to your account"}</Link>
    </div>
  );
}
