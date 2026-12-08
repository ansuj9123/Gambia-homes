import Link from "next/link";
import type { Metadata } from "next";
import { Price } from "@/components/CurrencyProvider";
import { MIN_COMPARABLES, priceGuide, recentReductions, type GuideCell, type GuideRow } from "@/lib/prices";
import { areaPath } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Property price guide for The Gambia: land, houses and rent by area | Gambia Homes",
  description: "Typical asking prices across The Gambia: land per square metre, homes for sale and monthly rents, by region and area. In pounds, dollars, euros and dalasi.",
  alternates: { canonical: "/prices" },
};

function Cell({ c, href, perSqm, month }: { c: GuideCell; href: string; perSqm?: boolean; month?: boolean }) {
  if (!c) return <td className="px-3 py-2 text-slate-400">–</td>;
  return (
    <td className="px-3 py-2 align-top">
      <Link href={href} className="font-semibold hover:text-brand-700 hover:underline">
        <Price gmd={c.median} rentPeriod={month ? "MONTH" : null} />
        {perSqm && <span className="font-normal text-slate-500"> /sqm</span>}
      </Link>
      <span className="block text-xs text-slate-500">
        {c.n} {c.n === 1 ? "listing" : "listings"}
        {c.n >= MIN_COMPARABLES ? (
          <>
            {" · "}
            <Price gmd={c.low} />–<Price gmd={c.high} />
          </>
        ) : (
          <span className="text-amber-700"> · too few to rely on</span>
        )}
      </span>
    </td>
  );
}

function Row({ r, strong }: { r: GuideRow; strong?: boolean }) {
  return (
    <tr id={r.slug} className={`scroll-mt-24 border-t border-slate-100 target:bg-brand-50 ${strong ? "bg-slate-50" : ""}`}>
      <th scope="row" className={`px-3 py-2 text-left align-top ${strong ? "font-semibold" : "pl-6 font-normal"}`}>
        {r.name === "The Gambia" ? r.name : <Link href={areaPath("property-for-sale", r.slug)} className="hover:text-brand-700 hover:underline">{r.name}</Link>}
      </th>
      <Cell c={r.land} href={areaPath("land-for-sale", r.slug)} perSqm />
      <Cell c={r.homes} href={areaPath("property-for-sale", r.slug)} />
      <Cell c={r.rent} href={areaPath("property-for-rent", r.slug)} month />
    </tr>
  );
}

export default async function PricesPage() {
  const [guide, reductions] = await Promise.all([priceGuide(), recentReductions()]);
  const national = { ...guide.national, slug: "the-gambia" };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-bold">Property price guide for The Gambia</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Typical asking prices by region and area, from {guide.listings} {guide.listings === 1 ? "listing" : "listings"} on Gambia Homes that are on the market or
        sold. Use it to sense-check a price before you make an offer. Every listing page also compares its own price with similar listings nearby.
      </p>

      <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-2">Area</th>
              <th scope="col" className="px-3 py-2">Land, per sqm</th>
              <th scope="col" className="px-3 py-2">Homes for sale</th>
              <th scope="col" className="px-3 py-2">Homes to rent, per month</th>
            </tr>
          </thead>
          <tbody>
            <Row r={national} strong />
            {guide.regions.map((g) => (
              <RegionRows key={g.region.slug} label={g.label} region={g.region} areas={g.areas} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Figures are medians (the middle price), with the middle half of prices underneath once there are at least {MIN_COMPARABLES} listings. Homes are houses,
        compounds and apartments. Prices more than four times above or below the typical price are left out as likely typing mistakes. These are asking prices, not sale prices or valuations. A plot&apos;s documents, size, road access and services can move its
        price a long way, so order a verification report before you pay anything.
      </p>

      <p className="mt-4 text-sm">
        Buying to let? Work out the yield and return with the{" "}
        <Link href="/calculator" className="font-medium text-brand-700 underline">rental yield calculator</Link>.
      </p>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Recent price reductions</h2>
        {reductions.length ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {reductions.map((r) => (
              <li key={r.slug} className="rounded-xl border border-slate-200 bg-white p-3">
                <Link href={`/property/${r.slug}`} className="font-medium hover:text-brand-700 hover:underline">{r.title}</Link>
                <p className="text-sm text-slate-600">{r.area} · reduced {r.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold"><Price gmd={r.priceGmd} rentPeriod={r.rentPeriod} /></span>{" "}
                  <span className="text-slate-500 line-through"><Price gmd={r.fromGmd} /></span>{" "}
                  <span className="text-xs font-semibold text-emerald-700">−{Math.round(((r.fromGmd - r.priceGmd) / r.fromGmd) * 100)}%</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No price reductions on live listings right now.</p>
        )}
      </section>
    </div>
  );
}

function RegionRows({ label, region, areas }: { label: string; region: GuideRow; areas: GuideRow[] }) {
  return (
    <>
      <Row r={{ ...region, name: label }} strong />
      {areas.map((a) => (
        <Row key={a.slug} r={a} />
      ))}
    </>
  );
}
