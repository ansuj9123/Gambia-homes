import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { ENQUIRY_KINDS, TRUST_LEVELS, TYPES, labelFor } from "@/lib/constants";
import { formatMoney, rentSuffix } from "@/lib/format";
import { updateListing, updateVerificationStatus } from "@/app/actions";
import { STAFF_ROLES } from "@/lib/verification";
import { TeamRoleForm } from "@/components/VerificationForms";
import { caseRef, purchaseStatus } from "@/lib/purchases";
import { decideAfrimoneyPayment } from "@/app/payment-actions";
import { AGENT_PRODUCTS, isAgentProduct } from "@/lib/constants";
import { expireBoosts, fmtDate } from "@/lib/agent-plans";
import { moderateReview } from "@/app/agent-profile-actions";
import { BASIS_LABEL } from "@/lib/agents";
import { decideEstate } from "@/app/estate-actions";
import { ESTATE_STATUS, estateSummaries } from "@/lib/estates";

export const metadata: Metadata = { title: "Admin — Gambia Homes" };
export const dynamic = "force-dynamic";

type Tab = "pending" | "estates" | "live" | "purchases" | "verifications" | "enquiries" | "reports" | "messages" | "reviews" | "plans" | "team";
const TABS: { id: Tab; label: string }[] = [
  { id: "pending", label: "Pending listings" },
  { id: "estates", label: "Estates" },
  { id: "live", label: "Live listings" },
  { id: "purchases", label: "Purchases" },
  { id: "verifications", label: "Verification orders" },
  { id: "enquiries", label: "Enquiries" },
  { id: "reports", label: "Scam reports" },
  { id: "messages", label: "Messages sent" },
  { id: "reviews", label: "Reviews" },
  { id: "plans", label: "Agent plans" },
  { id: "team", label: "Team" },
];

