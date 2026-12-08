import Link from "next/link";
import type { Property } from "@prisma/client";
import { TYPES, labelFor } from "@/lib/constants";
import { Price } from "./CurrencyProvider";
import { PropertyImage } from "./PropertyImage";
import { SaveButton } from "./SaveButton";
import { CompareButton } from "./CompareProvider";
import { TrustBadge } from "./TrustBadge";
import type { EstateCard } from "@/lib/estates";

/**
 * A listing card. For an estate plot, pass `estate` and the card stands for the whole estate
 * ("From …", plots available) and links to the estate page.
 */
export function PropertyCard({ p, estate }: { p: Property; estate?: EstateCard }) {
  if (estate) return <EstateCardView p={p} estate={estate} />;
  const facts = [
    p.bedrooms ? `${p.bedrooms} bed` : null,
    p.bathrooms ? `${p.bathrooms} bath` : null,
    p.plotSqm ? `${p.plotSqm.toLocaleString("en-GB")} sqm` : null,
  ].filter(Boolean);

  return (
    <Link
      href={`/property/${p.slug}`}
      className="group block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        <PropertyImage type={p.type} area={p.area} photos={p.photos} className="h-full w-full" />
        <div className="absolute left-2 top-2 flex gap-1">
          <TrustBadge level={p.trustLevel} />
          {p.featured && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-amber-950">Featured</span>}
        </div>
        <div className="absolute right-2 top-2">
          <SaveButton id={p.id} />
        </div>
      </div>
      <div className="space-y-1 p-4">
        <Price gmd={p.priceGmd} rentPeriod={p.rentPeriod} className="text-lg font-bold text-slate-900" />
        <h3 className="line-clamp-1 font-medium text-slate-800 group-hover:text-brand-700">{p.title}</h3>
        <p className="text-sm text-slate-500">
          {labelFor(TYPES, p.type)} · {p.area}, {p.region}
        </p>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-slate-600">{facts.join(" · ")}</p>
          <CompareButton id={p.id} />
        </div>
      </div>
    </Link>
  );
}

function EstateCardView({ p, estate }: { p: Property; estate: EstateCard }) {
  return (
    <Link href={`/estates/${estate.slug}`} className="group block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
      <div className="relative aspect-[16/10] overflow-hidden">
        <PropertyImage type={p.type} area={p.area} photos={p.photos} className="h-full w-full" />
        <div className="absolute left-2 top-2 flex gap-1">
          <TrustBadge level={p.trustLevel} />
          <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">Estate</span>
          {p.featured && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-amber-950">Featured</span>}
        </div>
      </div>
      <div className="space-y-1 p-4">
        <p className="text-lg font-bold text-slate-900">
          {estate.fromGmd !== null ? <>From <Price gmd={estate.fromGmd} className="inline" /></> : "All plots reserved or sold"}
        </p>
        <h3 className="line-clamp-1 font-medium text-slate-800 group-hover:text-brand-700">{estate.name}</h3>
        <p className="text-sm text-slate-500">Estate plots · {p.area}, {p.region}</p>
        <p className="text-sm font-medium text-emerald-700">
          {estate.available} of {estate.total} plots available · see the plot map
        </p>
      </div>
    </Link>
  );
}
