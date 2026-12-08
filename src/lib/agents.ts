import { db } from "./db";
import { slugify } from "./format";

// Public agent profiles and verified-buyer reviews.

/** A readable, unique profile address: "kombo-realty-x7k2". Stays the same once set. */
export async function ensureAgentSlug(agent: { id: string; slug: string | null; agency: string | null; name: string }) {
  if (agent.slug) return agent.slug;
  const base = slugify((agent.agency ?? agent.name).replace(/\(sample\)/i, "")) || "agent";
  const slug = `${base}-${agent.id.slice(-4).toLowerCase()}`;
  await db.agent.updateMany({ where: { id: agent.id, slug: null }, data: { slug } });
  return (await db.agent.findUnique({ where: { id: agent.id }, select: { slug: true } }))!.slug!;
}

export const BASIS_LABEL: Record<string, string> = { PURCHASE: "Verified purchase", VIEWING: "Verified viewing", ENQUIRY: "Verified enquiry" };

/**
 * Whether this person may review this agent, and on what basis: they must have dealt with the
 * agent through Gambia Homes on one of the agent's listings. The strongest contact wins.
 */
export async function reviewBasis(userId: string, agentId: string): Promise<"PURCHASE" | "VIEWING" | "ENQUIRY" | null> {
  const agent = await db.agent.findUnique({ where: { id: agentId }, select: { userId: true } });
  if (!agent || agent.userId === userId) return null; // no reviewing yourself
  const onTheirListing = { property: { agentId } };
  if (await db.purchaseCase.count({ where: { userId, ...onTheirListing } })) return "PURCHASE";
  if (await db.viewing.count({ where: { userId, status: { not: "CANCELLED" }, ...onTheirListing } })) return "VIEWING";
  if (await db.enquiry.count({ where: { userId, ...onTheirListing } })) return "ENQUIRY";
  return null;
}

export async function ratingSummary(agentId: string) {
  const agg = await db.agentReview.aggregate({ where: { agentId, status: "PUBLISHED" }, _avg: { rating: true }, _count: true });
  return { average: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : null, count: agg._count };
}

export const splitList = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
