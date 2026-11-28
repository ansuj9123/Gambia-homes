import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { listAreaPages } from "@/lib/area-page";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

// /sitemap.xml — every public page Google should know about. Submit it in Google Search Console once live.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [listings, areas] = await Promise.all([
    // Sample listings are demo data and stay out of search engines.
    db.property.findMany({ where: { status: "LIVE", sample: false }, select: { slug: true, updatedAt: true } }),
    listAreaPages(),
  ]);
  return [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/how-it-works"), changeFrequency: "monthly", priority: 0.6 },
    ...areas.map((a) => ({ url: absoluteUrl(a.path), changeFrequency: "daily" as const, priority: 0.8 })),
    ...listings.map((l) => ({ url: absoluteUrl(`/property/${l.slug}`), lastModified: l.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
