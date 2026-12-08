import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { TenancyForm } from "@/components/RentalForms";

export const metadata: Metadata = { title: "Add a tenancy — Gambia Homes", robots: { index: false } };

export default async function NewTenancyPage() {
  if (!(await auth())?.user) redirect("/signin?callbackUrl=/agent/rentals/new");
  const agent = await currentAgent();
  if (!agent) redirect("/agent");
  // Rental listings first; any of the landlord's listings can be linked.
  const listings = await db.property.findMany({
    where: { agentId: agent.id, estateId: null, status: { in: ["LIVE", "SOLD", "PENDING"] } },
    select: { id: true, title: true, area: true, priceGmd: true, status: true, purpose: true },
    orderBy: [{ purpose: "asc" }, { title: "asc" }],
  });
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link href="/agent?tab=rentals" className="text-sm text-slate-500 hover:underline">← Back to your rentals</Link>
      <div>
        <h1 className="text-2xl font-bold">Add a tenancy</h1>
        <p className="mt-1 text-slate-600">
          Any property you rent out, whether or not it&apos;s listed here. We work out when rent is due, keep the statement, and remind the tenant on WhatsApp before and after each due date.
        </p>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <TenancyForm listings={listings.sort((a, b) => (a.purpose === "RENT" ? 0 : 1) - (b.purpose === "RENT" ? 0 : 1))} />
      </section>
    </div>
  );
}
