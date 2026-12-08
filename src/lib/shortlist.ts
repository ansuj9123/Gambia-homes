import { db } from "./db";

// Sharing a buyer's saved properties with family through a private link. Anyone with the
// link can see the list and leave a 👍/👎 and a short note under their name; no account needed.

export type FeedbackItem = { id: string; name: string; vote: string | null; note: string | null; updatedAt: Date; visitorId: string };

/** The shared shortlist for a link, or null if the link is wrong or sharing was stopped. */
export async function loadSharedShortlist(token: string) {
  if (!token || token.length > 100) return null;
  const owner = await db.user.findUnique({ where: { shortlistToken: token }, select: { id: true, name: true } });
  if (!owner) return null;
  const saved = await db.savedProperty.findMany({
    where: { userId: owner.id, property: { status: "LIVE" } },
    include: { property: true },
    orderBy: { createdAt: "desc" },
  });
  const feedback = await feedbackFor(owner.id, saved.map((s) => s.propertyId));
  return { ownerId: owner.id, firstName: owner.name?.split(" ")[0] ?? null, properties: saved.map((s) => s.property), feedback };
}

/** Family feedback on these properties, grouped by property, newest first. */
export async function feedbackFor(ownerId: string, propertyIds: string[]) {
  const rows = await db.shortlistFeedback.findMany({
    where: { ownerId, propertyId: { in: propertyIds } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, propertyId: true, name: true, vote: true, note: true, updatedAt: true, visitorId: true },
  });
  const byProperty: Record<string, FeedbackItem[]> = {};
  for (const { propertyId, ...f } of rows) (byProperty[propertyId] ??= []).push(f);
  return byProperty;
}
