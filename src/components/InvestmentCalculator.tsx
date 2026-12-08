"use client";

import { useMemo, useState } from "react";
import { CURRENCIES } from "@/lib/constants";
import { convertFromGmd, convertToGmd, formatMoney } from "@/lib/format";
import { DEFAULTS, calculate, type InvestmentInputs } from "@/lib/investment";
import { useCurrency } from "./CurrencyProvider";

export type RentHint = { gmd: number; n: number; scope: string; what: string } | null;

const field = "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";
const pct = (v: number | null, dp = 1) => (v === null || !Number.isFinite(v) ? "–" : `${v.toFixed(dp)}%`);

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function NumberInput({ value, onChange, suffix, step = "any", min = 0, max }: { value: number; onChange: (v: number) => void; suffix?: string; step?: string; min?: number; max?: number }) {
  return (
    <span className="mt-1 flex items-center gap-1">
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => {
          const v = e.target.value === "" ? 0 : Number(e.target.value);
          onChange(Number.isFinite(v) ? Math.max(min, max !== undefined ? Math.min(max, v) : v) : 0);
        }}
        className={field}
      />
      {suffix && <span className="shrink-0 text-sm text-slate-500">{suffix}</span>}
    </span>
  );
}

/** Money field: stored in dalasi, typed in the visitor's chosen currency. */
function MoneyInput({ gmd, onChange }: { gmd: number; onChange: (gmd: number) => void }) {
  const { currency } = useCurrency();
  return (
    <span className="mt-1 flex items-center gap-1">
      <span className="shrink-0 text-sm text-slate-500">{CURRENCIES[currency].symbol}</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        step="any"
        value={Math.round(convertFromGmd(gmd, currency))}
        onChange={(e) => onChange(Math.max(0, convertToGmd(Number(e.target.value) || 0, currency)))}
        className={field}
      />
    </span>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`text-xl font-bold ${tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-red-700" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function InvestmentCalculator({
  priceGmd,
  monthly,
  nightly,
  priceEditable = false,
  setupGmd = 0,
}: {
  priceGmd: number;
  monthly: RentHint;
  nightly: RentHint;
  priceEditable?: boolean;
  setupGmd?: number;
}) {
  const { currency } = useCurrency();
  const money = (gmd: number) => formatMoney(gmd, currency);
  const signed = (gmd: number) => (gmd < 0 ? `−${money(-gmd)}` : money(gmd));

  const initial: InvestmentInputs = {
    ...DEFAULTS,
    price: priceGmd,
    setupCosts: setupGmd,
    setupAddsValue: setupGmd > 0,
    monthlyRent: monthly?.gmd ?? Math.round(priceGmd * 0.006), // ~7% gross if we know nothing
    nightlyRate: nightly?.gmd ?? 0,
  };
  const [v, setV] = useState<InvestmentInputs>(initial);
  const set = <K extends keyof InvestmentInputs>(k: K) => (value: InvestmentInputs[K]) => setV((s) => ({ ...s, [k]: value }));
  const r = useMemo(() => calculate(v), [v]);
  const hint = v.mode === "MONTHLY" ? monthly : nightly;

  return (
    <div className="@container">
    <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <fieldset className="space-y-3">
          <legend className="mb-1 font-semibold">Buying</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Row label="Purchase price" hint={priceEditable ? undefined : "The asking price. Change it to test an offer."}>
              <MoneyInput gmd={v.price} onChange={set("price")} />
            </Row>
            <Row label="Buying costs" hint="Lawyer, survey, registration, verification.">
              <NumberInput value={v.buyCostsPct} onChange={set("buyCostsPct")} suffix="% of price" max={50} />
            </Row>
          </div>
          <Row label="Furnishing, repairs or building" hint="One-off spending before it can be let.">
            <MoneyInput gmd={v.setupCosts} onChange={set("setupCosts")} />
          </Row>
          {v.setupCosts > 0 && (
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={v.setupAddsValue} onChange={(e) => set("setupAddsValue")(e.target.checked)} className="mt-0.5" />
              <span>This adds to the property&apos;s value (building or extending, not furnishing)</span>
            </label>
          )}
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 font-semibold">Rent</legend>
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm" role="radiogroup" aria-label="How it will be let">
            {(
              [
                ["MONTHLY", "Long-term let"],
                ["NIGHTLY", "Short let / holiday let"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={v.mode === mode}
                onClick={() => setV((s) => ({ ...s, mode, managementPct: mode === "NIGHTLY" ? 20 : 10 }))}
                className={`flex-1 rounded-md px-2 py-1.5 font-medium ${v.mode === mode ? "bg-white shadow-sm" : "text-slate-600"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {v.mode === "MONTHLY" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Row label="Rent per month">
                <MoneyInput gmd={v.monthlyRent} onChange={set("monthlyRent")} />
              </Row>
              <Row label="Empty months per year" hint="Between tenants.">
                <NumberInput value={v.vacancyMonths} onChange={set("vacancyMonths")} suffix="months" max={12} />
              </Row>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Row label="Rate per night">
                <MoneyInput gmd={v.nightlyRate} onChange={set("nightlyRate")} />
              </Row>
              <Row label="Nights booked" hint="Tourist season is roughly November to April.">
                <NumberInput value={v.occupancyPct} onChange={set("occupancyPct")} suffix="% of the year" max={100} />
              </Row>
            </div>
          )}
          <p className="text-xs text-slate-500">
            {hint
              ? `Pre-filled with the typical ${v.mode === "MONTHLY" ? "rent" : "nightly rate"} for ${hint.what} in ${hint.scope} on Gambia Homes (${hint.n} ${hint.n === 1 ? "listing" : "listings"}). Ask local agents what similar places really let for.`
              : v.mode === "MONTHLY"
                ? "There aren't enough rentals listed to suggest a rent, so this is a rough starting figure. Ask local agents what similar places let for."
                : "Enter the nightly rate you expect. Check similar places on holiday-let websites."}
          </p>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 font-semibold">Running costs</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Row label="Management" hint="An agent finding tenants and collecting rent. Important if you live abroad.">
              <NumberInput value={v.managementPct} onChange={set("managementPct")} suffix="% of rent" max={100} />
            </Row>
            <Row label="Repairs and upkeep" hint="Sea air and rainy seasons are hard on buildings.">
              <NumberInput value={v.maintenancePct} onChange={set("maintenancePct")} suffix="% of value a year" max={20} />
            </Row>
            <Row label="Other yearly costs" hint="Insurance, rates, security, utilities, cleaning.">
              <MoneyInput gmd={v.otherAnnual} onChange={set("otherAnnual")} />
            </Row>
            <Row label="Tax on rental profit" hint="Depends on where you're tax resident. Ask an accountant.">
              <NumberInput value={v.taxPct} onChange={set("taxPct")} suffix="%" max={100} />
            </Row>
          </div>
        </fieldset>

        <details className="rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer font-semibold">Borrowing, growth and selling</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Row label="Borrowed" hint="0 for a cash purchase.">
              <NumberInput value={v.loanPct} onChange={set("loanPct")} suffix="% of price" max={100} />
            </Row>
            <Row label="Interest rate">
              <NumberInput value={v.interestPct} onChange={set("interestPct")} suffix="% a year" max={50} />
            </Row>
            <Row label="Loan length">
              <NumberInput value={v.loanYears} onChange={set("loanYears")} suffix="years" step="1" min={1} max={40} />
            </Row>
            <Row label="Years you keep it">
              <NumberInput value={v.years} onChange={set("years")} suffix="years" step="1" min={1} max={40} />
            </Row>
            <Row label="Property value growth" hint="A guess. Values can also fall.">
              <NumberInput value={v.growthPct} onChange={set("growthPct")} suffix="% a year" min={-20} max={30} />
            </Row>
            <Row label="Rent growth">
              <NumberInput value={v.rentGrowthPct} onChange={set("rentGrowthPct")} suffix="% a year" min={-20} max={30} />
            </Row>
            <Row label="Selling costs">
              <NumberInput value={v.sellCostsPct} onChange={set("sellCostsPct")} suffix="% of sale price" max={50} />
            </Row>
          </div>
        </details>
        <button type="button" onClick={() => setV(initial)} className="text-sm font-medium text-brand-700 underline">
          Reset to starting figures
        </button>
      </div>

      <div className="space-y-4 @3xl:sticky @3xl:top-20 @3xl:self-start" aria-live="polite">
        <div className="grid grid-cols-2 gap-3">
          <Tile label="Gross yield" value={pct(r.grossYield)} sub={v.setupCosts ? "Rent ÷ (price + set-up)" : "Rent ÷ price"} />
          <Tile label="Net yield" value={pct(r.netYield)} sub="After costs, on all money spent" tone={r.netYield < 0 ? "bad" : undefined} />
          <Tile label="Cash flow, year 1" value={signed(r.cashFlow)} sub={`${signed(r.cashFlow / 12)} a month`} tone={r.cashFlow < 0 ? "bad" : "good"} />
          <Tile label={`Return over ${v.years} ${v.years === 1 ? "year" : "years"}`} value={r.annualReturn === null ? "–" : `${pct(r.annualReturn * 100)} a year`} sub="Rent plus growth, after selling" tone={r.annualReturn !== null && r.annualReturn < 0 ? "bad" : undefined} />
        </div>

        <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
          {(
            [
              ["Rent collected in year 1", money(r.collected)],
              ["Running costs and tax", `−${money(r.costs + r.tax)}`],
              ...(r.loan ? [["Loan repayments", `−${money(r.debtService)}`]] : []),
              ["Cash flow in year 1", signed(r.cashFlow)],
              ["Your money in", `${money(r.cashIn)}${r.loan ? ` (plus ${money(r.loan)} borrowed)` : ""}`],
              ["Cash on cash return", pct(r.cashOnCash)],
              ["Rent pays back your money in", r.paybackYears ? `about ${Math.round(r.paybackYears)} years` : "never at this rent"],
              [`Value after ${v.years} years`, money(r.saleValue)],
              ["Total profit if you sell then", signed(r.totalProfit)],
            ] as [string, string][]
          ).map(([k, val]) => (
            <div key={k} className="flex justify-between gap-3 px-3 py-1.5">
              <dt className="text-slate-600">{k}</dt>
              <dd className="text-right font-medium">{val}</dd>
            </div>
          ))}
        </dl>

        <details className="rounded-lg border border-slate-200 p-3 text-sm">
          <summary className="cursor-pointer font-medium">Year by year</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="py-1 text-left font-medium">Year</th>
                  <th className="py-1 font-medium">Rent</th>
                  <th className="py-1 font-medium">Costs</th>
                  <th className="py-1 font-medium">Cash flow</th>
                  <th className="py-1 font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row) => (
                  <tr key={row.year} className="border-t border-slate-100">
                    <td className="py-1 text-left">{row.year}</td>
                    <td className="py-1">{money(row.rent)}</td>
                    <td className="py-1">{money(row.costs)}</td>
                    <td className={`py-1 ${row.cashFlow < 0 ? "text-red-700" : ""}`}>{signed(row.cashFlow)}</td>
                    <td className="py-1">{money(row.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <p className="text-xs text-slate-500">
          Estimates from the figures above, not financial advice. Rents, costs, exchange rates and property values in The Gambia can change quickly, and money
          in property is hard to get out fast. Exchange rates used: £1 = D{CURRENCIES.GBP.perUnitGmd}, $1 = D{CURRENCIES.USD.perUnitGmd}, €1 = D{CURRENCIES.EUR.perUnitGmd}.
        </p>
      </div>
    </div>
    </div>
  );
}
