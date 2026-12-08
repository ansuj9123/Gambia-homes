import { db } from "./db";
import { AGENT_PRODUCTS, VERIFICATION_PRODUCTS, isAgentProduct } from "./constants";

// Something that can be paid for on /pay/<id>: a verification report order, or an agent's
// featured-listing / Pro plan order. Card, Wave and Afrimoney all work from this one shape.

export type Payable = {
  id: string;
  kind: "VERIFICATION_REPORT" | "FEATURED_LISTING" | "AGENT_PLAN";
  label: string; // e.g. "Basic report", "Featured for 7 days"
  title: string; // what it's for, e.g. the listing title, or the agency name for a plan
  detail?: string;
  priceGbp: number;
  name: string;
  email: string | null;
  userId: string | null;
  unpaid: boolean;
  accessToken: string | null; // verification orders: lets guests pay from the private link
  link: { verificationOrderId: string } | { agentOrderId: string };
  /** Where Stripe sends people who cancel. */
  cancelPath: string;
  /** Where to go after paying. */
  donePath: string;
};

export async function loadPayable(id: string): Promise<Payable | null> {
  if (!id) return null;
  const v = await db.verificationOrder.findUnique({ where: { id }, include: { property: true } });
  if (v) {
    const product = VERIFICATION_PRODUCTS.find((p) => p.value === v.level);
    return {
      id: v.id,
      kind: "VERIFICATION_REPORT",
      label: product?.label ?? "Verification report",
      title: v.property.title,
      detail: product?.detail,
      priceGbp: v.priceGbp,
      name: v.name,
      email: v.email,
      userId: v.userId,
      unpaid: v.status === "AWAITING_PAYMENT",
      accessToken: v.accessToken,
      link: { verificationOrderId: v.id },
      cancelPath: `/property/${v.property.slug}?payment=cancelled`,
      donePath: "/account",
    };
  }
  const a = await db.agentOrder.findUnique({ where: { id }, include: { property: true, agent: true, user: { select: { email: true } } } });
  if (!a || !isAgentProduct(a.product)) return null;
  const product = AGENT_PRODUCTS[a.product];
  return {
    id: a.id,
    kind: product.kind === "FEATURE" ? "FEATURED_LISTING" : "AGENT_PLAN",
    label: product.label,
    title: product.kind === "FEATURE" ? (a.property?.title ?? "Listing") : (a.agent.agency ?? a.agent.name),
    detail: product.kind === "FEATURE" ? "Shown first in search results and on the home page, with a Featured badge." : "Pro badge, listings ranked above free listings, and free 7-day features.",
    priceGbp: a.priceGbp,
    name: a.agent.agency ?? a.agent.name,
    email: a.user?.email ?? a.agent.email,
    userId: a.userId,
    unpaid: a.status === "AWAITING_PAYMENT",
    accessToken: null,
    link: { agentOrderId: a.id },
    cancelPath: `/agent?tab=promote&payment=cancelled`,
    donePath: "/agent?tab=promote",
  };
}
