"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { requestOrigin } from "@/lib/request-origin";
import { notifyViewingBooked, notifyViewingStatus } from "@/lib/notify";
import { bothTimes, isValidTimeZone, openSlots, parseHours } from "@/lib/viewings";
import type { FormState } from "./actions";

const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);

const bookingSchema = z.object({
  propertyId: z.string(),
  startsAt: z.string({ required_error: "Please choose a time." }).datetime({ message: "Please choose a time." }),
  kind: z.enum(["VIDEO", "IN_PERSON"]),
  timeZone: z.string().max(64).refine(isValidTimeZone, "Please choose your time zone."),
  name: z.string({ required_error: "Please enter your name." }).min(2, "Please enter your name.").max(100),
  email: z.string({ required_error: "Please enter your email." }).email("Please enter a valid email."),
  phone: z.string().max(30).optional(),
  country: z.string().max(60).optional(),
  note: z.string().max(1000).optional(),
});

class SlotTaken extends Error {}

export type BookingState = (FormState & { viewingId?: string; token?: string; when?: string }) | null;

/** Books a viewing slot. The slot is re-checked against the agent's hours and existing bookings at the moment of booking. */
export async function bookViewing(_prev: BookingState, fd: FormData): Promise<BookingState> {
  const parsed = bookingSchema.safeParse(
    Object.fromEntries(["propertyId", "startsAt", "kind", "timeZone", "name", "email", "phone", "country", "note"].map((k) => [k, opt(fd.get(k))])),
  );
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." };
  const d = parsed.data;
  if (d.kind === "VIDEO" && !d.phone) return { ok: false, message: "Please add your WhatsApp number so the agent can video call you." };

  const property = await db.property.findFirst({ where: { id: d.propertyId, status: "LIVE" }, include: { agent: true } });
  if (!property) return { ok: false, message: "This listing is no longer available." };
  const hours = parseHours(property.agent.viewingHours);
  const startsAt = new Date(d.startsAt);
  const userId = (await auth())?.user?.id;

  const result = await db.$transaction(async (tx) => {
    const taken = await tx.viewing.findMany({
      where: { agentId: property.agentId, status: { in: ["BOOKED", "CONFIRMED"] }, startsAt: { gte: new Date(Date.now() - 86_400_000) } },
      select: { startsAt: true, minutes: true },
    });
    if (!openSlots(hours, taken).some((s) => s.getTime() === startsAt.getTime())) return null;
    const when = bothTimes(startsAt, d.timeZone);
    const how = d.kind === "VIDEO" ? "Live video viewing (WhatsApp video call)" : "In-person viewing";
    const enquiry = await tx.enquiry.create({
      data: {
        propertyId: property.id,
        kind: "VIEWING_BOOKED",
        name: d.name,
        email: d.email,
        phone: d.phone,
        country: d.country,
        message: `${how} booked for ${when}.${d.note ? `\n\nNote from the buyer: ${d.note}` : ""}`,
        userId,
      },
    });
    const created = await tx.viewing.create({
      data: {
        startsAt,
        minutes: hours.slotMinutes,
        kind: d.kind,
        name: d.name,
        email: d.email,
        phone: d.phone,
        timeZone: d.timeZone,
        note: d.note,
        propertyId: property.id,
        agentId: property.agentId,
        enquiryId: enquiry.id,
        userId,
      },
    });
    // Two buyers booking the same slot at the same moment: the first booking wins.
    const first = await tx.viewing.findFirst({
      where: { agentId: property.agentId, startsAt, status: { in: ["BOOKED", "CONFIRMED"] } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (first?.id !== created.id) throw new SlotTaken();
    return created;
  }).catch((e) => {
    if (e instanceof SlotTaken) return null;
    throw e;
  });
  if (!result) return { ok: false, message: "Sorry, that time has just been taken or is no longer available. Please choose another." };

  const origin = await requestOrigin();
  after(() => notifyViewingBooked(result.id, origin));
  revalidatePath(`/property/${property.slug}`);
  revalidatePath("/agent");
  return {
    ok: true,
    message: "Viewing booked.",
    viewingId: result.id,
    token: result.accessToken,
    when: bothTimes(startsAt, d.timeZone),
  };
}

// ---------- agent side ----------

export async function saveViewingHours(_prev: FormState, fd: FormData): Promise<FormState> {
  const agent = await currentAgent();
  if (!agent) return { ok: false, message: "Only agents can change viewing hours." };
  const days = fd.getAll("days").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  const start = Number(fd.get("start"));
  const end = Number(fd.get("end"));
  const slotMinutes = Number(fd.get("slotMinutes")) === 60 ? 60 : 30;
  const enabled = fd.get("enabled") === "on";
  if (enabled && !days.length) return { ok: false, message: "Choose at least one day, or turn bookings off." };
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 24 || end <= start) return { ok: false, message: "The finish time must be after the start time." };
  await db.agent.update({ where: { id: agent.id }, data: { viewingHours: JSON.stringify({ enabled, days, start, end, slotMinutes }) } });
  revalidatePath("/agent");
  revalidatePath("/property/[slug]", "page");
  return { ok: true, message: enabled ? "Viewing hours saved. Buyers can book these times." : "Saved. Buyers can't book viewings until you turn bookings back on." };
}

export async function setViewingStatus(fd: FormData) {
  const agent = await currentAgent();
  const id = String(fd.get("id") ?? "");
  const status = String(fd.get("status") ?? "");
  if (!agent || !["CONFIRMED", "CANCELLED", "DONE"].includes(status)) return;
  const v = await db.viewing.findFirst({ where: { id, agentId: agent.id } });
  if (!v || v.status === status || v.status === "CANCELLED") return;
  await db.viewing.update({ where: { id }, data: { status } });
  if (v.enquiryId) await db.enquiry.update({ where: { id: v.enquiryId }, data: { status: status === "CANCELLED" || status === "DONE" ? "CLOSED" : "CONTACTED" } });
  if (status !== "DONE") {
    const origin = await requestOrigin();
    after(() => notifyViewingStatus(id, origin));
  }
  revalidatePath("/agent");
  revalidatePath("/account");
}
