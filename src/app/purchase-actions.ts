"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { CURRENCY_CODES, type Currency } from "@/lib/constants";
import { convertToGmd } from "@/lib/format";
import { normalizePhone } from "@/lib/phone";
import { requestOrigin } from "@/lib/request-origin";
import { logEvent, notifyPurchase, purchaseAccess } from "@/lib/purchases";
import type { FormState } from "./actions";

const val = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const fail = (message: string): FormState => ({ ok: false, message });
const amountGmd = (fd: FormData, k: string) => {
  const n = Number(val(fd, k).replace(/[,\s]/g, ""));
  const cur = val(fd, `${k}Currency`) as Currency;
  if (!Number.isFinite(n) || n <= 0) return null;
  return convertToGmd(n, CURRENCY_CODES.includes(cur) ? cur : "GMD");
};

async function notifyLater(caseId: string, kind: string) {
  const origin = await requestOrigin();
  after(() => notifyPurchase(caseId, kind, origin));
}

function refresh(caseId: string) {
  revalidatePath(`/purchases/${caseId}`);
  revalidatePath("/account");
  revalidatePath("/work");
  revalidatePath("/admin");
}

// ---------- the buyer asks for help ----------

export async function requestPurchase(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = (await auth())?.user;
  if (!user?.id) return fail("Please sign in first.");
  const property = await db.property.findFirst({ where: { id: val(fd, "propertyId", 50), status: "LIVE", purpose: "SALE" } });
  if (!property) return fail("This property isn't for sale on Gambia Homes any more.");
  const open = await db.purchaseCase.findFirst({ where: { userId: user.id, propertyId: property.id, status: { in: ["REQUESTED", "ACTIVE"] } } });
  if (open) redirect(`/purchases/${open.id}`);

  const name = val(fd, "name", 100);
  const email = val(fd, "email", 200).toLowerCase();
  const phone = normalizePhone(val(fd, "phone", 30));
  if (name.length < 2) return fail("Please enter your full name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Please enter a valid email.");
  if (!phone) return fail("Please enter your phone or WhatsApp number with country code, so your lawyer can call you.");
  const c = await db.purchaseCase.create({
    data: {
      propertyId: property.id,
      userId: user.id,
      name,
      email,
      phone,
      country: val(fd, "country", 60) || null,
      offerGmd: amountGmd(fd, "offer"),
      message: val(fd, "message", 2000) || null,
    },
  });
  await logEvent(c.id, "REQUESTED", user.id, c.message);
  await notifyLater(c.id, "REQUESTED");
  redirect(`/purchases/${c.id}`);
}

// ---------- each step of a case ----------

type Step =
  | "assign"
  | "offer"
  | "contract"
  | "details"
  | "confirmDetails"
  | "paid"
  | "funds"
  | "transfer"
  | "approveRelease"
  | "release"
  | "note"
  | "cancel";

