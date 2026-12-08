import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { whatsappLink } from "@/lib/format";
import { D, REPAIR_STATUS, ensureCharges, fmtDay, landlordName, periodOf, rentPosition, statement } from "@/lib/rentals";
import { TenantRepairForm } from "@/components/RentalForms";
import { RentStatus } from "@/components/RentalsTab";

// The link is the key: never indexed, never cached by referrers.
export const metadata: Metadata = { title: "Your rent statement — Gambia Homes", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function TenantPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await db.tenancy.findUnique({ where: { token }, include: { agent: true } });
  if (!t) notFound();
  await ensureCharges(t);
  const [charges, payments, repairs] = await Promise.all([
    db.rentCharge.findMany({ where: { tenancyId: t.id } }),
    db.rentPayment.findMany({ where: { tenancyId: t.id } }),
    db.repair.findMany({ where: { tenancyId: t.id }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const pos = rentPosition(t, charges, payments);
  const lines = statement(charges, payments).reverse();
  const ended = t.status === "ENDED";
  const landlord = landlordName(t.agent);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <p className="text-sm text-slate-500">Rent statement from {landlord}</p>
        <h1 className="text-2xl font-bold">{t.unitName}</h1>
        <p className="text-slate-600">For {t.tenantName} · {D(t.rentGmd)} every {periodOf(t.period).every}</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <RentStatus pos={pos} ended={ended} />
        <p className="mt-3 text-lg">
          {pos.balance > 0 ? <>You owe <strong className="text-red-700">{D(pos.balance)}</strong>.</> : pos.balance < 0 ? <>You are <strong className="text-emerald-700">{D(-pos.balance)}</strong> in credit.</> : <>Nothing is owed.</>}
          {!ended && pos.nextDue && <> Next rent: <strong>{D(pos.nextDue.amount)}</strong> on {fmtDay(pos.nextDue.date)}.</>}
        </p>
        {t.agent.phone && (
          <a href={whatsappLink(t.agent.phone, `Hello, this is ${t.tenantName} at ${t.unitName}.`)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block rounded-md bg-[#25D366] px-4 py-2 text-sm font-semibold text-white">
            WhatsApp {landlord}
          </a>
        )}
        <p className="mt-3 text-xs text-slate-500">Pay your landlord the usual way. They record each payment and you get a receipt on WhatsApp.</p>
      </div>

      {!ended && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">Report a repair</h2>
          <TenantRepairForm token={t.token} />
        </section>
      )}

      {repairs.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-2 font-semibold">Your repairs</h2>
          <ul className="divide-y divide-slate-100">
            {repairs.map((r) => (
              <li key={r.id} className="py-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${REPAIR_STATUS[r.status]?.badge}`}>{REPAIR_STATUS[r.status]?.label}</span>{" "}
                <span className="font-medium">{r.title}</span> <span className="text-xs text-slate-500">· {fmtDay(r.createdAt)}</span>
                {r.landlordNote && <p className="mt-1 text-sm text-slate-700">{landlord}: {r.landlordNote}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white">
        <h2 className="p-5 pb-2 font-semibold">Statement</h2>
        {lines.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-500">Nothing yet. The first rent is due on {fmtDay(t.startDate)}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">What</th><th className="px-3 py-2 text-right">Rent due</th><th className="px-3 py-2 text-right">Paid</th><th className="px-3 py-2 text-right">Balance</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l) => (
                  <tr key={l.id} className={l.upcoming ? "text-slate-400" : ""}>
                    <td className="whitespace-nowrap px-3 py-2">{fmtDay(l.date)}</td>
                    <td className="px-3 py-2">
                      {l.label}{l.upcoming ? " (upcoming)" : ""}
                      {l.receiptNo && <> · <Link href={`/tenant/${t.token}/receipt/${l.receiptNo}`} className="text-brand-700 hover:underline">Receipt {l.receiptNo}</Link></>}
                    </td>
                    <td className="px-3 py-2 text-right">{l.charge ? D(l.charge) : ""}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{l.payment ? D(l.payment) : ""}</td>
                    <td className={`px-3 py-2 text-right font-medium ${l.balance > 0 ? "text-red-700" : ""}`}>{l.upcoming ? "" : D(l.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="text-center text-xs text-slate-400">This page is private to you. Don&apos;t share the link. Kept by {landlord} on Gambia Homes.</p>
    </div>
  );
}
