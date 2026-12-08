import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { ELECTRICITY, ROAD_ACCESS, TENURES, WATER, labelFor } from "@/lib/constants";
import { whatsappLink } from "@/lib/format";
import { gpsToPolygon, parseGps } from "@/lib/geo";
import { absoluteUrl } from "@/lib/seo";
import { ensureAgentSlug } from "@/lib/agents";
import { expireBoosts, isPro } from "@/lib/agent-plans";
import { PLOT_STATUS, comparePlotNumbers, estateSummary, splitFacilities } from "@/lib/estates";
import { Price } from "@/components/CurrencyProvider";
import { Map } from "@/components/MapLoader";
import type { MapPlot } from "@/components/MapView";
import { TrustBadge } from "@/components/TrustBadge";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const load = (slug: string) => db.estate.findUnique({ where: { slug }, include: { agent: true } });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await load((await params).slug);
  if (!e || e.status !== "LIVE") return { title: "Estate not found", robots: { index: false } };
  const s = await estateSummary(e.id);
  return {
    title: `${e.name}: plots for sale in ${e.area} | Gambia Homes`,
    description: `${e.name} in ${e.area}, ${e.region}: ${s.available} of ${s.total} plots available. See every plot on the map, with prices, sizes and boundaries. ${e.description}`.slice(0, 300),
    alternates: { canonical: `/estates/${e.slug}` },
    robots: e.sample ? { index: false, follow: true } : undefined,
  };
}

