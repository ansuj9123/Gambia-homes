import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { formatMoney } from "@/lib/format";
import { gpsToPolygon, parseGps } from "@/lib/geo";
import { ESTATE_STATUS, PLOT_STATUS, comparePlotNumbers, estateSummary } from "@/lib/estates";
import { expireBoosts } from "@/lib/agent-plans";
import { Map } from "@/components/MapLoader";
import type { MapPlot } from "@/components/MapView";
import { EstateDetailsForm, ImportLayoutForm, PlotActions, QuickPlotsForm } from "@/components/EstateForms";

export const metadata: Metadata = { title: "Estate sales — Gambia Homes", robots: { index: false } };
export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  ADDED: "Plots added",
  RESERVED: "Reserved",
  RELEASED: "Reservation released",
  SOLD: "Sold",
  UNSOLD: "Sale cancelled",
  PRICE: "Price changed",
  WITHDRAWN: "Withdrawn",
  RELISTED: "Back on sale",
};
const D = (n: number) => formatMoney(n, "GMD");
const when = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string; created?: string }> };

export default async function EstateDashboard({ params, searchParams }: Props) {
  const session = await auth();
  if (!session?.user) redirect("/signin?callbackUrl=/agent?tab=estates");
  const { id } = await params;
  const { status: filter, created } = await searchParams;
  await expireBoosts();
  const estate = await db.estate.findUnique({ where: { id } });
  if (!estate) notFound();
  const agent = await currentAgent();
  if (session.user.role !== "ADMIN" && agent?.id !== estate.agentId) notFound();

  const [plots, activity, summary] = await Promise.all([
    db.property.findMany({ where: { estateId: estate.id }, include: { _count: { select: { enquiries: true } } } }),
    db.estateActivity.findMany({ where: { estateId: estate.id }, orderBy: { createdAt: "desc" }, take: 200 }),
    estateSummary(estate.id),
  ]);
  plots.sort((a, b) => comparePlotNumbers(a.plotNumber, b.plotNumber));
  // Who each reserved or sold plot is for: the latest reservation or sale on it.
  const deal: Record<string, (typeof activity)[number]> = {};
  for (const a of activity) if (a.propertyId && (a.kind === "RESERVED" || a.kind === "SOLD") && !deal[a.propertyId]) deal[a.propertyId] = a;
  const shown = filter && PLOT_STATUS[filter] ? plots.filter((p) => p.status === filter) : plots;
  const nextNumber = plots.reduce((m, p) => Math.max(m, Number((p.plotNumber ?? "").replace(/\D/g, "")) || 0), 0) + 1;

  const mapPlots: MapPlot[] = plots
    .filter((p) => p.boundary && !["WITHDRAWN", "REJECTED"].includes(p.status))
    .map((p) => ({
      id: p.id,
      label: p.plotNumber ?? "?",
      status: p.status,
      statusLabel: PLOT_STATUS[p.status]?.label ?? p.status,
      color: PLOT_STATUS[p.status]?.color ?? "#64748b",
      polygon: gpsToPolygon(parseGps(p.boundary)),
      priceGmd: p.priceGmd,
      sqm: p.plotSqm,
      href: `/agent/listings/${p.id}`,
    }))
    .filter((p) => p.polygon.length >= 3);
  const undrawn = plots.filter((p) => !p.boundary && !["WITHDRAWN", "REJECTED"].includes(p.status)).length;

  const pct = (n: number) => (summary.total ? Math.round((n / summary.total) * 100) : 0);
  const box = "rounded-xl border border-slate-200 bg-white p-5";
  const stats: [string, string, string?][] = [
    ["Plots", String(summary.total)],
    ["Available", String(summary.available), "text-emerald-700"],
    ["Reserved", String(summary.reserved), "text-amber-700"],
    ["Sold", `${summary.sold} (${pct(summary.sold)}%)`, "text-red-700"],
    ["Sold value", D(summary.soldValueGmd)],
    ["Still to sell", D(summary.availableValueGmd)],
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <Link href="/agent?tab=estates" className="text-sm text-slate-500 hover:underline">← Back to your estates</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{estate.name}</h1>
          <p className="text-slate-600">
            {estate.area}, {estate.region} ·{" "}
            <span className={estate.status === "LIVE" ? "font-medium text-emerald-700" : estate.status === "REJECTED" ? "font-medium text-red-700" : "font-medium text-amber-700"}>
              {ESTATE_STATUS[estate.status] ?? estate.status}
            </span>
          </p>
        </div>
        {estate.status === "LIVE" && (
          <Link href={`/estates/${estate.slug}`} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">View the public estate page</Link>
        )}
      </div>

      {created && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Estate created. Now add its plots below.</p>}
      {estate.status === "PENDING" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Our team will check the estate&apos;s documents (we may call you) and then put it on sale. You can add plots and record reservations and sales meanwhile.
        </p>
      )}
      {estate.status === "REJECTED" && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">We couldn&apos;t approve this estate. Correct the details below and save to send it back to us, or contact us.</p>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([k, v, c]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-white p-4">
            <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
            <dd className={`text-xl font-bold ${c ?? ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
      {summary.total > 0 && (
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${pct(summary.sold)}% sold, ${pct(summary.reserved)}% reserved, ${pct(summary.available)}% available`}>
          <div className="bg-red-600" style={{ width: `${pct(summary.sold)}%` }} />
          <div className="bg-amber-500" style={{ width: `${pct(summary.reserved)}%` }} />
          <div className="bg-emerald-600" style={{ width: `${pct(summary.available)}%` }} />
        </div>
      )}

      <section className={box}>
        <h2 className="mb-2 text-lg font-semibold">Plot map</h2>
        <Map
          height={480}
          points={mapPlots.length ? [] : [{ id: estate.id, slug: "", title: estate.name, lat: estate.lat, lng: estate.lng, priceGmd: summary.fromGmd ?? 0, rentPeriod: null, trustLevel: estate.trustLevel }]}
          plots={mapPlots}
          defaultLayer="satellite"
        />
        <p className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
          {(["LIVE", "RESERVED", "SOLD", "PENDING"] as const).map((s) => (
            <span key={s} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: PLOT_STATUS[s].color }} /> {PLOT_STATUS[s].label}</span>
          ))}
          {undrawn > 0 && <span className="text-amber-700">{undrawn} plot{undrawn === 1 ? " has" : "s have"} no boundary yet, so {undrawn === 1 ? "it isn't" : "they aren't"} on the map. Use <strong>Boundary</strong> in the table, or import the layout.</span>}
        </p>
      </section>

      <section className={box}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Plots</h2>
          <nav className="flex flex-wrap gap-1 text-xs">
            {[["", `All (${plots.length})`], ["LIVE", `Available (${summary.available})`], ["RESERVED", `Reserved (${summary.reserved})`], ["SOLD", `Sold (${summary.sold})`], ["PENDING", `Not yet approved (${summary.pending})`]].map(([k, text]) => (
              <Link key={k} href={`/agent/estates/${estate.id}${k ? `?status=${k}` : ""}`} className={`rounded-full px-2.5 py-1 ${(filter ?? "") === k ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>{text}</Link>
            ))}
          </nav>
        </div>
        {plots.length === 0 ? (
          <p className="text-sm text-slate-500">No plots yet. Add them below.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr><th className="py-2 pr-3">Plot</th><th className="py-2 pr-3">Size</th><th className="py-2 pr-3">Price</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Leads</th><th className="py-2 pr-3">Views</th><th className="py-2 pr-3">Boundary</th><th className="py-2">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 align-top">
                {shown.map((p) => {
                  const d = deal[p.id];
                  return (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-semibold">{p.status === "LIVE" ? <Link href={`/property/${p.slug}`} className="hover:underline">{p.plotNumber}</Link> : p.plotNumber}</td>
                      <td className="py-2 pr-3">{p.plotSqm ? `${p.plotSqm.toLocaleString("en-GB")} sqm` : "—"}</td>
                      <td className="py-2 pr-3">{D(p.priceGmd)}</td>
                      <td className="py-2 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PLOT_STATUS[p.status]?.badge ?? ""}`}>{PLOT_STATUS[p.status]?.label ?? p.status}</span>
                        {(p.status === "RESERVED" || p.status === "SOLD") && d && (
                          <p className="mt-1 text-xs text-slate-600">
                            {d.buyerName ?? "Buyer not recorded"}
                            {d.buyerPhone && <> · <a href={`tel:${d.buyerPhone}`} className="underline">{d.buyerPhone}</a></>}
                            {p.status === "RESERVED" && p.reservedUntil && <> · until {p.reservedUntil.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</>}
                            {p.status === "SOLD" && d.priceGmd && <> · {D(d.priceGmd)}</>}
                          </p>
                        )}
                      </td>
                      <td className="py-2 pr-3">{p._count.enquiries}</td>
                      <td className="py-2 pr-3">{p.views}</td>
                      <td className="py-2 pr-3"><Link href={`/agent/listings/${p.id}`} className={p.boundary ? "text-slate-600 hover:underline" : "font-medium text-amber-700 hover:underline"}>{p.boundary ? "Edit" : "Draw"}</Link></td>
                      <td className="py-2"><PlotActions plot={{ id: p.id, plotNumber: p.plotNumber, status: p.status, priceGmd: p.priceGmd }} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">Buyer names and phone numbers are only shown to you and our team. Reservations end by themselves after their date and the plot goes back on sale.</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={box}>
          <h2 className="mb-3 text-lg font-semibold">Add plots quickly</h2>
          <QuickPlotsForm estateId={estate.id} nextNumber={nextNumber} />
        </section>
        <section className={box}>
          <h2 className="mb-3 text-lg font-semibold">Import the layout plan</h2>
          <ImportLayoutForm estateId={estate.id} />
        </section>
      </div>

      <section className={box}>
        <h2 className="mb-3 text-lg font-semibold">Sales activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {activity.slice(0, 50).map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong>{KIND_LABEL[a.kind] ?? a.kind}</strong>
                  {a.plotNumber && <> · plot {a.plotNumber}</>}
                  {a.buyerName && <> · {a.buyerName}</>}
                  {a.buyerPhone && <span className="text-slate-500"> ({a.buyerPhone})</span>}
                  {a.priceGmd && <> · {D(a.priceGmd)}</>}
                  {a.note && <span className="text-slate-500"> · {a.note}</span>}
                </span>
                <span className="text-slate-500">{when(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={box}>
        <h2 className="mb-3 text-lg font-semibold">Estate details</h2>
        <p className="mb-3 text-sm text-slate-500">Shown on the estate page. Location, title and services are copied to every plot; each plot keeps its own price, size and boundary.</p>
        <EstateDetailsForm estate={estate} />
      </section>
    </div>
  );
}
