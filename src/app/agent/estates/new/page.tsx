import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { currentAgent } from "@/lib/permissions";
import { EstateDetailsForm } from "@/components/EstateForms";

export const metadata: Metadata = { title: "Add an estate — Gambia Homes", robots: { index: false } };

export default async function NewEstatePage() {
  if (!(await auth())?.user) redirect("/signin?callbackUrl=/agent/estates/new");
  if (!(await currentAgent())) redirect("/agent");
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link href="/agent?tab=estates" className="text-sm text-slate-500 hover:underline">← Back to your estates</Link>
      <div>
        <h1 className="text-2xl font-bold">Add an estate</h1>
        <p className="mt-1 text-slate-600">
          Sell a whole estate plot by plot. Next you&apos;ll add the plots (or import your surveyor&apos;s layout), then our team checks the estate&apos;s documents before it goes on sale.
        </p>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <EstateDetailsForm />
      </section>
    </div>
  );
}
