import Link from "next/link";
import { Price } from "./CurrencyProvider";
import type { HistoryRow, PriceComparison } from "@/lib/prices";

const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const EVENT_LABEL: Record<string, string> = {
  LISTED: "Listed",
  SOLD: "Marked as sold",
  WITHDRAWN: "Taken off the market",
  RELISTED: "Back on the market",
};

const VERDICT = {
  BELOW: { cls: "bg-emerald-100 text-emerald-900", text: (pct: number) => `About ${Math.abs(pct)}% below typical` },
  IN_LINE: { cls: "bg-slate-100 text-slate-800", text: () => "In line with typical prices" },
  ABOVE: { cls: "bg-amber-100 text-amber-900", text: (pct: number) => `About ${pct}% above typical` },
  CHECK: { cls: "bg-red-100 text-red-900", text: () => "Very different from typical" },
};

function Amount({ gmd, c }: { gmd: number; c: PriceComparison }) {
  return (
    <>
      <Price gmd={gmd} rentPeriod={c.rentPeriod} />
      {c.metric === "PER_SQM" && " per sqm"}
    </>
  );
}

/** A bar from the cheapest to the dearest of the middle half, with the typical price and this listing marked. */
function RangeBar({ c }: { c: PriceComparison }) {
  const lo = Math.min(c.low, c.value) * 0.85;
  const hi = Math.max(c.high, c.value) * 1.15;
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
  return (
    <div className="relative mb-6 mt-8 h-2 rounded-full bg-slate-100" aria-hidden>
      <div className="absolute inset-y-0 rounded-full bg-slate-300" style={{ left: pos(c.low), right: `calc(100% - ${pos(c.high)})` }} />
      <div className="absolute -top-1 h-4 w-0.5 bg-slate-600" style={{ left: pos(c.median) }} />
      <span className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-500" style={{ left: pos(c.median) }}>typical</span>
      <div className="absolute -top-1.5 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-white bg-brand-600 shadow" style={{ left: pos(c.value) }} />
      <span className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-brand-700" style={{ left: pos(c.value) }}>this listing</span>
    </div>
  );
}

export function PriceInsight({ comparison: c, history, guideHref }: { comparison: PriceComparison | null; history: HistoryRow[]; guideHref: string }) {
  const first = history[0];
  const changes = history.filter((h) => h.kind === "PRICE_CHANGE");
  const days = first ? Math.max(0, Math.floor((Date.now() - first.date.getTime()) / 86_400_000)) : 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-lg font-semibold">Is the price fair?</h2>

      {c ? (
        <div className="mt-2 space-y-2 text-sm text-slate-700">
          <p>
            <span className={`mr-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${VERDICT[c.verdict].cls}`}>{VERDICT[c.verdict].text(c.diffPct)}</span>
            for {c.what} in {c.scope}.
            {c.verdict === "CHECK" && " Check the price and size with the agent: one of them may have been typed wrongly."}
          </p>
          {c.verdict !== "CHECK" && <RangeBar c={c} />}
          <dl className="grid gap-2 sm:grid-cols-3">
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">This listing</dt>
              <dd className="font-semibold"><Amount gmd={c.value} c={c} /></dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Typical (median)</dt>
              <dd className="font-semibold"><Amount gmd={c.median} c={c} /></dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Middle half of prices</dt>
              <dd className="font-semibold"><Price gmd={c.low} /> – <Amount gmd={c.high} c={c} /></dd>
            </div>
          </dl>
          <p className="text-xs text-slate-500">
            Compared with {c.n} other {c.what} in {c.scope} listed on Gambia Homes (on the market or sold). These are asking prices, not sale prices or a
            valuation; size, condition, documents and road access all matter.
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-600">There aren&apos;t enough similar listings yet to compare this price. Check the price guide for the area, and ask the agent how they set it.</p>
      )}
      <p className="mt-2 text-sm">
        <Link href={guideHref} className="font-medium text-brand-700 underline">See the price guide for all areas</Link>
      </p>

      <h3 className="mt-5 font-semibold">Price history</h3>
      {history.length <= 1 && first ? (
        <p className="mt-1 text-sm text-slate-700">
          Listed on {fmtDate(first.date)} at <Price gmd={first.priceGmd} rentPeriod={first.rentPeriod} />. No price changes since
          {days >= 1 ? ` (${days} ${days === 1 ? "day" : "days"} on Gambia Homes)` : ""}.
        </p>
      ) : (
        <>
          <ol className="mt-2 divide-y divide-slate-100 text-sm">
            {[...history].reverse().map((h, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1.5">
                <span className="text-slate-500">{fmtDate(h.date)}</span>
                <span className="flex-1">
                  {h.kind === "PRICE_CHANGE" ? (h.changePct !== null && h.changePct < 0 ? "Price reduced" : "Price changed") : EVENT_LABEL[h.kind]}
                  {h.changePct !== null && (
                    <span className={`ml-2 whitespace-nowrap text-xs font-semibold ${h.changePct < 0 ? "text-emerald-700" : "text-amber-700"}`}>
                      {h.changePct > 0 ? "+" : "−"}
                      {Math.abs(h.changePct)}%
                    </span>
                  )}
                </span>
                <span className="font-medium"><Price gmd={h.priceGmd} rentPeriod={h.rentPeriod} /></span>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-xs text-slate-500">
            {days} days on Gambia Homes{changes.length ? `, ${changes.length} price ${changes.length === 1 ? "change" : "changes"}` : ""}. A recent reduction can mean room to negotiate.
          </p>
        </>
      )}
    </section>
  );
}
