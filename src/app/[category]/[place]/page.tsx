import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { findCategory, findPlace, areaPath, absoluteUrl, placeName, type Category, type Place } from "@/lib/seo";
import { loadAreaPage } from "@/lib/area-page";
import { formatMoney } from "@/lib/format";
import { Price } from "@/components/CurrencyProvider";
import { PropertyCard } from "@/components/PropertyCard";
import { estateCards } from "@/lib/estates";

type Props = { params: Promise<{ category: string; place: string }> };

async function resolve(params: Props["params"]) {
  const { category, place } = await params;
  const c = findCategory(category);
  const p = findPlace(place);
  return c && p ? { c, p } : null;
}

function searchHref(c: Category, p: Place) {
  const q = new URLSearchParams({ purpose: c.purpose });
  if (c.type) q.set("type", c.type);
  if (p.kind === "area") q.set("area", p.name);
  if (p.kind === "region") q.set("region", p.name);
  return `/search?${q.toString()}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await resolve(params);
  if (!r) return { title: "Page not found" };
  const { c, p } = r;
  const { title, stats } = await loadAreaPage(c, p);
  const path = areaPath(c, p);
  const from = stats.min !== null ? ` from ${formatMoney(stats.min, "GBP")} (${formatMoney(stats.min, "GMD")})${stats.rentPeriod === "MONTH" ? " a month" : stats.rentPeriod === "NIGHT" ? " a night" : ""}` : "";
  const description =
    stats.count > 0
      ? `${title}: ${stats.count} ${stats.count === 1 ? "listing" : "listings"}${from}. ${stats.verified ? `${stats.verified} site-verified. ` : ""}Prices in £, $, € and dalasi. Order a verification report before you pay.`
      : `Looking for ${c.phrase} in ${placeName(p)}? Browse verified property across The Gambia on Gambia Homes, with prices in £, $, € and dalasi.`;
  return {
    title: `${title} | Gambia Homes`,
    description,
    alternates: { canonical: path },
    // Pages with no listings yet stay out of search results until they have some.
    robots: stats.count > 0 ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title, description, url: path, type: "website", images: [{ url: `/og/area/${c.slug}/${p.slug}`, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function AreaPage({ params }: Props) {
  const r = await resolve(params);
  if (!r) notFound();
  const { c, p } = r;
  const { title, listings, stats, otherCategories, nearby, breadcrumbs } = await loadAreaPage(c, p);
  const estates = await estateCards(listings);
  const where = placeName(p);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((b, i) => ({ "@type": "ListItem", position: i + 1, name: b.name, item: absoluteUrl(b.path) })),
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: title,
      numberOfItems: stats.count,
      itemListElement: listings.slice(0, 30).map((l, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(`/property/${l.slug}`), name: l.title })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: `How do I buy ${c.phrase.replace(/ (for sale|to rent)$/, "")} in ${where} safely from abroad?`,
          acceptedAnswer: {
            "@type": "Answer",
            text: "Choose a listing with a high trust level, book a live video viewing, and order a verification report before paying anything. Pay only through a lawyer's client account or escrow, never by mobile money to a personal number.",
          },
        },
        {
          "@type": "Question",
          name: "What does a Gambia Homes verification report check?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "A partner lawyer searches the land registry records, a field agent visits the site, and a surveyor records the GPS boundary. The report states exactly which checks were done and what they found.",
          },
        },
      ],
    },
  ];

  const tile = "rounded-xl border border-slate-200 bg-white p-4";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      {jsonLd.map((d, i) => (
        // Structured data for search engines (escaped so listing titles can't break out of the tag).
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(d).replace(/</g, "\\u003c") }} />
      ))}

      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-500">
        {breadcrumbs.map((b, i) => (
          <span key={b.path}>
            {i > 0 && " / "}
            {i === breadcrumbs.length - 1 ? <span className="text-slate-700">{b.name}</span> : <Link href={b.path} className="hover:underline">{b.name}</Link>}
          </span>
        ))}
      </nav>

      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 max-w-3xl text-slate-700">
        {stats.count > 0 ? (
          <>
            {stats.count} {stats.count === 1 ? "listing" : "listings"} of {c.phrase} in {where}
            {stats.verified > 0 && <>, {stats.verified} of them site-verified or better</>}. Prices shown in your chosen currency with dalasi alongside. Every listing
            shows exactly which checks have been done, and you can order a lawyer-led verification report before paying anything.
          </>
        ) : (
          <>There are no {c.phrase} in {where} listed right now. Try a nearby area below, or save a search to hear when new listings appear.</>
        )}
      </p>

      {stats.count > 0 && (
        <dl className="my-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className={tile}>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Listings</dt>
            <dd className="text-2xl font-bold">{stats.count}</dd>
          </div>
          {stats.min !== null && stats.max !== null && (
            <div className={tile}>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Price range</dt>
              <dd className="font-bold">
                <Price gmd={stats.min} /> – <Price gmd={stats.max} rentPeriod={stats.rentPeriod} />
              </dd>
            </div>
          )}
          {stats.medianPerSqm !== null ? (
            <div className={tile}>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Typical price per sqm</dt>
              <dd className="text-xl font-bold"><Price gmd={stats.medianPerSqm} /></dd>
            </div>
          ) : (
            stats.median !== null && (
              <div className={tile}>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Typical price</dt>
                <dd className="text-xl font-bold"><Price gmd={stats.median} rentPeriod={stats.rentPeriod} /></dd>
              </div>
            )
          )}
          <div className={tile}>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Site-verified</dt>
            <dd className="text-2xl font-bold">{stats.verified}</dd>
          </div>
        </dl>
      )}

      <div className="mb-6 flex flex-wrap gap-2">
        <Link href={searchHref(c, p)} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Refine this search</Link>
        <Link href={`${searchHref(c, p)}&view=map`} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium">See them on a map</Link>
        <Link href={`/prices#${p.slug}`} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium">Price guide</Link>
      </div>

      {listings.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => <PropertyCard key={l.id} p={l} estate={l.estateId ? estates[l.estateId] : undefined} />)}
        </div>
      )}
      {stats.count > listings.length && (
        <p className="mt-4 text-sm"><Link href={searchHref(c, p)} className="font-semibold text-brand-700 hover:underline">See all {stats.count} listings →</Link></p>
      )}

      <div className="mt-12 grid gap-8 md:grid-cols-2">
        {nearby.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-semibold">{c.phrase.charAt(0).toUpperCase() + c.phrase.slice(1)} {p.kind === "country" ? "by region" : "nearby"}</h2>
            <ul className="flex flex-wrap gap-2">
              {nearby.map((n) => (
                <li key={n.slug}>
                  <Link href={areaPath(c, n.slug)} className="inline-block rounded-full border border-slate-300 bg-white px-3 py-1 text-sm hover:border-brand-600">
                    {n.name} <span className="text-slate-500">({n.count})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {otherCategories.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-semibold">More in {where}</h2>
            <ul className="flex flex-wrap gap-2">
              {otherCategories.map(({ category: oc, count }) => (
                <li key={oc.slug}>
                  <Link href={areaPath(oc, p)} className="inline-block rounded-full border border-slate-300 bg-white px-3 py-1 text-sm hover:border-brand-600">
                    {oc.phrase.charAt(0).toUpperCase() + oc.phrase.slice(1)} <span className="text-slate-500">({count})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section className="mt-12 max-w-3xl space-y-4">
        <h2 className="text-lg font-semibold">Buying safely in {where}</h2>
        <div>
          <h3 className="font-medium">How do I buy {c.phrase.replace(/ (for sale|to rent)$/, "")} in {where} safely from abroad?</h3>
          <p className="text-slate-700">
            Choose a listing with a high trust level, book a live video viewing, and order a verification report before paying anything. Pay only through a
            lawyer&apos;s client account or escrow, never by mobile money to a personal number.{" "}
            <Link href="/how-it-works" className="text-brand-700 hover:underline">How buying from abroad works</Link>
          </p>
        </div>
        <div>
          <h3 className="font-medium">What does a verification report check?</h3>
          <p className="text-slate-700">
            A partner lawyer searches the land registry records, a field agent visits the site, and a surveyor records the GPS boundary. The report states
            exactly which checks were done and what they found.
          </p>
        </div>
      </section>
    </div>
  );
}