/** One action for every step, so each rule sits next to the others and is checked on the server. */
export async function purchaseStep(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = val(fd, "id", 50);
  const step = val(fd, "step", 30) as Step;
  const access = await purchaseAccess(id);
  if (!access) return fail("You don't have access to this case.");
  const { c, role, user } = access;
  const staff = role === "LAWYER" || role === "ADMIN";
  const closed = c.status === "COMPLETED" || c.status === "CANCELLED";
  if (closed && step !== "note") return fail("This case is closed.");
  const needStage = (stage: string) => (c.stage !== stage ? `This step comes later (the case is at "${c.stage.toLowerCase()}").` : null);
  const update = (data: Parameters<typeof db.purchaseCase.update>[0]["data"]) => db.purchaseCase.update({ where: { id }, data });
  const done = async (kind: string, message: string, note?: string | null, notify = true) => {
    await logEvent(id, kind, user.id, note);
    if (notify) await notifyLater(id, kind);
    refresh(id);
    return { ok: true, message };
  };

  switch (step) {
    case "assign": {
      if (role !== "ADMIN") return fail("Admins only.");
      const lawyerId = val(fd, "lawyerId", 50);
      if (!(await db.user.count({ where: { id: lawyerId, role: "LAWYER" } }))) return fail("Choose a partner lawyer.");
      await update({ lawyerId, status: "ACTIVE" });
      return done("ASSIGNED", "Lawyer assigned. They'll see the case under Work.");
    }
    case "offer": {
      if (!staff) return fail("Only the lawyer can record this.");
      const wrong = needStage("OFFER");
      if (wrong || c.status !== "ACTIVE") return fail(wrong ?? "Assign a lawyer first.");
      const price = amountGmd(fd, "price");
      if (!price) return fail("Enter the agreed price.");
      await update({ agreedPriceGmd: price, stage: "CONTRACT" });
      return done("OFFER_AGREED", "Agreed price recorded.", `Agreed price: D${price.toLocaleString("en-GB")}`);
    }
    case "contract": {
      if (!staff) return fail("Only the lawyer can record this.");
      const wrong = needStage("CONTRACT");
      if (wrong) return fail(wrong);
      if (!(await db.purchaseDocument.count({ where: { caseId: id, kind: "SALE_AGREEMENT" } }))) return fail("Upload the signed sale agreement first.");
      await update({ stage: "FUNDS" });
      return done("CONTRACT_SIGNED", "Contract recorded. Next, enter where the buyer should pay.", val(fd, "note", 1000));
    }
    case "details": {
      if (!staff) return fail("Only the lawyer can enter payment details.");
      const wrong = needStage("FUNDS");
      if (wrong) return fail(wrong);
      if (c.fundsReceivedAt) return fail("The money has already arrived; the details can't change now.");
      const details = {
        payeeName: val(fd, "payeeName", 120),
        bankName: val(fd, "bankName", 120),
        accountNumber: val(fd, "accountNumber", 60),
        swiftIban: val(fd, "swiftIban", 60) || null,
        paymentReference: val(fd, "paymentReference", 60) || null,
      };
      if (!details.payeeName || !details.bankName || !details.accountNumber) return fail("Enter the account name, bank and account number.");
      const changed = c.paymentDetailsConfirmedAt && (["payeeName", "bankName", "accountNumber", "swiftIban", "paymentReference"] as const).some((k) => (c[k] ?? null) !== (details[k] || null));
      // Any change hides the details from the buyer until a second person checks them again.
      await update({ ...details, paymentDetailsById: user.id, paymentDetailsAt: new Date(), paymentDetailsConfirmedAt: null, paymentDetailsConfirmedBy: null });
      if (changed) await notifyLater(id, "DETAILS_CHANGED");
      return done("DETAILS_SET", "Saved. Our team will check them with you by phone before the buyer can see them.", changed ? "Details changed: hidden from the buyer until re-checked." : null);
    }
    case "confirmDetails": {
      if (role !== "ADMIN") return fail("An admin must do this check.");
      if (!c.accountNumber || !c.paymentDetailsAt) return fail("No payment details to check yet.");
      if (c.paymentDetailsById === user.id) return fail("Someone other than the person who entered the details must check them.");
      if (val(fd, "checkedByPhone") !== "on") return fail("Tick to confirm you checked the details with the lawyer by phone.");
      await update({ paymentDetailsConfirmedAt: new Date(), paymentDetailsConfirmedBy: user.id });
      return done("DETAILS_CONFIRMED", "Checked. The buyer can now see where to pay.");
    }
    case "paid": {
      if (role !== "BUYER") return fail("Only the buyer can record this.");
      const wrong = needStage("FUNDS");
      if (wrong) return fail(wrong);
      if (!c.paymentDetailsConfirmedAt) return fail("Wait until the payment details show as checked.");
      const amount = amountGmd(fd, "amount");
      if (!amount) return fail("Enter how much you sent.");
      await update({ buyerPaidAt: new Date(), buyerPaidGmd: amount });
      return done("BUYER_PAID", "Thanks. Your lawyer will confirm when it arrives (international transfers can take a few days).", `Amount sent: about D${amount.toLocaleString("en-GB")}`);
    }
    case "funds": {
      if (!staff) return fail("Only the lawyer can confirm this.");
      const wrong = needStage("FUNDS");
      if (wrong) return fail(wrong);
      if (!c.paymentDetailsConfirmedAt) return fail("The payment details haven't been checked yet.");
      const amount = amountGmd(fd, "amount");
      if (!amount) return fail("Enter the amount received.");
      await update({ fundsReceivedAt: new Date(), fundsReceivedGmd: amount, stage: "TRANSFER" });
      const short = c.agreedPriceGmd && amount < c.agreedPriceGmd ? ` That's less than the agreed D${c.agreedPriceGmd.toLocaleString("en-GB")}.` : "";
      return done("FUNDS_RECEIVED", `Recorded.${short}`, `Received: D${amount.toLocaleString("en-GB")}${short}`);
    }
    case "transfer": {
      if (!staff) return fail("Only the lawyer can record this.");
      const wrong = needStage("TRANSFER");
      if (wrong) return fail(wrong);
      if (!(await db.purchaseDocument.count({ where: { caseId: id, kind: "TRANSFER_DEED" } }))) return fail("Upload the registered transfer deed or lease first.");
      await update({ transferRegisteredAt: new Date(), stage: "RELEASE" });
      return done("TRANSFER_REGISTERED", "Recorded. The buyer will be asked to approve releasing the money.", val(fd, "note", 1000));
    }
    case "approveRelease": {
      if (role !== "BUYER") return fail("Only the buyer can approve this.");
      const wrong = needStage("RELEASE");
      if (wrong) return fail(wrong);
      if (val(fd, "confirm") !== "on") return fail("Tick to confirm you've checked the transfer documents.");
      await update({ releaseApprovedAt: new Date() });
      return done("RELEASE_APPROVED", "Thank you. Your lawyer will now pay the seller and close the case.");
    }
    case "release": {
      if (!staff) return fail("Only the lawyer can record this.");
      const wrong = needStage("RELEASE");
      if (wrong) return fail(wrong);
      if (!c.releaseApprovedAt) return fail("The buyer hasn't approved the release yet.");
      await update({ releasedAt: new Date(), stage: "DONE", status: "COMPLETED" });
      return done("RELEASED", "Purchase complete. Congratulations to the buyer!", val(fd, "note", 1000));
    }
    case "note": {
      const note = val(fd, "note", 1000);
      if (!note) return fail("Write a note first.");
      return done("NOTE", "Note added.", note, false);
    }
    case "cancel": {
      if (role !== "ADMIN") return fail("Admins only.");
      const reason = val(fd, "reason", 500);
      if (!reason) return fail("Give a reason; the buyer will see it.");
      await update({ status: "CANCELLED", cancelledReason: reason });
      return done("CANCELLED", "Case cancelled.", reason);
    }
    default:
      return fail("Unknown step.");
  }
}
