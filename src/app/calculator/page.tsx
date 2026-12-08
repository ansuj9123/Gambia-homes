import Link from "next/link";
import type { Metadata } from "next";
import { InvestmentCalculator } from "@/components/InvestmentCalculator";
import { priceGuide } from "@/lib/prices";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rental yield and return calculator for property in The Gambia | Gambia Homes",
  description: "Work out the rental yield, cash flow and long-term return on a house, apartment or holiday let in The Gambia, in pounds, dollars, euros or dalasi.",
  alternates: { canonical: "/calculator" },
};

type Props = { searchParams: Promise<{ price?: string; rent?: string }> };

const positive = (s?: string) => {
  const n = Math.round(Number(s));
  return Number.isFinite(n) && n > 0 && n < 1e12 ? n : null;
};

export default async function CalculatorPage({ searchParams }: Props) {
  const sp = await searchParams;
  const { national } = await priceGuide();
  // Start from a typical home and rent on the site unless a price was passed in (e.g. from a plot listing).
  const price = positive(sp.price) ?? national.homes?.median ?? 5_000_000;
  const monthlyGmd = positive(sp.rent) ?? national.rent?.median ?? null;
  // Coming from a plot: start the building cost so plot + build is about a typical home. Users replace it with a real quote.
  const fromPlot = positive(sp.price) !== null && !sp.rent;
  const setup = fromPlot ? Math.max(0, Math.round(((national.homes?.median ?? 5_000_000) - price) / 10_000) * 10_000) : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">Rental yield and return calculator</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Thinking of buying in The Gambia to let out, long-term or as a holiday let? Enter your figures to see the yield, yearly cash flow and what you might make
        over the years you keep it. Every house and apartment for sale on Gambia Homes has this calculator built in, pre-filled with typical local rents.
      </p>
      {sp.price && (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          Building on a plot? <strong>Furnishing, repairs or building</strong> starts at a rough figure that makes plot plus building about the price of a typical home on the site. Replace it with your builder&apos;s quote, and the rent with what you expect once it&apos;s built.
        </p>
      )}
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <InvestmentCalculator
          priceGmd={price}
          monthly={monthlyGmd ? { gmd: monthlyGmd, n: national.rent?.n ?? 0, scope: "The Gambia", what: "homes to rent" } : null}
          nightly={null}
          priceEditable
          setupGmd={setup}
        />
      </div>
      <section className="mt-10 grid gap-6 text-sm text-slate-700 md:grid-cols-3">
        <div>
          <h2 className="mb-1 font-semibold text-slate-900">Gross and net yield</h2>
          <p>Gross yield is a year&apos;s rent divided by the price. Net yield takes off empty months, management, repairs and other costs, and divides by everything you spent, including buying costs and furnishing.</p>
        </div>
        <div>
          <h2 className="mb-1 font-semibold text-slate-900">Return over the years</h2>
          <p>The yearly return counts the rent you keep each year plus what you&apos;d get from selling at the end, after selling costs and any loan. It&apos;s the rate your money would have grown at.</p>
        </div>
        <div>
          <h2 className="mb-1 font-semibold text-slate-900">Before you buy</h2>
          <p>
            Check what similar places really let for, budget for a local manager if you live abroad, and{" "}
            <Link href="/how-it-works" className="text-brand-700 underline">verify the title</Link> before paying anything. See typical prices in the{" "}
            <Link href="/prices" className="text-brand-700 underline">price guide</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
