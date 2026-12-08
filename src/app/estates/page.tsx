import type { Metadata } from "next";
import { expireBoosts } from "@/lib/agent-plans";
import { EstateTiles } from "@/components/EstateTiles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Estates selling plots in The Gambia | Gambia Homes",
  description: "New estates in The Gambia selling plot by plot: see every plot on a satellite map with its price, size and whether it's available, reserved or sold.",
  alternates: { canonical: "/estates" },
};

export default async function EstatesPage() {
  await expireBoosts();
  const tiles = await EstateTiles({});
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-bold">Estates selling plots</h1>
      <p className="mt-1 max-w-3xl text-slate-600">
        Developments sold plot by plot. Each estate page shows every plot on the map, coloured available, reserved or sold, with prices and sizes. Order a verification report on the plot you choose before paying.
      </p>
      <div className="mt-6">{tiles ?? <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No estates on sale right now.</p>}</div>
    </div>
  );
}
