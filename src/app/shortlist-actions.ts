"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/request-origin";
import type { FormState } from "./actions";

const MAX_PER_IP_PER_HOUR = 60;
const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

async function ownerId() {
  return (await auth())?.user?.id ?? null;
}

/** Turns sharing on (or makes a new link, which stops the old one working). */
export async function createShareLink(fd: FormData) {
  const id = await ownerId();
  if (!id) return;
  const user = await db.user.findUnique({ where: { id }, select: { shortlistToken: true } });
  if (user?.shortlistToken && fd.get("renew") !== "1") return;
  await db.user.update({ where: { id }, data: { shortlistToken: randomBytes(18).toString("base64url") } });
  revalidatePath("/saved");
}

/** Stops the link working. Family notes stay, and reappear if sharing is turned back on. */
export async function stopSharing() {
  const id = await ownerId();
  if (!id) return;
  await db.user.update({ where: { id }, data: { shortlistToken: null } });
  revalidatePath("/saved");
}

/** A family member's 👍/👎 and note on one property of a shared shortlist. */
export async function sendFamilyFeedback(_prev: FormState, fd: FormData): Promise<FormState> {
  const token = text(fd, "token", 100);
  const propertyId = text(fd, "propertyId", 50);
  const visitorId = text(fd, "visitorId", 64);
  const name = text(fd, "name", 40);
  const note = text(fd, "note", 280);
  const voteIn = text(fd, "vote", 10);
  const vote = voteIn === "UP" || voteIn === "DOWN" ? voteIn : null;
  if (!name) return { ok: false, message: "Please add your name first, so they know who it's from." };
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(visitorId)) return { ok: false, message: "Please reload the page and try again." };
  if (!vote && !note) return { ok: false, message: "Choose 👍 or 👎, or write a note." };

  const owner = token ? await db.user.findUnique({ where: { shortlistToken: token }, select: { id: true } }) : null;
  if (!owner) return { ok: false, message: "This shortlist isn't shared any more." };
  const saved = await db.savedProperty.findUnique({ where: { userId_propertyId: { userId: owner.id, propertyId } } });
  if (!saved) return { ok: false, message: "That property isn't on the shortlist any more." };

  const ip = await clientIp();
  if (ip && (await db.shortlistFeedback.count({ where: { ip, updatedAt: { gt: new Date(Date.now() - 3_600_000) } } })) >= MAX_PER_IP_PER_HOUR) {
    return { ok: false, message: "That's a lot of notes in one go. Please try again later." };
  }
  await db.shortlistFeedback.upsert({
    where: { ownerId_propertyId_visitorId: { ownerId: owner.id, propertyId, visitorId } },
    update: { name, vote, note: note || null, ip },
    create: { ownerId: owner.id, propertyId, visitorId, name, vote, note: note || null, ip },
  });
  revalidatePath(`/shortlist/${token}`);
  revalidatePath("/saved");
  return { ok: true, message: "Thanks, they'll see it." };
}
