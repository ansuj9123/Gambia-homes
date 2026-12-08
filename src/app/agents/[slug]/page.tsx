import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { whatsappLink } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";
import { BASIS_LABEL, ratingSummary, reviewBasis, splitList } from "@/lib/agents";
import { isPro } from "@/lib/agent-plans";
import { collapseEstatePlots, estateCards } from "@/lib/estates";
import { PropertyCard } from "@/components/PropertyCard";
import { ReviewForm, Stars } from "@/components/AgentProfileForms";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };
const when = (d: Date) => d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

async function load(slug: string) {
  return db.agent.findUnique({ where: { slug }, include: { properties: { where: { status: { in: ["LIVE", "SOLD"] } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }] } } });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const agent = await load((await params).slug);
  if (!agent) return { title: "Agent not found", robots: { index: false } };
  const name = agent.agency ?? agent.name;
  const live = agent.properties.filter((p) => p.status === "LIVE").length;
  const allSample = agent.properties.length > 0 && agent.properties.every((p) => p.sample);
  return {
    title: `${name}: property agent in The Gambia | Gambia Homes`,
    description: `${name} on Gambia Homes: ${live} ${live === 1 ? "listing" : "listings"} for sale and rent${agent.areasServed ? ` in ${agent.areasServed}` : ""}. Read reviews from verified buyers.`.slice(0, 300),
    alternates: { canonical: `/agents/${agent.slug}` },
    robots: allSample || agent.properties.length === 0 ? { index: false, follow: true } : undefined,
  };
}

