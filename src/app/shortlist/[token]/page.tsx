import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { loadSharedShortlist } from "@/lib/shortlist";
import { SharedShortlist, type PublicFeedback } from "@/components/FamilyFeedback";
import { FAMILY_COOKIE } from "@/lib/constants";

export const dynamic = "force-dynamic";
// Private links: keep them out of search engines and don't leak the address to other sites.
export const metadata: Metadata = { title: "Shared shortlist — Gambia Homes", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharedShortlistPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const list = await loadSharedShortlist(token);
  if (!list) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">This shortlist isn&apos;t shared any more</h1>
        <p className="mt-2 text-slate-600">Ask the person who sent it for a new link.</p>
        <Link href="/search" className="mt-6 inline-block text-brand-700 underline">Browse homes in The Gambia</Link>
      </div>
    );
  }
  const me = (await cookies()).get(FAMILY_COOKIE)?.value;
  // Visitor ids stay on the server: the page only says which notes are yours.
  const feedback: Record<string, PublicFeedback[]> = Object.fromEntries(
    Object.entries(list.feedback).map(([id, items]) => [id, items.map(({ visitorId, updatedAt, ...f }) => ({ ...f, updatedAt: updatedAt.toISOString(), mine: !!me && visitorId === me }))]),
  );
  const who = list.firstName ? `${list.firstName}'s` : "A";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-bold">{who} shortlist</h1>
      <p className="mb-6 mt-1 max-w-2xl text-slate-600">
        {list.firstName ?? "Someone"} would like your opinion on {list.properties.length === 1 ? "this home" : `these ${list.properties.length} homes`} in The Gambia. Tap 👍 or 👎 and add a note.
        Everyone with this link sees the votes.
      </p>
      {list.properties.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">There&apos;s nothing on this shortlist at the moment.</p>
      ) : (
        <SharedShortlist token={token} properties={list.properties} feedback={feedback} />
      )}
      <p className="mt-10 rounded-xl bg-red-50 p-4 text-sm text-red-900">
        <strong>Stay safe:</strong> never send a deposit before a property has been viewed and verified. Pay only through a lawyer&apos;s client account or escrow.
      </p>
    </div>
  );
}
