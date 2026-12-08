"use server";

import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { createCardCheckout } from "@/lib/payments";
import { loadPayable, type Payable } from "@/lib/payables";
import { createWaveCheckout, decideAfrimoney, submitAfrimoney } from "@/lib/mobile-money";
import { normalizePhone } from "@/lib/phone";
import { requestOrigin } from "@/lib/request-origin";
import type { FormState } from "./actions";

const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The order, if the visitor may pay it: its signed-in owner, or (verification orders) anyone with the private link from ordering. */
async function payableOrder(fd: FormData) {
  const order = await loadPayable(val(fd, "orderId"));
  if (!order) return null;
  const userId = (await auth())?.user?.id;
  const token = val(fd, "t");
  return (order.userId && order.userId === userId) || (token && order.accessToken && same(token, order.accessToken)) ? order : null;
}

const back = (o: Payable, error: string) => redirect(`/pay/${o.id}?${o.accessToken ? `t=${o.accessToken}&` : ""}error=${encodeURIComponent(error)}`);

export async function payByCard(fd: FormData) {
  const order = await payableOrder(fd);
  if (!order) redirect("/account");
  const r = await createCardCheckout(order.id, await requestOrigin());
  if (!r.ok) back(order, r.error);
  else redirect(r.url);
}

export async function payByWave(fd: FormData) {
  const order = await payableOrder(fd);
  if (!order) redirect("/account");
  const r = await createWaveCheckout(order.id, await requestOrigin());
  if (!r.ok) back(order, r.error);
  else redirect(r.url);
}

export async function payByAfrimoney(_prev: FormState, fd: FormData): Promise<FormState> {
  const order = await payableOrder(fd);
  if (!order) return { ok: false, message: "We couldn't find this order." };
  const phone = normalizePhone(val(fd, "phone"));
  if (!phone) return { ok: false, message: "Enter the Afrimoney number you paid from." };
  const r = await submitAfrimoney(order.id, val(fd, "transactionId"), phone);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/pay/${order.id}`);
  revalidatePath("/admin");
  revalidatePath("/agent");
  return {
    ok: true,
    message:
      order.kind === "VERIFICATION_REPORT"
        ? "Thank you. We'll check the payment (usually within a few hours on working days) and email you when your checks start."
        : "Thank you. We'll check the payment (usually within a few hours on working days) and email you as soon as it's switched on.",
  };
}

export async function decideAfrimoneyPayment(fd: FormData) {
  if ((await auth())?.user?.role !== "ADMIN") return;
  await decideAfrimoney(val(fd, "paymentId"), val(fd, "decision") === "accept");
  revalidatePath("/admin");
  revalidatePath("/account");
  revalidatePath("/agent");
}
