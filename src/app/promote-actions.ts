"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { AGENT_PRODUCTS, isAgentProduct } from "@/lib/constants";
import { cannotFeature, fmtDate, spendFeatureCredit } from "@/lib/agent-plans";

const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const back = (msg: string, ok = false) => redirect(`/agent?tab=promote&${ok ? "done" : "error"}=${encodeURIComponent(msg)}`);

/** Starts an order for a featured listing or a Pro plan, then sends the agent to choose how to pay. */
export async function startAgentOrder(fd: FormData) {
  const agent = await currentAgent();
  if (!agent) redirect("/signin?callbackUrl=/agent?tab=promote");
  const product = val(fd, "product");
  if (!isAgentProduct(product)) back("Choose what you'd like to buy.");
  const item = AGENT_PRODUCTS[product as keyof typeof AGENT_PRODUCTS];

  let propertyId: string | null = null;
  if (item.kind === "FEATURE") {
    const p = await db.property.findFirst({ where: { id: val(fd, "propertyId"), agentId: agent!.id } });
    if (!p) back("Choose one of your listings to feature.");
    const blocked = cannotFeature(p!);
    if (blocked) back(blocked);
    propertyId = p!.id;
  }

  // Re-use an unpaid order for the same thing from the last day instead of piling up new ones.
  const recent = await db.agentOrder.findFirst({
    where: { agentId: agent!.id, product, propertyId, status: "AWAITING_PAYMENT", createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    orderBy: { createdAt: "desc" },
  });
  const order =
    recent && recent.priceGbp === item.priceGbp
      ? recent
      : await db.agentOrder.create({ data: { agentId: agent!.id, userId: agent!.userId, product, propertyId, priceGbp: item.priceGbp } });
  redirect(`/pay/${order.id}`);
}

/** Features a listing for 7 days with a free Pro credit. */
export async function featureWithCredit(fd: FormData) {
  const agent = await currentAgent();
  if (!agent) redirect("/signin?callbackUrl=/agent?tab=promote");
  const r = await spendFeatureCredit(agent!.id, val(fd, "propertyId"));
  revalidatePath("/agent");
  revalidatePath("/");
  if (!r.ok) back(r.error);
  else back(`Featured until ${fmtDate(r.endsAt)}.`, true);
}
