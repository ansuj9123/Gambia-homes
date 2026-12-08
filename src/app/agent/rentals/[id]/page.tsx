import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { whatsappLink } from "@/lib/format";
import { DEPOSIT_STATUS, D, REPAIR_PRIORITY, REPAIR_STATUS, dayInput, ensureCharges, fmtDay, landlordName, periodOf, rentPosition, statement, tenantUrl } from "@/lib/rentals";
import { deletePayment, newTenantLink } from "@/app/rental-actions";
import { AddRepairForm, ConfirmSubmit, CopyButton, EndTenancyForm, PaymentForm, RepairUpdateForm, TenancyForm } from "@/components/RentalForms";
import { RentStatus } from "@/components/RentalsTab";

export const metadata: Metadata = { title: "Tenancy — Gambia Homes", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> };

export default async function TenancyPage({ params, searchParams }: Props) {
  const session = await auth();
  const { id } = await params;
  if (!session?.user) redirect(`/signin?callbackUrl=/agent/rentals/${id}`);
  const { created } = await searchParams;
  const found = await db.tenancy.findUnique({ where: { id }, include: { agent: true } });
  if (!found) notFound();
  if (session.user.role !== "ADMIN" && (await currentAgent())?.id !== found.agentId) notFound();
  await ensureCharges(found);
  const [charges, payments, repairs, listings] = await Promise.all([
    db.rentCharge.findMany({ where: { tenancyId: id }, orderBy: { dueDate: "asc" } }),
    db.rentPayment.findMany({ where: { tenancyId: id }, orderBy: { paidAt: "asc" } }),
    db.repair.findMany({ where: { tenancyId: id }, orderBy: [{ createdAt: "desc" }] }),
    db.property.findMany({ where: { agentId: found.agentId, estateId: null }, select: { id: true, title: true, area: true, priceGmd: true, status: true }, orderBy: { title: "asc" } }),
  ]);
  const t = found;
  const pos = rentPosition(t, charges, payments);
  const lines = statement(charges, payments).reverse();
  const link = tenantUrl(t.token);
  const owed = Math.max(0, pos.balance);
  const ended = t.status === "ENDED";
  const repairCost = repairs.reduce((s, r) => s + (r.costGmd ?? 0), 0);
  const openRepairs = repairs.filter((r) => r.status === "REPORTED" || r.status === "IN_PROGRESS");
  const firstName = t.tenantName.split(" ")[0];
  const shareText = `Hello ${firstName}, this is ${landlordName(t.agent)}. Here is your rent statement for ${t.unitName}. You can see what's paid, download receipts and report repairs here: ${link}`;
  const chaseText = `Hello ${firstName}, this is ${landlordName(t.agent)}. Your rent for ${t.unitName} is overdue: ${D(owed)} is owed${pos.overdueSince ? ` since ${fmtDay(pos.overdueSince)}` : ""}. Please pay as soon as you can. Statement: ${link}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <Link href="/agent?tab=rentals" className="text-sm text-slate-500 hover:underline">← Back to your rentals</Link>
      {created && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Tenancy added. Send {firstName} their private link below so they can see their statement and report repairs.</p>}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t.unitName}</h1>
          <p className="text-slate-600">
            {t.tenantName} · <a href={`tel:${t.tenantPhone}`} className="hover:underline">{t.tenantPhone}</a>{t.tenantEmail ? ` · ${t.tenantEmail}` : ""}
          </p>
          <p className="text-sm text-slate-600">
            {D(t.rentGmd)} every {periodOf(t.period).every} from {fmtDay(t.startDate)}
            {t.leaseEnd ? ` · lease ends ${fmtDay(t.leaseEnd)}` : ""}
            {t.depositGmd ? ` · deposit ${D(t.depositGmd)} (${DEPOSIT_STATUS[t.depositStatus ?? "HELD"]?.toLowerCase()})` : ""}
            {ended && t.endedAt ? ` · ended ${fmtDay(t.endedAt)}` : ""}
          </p>
        </div>
        <div className="text-right">
          <RentStatus pos={pos} ended={ended} />
          {!ended && pos.nextDue && <p className="mt-1 text-sm text-slate-600">Next rent: {D(pos.nextDue.amount)} on {fmtDay(pos.nextDue.date)}</p>}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Rent charged so far", D(pos.charged)],
          ["Paid so far", D(pos.paid)],
          [pos.balance >= 0 ? "Owed" : "In credit", D(Math.abs(pos.balance)), pos.balance > 0 ? "text-red-700" : "text-emerald-700"],
          ["Spent on repairs", D(repairCost)],
        ].map(([k, v, c]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-white p-4">
            <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
            <dd className={`text-xl font-bold ${c ?? ""}`}>{v}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Tenant&apos;s private link</h2>
        <p className="text-sm text-slate-600">
          {firstName} can open this without an account to see their statement and receipts and report repairs. Anyone with the link can see it, so only send it to the tenant.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="max-w-full truncate rounded bg-slate-100 px-2 py-1 text-xs">{link}</code>
          <CopyButton text={link} />
          <a href={whatsappLink(t.tenantPhone, shareText)} target="_blank" rel="noopener noreferrer" className="rounded-md bg-[#25D366] px-3 py-1.5 text-sm font-semibold text-white">Send on WhatsApp</a>
          {!ended && owed > 0 && pos.overdueSince && (
            <a href={whatsappLink(t.tenantPhone, chaseText)} target="_blank" rel="noopener noreferrer" className="rounded-md px-3 py-1.5 text-sm font-semibold text-red-700 ring-1 ring-red-300">Ask for the overdue rent</a>
          )}
          <form action={newTenantLink}>
            <input type="hidden" name="tenancyId" value={t.id} />
            <ConfirmSubmit message="Make a new link? The old link stops working, so send the new one to the tenant." className="rounded-md px-3 py-1.5 text-sm text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50">Make a new link</ConfirmSubmit>
          </form>
        </div>
      </section>

      {!ended && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Record a payment</h2>
          <PaymentForm tenancyId={t.id} suggested={owed || t.rentGmd} />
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
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">What</th><th className="px-3 py-2 text-right">Rent due</th><th className="px-3 py-2 text-right">Paid</th><th className="px-3 py-2 text-right">Balance</th><th className="px-3 py-2"></th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l) => (
                  <tr key={l.id} className={l.upcoming ? "text-slate-400" : ""}>
                    <td className="whitespace-nowrap px-3 py-2">{fmtDay(l.date)}</td>
                    <td className="px-3 py-2">{l.label}{l.upcoming ? " (upcoming)" : ""}{l.receiptNo ? <span className="ml-1 text-xs text-slate-500">· {l.receiptNo}</span> : null}</td>
                    <td className="px-3 py-2 text-right">{l.charge ? D(l.charge) : ""}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{l.payment ? D(l.payment) : ""}</td>
                    <td className={`px-3 py-2 text-right font-medium ${l.balance > 0 ? "text-red-700" : ""}`}>{l.upcoming ? "" : D(l.balance)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {l.kind === "PAYMENT" && (
                        <span className="flex justify-end gap-3">
                          <Link href={`/tenant/${t.token}/receipt/${l.receiptNo}`} target="_blank" className="text-brand-700 hover:underline">Receipt</Link>
                          <form action={deletePayment}>
                            <input type="hidden" name="tenancyId" value={t.id} />
                            <input type="hidden" name="paymentId" value={l.id} />
                            <ConfirmSubmit message={`Delete this payment of ${D(l.payment)}? Only do this if it was recorded by mistake.`} className="text-red-700 hover:underline">Delete</ConfirmSubmit>
                          </form>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Repairs {openRepairs.length > 0 && <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{openRepairs.length} open</span>}</h2>
        {repairs.length === 0 ? (
          <p className="text-sm text-slate-500">No repairs yet. Repairs the tenant reports from their link appear here, and you get a WhatsApp message.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {repairs.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${REPAIR_STATUS[r.status]?.badge}`}>{REPAIR_STATUS[r.status]?.label}</span>
                  {r.priority !== "NORMAL" && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.priority === "URGENT" ? "bg-red-600 text-white" : "bg-slate-100"}`}>{REPAIR_PRIORITY[r.priority]}</span>}
                  <span className="font-medium">{r.title}</span>
                  <span className="text-xs text-slate-500">
                    {r.reportedBy === "TENANT" ? "Reported by the tenant" : "Added by you"} on {fmtDay(r.createdAt)}{r.resolvedAt ? ` · closed ${fmtDay(r.resolvedAt)}` : ""}
                  </span>
                </div>
                {r.details && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{r.details}</p>}
                <RepairUpdateForm repair={r} />
              </li>
            ))}
          </ul>
        )}
        <details className="rounded-lg border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-medium">Add a repair or job yourself</summary>
          <div className="mt-3"><AddRepairForm tenancyId={t.id} /></div>
        </details>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Tenancy details</h2>
        <TenancyForm
          tenancy={{ ...t, startDate: dayInput(t.startDate), leaseEnd: dayInput(t.leaseEnd) }}
          listings={listings}
        />
        <p className="text-xs text-slate-500">Changing the start date or how often rent is paid rebuilds the rent schedule. Payments stay as they are.</p>
        {!ended && <div className="border-t border-slate-100 pt-4"><EndTenancyForm tenancyId={t.id} depositGmd={t.depositGmd} /></div>}
        {ended && t.depositNote && <p className="text-sm text-slate-600">Deposit note: {t.depositNote}</p>}
      </section>
    </div>
  );
}
