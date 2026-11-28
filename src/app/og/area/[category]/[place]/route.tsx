import { findCategory, findPlace } from "@/lib/seo";
import { loadAreaPage } from "@/lib/area-page";
import { formatMoney } from "@/lib/format";
import { ogCard } from "@/lib/og";

// Share preview image for an area page: /og/area/<category>/<place>
export async function GET(_req: Request, { params }: { params: Promise<{ category: string; place: string }> }) {
  const { category, place } = await params;
  const c = findCategory(category);
  const p = findPlace(place);
  if (!c || !p) return new Response("Not found", { status: 404 });
  const { title, stats } = await loadAreaPage(c, p);
  const suffix = stats.rentPeriod === "MONTH" ? " / month" : stats.rentPeriod === "NIGHT" ? " / night" : "";
  return ogCard({
    eyebrow: "Property search",
    title,
    lines: [
      stats.count ? `${stats.count} ${stats.count === 1 ? "listing" : "listings"}${stats.min !== null ? ` from ${formatMoney(stats.min, "GBP")}${suffix}` : ""}` : "New listings added regularly",
      "Prices in £, $, € and dalasi",
    ],
    badge: stats.verified ? `${stats.verified} site-verified` : undefined,
  });
}
