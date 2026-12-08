import type Stripe from "stripe";
import { db } from "./db";
import { getStripe, siteUrl } from "./stripe";
import { loadPayable } from "./payables";
import { fulfilAgentOrder, notifyAgentOrderPaid } from "./agent-plans";

type CheckoutResult = { ok: true; url: string } | { ok: false; error: string };

/** Creates a Payment row and a Stripe Checkout Session for a verification or agent order. */
export async function createCardCheckout(orderId: string, origin = siteUrl()): Promise<CheckoutResult> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Card payments aren't set up yet." };

  const order = await loadPayable(orderId);
  if (!order) return { ok: false, error: "Order not found." };
  if (!order.unpaid) return { ok: false, error: "This order is already paid." };

  const amount = order.priceGbp * 100;
  const payment = await db.payment.create({
    data: { kind: order.kind, amount, currency: "gbp", userId: order.userId, ...order.link },
  });

  try {
    const metadata = { paymentId: payment.id, orderId: order.id };
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "gbp",
              unit_amount: amount,
              product_data: {
                name: `${order.label}: ${order.title}`.slice(0, 250),
                description: order.detail,
              },
            },
          },
        ],
        customer_email: order.email ?? undefined,
        client_reference_id: payment.id,
        metadata,
        payment_intent_data: { metadata },
        success_url: `${origin}/payments/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}${order.cancelPath}`,
      },
      { idempotencyKey: `checkout-${payment.id}` },
    );
    await db.payment.update({ where: { id: payment.id }, data: { providerSessionId: session.id } });
    if (!session.url) return { ok: false, error: "Stripe did not return a payment page." };
    return { ok: true, url: session.url };
  } catch (e) {
    console.error("[payments] checkout session failed", e);
    await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    return { ok: false, error: "We couldn't start the payment. Please try again." };
  }
}

const paymentIntentId = (s: Stripe.Checkout.Session) =>
  typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null);

async function paymentForSession(session: Stripe.Checkout.Session) {
  return (
    (await db.payment.findUnique({ where: { providerSessionId: session.id } })) ??
    (session.metadata?.paymentId ? await db.payment.findUnique({ where: { id: session.metadata.paymentId } }) : null)
  );
}

/**
 * Marks a payment paid and starts the order. Safe to call more than once
 * (webhook retries and the success page both call it).
 */
export async function fulfilCheckoutSession(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return { fulfilled: false, reason: session.payment_status };
  const payment = await paymentForSession(session);
  if (!payment) return { fulfilled: false, reason: "unknown session" };
  if (payment.status === "PAID") return { fulfilled: true, reason: "already paid" };

  if (session.amount_total !== payment.amount || session.currency !== payment.currency) {
    console.error("[payments] amount mismatch", { session: session.id, expected: payment.amount, got: session.amount_total });
    return { fulfilled: false, reason: "amount mismatch" };
  }

  await markPaymentPaid(payment.id, { providerSessionId: session.id, providerPaymentId: paymentIntentId(session) });
  return { fulfilled: true, reason: "paid" };
}

/**
 * Marks a payment paid and applies what it bought (starts the verification order, or features the
 * listing / starts the Pro plan), whichever provider took it (card, Wave or Afrimoney).
 * Safe to call more than once: only the first call changes anything.
 */
export async function markPaymentPaid(paymentId: string, extra: { providerSessionId?: string; providerPaymentId?: string | null } = {}) {
  const now = new Date();
  let agentOrderId: string | null = null;
  const changed = await db.$transaction(async (tx) => {
    const updated = await tx.payment.updateMany({ where: { id: paymentId, status: { not: "PAID" } }, data: { status: "PAID", paidAt: now, ...extra } });
    if (updated.count === 0) return false;
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.verificationOrderId) {
      await tx.verificationOrder.updateMany({ where: { id: payment.verificationOrderId, status: "AWAITING_PAYMENT" }, data: { status: "IN_PROGRESS", paidAt: now } });
    }
    if (payment.agentOrderId && (await fulfilAgentOrder(tx, payment.agentOrderId, now))) agentOrderId = payment.agentOrderId;
    return true;
  });
  if (agentOrderId) await notifyAgentOrderPaid(agentOrderId).catch((e) => console.error("[payments] agent order email failed", e));
  return changed;
}

export async function markSessionExpired(session: Stripe.Checkout.Session) {
  await db.payment.updateMany({ where: { providerSessionId: session.id, status: "PENDING" }, data: { status: "EXPIRED" } });
}

export async function markSessionFailed(session: Stripe.Checkout.Session) {
  await db.payment.updateMany({ where: { providerSessionId: session.id, status: "PENDING" }, data: { status: "FAILED" } });
}

export async function markRefunded(paymentIntent: string) {
  await db.payment.updateMany({ where: { providerPaymentId: paymentIntent, status: "PAID" }, data: { status: "REFUNDED" } });
}
