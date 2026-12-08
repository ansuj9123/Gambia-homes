import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { AGENT_PRODUCTS, ENQUIRY_KINDS, TYPES, isAgentProduct, labelFor } from "@/lib/constants";
import { featureActive, fmtDate, isPro } from "@/lib/agent-plans";
import { ESTATE_STATUS, estateSummaries } from "@/lib/estates";
import { orderPriceGmd } from "@/lib/mobile-money";
import { featureWithCredit, startAgentOrder } from "@/app/promote-actions";
import { formatMoney, rentSuffix, whatsappLink } from "@/lib/format";
import { updateLeadStatus } from "@/app/agent-actions";
import { PropertyImage } from "@/components/PropertyImage";
import { TrustBadge } from "@/components/TrustBadge";
import { ViewingHoursForm } from "@/components/ViewingHoursForm";
import { RentalsTab } from "@/components/RentalsTab";
import { AgentProfileForm, ReplyForm, Stars } from "@/components/AgentProfileForms";
import { BASIS_LABEL, ensureAgentSlug, ratingSummary } from "@/lib/agents";
import { setViewingStatus } from "@/app/viewing-actions";
import { BANJUL_TZ, formatSlot, parseHours, zoneCity, type ViewingHours } from "@/lib/viewings";

export const metadata: Metadata = { title: "Agent portal — Gambia Homes" };

