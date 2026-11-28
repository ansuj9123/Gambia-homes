import { db } from "@/lib/db";
import { TRUST_LEVELS, TYPES, labelFor } from "@/lib/constants";
import { formatMoney, rentSuffix } from "@/lib/format";
import { firstPhoto } from "@/components/PropertyImage";
import { ogCard, photoDataUrl } from "@/lib/og";

// Share preview image for a listing: /og/property/<slug>
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const p = await db.property.findFirst({ where: { slug: (await params).slug, status: "LIVE" } });
  if (!p) return new Response("Not found", { status: 404 });
  const facts = [p.bedrooms && `${p.bedrooms} bed`, p.plotSqm && `${p.plotSqm.toLocaleString("en-GB")} sqm`].filter(Boolean).join(" · ");
  return ogCard({
    eyebrow: `${labelFor(TYPES, p.type)} ${p.purpose === "RENT" ? "to rent" : "for sale"} · ${p.area}`,
    title: p.title.length > 70 ? `${p.title.slice(0, 67)}…` : p.title,
    lines: [`${formatMoney(p.priceGmd, "GBP")}${rentSuffix(p.rentPeriod)} · ${formatMoney(p.priceGmd, "GMD")}`, ...(facts ? [facts] : [])],
    badge: p.trustLevel >= 1 ? TRUST_LEVELS[p.trustLevel]?.label : undefined,
    photo: await photoDataUrl(firstPhoto(p.photos)?.src),
  });
}
