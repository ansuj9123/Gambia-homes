import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { listAreaPages } from "@/lib/area-page";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

// /sitemap.xml — every public page Google should know about. Submit it in Google Search Console once live.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [listings, areas, agents, estates] = await Promise.all([
    // Sample listings are demo data and stay out of search engines.
    db.property.findMany({ where: { status: "LIVE", sample: false }, select: { slug: true, updatedAt: true } }),
    listAreaPages(),
    db.agent.findMany({ where: { slug: { not: null }, properties: { some: { status: "LIVE", sample: false } } }, select: { slug: true } }),
    db.estate.findMany({ where: { status: "LIVE", sample: false }, select: { slug: true, updatedAt: true } }),
  ]);
  return [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/how-it-works"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/prices"), changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/calculator"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/estates"), changeFrequency: "daily", priority: 0.7 },
    ...estates.map((e) => ({ url: absoluteUrl(`/estates/${e.slug}`), lastModified: e.updatedAt, changeFrequency: "daily" as const, priority: 0.8 })),
    ...areas.map((a) => ({ url: absoluteUrl(a.path), changeFrequency: "daily" as const, priority: 0.8 })),
    ...agents.map((a) => ({ url: absoluteUrl(`/agents/${a.slug}`), changeFrequency: "weekly" as const, priority: 0.6 })),
    ...listings.map((l) => ({ url: absoluteUrl(`/property/${l.slug}`), lastModified: l.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
