import { db } from "./db";
import { openSlots, parseHours } from "./viewings";

/** Bookable viewing slots for an agent (ISO strings, UTC), or null if they don't take bookings. */
export async function getViewingSlots(agent: { id: string; viewingHours: string | null }) {
  const hours = parseHours(agent.viewingHours);
  if (!hours.enabled) return null;
  const taken = await db.viewing.findMany({
    where: { agentId: agent.id, status: { in: ["BOOKED", "CONFIRMED"] }, startsAt: { gte: new Date(Date.now() - 86_400_000) } },
    select: { startsAt: true, minutes: true },
  });
  const slots = openSlots(hours, taken);
  return slots.length ? { slots: slots.map((s) => s.toISOString()), minutes: hours.slotMinutes } : null;
}