export default async function AgentProfilePage({ params }: Props) {
  const agent = await load((await params).slug);
  if (!agent) notFound();
  const name = agent.agency ?? agent.name;
  const live = collapseEstatePlots(agent.properties.filter((p) => p.status === "LIVE"));
  const estates = await estateCards(live);
  const sold = agent.properties.filter((p) => p.status === "SOLD").length;
  const [rating, reviews] = await Promise.all([
    ratingSummary(agent.id),
    db.agentReview.findMany({ where: { agentId: agent.id, status: "PUBLISHED" }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const userId = (await auth())?.user?.id;
  const basis = userId ? await reviewBasis(userId, agent.id) : null;
  const mine = userId ? await db.agentReview.findUnique({ where: { agentId_userId: { agentId: agent.id, userId } } }) : null;
  const areas = splitList(agent.areasServed);
  const languages = splitList(agent.languages);
  const section = "rounded-xl border border-slate-200 bg-white p-5";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    name,
    url: absoluteUrl(`/agents/${agent.slug}`),
    areaServed: areas.length ? areas : "The Gambia",
    ...(rating.count ? { aggregateRating: { "@type": "AggregateRating", ratingValue: rating.average, reviewCount: rating.count, bestRating: 5, worstRating: 1 } } : {}),
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className={section}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold">
                  {name}
                  {isPro(agent) && <span className="ml-2 rounded bg-brand-600 px-2 py-0.5 align-middle text-xs font-bold uppercase tracking-wide text-white">Pro agent</span>}
                </h1>
                <p className="text-slate-600">{agent.agency ? agent.name : "Private seller"} · on Gambia Homes since {when(agent.createdAt)}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  {agent.verified ? (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">✓ ID verified by Gambia Homes</span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">ID not yet verified</span>
                  )}
                  {rating.count > 0 ? (
                    <span className="flex items-center gap-1"><Stars value={rating.average!} /> <strong>{rating.average}</strong> <span className="text-slate-500">({rating.count} {rating.count === 1 ? "review" : "reviews"})</span></span>
                  ) : (
                    <span className="text-slate-500">No reviews yet</span>
                  )}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-center text-sm">
                <div className="rounded-lg bg-slate-50 px-4 py-2"><dt className="text-slate-500">Listings</dt><dd className="text-xl font-bold">{live.length}</dd></div>
                <div className="rounded-lg bg-slate-50 px-4 py-2"><dt className="text-slate-500">Sold or let</dt><dd className="text-xl font-bold">{sold}</dd></div>
              </dl>
            </div>
            {agent.bio && <p className="mt-4 whitespace-pre-line text-slate-700">{agent.bio}</p>}
            {(areas.length > 0 || languages.length > 0) && (
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                {areas.length > 0 && <div><dt className="text-slate-500">Areas covered</dt><dd className="mt-1 flex flex-wrap gap-1">{areas.map((a) => <span key={a} className="rounded-full bg-slate-100 px-2 py-0.5">{a}</span>)}</dd></div>}
                {languages.length > 0 && <div><dt className="text-slate-500">Languages</dt><dd className="mt-1">{languages.join(", ")}</dd></div>}
              </dl>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">Listings ({live.length})</h2>
            {live.length ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{live.map((p) => <PropertyCard key={p.id} p={p} estate={p.estateId ? estates[p.estateId] : undefined} />)}</div>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No listings on the market right now.</p>
            )}
          </section>

          <section className={section}>
            <h2 className="mb-1 text-lg font-semibold">Reviews</h2>
            <p className="mb-4 text-sm text-slate-500">Only buyers who enquired, booked a viewing or bought through {name} on Gambia Homes can leave a review.</p>
            {reviews.length ? (
              <ul className="space-y-5">
                {reviews.map((r) => (
                  <li key={r.id} className="border-t border-slate-100 pt-4 first:border-0 first:pt-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <Stars value={r.rating} />
                      <strong>{r.user.name?.split(" ")[0] ?? "Buyer"}</strong>
                      <span className="rounded bg-emerald-50 px-1.5 text-xs font-medium text-emerald-800">{BASIS_LABEL[r.basis]}</span>
                      <span className="text-slate-500">{r.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-line text-slate-700">{r.body}</p>
                    {r.reply && (
                      <div className="mt-2 border-l-2 border-slate-300 pl-3 text-sm">
                        <p className="font-medium text-slate-800">Reply from {name}</p>
                        <p className="whitespace-pre-line text-slate-700">{r.reply}</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-600">No reviews yet.</p>
            )}

            <div className="mt-6 border-t border-slate-100 pt-5">
              {mine?.status === "HIDDEN" ? (
                <p className="text-sm text-slate-600">Your review was hidden by our team ({mine.hiddenReason}).</p>
              ) : basis ? (
                <>
                  <h3 className="mb-3 font-semibold">{mine ? "Update your review" : `Review ${name}`}</h3>
                  <ReviewForm agentId={agent.id} basisLabel={BASIS_LABEL[basis]} existing={mine ? { rating: mine.rating, body: mine.body } : undefined} />
                </>
              ) : userId ? (
                <p className="text-sm text-slate-600">You can review {name} after you&apos;ve enquired, booked a viewing or bought through them on Gambia Homes.</p>
              ) : (
                <p className="text-sm text-slate-600"><Link href={`/signin?callbackUrl=/agents/${agent.slug}`} className="text-brand-700 underline">Sign in</Link> to review {name} if you&apos;ve dealt with them through Gambia Homes.</p>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className={section}>
            <p className="font-semibold">Contact {name}</p>
            <a href={whatsappLink(agent.phone, `Hello, I found you on Gambia Homes.`)} target="_blank" rel="noopener noreferrer" className="mt-3 flex w-full items-center justify-center rounded-lg bg-[#25d366] px-4 py-2.5 text-sm font-semibold text-white">
              Chat on WhatsApp
            </a>
            <p className="mt-2 text-xs text-slate-500">Or message them from any of their listings, so your enquiry is recorded and you can review them later.</p>
          </div>
          <div className="rounded-xl bg-red-50 p-4 text-sm text-red-900">
            <p className="font-semibold">Protect your money</p>
            <p>Never pay a deposit to an agent before a viewing and a verification report. Pay only through a lawyer&apos;s client account or escrow.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
