import Link from "next/link";
import { db } from "@/lib/db";
import { D, ensureChargesFor, fmtDay, periodOf, rentPosition, startOfDay, type RentPosition } from "@/lib/rentals";

/** One line on where a tenant stands, for lists and headers. */
export function RentStatus({ pos, ended }: { pos: RentPosition; ended?: boolean }) {
  if (pos.balance > 0 && pos.overdueSince) {
    return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Owes {D(pos.balance)} · {pos.daysLate} day{pos.daysLate === 1 ? "" : "s"} late</span>;
  }
  if (ended) return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{pos.balance < 0 ? `Ended · in credit ${D(-pos.balance)}` : "Ended · settled"}</span>;
  return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">{pos.paidUntil ? `Paid until ${fmtDay(pos.paidUntil)}` : "Paid up"}</span>;
}

/** Agent portal → Rentals: every tenancy with where the rent stands, and open repairs. */
export async function RentalsTab({ agentId, showEnded }: { agentId: string; showEnded: boolean }) {
  const tenancies = await db.tenancy.findMany({ where: { agentId }, orderBy: [{ status: "asc" }, { unitName: "asc" }] });
  await ensureChargesFor(tenancies);
  const ids = tenancies.map((t) => t.id);
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const [charges, payments, repairs] = await Promise.all([
    db.rentCharge.findMany({ where: { tenancyId: { in: ids } }, select: { tenancyId: true, dueDate: true, amountGmd: true } }),
    db.rentPayment.findMany({ where: { tenancyId: { in: ids } }, select: { tenancyId: true, amountGmd: true, paidAt: true, method: true } }),
    db.repair.groupBy({ by: ["tenancyId"], where: { tenancyId: { in: ids }, status: { in: ["REPORTED", "IN_PROGRESS"] } }, _count: true }),
  ]);
  const rows = tenancies.map((t) => ({
    t,
    pos: rentPosition(t, charges.filter((c) => c.tenancyId === t.id), payments.filter((p) => p.tenancyId === t.id)),
    openRepairs: repairs.find((r) => r.tenancyId === t.id)?._count ?? 0,
  }));
  const active = rows.filter((r) => r.t.status === "ACTIVE");
  const today = startOfDay();
  const dueThisMonth = charges.filter((c) => c.dueDate >= monthStart && c.dueDate <= today && active.some((r) => r.t.id === c.tenancyId)).reduce((s, c) => s + c.amountGmd, 0);
  const collected = payments.filter((p) => p.paidAt >= monthStart && p.method !== "OPENING").reduce((s, p) => s + p.amountGmd, 0);
  const owed = active.reduce((s, r) => s + Math.max(0, r.pos.balance), 0);
  const late = active.filter((r) => r.pos.overdueSince).length;
  const openRepairs = active.reduce((s, r) => s + r.openRepairs, 0);
  const shown = showEnded ? rows : active;
  const ended = rows.length - active.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="font-semibold">Your rentals</h2>
          <p className="text-sm text-slate-600">Track rent, send receipts and reminders on WhatsApp, and handle repairs. Each tenant gets a private link to their statement and can report repairs there.</p>
        </div>
        <Link href="/agent/rentals/new" className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Add a tenancy</Link>
      </div>
      {rows.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["Tenancies", String(active.length)],
            ["Rent due this month", D(dueThisMonth)],
            ["Collected this month", D(collected)],
            ["Owed now", D(owed), owed > 0 ? "text-red-700" : ""],
            ["Open repairs", String(openRepairs), openRepairs > 0 ? "text-amber-700" : ""],
          ].map(([k, v, c]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-white p-4">
              <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
              <dd className={`text-xl font-bold ${c ?? ""}`}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {late > 0 && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{late} tenant{late === 1 ? " is" : "s are"} behind with rent. They get a WhatsApp reminder automatically 3 days after the due date; you can also message them from the tenancy page.</p>}
      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No tenancies yet. Add your first one to start tracking rent.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr><th className="px-3 py-2">Property</th><th className="px-3 py-2">Tenant</th><th className="px-3 py-2">Rent</th><th className="px-3 py-2">Rent status</th><th className="px-3 py-2">Repairs</th><th className="px-3 py-2"></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map(({ t, pos, openRepairs: n }) => (
                <tr key={t.id} className={t.status === "ENDED" ? "text-slate-500" : ""}>
                  <td className="px-3 py-2 font-medium">{t.unitName}</td>
                  <td className="px-3 py-2">{t.tenantName}<p className="text-xs text-slate-500">{t.tenantPhone}</p></td>
                  <td className="px-3 py-2">{D(t.rentGmd)} / {periodOf(t.period).every}</td>
                  <td className="px-3 py-2"><RentStatus pos={pos} ended={t.status === "ENDED"} /></td>
                  <td className="px-3 py-2">{n > 0 ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{n} open</span> : <span className="text-slate-400">None</span>}</td>
                  <td className="px-3 py-2 text-right"><Link href={`/agent/rentals/${t.id}`} className="font-medium text-brand-700 hover:underline">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ended > 0 && (
        <Link href={showEnded ? "/agent?tab=rentals" : "/agent?tab=rentals&ended=1"} className="text-sm text-brand-700 hover:underline">
          {showEnded ? "Hide ended tenancies" : `Show ${ended} ended tenanc${ended === 1 ? "y" : "ies"}`}
        </Link>
      )}
    </div>
  );
}