const when = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const cell = "px-3 py-2 align-top";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/signin?callbackUrl=/admin");
  if (session.user.role !== "ADMIN") notFound();

  const requested = (await searchParams).tab;
  const tab = TABS.find((t) => t.id === requested)?.id ?? "pending";

  const [pendingCount, verifCount, reportCount, purchaseCount, plansCount, estateCount] = await Promise.all([
    // Estate plots are reviewed with their estate on the Estates tab.
    db.property.count({ where: { status: "PENDING", estateId: null } }),
    db.verificationOrder.count({ where: { OR: [{ status: { not: "COMPLETE" } }, { payments: { some: { provider: "afrimoney", status: "PENDING" } } }] } }),
    db.scamReport.count(),
    // Needs an admin: no lawyer yet, or bank details waiting for the second check.
    db.purchaseCase.count({ where: { OR: [{ status: "REQUESTED" }, { status: "ACTIVE", accountNumber: { not: null }, paymentDetailsConfirmedAt: null }] } }),
    db.payment.count({ where: { agentOrderId: { not: null }, provider: "afrimoney", status: "PENDING" } }),
    // Estates waiting for approval, or live estates with new plots to approve.
    db.estate.count({ where: { OR: [{ status: "PENDING" }, { status: "LIVE", plots: { some: { status: "PENDING" } } }] } }),
  ]);
  const badge: Partial<Record<Tab, number>> = { pending: pendingCount, purchases: purchaseCount, verifications: verifCount, reports: reportCount, plans: plansCount, estates: estateCount };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-bold">Operations</h1>
      <nav className="my-4 flex flex-wrap gap-2 text-sm">
        {TABS.map((t) => (
          <Link key={t.id} href={`/admin?tab=${t.id}`} className={`rounded-full px-3 py-1.5 ${tab === t.id ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>
            {t.label}
            {badge[t.id] ? <span className="ml-1.5 rounded-full bg-red-600 px-1.5 text-xs text-white">{badge[t.id]}</span> : null}
          </Link>
        ))}
      </nav>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {tab === "pending" || tab === "live" ? <Listings status={tab === "pending" ? "PENDING" : "LIVE"} /> : null}
        {tab === "estates" ? <Estates /> : null}
        {tab === "purchases" ? <Purchases /> : null}
        {tab === "verifications" ? <Verifications /> : null}
        {tab === "enquiries" ? <Enquiries /> : null}
        {tab === "reports" ? <Reports /> : null}
        {tab === "messages" ? <Messages /> : null}
        {tab === "reviews" ? <Reviews /> : null}
        {tab === "plans" ? <AgentPlans /> : null}
        {tab === "team" ? <Team /> : null}
      </div>
    </div>
  );
}

async function Estates() {
  const estates = await db.estate.findMany({ include: { agent: true }, orderBy: [{ status: "desc" }, { updatedAt: "desc" }], take: 200 });
  if (estates.length === 0) return <p className="p-6 text-slate-500">No estates yet.</p>;
  // PENDING first, then LIVE, REJECTED, CLOSED.
  const order = ["PENDING", "LIVE", "REJECTED", "CLOSED"];
  estates.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const sums = await estateSummaries(estates.map((e) => e.id));
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
        <tr><th className={cell}>Estate</th><th className={cell}>Developer</th><th className={cell}>Plots</th><th className={cell}>Status</th><th className={cell}>Review</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {estates.map((e) => {
          const s = sums.get(e.id)!;
          return (
            <tr key={e.id}>
              <td className={cell}>
                <p className="font-medium">{e.name}</p>
                <p className="text-xs text-slate-500">{e.area}, {e.region} · {e.lat.toFixed(5)}, {e.lng.toFixed(5)}</p>
                <p className="mt-1 text-xs"><Link href={`/agent/estates/${e.id}`} className="text-brand-700 hover:underline">Dashboard</Link> · <Link href={`/estates/${e.slug}`} className="text-brand-700 hover:underline">Public page</Link></p>
              </td>
              <td className={cell}>{e.agent.agency ?? e.agent.name}<p className="text-xs text-slate-500">{e.agent.phone}</p></td>
              <td className={cell}>{s.total} plot{s.total === 1 ? "" : "s"}<p className="text-xs text-slate-500">{s.available} available · {s.reserved} reserved · {s.sold} sold{s.pending ? ` · ${s.pending} awaiting approval` : ""}</p></td>
              <td className={cell}><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.status === "LIVE" ? "bg-emerald-100 text-emerald-800" : e.status === "PENDING" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>{ESTATE_STATUS[e.status] ?? e.status}</span><p className="mt-1 text-xs text-slate-500">{TRUST_LEVELS[e.trustLevel]?.label}</p></td>
              <td className={cell}>
                {e.status !== "CLOSED" && (e.status !== "LIVE" || s.pending > 0) && (
                  <form action={decideEstate} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="estateId" value={e.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <select name="trustLevel" defaultValue={e.trustLevel} aria-label={`Trust level for ${e.name}`} className="rounded border border-slate-300 px-2 py-1 text-xs">
                      {TRUST_LEVELS.map((t) => <option key={t.level} value={t.level}>{t.label}</option>)}
                    </select>
                    <button className="rounded bg-emerald-600 px-2 py-1 text-xs font-medium text-white">{e.status === "LIVE" ? `Approve ${s.pending} new plot${s.pending === 1 ? "" : "s"}` : "Approve estate"}</button>
                  </form>
                )}
                {e.status === "PENDING" && (
                  <form action={decideEstate} className="mt-2">
                    <input type="hidden" name="estateId" value={e.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <button className="rounded bg-red-600 px-2 py-1 text-xs font-medium text-white">Reject</button>
                  </form>
                )}
                {e.status === "LIVE" && (
                  <form action={decideEstate} className="mt-2">
                    <input type="hidden" name="estateId" value={e.id} />
                    <input type="hidden" name="decision" value="close" />
                    <button className="rounded px-2 py-1 text-xs font-medium text-red-700 ring-1 ring-red-300">Take estate down</button>
                  </form>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

async function Listings({ status }: { status: "PENDING" | "LIVE" }) {
  const rows = await db.property.findMany({ where: { status, estateId: null }, include: { agent: true }, orderBy: { createdAt: "desc" }, take: 200 });
  if (rows.length === 0) return <p className="p-6 text-slate-500">Nothing here.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
        <tr><th className={cell}>Listing</th><th className={cell}>Lister</th><th className={cell}>Price</th><th className={cell}>Review</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((p) => (
          <tr key={p.id}>
            <td className={cell}>
              <p className="font-medium">{p.title}</p>
              <p className="text-slate-500">{labelFor(TYPES, p.type)} · {p.area} · {when(p.createdAt)}</p>
              <p className="mt-1 max-w-md text-slate-600 line-clamp-2">{p.description}</p>
              <span className="flex gap-3">
                <Link href={`/admin/listings/${p.id}`} className="text-brand-700 hover:underline">Photos &amp; details ({JSON.parse(p.photos || "[]").length})</Link>
                {status === "LIVE" && <Link href={`/property/${p.slug}`} className="text-brand-700 hover:underline">View</Link>}
              </span>
            </td>
            <td className={cell}>
              <p>{p.agent.agency ?? p.agent.name}</p>
              <p className="text-slate-500">{p.agent.phone}</p>
              <p className="text-xs">{p.agent.verified ? "ID verified" : "Not verified"}</p>
            </td>
            <td className={cell}>{formatMoney(p.priceGmd, "GMD")}{rentSuffix(p.rentPeriod)}</td>
            <td className={cell}>
              <form action={updateListing} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={p.id} />
                <select name="status" defaultValue={p.status === "PENDING" ? "LIVE" : p.status} className="rounded border border-slate-300 px-2 py-1">
                  <option value="LIVE">Live</option>
                  <option value="PENDING">Pending</option>
                  <option value="REJECTED">Rejected</option>
                </select>
                <select name="trustLevel" defaultValue={p.trustLevel} className="rounded border border-slate-300 px-2 py-1">
                  {TRUST_LEVELS.map((t) => <option key={t.level} value={t.level}>{t.level} · {t.label}</option>)}
                </select>
                <label className="flex items-center gap-1"><input type="checkbox" name="featured" defaultChecked={p.featured} /> Featured</label>
                <button className="rounded bg-slate-900 px-3 py-1 text-white">Save</button>
              </form>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function Purchases() {
  const rows = await db.purchaseCase.findMany({
    include: { property: { select: { title: true, area: true } }, lawyer: { select: { name: true, email: true } } },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: 200,
  });
  if (rows.length === 0) return <p className="p-6 text-slate-500">No assisted purchases yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
        <tr><th className={cell}>Case</th><th className={cell}>Buyer</th><th className={cell}>Lawyer</th><th className={cell}>Status</th><th className={cell}>Needs you</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => {
          const needs = r.status === "REQUESTED" ? "Assign a lawyer" : r.status === "ACTIVE" && r.accountNumber && !r.paymentDetailsConfirmedAt ? "Check bank details" : "";
          return (
            <tr key={r.id}>
              <td className={cell}><Link href={`/purchases/${r.id}`} className="font-medium text-brand-700 hover:underline">{caseRef(r.id)}</Link><p className="text-slate-500">{r.property.title} · {r.property.area}</p></td>
              <td className={cell}>{r.name}<p className="text-slate-500">{r.country ?? ""}</p></td>
              <td className={cell}>{r.lawyer ? r.lawyer.name ?? r.lawyer.email : "—"}</td>
              <td className={cell}>{purchaseStatus(r.status, r.stage)}</td>
              <td className={cell}>{needs && <span className="rounded bg-red-600 px-1.5 py-0.5 text-xs font-medium text-white">{needs}</span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

async function Verifications() {
  const rows = await db.verificationOrder.findMany({
    include: { property: true, payments: { orderBy: { createdAt: "desc" }, take: 1 } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  if (rows.length === 0) return <p className="p-6 text-slate-500">No verification orders yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
        <tr><th className={cell}>Buyer</th><th className={cell}>Property</th><th className={cell}>Report</th><th className={cell}>Payment</th><th className={cell}>Status</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((v) => (
          <tr key={v.id}>
            <td className={cell}><p className="font-medium">{v.name}</p><p className="text-slate-500">{v.email}{v.country ? ` · ${v.country}` : ""}</p><p className="text-xs text-slate-500">{when(v.createdAt)}</p></td>
            <td className={cell}>
              <Link href={`/property/${v.property.slug}`} className="text-brand-700 hover:underline">{v.property.title}</Link>
              <p><Link href={`/admin/verifications/${v.id}`} className="font-semibold text-slate-900 hover:underline">Open case →</Link></p>
              <p className="text-xs text-slate-500">
                {[v.registrySearchedAt && "registry ✓", v.siteVisitedAt && "site ✓", v.surveyedAt && "survey ✓"].filter(Boolean).join(" · ") || "no checks recorded yet"}
              </p>
            </td>
            <td className={cell}>{v.level === "FULL" ? "Full" : "Basic"} · £{v.priceGbp}</td>
            <td className={cell}>
              {v.payments[0] ? (
                <>
                  <span className={`rounded px-1.5 text-xs font-medium ${v.payments[0].status === "PAID" ? "bg-emerald-100 text-emerald-800" : v.payments[0].status === "REFUNDED" ? "bg-amber-100 text-amber-900" : "bg-slate-100"}`}>
                    {v.payments[0].status}
                  </span>
                  <p className="mt-1 text-xs text-slate-500">{v.payments[0].provider === "stripe" ? "Card" : v.payments[0].provider === "wave" ? "Wave" : "Afrimoney"}{v.payments[0].currency === "gmd" ? ` · D${(v.payments[0].amount / 100).toLocaleString("en-GB")}` : ""}</p>
                  {v.payments[0].providerPaymentId && <p className="font-mono text-xs text-slate-500">{v.payments[0].providerPaymentId}</p>}
                  {v.payments[0].payerPhone && <p className="text-xs text-slate-500">from {v.payments[0].payerPhone}</p>}
                  {v.payments[0].provider === "afrimoney" && v.payments[0].status === "PENDING" && (
                    // One form per choice, with the choice in a hidden field: a button's own value isn't reliably sent.
                    <div className="mt-2 flex flex-wrap gap-1">
                      <form action={decideAfrimoneyPayment}>
                        <input type="hidden" name="paymentId" value={v.payments[0].id} />
                        <input type="hidden" name="decision" value="accept" />
                        <button className="rounded bg-emerald-600 px-2 py-1 text-xs font-medium text-white">Confirm received</button>
                      </form>
                      <form action={decideAfrimoneyPayment}>
                        <input type="hidden" name="paymentId" value={v.payments[0].id} />
                        <input type="hidden" name="decision" value="reject" />
                        <button className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-700">Not found</button>
                      </form>
                    </div>
                  )}
                </>
              ) : (
                <span className="text-xs text-slate-500">Not started</span>
              )}
            </td>
            <td className={cell}>
              {v.status === "COMPLETE" ? (
                <span className="rounded bg-emerald-100 px-1.5 text-xs font-medium text-emerald-800">Report published</span>
              ) : (
                // Manual override for payments taken outside Stripe (e.g. bank transfer). Completing happens by publishing a report.
                <form action={updateVerificationStatus} className="flex gap-2">
                  <input type="hidden" name="id" value={v.id} />
                  <select name="status" defaultValue={v.status} className="rounded border border-slate-300 px-2 py-1">
                    <option value="AWAITING_PAYMENT">Awaiting payment</option>
                    <option value="IN_PROGRESS">Paid, checks in progress</option>
                  </select>
                  <button className="rounded bg-slate-900 px-3 py-1 text-white">Save</button>
                </form>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function Enquiries() {
  const rows = await db.enquiry.findMany({ include: { property: true }, orderBy: { createdAt: "desc" }, take: 200 });
  if (rows.length === 0) return <p className="p-6 text-slate-500">No enquiries yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
        <tr><th className={cell}>From</th><th className={cell}>Property</th><th className={cell}>Message</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((e) => (
          <tr key={e.id}>
            <td className={cell}><p className="font-medium">{e.name}</p><p className="text-slate-500">{e.email}</p><p className="text-slate-500">{[e.phone, e.country].filter(Boolean).join(" · ")}</p><p className="text-xs text-slate-500">{when(e.createdAt)}</p></td>
            <td className={cell}><Link href={`/property/${e.property.slug}`} className="text-brand-700 hover:underline">{e.property.title}</Link></td>
            <td className={cell}><span className="mr-1 rounded bg-slate-100 px-1.5 text-xs">{labelFor(ENQUIRY_KINDS, e.kind)}</span>{e.message}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function Reports() {
  const rows = await db.scamReport.findMany({ include: { property: true }, orderBy: { createdAt: "desc" }, take: 200 });
  if (rows.length === 0) return <p className="p-6 text-slate-500">No scam reports.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
        <tr><th className={cell}>Property</th><th className={cell}>Reason</th><th className={cell}>Reporter</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={cell}><Link href={`/property/${r.property.slug}`} className="text-brand-700 hover:underline">{r.property.title}</Link><p className="text-xs text-slate-500">{when(r.createdAt)}</p></td>
            <td className={cell}>{r.reason}</td>
            <td className={cell}>{r.contact ?? "Anonymous"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function Messages() {
  const rows = await db.notification.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  if (rows.length === 0) return <p className="p-6 text-slate-500">No messages yet. Enquiries create an agent alert and a buyer receipt.</p>;
  const style: Record<string, string> = { SENT: "bg-emerald-100 text-emerald-800", LOGGED: "bg-slate-100 text-slate-700", FAILED: "bg-red-100 text-red-800" };
  return (
    <>
      <p className="border-b border-slate-100 px-3 py-2 text-xs text-slate-500">
        LOGGED = recorded but not sent, because no provider is configured (set SMTP_URL for email). WhatsApp needs the WhatsApp Business Platform.
      </p>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          <tr><th className={cell}>When</th><th className={cell}>To</th><th className={cell}>Message</th><th className={cell}>Status</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((n) => (
            <tr key={n.id}>
              <td className={`${cell} whitespace-nowrap`}>{when(n.createdAt)}</td>
              <td className={cell}><span className="rounded bg-slate-100 px-1.5 text-xs">{n.channel}</span> {n.to}<p className="text-xs text-slate-500">{n.kind}</p></td>
              <td className={cell}>
                <details>
                  <summary className="cursor-pointer">{n.subject ?? n.body.slice(0, 80)}</summary>
                  <pre className="mt-2 max-w-xl whitespace-pre-wrap font-sans text-xs text-slate-700">{n.body}</pre>
                </details>
              </td>
              <td className={cell}><span className={`rounded px-1.5 text-xs font-medium ${style[n.status] ?? ""}`}>{n.status}</span>{n.error && <p className="text-xs text-red-700">{n.error}</p>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

async function Team() {
  const staff = await db.user.findMany({
    where: { role: { in: ["ADMIN", "FIELD_AGENT", "LAWYER", "SURVEYOR"] } },
    select: { id: true, name: true, email: true, phone: true, role: true, _count: { select: { fieldCases: true, lawyerCases: true, surveyorCases: true } } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
  const label = (r: string) => (r === "ADMIN" ? "Admin" : STAFF_ROLES.find((s) => s.value === r)?.label ?? r);
  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="mb-2 text-sm text-slate-600">
          Give a role to someone who already has an account (they sign up first with email or phone). Field agents, lawyers and
          surveyors only see the cases you assign them, under <strong>Work</strong>.
        </p>
        <TeamRoleForm roles={STAFF_ROLES} />
      </div>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          <tr><th className={cell}>Person</th><th className={cell}>Role</th><th className={cell}>Cases assigned</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {staff.map((u) => (
            <tr key={u.id}>
              <td className={cell}><p className="font-medium">{u.name ?? "—"}</p><p className="text-slate-500">{[u.email, u.phone].filter(Boolean).join(" · ")}</p></td>
              <td className={cell}>{label(u.role)}</td>
              <td className={cell}>{u._count.fieldCases + u._count.lawyerCases + u._count.surveyorCases}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Reviews() {
  const rows = await db.agentReview.findMany({
    include: { agent: { select: { name: true, agency: true, slug: true } }, user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  if (rows.length === 0) return <p className="p-6 text-slate-500">No reviews yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
        <tr><th className={cell}>Agent</th><th className={cell}>Review</th><th className={cell}>By</th><th className={cell}>Status</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={cell}>{r.agent.slug ? <Link href={`/agents/${r.agent.slug}`} className="text-brand-700 hover:underline">{r.agent.agency ?? r.agent.name}</Link> : r.agent.agency ?? r.agent.name}</td>
            <td className={cell}><p className="font-medium text-amber-600">{"★".repeat(r.rating)}<span className="text-slate-300">{"★".repeat(5 - r.rating)}</span></p><p className="max-w-md whitespace-pre-line text-slate-700">{r.body}</p>{r.reply && <p className="mt-1 text-xs text-slate-500">Agent replied: {r.reply}</p>}</td>
            <td className={cell}>{r.user.name ?? "—"}<p className="text-slate-500">{r.user.email}</p><p className="text-xs text-emerald-700">{BASIS_LABEL[r.basis]}</p><p className="text-xs text-slate-500">{when(r.createdAt)}</p></td>
            <td className={cell}>
              <form action={moderateReview} className="space-y-1">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="action" value={r.status === "PUBLISHED" ? "hide" : "show"} />
                {r.status === "PUBLISHED" ? (
                  <>
                    <input name="reason" placeholder="Reason (shown to the reviewer)" aria-label="Reason for hiding" className="w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                    <button className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-700">Hide</button>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-slate-600">Hidden: {r.hiddenReason}</p>
                    <button className="rounded border border-slate-300 px-2 py-1 text-xs font-medium">Show again</button>
                  </>
                )}
              </form>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function AgentPlans() {
  await expireBoosts();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [toCheck, proAgents, featured, orders, paidThisMonth] = await Promise.all([
    db.payment.findMany({ where: { agentOrderId: { not: null }, provider: "afrimoney", status: "PENDING" }, include: { agentOrder: { include: { agent: true, property: { select: { title: true } } } } }, orderBy: { createdAt: "asc" } }),
    db.agent.findMany({ where: { plan: "PRO", planUntil: { gt: now } }, orderBy: { planUntil: "asc" } }),
    db.property.count({ where: { status: "LIVE", featured: true, featuredUntil: { not: null } } }),
    db.agentOrder.findMany({ include: { agent: true, property: { select: { title: true, slug: true } }, payments: { where: { status: "PAID" }, select: { provider: true, amount: true, currency: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.payment.findMany({ where: { agentOrderId: { not: null }, status: "PAID", paidAt: { gte: monthStart } }, select: { amount: true, currency: true } }),
  ]);
  const sum = (c: string) => paidThisMonth.filter((p) => p.currency === c).reduce((t, p) => t + p.amount, 0) / 100;
  const label = (p: string) => (p === "FEATURE_7_CREDIT" ? "Featured 7 days (Pro credit)" : isAgentProduct(p) ? AGENT_PRODUCTS[p].label : p);
  const name = (a: { agency: string | null; name: string }) => a.agency ?? a.name;
  return (
    <div className="space-y-6 p-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Pro agents", proAgents.length],
          ["Paid featured listings live", featured],
          ["Paid this month (card)", `£${sum("gbp").toLocaleString("en-GB")}`],
          ["Paid this month (mobile money)", `D${sum("gmd").toLocaleString("en-GB")}`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-slate-50 p-3"><dt className="text-xs uppercase text-slate-500">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>
        ))}
      </dl>

      {toCheck.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Afrimoney payments to check</h2>
          <ul className="space-y-2">
            {toCheck.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
                <span>
                  <strong>D{(p.amount / 100).toLocaleString("en-GB")}</strong> · transaction <span className="font-mono">{p.providerPaymentId}</span> from {p.payerPhone} · ref <span className="font-mono">{p.reference}</span>
                  <br />
                  {p.agentOrder && <>{name(p.agentOrder.agent)}: {label(p.agentOrder.product)}{p.agentOrder.property ? ` · ${p.agentOrder.property.title}` : ""}</>} · {when(p.createdAt)}
                </span>
                <span className="flex gap-1">
                  <form action={decideAfrimoneyPayment}><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="decision" value="accept" /><button className="rounded bg-emerald-600 px-2 py-1 text-xs font-medium text-white">Confirm received</button></form>
                  <form action={decideAfrimoneyPayment}><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="decision" value="reject" /><button className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-700">Not found</button></form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">Pro agents</h2>
        {proAgents.length === 0 ? <p className="text-sm text-slate-500">None yet.</p> : (
          <ul className="text-sm">
            {proAgents.map((a) => (
              <li key={a.id}>{a.slug ? <Link href={`/agents/${a.slug}`} className="text-brand-700 hover:underline">{name(a)}</Link> : name(a)} · until {fmtDate(a.planUntil!)} · {a.featureCredits} free features left</li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Orders</h2>
        {orders.length === 0 ? <p className="text-sm text-slate-500">No orders yet.</p> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className={cell}>Date</th><th className={cell}>Agent</th><th className={cell}>What</th><th className={cell}>Price</th><th className={cell}>Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className={cell}>{when(o.createdAt)}</td>
                  <td className={cell}>{name(o.agent)}</td>
                  <td className={cell}>{label(o.product)}{o.property && <> · <Link href={`/property/${o.property.slug}`} className="text-brand-700 hover:underline">{o.property.title}</Link></>}</td>
                  <td className={cell}>{o.priceGbp ? `£${o.priceGbp}` : "Free"}{o.payments[0] && <span className="text-slate-500"> · {o.payments[0].provider}{o.payments[0].currency === "gmd" ? ` D${(o.payments[0].amount / 100).toLocaleString("en-GB")}` : ""}</span>}</td>
                  <td className={cell}>{o.status === "PAID" ? `Paid${o.endsAt ? `, until ${fmtDate(o.endsAt)}` : ""}` : o.status === "AWAITING_PAYMENT" ? "Not paid" : o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
