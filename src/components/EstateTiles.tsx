import Link from "next/link";
import { db } from "@/lib/db";
import { estateSummaries } from "@/lib/estates";
import { Price } from "./CurrencyProvider";
import { TrustBadge } from "./TrustBadge";

/** Live estates as tiles: name, place, plots left and the starting price. */
export async function EstateTiles({ take = 60, agentId }: { take?: number; agentId?: string }) {
  const estates = await db.estate.findMany({ where: { status: "LIVE", ...(agentId ? { agentId } : {}) }, include: { agent: { select: { agency: true, name: true } } }, orderBy: [{ trustLevel: "desc" }, { publishedAt: "desc" }], take });
  if (!estates.length) return null;
  const sums = await estateSummaries(estates.map((e) => e.id));
  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {estates.map((e) => {
        const s = sums.get(e.id)!;
        const pct = (n: number) => (s.total ? Math.round((n / s.total) * 100) : 0);
        return (
          <li key={e.id}>
            <Link href={`/estates/${e.slug}`} className="group block h-full rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">Estate</span>
                <TrustBadge level={e.trustLevel} />
              </div>
              <h3 className="mt-2 text-lg font-semibold group-hover:text-brand-700">{e.name}</h3>
              <p className="text-sm text-slate-500">{e.area}, {e.region} · by {e.agent.agency ?? e.agent.name}</p>
              <p className="mt-2 font-bold">{s.fromGmd !== null ? <>Plots from <Price gmd={s.fromGmd} /></> : "All plots reserved or sold"}</p>
              <p className="text-sm"><span className="font-medium text-emerald-700">{s.available} available</span> · {s.sold} sold · {s.total} plots</p>
              {s.total > 0 && (
                <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="bg-red-600" style={{ width: `${pct(s.sold)}%` }} />
                  <div className="bg-amber-500" style={{ width: `${pct(s.reserved)}%` }} />
                  <div className="bg-emerald-600" style={{ width: `${pct(s.available)}%` }} />
                </div>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
