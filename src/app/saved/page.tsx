import Link from "next/link";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { PropertyCard } from "@/components/PropertyCard";
import { LocalSaved } from "@/components/LocalSaved";
import { ShortlistShare } from "@/components/ShortlistShare";
import { FeedbackList } from "@/components/FamilyFeedback";
import { feedbackFor } from "@/lib/shortlist";

export const metadata: Metadata = { title: "Saved properties — Gambia Homes" };
export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const session = await auth();
  const saved = session?.user?.id
    ? await db.savedProperty.findMany({
        where: { userId: session.user.id, property: { status: "LIVE" } },
        include: { property: true },
        orderBy: { createdAt: "desc" },
      })
    : null;
  const userId = session?.user?.id;
  const [share, feedback] = userId && saved
    ? await Promise.all([
        db.user.findUnique({ where: { id: userId }, select: { shortlistToken: true } }),
        feedbackFor(userId, saved.map((s) => s.propertyId)),
      ])
    : [null, {} as Awaited<ReturnType<typeof feedbackFor>>];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-bold">Saved properties</h1>
      {saved ? (
        <>
          <p className="mb-6 text-sm text-slate-500">Saved to your account, on every device.</p>
          <ShortlistShare token={share?.shortlistToken ?? null} count={saved.length} />
          {saved.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">
              Nothing saved yet. Tap ♡ on any listing to keep it here.{" "}
              <Link href="/search" className="font-medium text-brand-700 hover:underline">Start searching</Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {saved.map((s) => {
                const items = (feedback[s.propertyId] ?? []).map((f) => ({ id: f.id, name: f.name, vote: f.vote, note: f.note, updatedAt: f.updatedAt.toISOString(), mine: false }));
                return (
                  <div key={s.propertyId} className="flex flex-col gap-2">
                    <PropertyCard p={s.property} />
                    {items.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">What your family think</p>
                        <FeedbackList items={items} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <p className="mb-6 text-sm text-slate-500">
            Saved on this device only.{" "}
            <Link href="/signin?callbackUrl=/saved" className="font-medium text-brand-700 hover:underline">Sign in</Link> to keep them on
            every device and get alerts.
          </p>
          <LocalSaved />
        </>
      )}
    </div>
  );
}
