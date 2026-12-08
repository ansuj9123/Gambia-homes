import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/auth";
import { db } from "@/lib/db";
import { Price } from "@/components/CurrencyProvider";
import { RequestPurchaseForm } from "@/components/PurchaseForms";

export const metadata: Metadata = { title: "Buy with Gambia Homes — assisted purchase", robots: { index: false } };

export default async function AssistedPurchasePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) redirect(`/signin?callbackUrl=/buy/${slug}`);
  const p = await db.property.findFirst({ where: { slug, status: "LIVE", purpose: "SALE" } });
  if (!p) notFound();
  const open = await db.purchaseCase.findFirst({ where: { userId: user.id, propertyId: p.id, status: { in: ["REQUESTED", "ACTIVE"] } }, select: { id: true } });
  if (open) redirect(`/purchases/${open.id}`);

  const steps = [
    ["A partner lawyer is assigned", "They agree the price with the seller and check the sale agreement."],
    ["You pay the lawyer's client account", "Not the seller, not an agent. The details appear in your case only after our team has checked them."],
    ["The transfer is registered", "Your lawyer registers the transfer or lease and uploads the deed to your case."],
    ["You approve, then the seller is paid", "The money stays with the lawyer until you approve."],
  ];
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Link href={`/property/${p.slug}`} className="text-sm text-slate-500 hover:underline">← Back to the listing</Link>
      <h1 className="mt-1 text-2xl font-bold">Buy with Gambia Homes</h1>
      <p className="mt-1 max-w-2xl text-slate-600">
        <strong>{p.title}</strong>, {p.area} · asking <Price gmd={p.priceGmd} showDalasi />. A partner lawyer handles the purchase and holds your money until the transfer is registered, so you can buy safely from abroad.
      </p>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        <ol className="space-y-3">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
              <span><span className="font-semibold">{t}</span><span className="block text-sm text-slate-600">{d}</span></span>
            </li>
          ))}
          <li className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            Fees: the partner lawyer&apos;s fee and government transfer costs are agreed with you up front, before anything is signed. We strongly recommend a full verification report first.
          </li>
        </ol>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <RequestPurchaseForm propertyId={p.id} defaults={{ name: user.name ?? "", email: user.email ?? "", phone: user.phone ?? "", country: user.country ?? "" }} />
        </div>
      </div>
    </div>
  );
}