export default async function EstatePage({ params }: Props) {
  const estate = await load((await params).slug);
  if (!estate) notFound();
  // Not live yet: only the developer and our team can preview it.
  const session = await auth();
  const isOwner = !!session?.user?.id && session.user.id === estate.agent.userId;
  const preview = estate.status !== "LIVE";
  if (preview && !isOwner && session?.user?.role !== "ADMIN") notFound();

  await expireBoosts();
  const [plots, summary, agentSlug] = await Promise.all([
    db.property.findMany({ where: { estateId: estate.id, status: { in: ["LIVE", "RESERVED", "SOLD", ...(preview ? ["PENDING"] : [])] } } }),
    estateSummary(estate.id),
    ensureAgentSlug(estate.agent),
  ]);
  plots.sort((a, b) => comparePlotNumbers(a.plotNumber, b.plotNumber));
  const available = plots.filter((p) => p.status === "LIVE");
  const developer = estate.agent.agency ?? estate.agent.name;

  const mapPlots: MapPlot[] = plots
    .filter((p) => p.boundary)
    .map((p) => ({
      id: p.id,
      label: p.plotNumber ?? "?",
      status: p.status,
      statusLabel: PLOT_STATUS[p.status]?.label ?? p.status,
      color: PLOT_STATUS[p.status]?.color ?? "#64748b",
      polygon: gpsToPolygon(parseGps(p.boundary)),
      priceGmd: p.priceGmd,
      sqm: p.plotSqm,
      href: p.status === "LIVE" ? `/property/${p.slug}` : undefined,
    }))
    .filter((p) => p.polygon.length >= 3);

  const pct = (n: number) => (summary.total ? Math.round((n / summary.total) * 100) : 0);
  const facilities = splitFacilities(estate.facilities);
  const services = [
    estate.tenure && ["Title", labelFor(TENURES, estate.tenure)],
    estate.roadAccess && ["Road access", labelFor(ROAD_ACCESS, estate.roadAccess)],
    estate.electricity && ["Electricity", labelFor(ELECTRICITY, estate.electricity)],
    estate.water && ["Water", labelFor(WATER, estate.water)],
  ].filter(Boolean) as [string, string][];
  const section = "rounded-xl border border-slate-200 bg-white p-5";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Place",
    name: estate.name,
    url: absoluteUrl(`/estates/${estate.slug}`),
    description: estate.description,
    address: { "@type": "PostalAddress", addressLocality: estate.area, addressRegion: estate.region, addressCountry: "GM" },
    geo: { "@type": "GeoCoordinates", latitude: estate.lat, longitude: estate.lng },
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      {!preview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      {preview && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Preview: this estate isn&apos;t on sale yet, so only you and our team can see this page. Plots waiting for approval are shown in grey.
        </p>
      )}
      {estate.sample && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">Sample estate for development. Not a real development.</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className={section}>
            <p className="text-sm font-medium uppercase tracking-wide text-brand-700">Estate · {estate.area}, {estate.region}</p>
            <h1 className="mt-1 text-3xl font-bold">{estate.name}</h1>
            <p className="mt-1 text-slate-600">
              By <Link href={`/agents/${agentSlug}`} className="font-medium text-brand-700 hover:underline">{developer}</Link>
              {estate.agent.verified ? " · ID verified" : ""}
              {isPro(estate.agent) && <span className="ml-2 rounded bg-brand-600 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-white">Pro</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <TrustBadge level={estate.trustLevel} size="md" />
              {summary.fromGmd !== null && (
                <span className="text-lg">Plots from <Price gmd={summary.fromGmd} className="font-bold" /></span>
              )}
            </div>
            <div className="mt-4">
              <p className="text-sm">
                <strong className="text-emerald-700">{summary.available} available</strong> · <span className="text-amber-700">{summary.reserved} reserved</span> · <span className="text-red-700">{summary.sold} sold</span> · {summary.total} plots in total
              </p>
              {summary.total > 0 && (
                <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${pct(summary.sold)}% sold`}>
                  <div className="bg-red-600" style={{ width: `${pct(summary.sold)}%` }} />
                  <div className="bg-amber-500" style={{ width: `${pct(summary.reserved)}%` }} />
                  <div className="bg-emerald-600" style={{ width: `${pct(summary.available)}%` }} />
                </div>
              )}
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold">Plot map</h2>
            <Map
              height={520}
              points={mapPlots.length ? [] : [{ id: estate.id, slug: "", title: estate.name, lat: estate.lat, lng: estate.lng, priceGmd: summary.fromGmd ?? 0, rentPeriod: null, trustLevel: estate.trustLevel }]}
              plots={mapPlots}
              defaultLayer="satellite"
            />
            <p className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
              {(["LIVE", "RESERVED", "SOLD", ...(preview ? ["PENDING"] : [])] as string[]).map((s) => (
                <span key={s} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: PLOT_STATUS[s].color }} /> {PLOT_STATUS[s].label}</span>
              ))}
              <span>Tap a green plot for its price and details. Boundaries are drawn by the developer from the layout plan{estate.trustLevel >= 3 ? " and checked by Gambia Homes" : ""}.</span>
            </p>
          </section>

          <section className={section}>
            <h2 className="mb-3 text-lg font-semibold">Available plots ({available.length})</h2>
            {available.length === 0 ? (
              <p className="text-sm text-slate-600">All plots are reserved or sold. Contact the developer to join the waiting list.</p>
            ) : (
              <div className="max-h-[480px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white text-left text-xs uppercase text-slate-500">
                    <tr><th className="py-2 pr-3">Plot</th><th className="py-2 pr-3">Size</th><th className="py-2 pr-3">Price</th><th className="py-2" /></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {available.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 font-semibold">{p.plotNumber}</td>
                        <td className="py-2 pr-3">{p.plotSqm ? `${p.plotSqm.toLocaleString("en-GB")} sqm` : "—"}</td>
                        <td className="py-2 pr-3"><Price gmd={p.priceGmd} /></td>
                        <td className="py-2 text-right"><Link href={`/property/${p.slug}`} className="font-medium text-brand-700 hover:underline">View and enquire</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={section}>
            <h2 className="mb-2 text-lg font-semibold">About the estate</h2>
            <p className="whitespace-pre-line text-slate-700">{estate.description}</p>
            {services.length > 0 && (
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                {services.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
              </dl>
            )}
            {facilities.length > 0 && (
              <div className="mt-4">
                <p className="text-sm text-slate-500">Facilities</p>
                <p className="mt-1 flex flex-wrap gap-1">{facilities.map((f) => <span key={f} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm">{f}</span>)}</p>
              </div>
            )}
            {estate.paymentPlan && <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900"><strong>Payment plan:</strong> {estate.paymentPlan}</p>}
            <p className="mt-4 text-xs text-slate-500">As described by the developer.</p>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className={section}>
            <p className="font-semibold">Ask {developer} about {estate.name}</p>
            <a
              href={whatsappLink(estate.agent.phone, `Hello, I saw ${estate.name} on Gambia Homes and would like to know more. ${absoluteUrl(`/estates/${estate.slug}`)}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex w-full items-center justify-center rounded-lg bg-[#25d366] px-4 py-2.5 text-sm font-semibold text-white"
            >
              Chat on WhatsApp
            </a>
            <p className="mt-2 text-xs text-slate-500">To reserve or book a viewing of a particular plot, open it from the map or the list, so your request is recorded.</p>
          </div>
          <div className="rounded-xl bg-red-50 p-4 text-sm text-red-900">
            <p className="font-semibold">Before you pay for a plot</p>
            <p>Order a verification report on the plot you want (from its page): our lawyer checks the estate&apos;s title and our surveyor checks the plot on the ground. Pay only through a lawyer&apos;s client account or escrow.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
