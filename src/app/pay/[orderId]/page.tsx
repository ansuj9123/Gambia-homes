import { timingSafeEqual } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { loadPayable } from "@/lib/payables";
import { paymentsEnabled } from "@/lib/stripe";
import { afrimoney, orderPriceGmd, paymentReference, waveEnabled } from "@/lib/mobile-money";
import { payByCard, payByWave } from "@/app/payment-actions";
import { AfrimoneyForm } from "@/components/AfrimoneyForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Choose how to pay — Gambia Homes", robots: { index: false }, referrer: "no-referrer" };

type Props = { params: Promise<{ orderId: string }>; searchParams: Promise<{ t?: string; error?: string; wave?: string }> };
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export default async function PayPage({ params, searchParams }: Props) {
  const { orderId } = await params;
  const { t = "", error, wave } = await searchParams;
  const order = await loadPayable(orderId);
  const userId = (await auth())?.user?.id;
  if (!order || !((order.userId && order.userId === userId) || (t && order.accessToken && same(t, order.accessToken)))) notFound();
  const pendingAfrimoney = await db.payment.findFirst({ where: { ...order.link, provider: "afrimoney", status: "PENDING" } });
  const isReport = order.kind === "VERIFICATION_REPORT";

  const dalasi = orderPriceGmd(order.priceGbp);
  const afri = afrimoney();
  const methods = { card: paymentsEnabled(), wave: waveEnabled(), afrimoney: !!afri };
  const hidden = (
    <>
      <input type="hidden" name="orderId" value={order.id} />
      <input type="hidden" name="t" value={t} />
    </>
  );
  const box = "rounded-xl border border-slate-200 bg-white p-5";

  if (!order.unpaid) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Already paid</h1>
        <p className="mt-2 text-slate-600">
          {isReport ? <>Checks on {order.title} are under way. We&apos;ll email {order.email} when your report is ready.</> : <>{order.label} for {order.title} is switched on.</>}
        </p>
        <Link href={order.donePath} className="mt-6 inline-block text-brand-700 underline">{isReport ? "Go to your account" : "Back to the Agent portal"}</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Choose how to pay</h1>
      <p className="mt-1 text-slate-600">
        {order.label} for <strong>{order.title}</strong>: <strong>£{order.priceGbp}</strong> by card, or <strong>D{dalasi.toLocaleString("en-GB")}</strong> by mobile money.
        Reference <span className="font-mono">{paymentReference(order.id)}</span>.
      </p>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {wave === "cancelled" && <p role="status" className="mt-4 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800">The Wave payment was cancelled. No money was taken. You can try again or choose another way.</p>}

      {!methods.card && !methods.wave && !methods.afrimoney ? (
        <p className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Online payment isn&apos;t switched on yet. Your request is saved and we&apos;ll email you how to pay.</p>
      ) : (
        <div className="mt-6 space-y-4">
          {methods.wave && (
            <section className={box}>
              <h2 className="text-lg font-semibold">Wave</h2>
              <p className="mt-1 text-sm text-slate-600">Pay D{dalasi.toLocaleString("en-GB")} in the Wave app. You&apos;ll be sent to Wave&apos;s secure page, then back here.</p>
              <form action={payByWave} className="mt-3">{hidden}<button className="rounded-lg bg-[#1dc8ff] px-4 py-2 text-sm font-semibold text-slate-900">Pay with Wave</button></form>
            </section>
          )}
          {methods.afrimoney && afri && (
            <section className={box}>
              <h2 className="text-lg font-semibold">Afrimoney</h2>
              {pendingAfrimoney ? (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  You sent an Afrimoney payment (transaction <span className="font-mono">{pendingAfrimoney.providerPaymentId}</span>). We&apos;re checking it and will email you once it&apos;s confirmed.
                </p>
              ) : (
                <>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
                    <li>In Afrimoney, send <strong>D{dalasi.toLocaleString("en-GB")}</strong> to merchant <strong className="font-mono">{afri.number}</strong> ({afri.name}).</li>
                    <li>Use the reference <strong className="font-mono">{paymentReference(order.id)}</strong> if Afrimoney asks for one.</li>
                    <li>Enter the transaction ID from your confirmation SMS below.</li>
                  </ol>
                  <div className="mt-3"><AfrimoneyForm orderId={order.id} t={t} /></div>
                </>
              )}
            </section>
          )}
          {methods.card && (
            <section className={box}>
              <h2 className="text-lg font-semibold">Card</h2>
              <p className="mt-1 text-sm text-slate-600">£{order.priceGbp} by debit or credit card through Stripe. Cards in any currency work.</p>
              <form action={payByCard} className="mt-3">{hidden}<button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Pay by card</button></form>
            </section>
          )}
        </div>
      )}
      <p className="mt-6 text-xs text-slate-500">
        {isReport
          ? "If we can't check this property, we refund you in full. Never pay a seller or agent directly for a verification report."
          : "One-off payment: nothing renews automatically. We'll email you before a plan ends. If a featured listing is sold or withdrawn early, the remaining days aren't refunded."}
      </p>
    </div>
  );
}
