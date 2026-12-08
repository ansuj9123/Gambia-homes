"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { send } from "@/lib/notify";
import { requestOrigin } from "@/lib/request-origin";
import { ensureAgentSlug, reviewBasis } from "@/lib/agents";
import type { FormState } from "./actions";

const val = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
const cleanList = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 15).join(", ");

function refresh(slug: string | null) {
  if (slug) revalidatePath(`/agents/${slug}`);
  revalidatePath("/agent");
  revalidatePath("/admin");
}

/** The agent edits their public profile. */
export async function saveAgentProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const agent = await currentAgent();
  if (!agent) return { ok: false, message: "Only agents can edit a profile." };
  const bio = val(fd, "bio", 1500);
  await db.agent.update({
    where: { id: agent.id },
    data: { bio: bio || null, areasServed: cleanList(val(fd, "areasServed", 500)) || null, languages: cleanList(val(fd, "languages", 200)) || null },
  });
  const slug = await ensureAgentSlug(agent);
  refresh(slug);
  return { ok: true, message: "Profile saved." };
}

/** A buyer who dealt with the agent writes (or updates) their review. */
export async function saveReview(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { ok: false, message: "Please sign in to leave a review." };
  const agent = await db.agent.findUnique({ where: { id: val(fd, "agentId", 50) } });
  if (!agent) return { ok: false, message: "Agent not found." };
  const basis = await reviewBasis(userId, agent.id);
  if (!basis) return { ok: false, message: "Only buyers who enquired, booked a viewing or bought through this agent on Gambia Homes can review them." };
  const rating = Number(val(fd, "rating", 1));
  const body = val(fd, "body", 2000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, message: "Choose a rating from 1 to 5 stars." };
  if (body.length < 20) return { ok: false, message: "Please write at least a sentence or two (20+ characters) about your experience." };

  const existing = await db.agentReview.findUnique({ where: { agentId_userId: { agentId: agent.id, userId } } });
  if (existing?.status === "HIDDEN") return { ok: false, message: "Your review was hidden by our team and can't be changed. Contact us if you think this is a mistake." };
  await db.agentReview.upsert({
    where: { agentId_userId: { agentId: agent.id, userId } },
    // An edited review loses the agent's old reply, which may no longer fit.
    update: { rating, body, basis, ...(existing && (existing.rating !== rating || existing.body !== body) ? { reply: null, repliedAt: null } : {}) },
    create: { agentId: agent.id, userId, rating, body, basis },
  });
  const slug = await ensureAgentSlug(agent);
  if (!existing) {
    const to = agent.email ?? (agent.userId ? (await db.user.findUnique({ where: { id: agent.userId }, select: { email: true } }))?.email : null);
    const origin = await requestOrigin();
    if (to) {
      after(() =>
        send({
          channel: "EMAIL",
          kind: "NEW_REVIEW",
          to,
          relatedId: agent.id,
          subject: `New ${rating}-star review on Gambia Homes`,
          body: `Hello ${agent.name},\n\nA buyer left you a ${rating}-star review:\n\n"${body}"\n\nYou can reply publicly from your Agent portal (Profile): ${origin}/agent?tab=profile\nYour profile: ${origin}/agents/${slug}\n\n— Gambia Homes`,
        }),
      );
    }
  }
  refresh(slug);
  return { ok: true, message: existing ? "Review updated." : "Thank you. Your review is live." };
}

/** The agent replies once, publicly, to a review of them. */
export async function replyToReview(_prev: FormState, fd: FormData): Promise<FormState> {
  const agent = await currentAgent();
  if (!agent) return { ok: false, message: "Only the agent can reply." };
  const reply = val(fd, "reply", 1000);
  if (reply.length < 2) return { ok: false, message: "Write a reply first." };
  const r = await db.agentReview.updateMany({ where: { id: val(fd, "id", 50), agentId: agent.id, status: "PUBLISHED", reply: null }, data: { reply, repliedAt: new Date() } });
  if (!r.count) return { ok: false, message: "You've already replied to this review." };
  refresh(await ensureAgentSlug(agent));
  return { ok: true, message: "Reply posted." };
}

/** Admin moderation: hide (with a reason) or show a review. */
export async function moderateReview(fd: FormData) {
  if ((await auth())?.user?.role !== "ADMIN") return;
  const show = fd.get("action") === "show";
  const review = await db.agentReview.update({
    where: { id: val(fd, "id", 50) },
    data: show ? { status: "PUBLISHED", hiddenReason: null } : { status: "HIDDEN", hiddenReason: val(fd, "reason", 300) || "Breaks our review rules" },
    include: { agent: true },
  });
  refresh(review.agent.slug);
}