const STATUS_STYLE: Record<string, string> = {
  LIVE: "bg-emerald-100 text-emerald-800",
  PENDING: "bg-amber-100 text-amber-900",
  REJECTED: "bg-red-100 text-red-800",
  SOLD: "bg-slate-200 text-slate-700",
  WITHDRAWN: "bg-slate-200 text-slate-700",
};
const STATUS_LABEL: Record<string, string> = { LIVE: "Live", PENDING: "In review", REJECTED: "Rejected", SOLD: "Sold / let", WITHDRAWN: "Withdrawn" };
const LEAD_STYLE: Record<string, string> = { NEW: "bg-red-600 text-white", CONTACTED: "bg-sky-100 text-sky-800", CLOSED: "bg-slate-100 text-slate-600" };
const when = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function AgentPortal({ searchParams }: { searchParams: Promise<{ tab?: string; done?: string; error?: string; payment?: string; ended?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/signin?callbackUrl=/agent");
  const agent = await currentAgent();

  if (!agent) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="text-2xl font-bold">Agent portal</h1>
        <p className="mt-3 text-slate-700">Your account isn&apos;t linked to an agent profile yet. Two ways to get access:</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-slate-700">
          <li>
            <strong>Already listing with us?</strong> Sign out, then sign in with a code sent to the WhatsApp number on your listings. Your
            listings will appear here automatically.
          </li>
          <li>
            <strong>New to Gambia Homes?</strong>{" "}
            <Link href="/list-property" className="font-semibold text-brand-700 hover:underline">List your first property</Link> while
            signed in, and this portal opens for you.
          </li>
        </ol>
      </div>
    );
  }

  const sp = await searchParams;
  const tabParam = sp.tab;
  const tab = tabParam === "leads" || tabParam === "viewings" || tabParam === "profile" || tabParam === "promote" || tabParam === "estates" || tabParam === "rentals" ? tabParam : "listings";
  const openRepairs = await db.repair.count({ where: { tenancy: { agentId: agent.id, status: "ACTIVE" }, status: "REPORTED" } });
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [listings, leads, newLeads, leads30, viewings, toConfirm] = await Promise.all([
    // Estate plots are managed under Estates, so they don't fill this list.
    db.property.findMany({
      where: { agentId: agent.id, estateId: null },
      include: { _count: { select: { enquiries: true, savedBy: true } } },
      orderBy: { updatedAt: "desc" },
    }),
    tab === "leads"
      ? db.enquiry.findMany({ where: { property: { agentId: agent.id } }, include: { property: true }, orderBy: { createdAt: "desc" }, take: 200 })
      : Promise.resolve([]),
    db.enquiry.count({ where: { property: { agentId: agent.id }, status: "NEW" } }),
    db.enquiry.count({ where: { property: { agentId: agent.id }, createdAt: { gte: since } } }),
    tab === "viewings"
      ? db.viewing.findMany({
          where: { agentId: agent.id, startsAt: { gte: new Date(Date.now() - 7 * 86_400_000) } },
          include: { property: { select: { slug: true, title: true } } },
          orderBy: { startsAt: "asc" },
        })
      : Promise.resolve([]),
    db.viewing.count({ where: { agentId: agent.id, status: "BOOKED", startsAt: { gte: new Date() } } }),
  ]);

  const stats = [
    { label: "Live listings", value: listings.filter((l) => l.status === "LIVE").length },
    { label: "In review", value: listings.filter((l) => l.status === "PENDING").length },
    { label: "New leads", value: newLeads },
    { label: "Leads, last 30 days", value: leads30 },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Agent portal</h1>
          <p className="text-sm text-slate-500">
            {agent.agency ?? agent.name} · {agent.phone} · {agent.verified ? "ID verified" : "Not yet verified"}
          </p>
        </div>
        <Link href="/list-property" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Add a listing</Link>
      </div>

      <dl className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <dt className="text-xs uppercase tracking-wide text-slate-500">{s.label}</dt>
            <dd className="text-2xl font-bold">{s.value}</dd>
          </div>
        ))}
      </dl>

      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/agent" className={`rounded-full px-3 py-1.5 ${tab === "listings" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>Listings ({listings.length})</Link>
        <Link href="/agent?tab=leads" className={`rounded-full px-3 py-1.5 ${tab === "leads" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>
          Leads {newLeads > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{newLeads}</span>}
        </Link>
        <Link href="/agent?tab=profile" className={`rounded-full px-3 py-1.5 ${tab === "profile" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>
          Profile and reviews
        </Link>
        <Link href="/agent?tab=estates" className={`rounded-full px-3 py-1.5 ${tab === "estates" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>
          Estates
        </Link>
        <Link href="/agent?tab=rentals" className={`rounded-full px-3 py-1.5 ${tab === "rentals" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>
          Rentals {openRepairs > 0 && <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-xs text-white">{openRepairs}</span>}
        </Link>
        <Link href="/agent?tab=promote" className={`rounded-full px-3 py-1.5 ${tab === "promote" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>
          Promote {isPro(agent) && <span className="ml-1 rounded bg-brand-600 px-1 text-[10px] font-bold text-white">PRO</span>}
        </Link>
        <Link href="/agent?tab=viewings" className={`rounded-full px-3 py-1.5 ${tab === "viewings" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>
          Viewings {toConfirm > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{toConfirm}</span>}
        </Link>
      </nav>

      {tab === "rentals" ? (
        <RentalsTab agentId={agent.id} showEnded={sp.ended === "1"} />
      ) : tab === "estates" ? (
        <EstatesTab agentId={agent.id} />
      ) : tab === "promote" ? (
        <PromoteTab agent={agent} listings={listings} done={sp.done} error={sp.error} cancelled={sp.payment === "cancelled"} />
      ) : tab === "profile" ? (
        <ProfileTab agent={agent} />
      ) : tab === "viewings" ? (
        <ViewingsTab viewings={viewings} hours={parseHours(agent.viewingHours)} />
      ) : tab === "listings" ? (
        listings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No listings yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {listings.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-4 p-3">
                <PropertyImage type={l.type} area={l.area} photos={l.photos} className="h-16 w-24 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{l.title}</p>
                  <p className="text-sm text-slate-500">
                    {labelFor(TYPES, l.type)} · {l.area} · {formatMoney(l.priceGmd, "GMD")}{rentSuffix(l.rentPeriod)} · {JSON.parse(l.photos || "[]").length} photos
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[l.status] ?? ""}`}>{STATUS_LABEL[l.status] ?? l.status}</span>
                <TrustBadge level={l.trustLevel} />
                {featureActive(l) && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-amber-950">Featured{l.featuredUntil ? ` until ${fmtDate(l.featuredUntil)}` : ""}</span>}
                <span className="text-sm text-slate-600">{l.views} views · {l._count.savedBy} saves · {l._count.enquiries} leads</span>
                <span className="flex gap-3 text-sm">
                  <Link href={`/agent/listings/${l.id}`} className="font-medium text-brand-700 hover:underline">Edit</Link>
                  {l.status === "LIVE" && <Link href={`/property/${l.slug}`} className="text-slate-600 hover:underline">View</Link>}
                  {l.status === "LIVE" && !featureActive(l) && <Link href="/agent?tab=promote" className="font-medium text-amber-700 hover:underline">Feature</Link>}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : leads.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No leads yet. Listings with photos and a higher trust level get more enquiries.</p>
      ) : (
        <ul className="space-y-3">
          {leads.map((e) => (
            <li key={e.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {e.name}
                    {e.country && <span className="font-normal text-slate-500"> · {e.country}</span>}
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${LEAD_STYLE[e.status] ?? ""}`}>{e.status === "NEW" ? "New" : e.status === "CONTACTED" ? "Contacted" : "Closed"}</span>
                  </p>
                  <p className="text-sm text-slate-500">
                    {labelFor(ENQUIRY_KINDS, e.kind)} about{" "}
                    <Link href={`/property/${e.property.slug}`} className="text-brand-700 hover:underline">{e.property.title}</Link> · {when(e.createdAt)}
                  </p>
                </div>
                <form action={updateLeadStatus} className="flex items-center gap-2 text-sm">
                  <input type="hidden" name="id" value={e.id} />
                  <select name="status" defaultValue={e.status} className="rounded border border-slate-300 px-2 py-1">
                    <option value="NEW">New</option>
                    <option value="CONTACTED">Contacted</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                  <button className="rounded bg-slate-900 px-2.5 py-1 text-white">Update</button>
                </form>
              </div>
              <p className="mt-2 whitespace-pre-line text-slate-700">{e.message}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {e.phone && (
                  <a href={whatsappLink(e.phone, `Hello ${e.name}, thank you for your enquiry about "${e.property.title}" on Gambia Homes.`)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#25d366] px-3 py-1.5 font-semibold text-white">
                    WhatsApp {e.phone}
                  </a>
                )}
                <a href={`mailto:${e.email}?subject=${encodeURIComponent(`Your enquiry: ${e.property.title}`)}`} className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium">
                  Email {e.email}
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const VIEWING_STYLE: Record<string, string> = {
  BOOKED: "bg-red-600 text-white",
  CONFIRMED: "bg-emerald-100 text-emerald-800",
  CANCELLED: "bg-slate-100 text-slate-500 line-through",
  DONE: "bg-slate-100 text-slate-600",
};
const VIEWING_LABEL: Record<string, string> = { BOOKED: "Needs confirming", CONFIRMED: "Confirmed", CANCELLED: "Cancelled", DONE: "Done" };

type AgentViewing = {
  id: string;
  startsAt: Date;
  minutes: number;
  kind: string;
  status: string;
  name: string;
  email: string;
  phone: string | null;
  timeZone: string;
  note: string | null;
  property: { slug: string; title: string };
};

function ViewingItem({ v }: { v: AgentViewing }) {
  const btn = "rounded-md px-2.5 py-1 text-sm font-medium";
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {formatSlot(v.startsAt, BANJUL_TZ)} <span className="font-normal text-slate-500">Banjul time · {v.minutes} min</span>
            <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${VIEWING_STYLE[v.status] ?? ""}`}>{VIEWING_LABEL[v.status] ?? v.status}</span>
          </p>
          <p className="text-sm text-slate-600">
            {v.kind === "VIDEO" ? "Video call" : "In person"} with <strong>{v.name}</strong>
            {v.timeZone !== BANJUL_TZ && <> · {formatSlot(v.startsAt, v.timeZone, false)} their time ({zoneCity(v.timeZone)})</>}
          </p>
          <p className="text-sm text-slate-500">
            <Link href={`/property/${v.property.slug}`} className="text-brand-700 hover:underline">{v.property.title}</Link>
          </p>
          {v.note && <p className="mt-1 text-sm text-slate-700">&ldquo;{v.note}&rdquo;</p>}
        </div>
        {(v.status === "BOOKED" || v.status === "CONFIRMED") && (
          <div className="flex flex-wrap gap-2">
            {v.status === "BOOKED" && (
              <form action={setViewingStatus}>
                <input type="hidden" name="id" value={v.id} />
                <input type="hidden" name="status" value="CONFIRMED" />
                <button className={`${btn} bg-emerald-600 text-white`}>Confirm</button>
              </form>
            )}
            {v.startsAt.getTime() < Date.now() && (
              <form action={setViewingStatus}>
                <input type="hidden" name="id" value={v.id} />
                <input type="hidden" name="status" value="DONE" />
                <button className={`${btn} bg-slate-900 text-white`}>Mark done</button>
              </form>
            )}
            <form action={setViewingStatus}>
              <input type="hidden" name="id" value={v.id} />
              <input type="hidden" name="status" value="CANCELLED" />
              <button className={`${btn} border border-red-300 text-red-700`}>Cancel</button>
            </form>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {v.phone && (
          <a
            href={whatsappLink(v.phone, `Hello ${v.name}, this is about your ${v.kind === "VIDEO" ? "video " : ""}viewing of "${v.property.title}" on ${formatSlot(v.startsAt, v.timeZone)} (${zoneCity(v.timeZone)} time).`)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-[#25d366] px-3 py-1.5 font-semibold text-white"
          >
            WhatsApp {v.phone}
          </a>
        )}
        <a href={`mailto:${v.email}`} className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium">Email {v.email}</a>
        {v.status !== "CANCELLED" && <a href={`/api/viewings/${v.id}/ics`} className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium">Add to calendar</a>}
      </div>
    </li>
  );
}

function ViewingsTab({ viewings, hours }: { viewings: AgentViewing[]; hours: ViewingHours }) {
  const now = Date.now();
  const upcoming = viewings.filter((v) => v.startsAt.getTime() >= now - v.minutes * 60_000);
  const past = viewings.filter((v) => !upcoming.includes(v));
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Upcoming viewings</h2>
        {upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No viewings booked yet. Buyers book from the &quot;Book viewing&quot; tab on your listings.</p>
        ) : (
          <ul className="space-y-3">{upcoming.map((v) => <ViewingItem key={v.id} v={v} />)}</ul>
        )}
        {past.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm font-medium text-slate-600">Earlier this week ({past.length})</summary>
            <ul className="mt-2 space-y-3">{past.map((v) => <ViewingItem key={v.id} v={v} />)}</ul>
          </details>
        )}
      </div>
      <section className="h-fit rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-lg font-semibold">Your viewing hours</h2>
        <ViewingHoursForm hours={hours} />
      </section>
    </div>
  );
}

async function ProfileTab({ agent }: { agent: { id: string; slug: string | null; agency: string | null; name: string; bio: string | null; areasServed: string | null; languages: string | null } }) {
  const slug = await ensureAgentSlug(agent);
  const [rating, reviews] = await Promise.all([
    ratingSummary(agent.id),
    db.agentReview.findMany({ where: { agentId: agent.id }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section className="h-fit rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Your public profile</h2>
          <Link href={`/agents/${slug}`} className="text-sm font-medium text-brand-700 underline">View it as buyers see it</Link>
        </div>
        <AgentProfileForm bio={agent.bio ?? ""} areasServed={agent.areasServed ?? ""} languages={agent.languages ?? ""} />
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Reviews</h2>
        <p className="mb-4 text-sm text-slate-600">
          {rating.count ? <><Stars value={rating.average!} /> {rating.average} from {rating.count} {rating.count === 1 ? "review" : "reviews"}. </> : "No reviews yet. "}
          Buyers can review you after an enquiry, viewing or purchase through Gambia Homes. You can reply once to each, publicly.
        </p>
        <ul className="space-y-4">
          {reviews.map((r) => (
            <li key={r.id} className="border-t border-slate-100 pt-3 text-sm first:border-0 first:pt-0">
              <p className="flex flex-wrap items-center gap-2">
                <Stars value={r.rating} size="text-sm" /> <strong>{r.user.name?.split(" ")[0] ?? "Buyer"}</strong>
                <span className="text-xs text-slate-500">{BASIS_LABEL[r.basis]} · {r.createdAt.toLocaleDateString("en-GB")}</span>
                {r.status === "HIDDEN" && <span className="rounded bg-slate-200 px-1.5 text-xs">Hidden by Gambia Homes</span>}
              </p>
              <p className="mt-1 whitespace-pre-line text-slate-700">{r.body}</p>
              {r.reply ? (
                <p className="mt-2 border-l-2 border-slate-300 pl-3 text-slate-700"><span className="font-medium">Your reply:</span> {r.reply}</p>
              ) : r.status === "PUBLISHED" ? (
                <ReplyForm reviewId={r.id} />
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

type PromoteListing = { id: string; slug: string; title: string; status: string; createdAt: Date; featured: boolean; featuredUntil: Date | null; views: number; _count: { enquiries: number; savedBy: number } };

async function PromoteTab({ agent, listings, done, error, cancelled }: { agent: { id: string; plan: string; planUntil: Date | null; featureCredits: number }; listings: PromoteListing[]; done?: string; error?: string; cancelled?: boolean }) {
  const pro = isPro(agent);
  const orders = await db.agentOrder.findMany({ where: { agentId: agent.id }, include: { property: { select: { title: true } } }, orderBy: { createdAt: "desc" }, take: 20 });
  // Fixed order (newest first): the main list sorts by last update, which would move rows as soon as one is featured.
  const live = listings.filter((l) => l.status === "LIVE").sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const price = (gbp: number) => `£${gbp} (D${orderPriceGmd(gbp).toLocaleString("en-GB")})`;
  const box = "rounded-xl border border-slate-200 bg-white p-5";
  const P = AGENT_PRODUCTS;
  const ORDER_STATUS: Record<string, string> = { AWAITING_PAYMENT: "Not paid", PAID: "Paid", CANCELLED: "Cancelled" };
  return (
    <div className="space-y-6">
      {done && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{done}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {cancelled && <p role="status" className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800">Payment cancelled. Nothing was charged.</p>}

      <section className={box}>
        <h2 className="text-lg font-semibold">Your plan</h2>
        <p className="mt-1 text-sm text-slate-600">
          {pro ? (
            <>
              <strong className="text-brand-700">Pro</strong> until <strong>{fmtDate(agent.planUntil!)}</strong> · {agent.featureCredits} free {agent.featureCredits === 1 ? "feature" : "features"} left. Buying again adds to your end date.
            </>
          ) : (
            <>You&apos;re on the <strong>Free</strong> plan.</>
          )}
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4">
            <h3 className="font-semibold">Free</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
              <li>Unlimited listings, leads and viewing bookings</li>
              <li>Public profile with reviews</li>
              <li>Feature any listing when you need it</li>
            </ul>
          </div>
          <div className="rounded-lg border-2 border-brand-600 p-4">
            <h3 className="font-semibold">Pro <span className="text-sm font-normal text-slate-500">· from £20 a month</span></h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
              <li><strong>Pro</strong> badge on your listings and profile</li>
              <li>Your listings show above free listings in search (after featured ones)</li>
              <li>{P.PRO_MONTH.credits} free 7-day features a month ({P.PRO_YEAR.credits} with the yearly plan)</li>
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["PRO_MONTH", "PRO_YEAR"] as const).map((k) => (
                <form key={k} action={startAgentOrder}>
                  <input type="hidden" name="product" value={k} />
                  <button className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                    {P[k].short}: {price(P[k].priceGbp)}
                  </button>
                </form>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Paid once, no automatic renewal. The yearly plan saves £{P.PRO_MONTH.priceGbp * 12 - P.PRO_YEAR.priceGbp}.</p>
          </div>
        </div>
      </section>

      <section className={box}>
        <h2 className="text-lg font-semibold">Feature a listing</h2>
        <p className="mt-1 text-sm text-slate-600">Featured listings show first in search results and area pages, appear on the home page, and carry a Featured badge.</p>
        {live.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">You have no live listings to feature.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr><th className="py-2 pr-3">Listing</th><th className="py-2 pr-3">Views</th><th className="py-2 pr-3">Saves</th><th className="py-2 pr-3">Leads</th><th className="py-2 pr-3">Featured</th><th className="py-2">Feature it</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {live.map((l) => {
                  const on = featureActive(l);
                  const byTeam = on && !l.featuredUntil;
                  return (
                    <tr key={l.id}>
                      <td className="py-2 pr-3"><Link href={`/property/${l.slug}`} className="font-medium hover:underline">{l.title}</Link></td>
                      <td className="py-2 pr-3">{l.views}</td>
                      <td className="py-2 pr-3">{l._count.savedBy}</td>
                      <td className="py-2 pr-3">{l._count.enquiries}</td>
                      <td className="py-2 pr-3">{byTeam ? "By our team" : on ? <span className="font-medium text-amber-700">Until {fmtDate(l.featuredUntil!)}</span> : "—"}</td>
                      <td className="py-2">
                        {byTeam ? null : (
                          <div className="flex flex-wrap gap-1">
                            {pro && agent.featureCredits > 0 && (
                              <form action={featureWithCredit}>
                                <input type="hidden" name="propertyId" value={l.id} />
                                <button className="rounded border border-brand-600 px-2 py-1 text-xs font-semibold text-brand-700">{on ? "+7 days free" : "7 days free"}</button>
                              </form>
                            )}
                            {(["FEATURE_7", "FEATURE_30"] as const).map((k) => (
                              <form key={k} action={startAgentOrder}>
                                <input type="hidden" name="product" value={k} />
                                <input type="hidden" name="propertyId" value={l.id} />
                                <button className="rounded bg-amber-400 px-2 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-300">{on ? "+" : ""}{P[k].short}: £{P[k].priceGbp}</button>
                              </form>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">Pay by card in pounds, or the dalasi amount with Wave or Afrimoney (7 days: D{orderPriceGmd(P.FEATURE_7.priceGbp).toLocaleString("en-GB")}, 30 days: D{orderPriceGmd(P.FEATURE_30.priceGbp).toLocaleString("en-GB")}). Featuring again adds days to the current end date. Views don&apos;t count your own visits.</p>
      </section>

      {orders.length > 0 && (
        <section className={box}>
          <h2 className="text-lg font-semibold">Your orders</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {o.product === "FEATURE_7_CREDIT" ? "Featured for 7 days (free Pro feature)" : isAgentProduct(o.product) ? AGENT_PRODUCTS[o.product].label : o.product}
                  {o.property && <span className="text-slate-500"> · {o.property.title}</span>}
                  <span className="text-slate-500"> · {o.createdAt.toLocaleDateString("en-GB")}</span>
                </span>
                <span className="flex items-center gap-3">
                  {o.priceGbp > 0 && <span>£{o.priceGbp}</span>}
                  <span className={o.status === "PAID" ? "text-emerald-700" : "text-slate-500"}>{ORDER_STATUS[o.status] ?? o.status}{o.status === "PAID" && o.endsAt ? `, until ${fmtDate(o.endsAt)}` : ""}</span>
                  {o.status === "AWAITING_PAYMENT" && <Link href={`/pay/${o.id}`} className="font-medium text-brand-700 underline">Pay now</Link>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

async function EstatesTab({ agentId }: { agentId: string }) {
  const estates = await db.estate.findMany({ where: { agentId }, orderBy: { createdAt: "desc" } });
  const sums = await estateSummaries(estates.map((e) => e.id));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-semibold">Estates</h2>
          <p className="text-sm text-slate-600">Selling a whole estate? Add it once, add its plots (or import the layout plan), and track reservations and sales plot by plot.</p>
        </div>
        <Link href="/agent/estates/new" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Add an estate</Link>
      </div>
      {estates.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">No estates yet.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {estates.map((e) => {
            const s = sums.get(e.id)!;
            const pct = (n: number) => (s.total ? Math.round((n / s.total) * 100) : 0);
            return (
              <li key={e.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link href={`/agent/estates/${e.id}`} className="text-lg font-semibold hover:underline">{e.name}</Link>
                    <p className="text-sm text-slate-500">{e.area}, {e.region} · {ESTATE_STATUS[e.status] ?? e.status}</p>
                  </div>
                  <Link href={`/agent/estates/${e.id}`} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium">Manage</Link>
                </div>
                <p className="mt-3 text-sm">
                  <strong>{s.total}</strong> plots · <span className="text-emerald-700">{s.available} available</span> · <span className="text-amber-700">{s.reserved} reserved</span> · <span className="text-red-700">{s.sold} sold</span>
                </p>
                {s.total > 0 && (
                  <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="bg-red-600" style={{ width: `${pct(s.sold)}%` }} />
                    <div className="bg-amber-500" style={{ width: `${pct(s.reserved)}%` }} />
                    <div className="bg-emerald-600" style={{ width: `${pct(s.available)}%` }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
