import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { confirmWavePayment, validWaveSignature } from "@/lib/mobile-money";

// Wave webhook (register https://<your site>/api/wave/webhook in the Wave Business Portal,
// Developer > Webhooks, with a signing secret). The event only tells us which session to look
// at: confirmWavePayment asks Wave directly before anything is marked paid.
export async function POST(req: NextRequest) {
  const secret = process.env.WAVE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Set WAVE_WEBHOOK_SECRET to accept Wave webhooks." }, { status: 503 });
  const body = await req.text();
  if (!validWaveSignature(req.headers.get("wave-signature"), body, secret)) return NextResponse.json({ error: "Bad signature" }, { status: 401 });

  let event: { type?: string; data?: { id?: string; client_reference?: string } };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  if (event.type === "checkout.session.completed" && event.data?.id) {
    const payment = await db.payment.findUnique({ where: { providerSessionId: event.data.id }, select: { id: true } });
    if (payment) await confirmWavePayment(payment.id);
  }
  // Always 2xx for events we've handled or don't need, so Wave doesn't retry them for days.
  return NextResponse.json({ received: true });
}
