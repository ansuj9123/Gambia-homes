"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { currentAgent } from "@/lib/permissions";
import { normalizePhone } from "@/lib/phone";
import {
  DEPOSIT_STATUS,
  PAYMENT_METHODS,
  REPAIR_PRIORITY,
  REPAIR_STATUS,
  RENT_PERIODS,
  D,
  ensureCharges,
  fmtDay,
  newReceiptNo,
  newTenantToken,
  notifyRepairReported,
  notifyRepairUpdate,
  parseDay,
  sendReceipt,
  startOfDay,
} from "@/lib/rentals";
import type { FormState } from "./actions";

const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const money = (v: string) => {
  const n = Number(v.replace(/[^0-9]/g, ""));
  return v && Number.isFinite(n) ? Math.round(n) : null;
};
const fail = (message: string): FormState => ({ ok: false, message });
const DAY = 86_400_000;

/** The tenancy, if the signed-in user is its landlord (or an admin). */
async function ownTenancy(id: string) {
  const session = await auth();
  if (!session?.user || !id) return null;
  const t = await db.tenancy.findUnique({ where: { id } });
  if (!t) return null;
  if (session.user.role === "ADMIN") return t;
  const agent = await currentAgent();
  return agent && agent.id === t.agentId ? t : null;
}

function refresh(t: { id: string; token: string }) {
  revalidatePath(`/agent/rentals/${t.id}`);
  revalidatePath(`/tenant/${t.token}`);
  revalidatePath("/agent");
}

type Details = {
  unitName: string; tenantName: string; tenantPhone: string; tenantEmail: string | null; rentGmd: number; period: string;
  startDate: Date; leaseEnd: Date | null; depositGmd: number | null; notes: string | null; propertyId: string | null;
};

async function readDetails(fd: FormData, agentId: string): Promise<{ error: string } | { data: Details }> {
  const propertyId = val(fd, "propertyId") || null;
  let unitName = val(fd, "unitName").slice(0, 120);
  if (propertyId) {
    const p = await db.property.findFirst({ where: { id: propertyId, agentId } });
    if (!p) return { error: "Choose one of your own listings, or leave it blank." };
    if (!unitName) unitName = `${p.title}, ${p.area}`.slice(0, 120);
  }
  if (unitName.length < 3) return { error: "Say which property or unit this is, e.g. \"Flat 2, 14 Kairaba Avenue, Kololi\"." };
  const tenantName = val(fd, "tenantName").slice(0, 80);
  if (tenantName.length < 2) return { error: "Enter the tenant's name." };
  const tenantPhone = normalizePhone(val(fd, "tenantPhone"));
  if (!tenantPhone) return { error: "Enter the tenant's WhatsApp number (Gambian 7 digits, or with country code)." };
  const tenantEmail = val(fd, "tenantEmail").toLowerCase() || null;
  if (tenantEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tenantEmail)) return { error: "That email address doesn't look right." };
  const rentGmd = money(val(fd, "rentGmd"));
  if (!rentGmd || rentGmd < 100 || rentGmd > 100_000_000) return { error: "Enter the rent in dalasi." };
  const period = val(fd, "period");
  if (!RENT_PERIODS.some((p) => p.value === period)) return { error: "Choose how often rent is paid." };
  const startDate = parseDay(val(fd, "startDate"));
  if (!startDate) return { error: "Enter the date the tenancy started (the first rent due date)." };
  const today = startOfDay();
  if (startDate.getTime() < today.getTime() - 20 * 365 * DAY || startDate.getTime() > today.getTime() + 365 * DAY) return { error: "The start date must be within the last 20 years or the next 12 months." };
  const leaseEnd = val(fd, "leaseEnd") ? parseDay(val(fd, "leaseEnd")) : null;
  if (val(fd, "leaseEnd") && (!leaseEnd || leaseEnd <= startDate)) return { error: "The lease end date must be after the start date." };
  const depositGmd = money(val(fd, "depositGmd"));
  return {
    data: { unitName, tenantName, tenantPhone, tenantEmail, rentGmd, period, startDate, leaseEnd, depositGmd: depositGmd || null, notes: val(fd, "notes").slice(0, 2000) || null, propertyId },
  };
}

export async function createTenancy(_prev: FormState, fd: FormData): Promise<FormState> {
  const agent = await currentAgent();
  if (!agent) return fail("Only landlords and agents with a profile can add tenancies.");
  if ((await db.tenancy.count({ where: { agentId: agent.id, status: "ACTIVE" } })) >= 500) return fail("You have 500 active tenancies, the most we allow for now. Contact us for more.");
  const r = await readDetails(fd, agent.id);
  if ("error" in r) return fail(r.error);
  const opening = money(val(fd, "openingPaid")) ?? 0;
  const t = await db.tenancy.create({
    data: { ...r.data, depositStatus: r.data.depositGmd ? "HELD" : null, token: newTenantToken(), agentId: agent.id },
  });
  await ensureCharges(t);
  if (opening > 0) {
    await db.rentPayment.create({ data: { tenancyId: t.id, amountGmd: opening, paidAt: startOfDay(), method: "OPENING", note: "Rent paid before this record was started", receiptNo: await newReceiptNo() } });
  }
  // Optionally take the listing off the site now it's let.
  if (r.data.propertyId && val(fd, "markLet") === "on") {
    await db.property.updateMany({ where: { id: r.data.propertyId, agentId: agent.id, status: "LIVE" }, data: { status: "SOLD" } });
    revalidatePath("/search");
  }
  revalidatePath("/agent");
  redirect(`/agent/rentals/${t.id}?created=1`);
}

export async function updateTenancy(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await ownTenancy(val(fd, "tenancyId"));
  if (!t) return fail("Tenancy not found.");
  const r = await readDetails(fd, t.agentId);
  if ("error" in r) return fail(r.error);
  if (r.data.startDate.getTime() !== t.startDate.getTime() || r.data.period !== t.period) {
    // Due dates move: rebuild the charges from the new schedule (payments stay as they are).
    await db.rentCharge.deleteMany({ where: { tenancyId: t.id } });
  }
  const updated = await db.tenancy.update({ where: { id: t.id }, data: r.data });
  await ensureCharges(updated);
  refresh(t);
  return { ok: true, message: r.data.rentGmd !== t.rentGmd ? `Saved. The new rent of ${D(r.data.rentGmd)} applies from the next rent due.` : "Saved." };
}

export async function recordPayment(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await ownTenancy(val(fd, "tenancyId"));
  if (!t) return fail("Tenancy not found.");
  const amountGmd = money(val(fd, "amountGmd"));
  if (!amountGmd || amountGmd < 1 || amountGmd > 100_000_000) return fail("Enter the amount received in dalasi.");
  const paidAt = parseDay(val(fd, "paidAt")) ?? startOfDay();
  if (paidAt.getTime() > startOfDay().getTime() + DAY) return fail("The payment date can't be in the future.");
  const method = val(fd, "method");
  if (!PAYMENT_METHODS.some((m) => m.value === method)) return fail("Choose how it was paid.");
  const p = await db.rentPayment.create({
    data: { tenancyId: t.id, amountGmd, paidAt, method, reference: val(fd, "reference").slice(0, 80) || null, note: val(fd, "note").slice(0, 300) || null, receiptNo: await newReceiptNo() },
  });
  const tell = val(fd, "sendReceipt") === "on";
  if (tell) after(() => sendReceipt(p.id));
  refresh(t);
  return { ok: true, message: `${D(amountGmd)} recorded on ${fmtDay(paidAt)}, receipt ${p.receiptNo}.${tell ? " The tenant gets the receipt on WhatsApp." : ""}` };
}

export async function deletePayment(fd: FormData) {
  const t = await ownTenancy(val(fd, "tenancyId"));
  if (!t) return;
  await db.rentPayment.deleteMany({ where: { id: val(fd, "paymentId"), tenancyId: t.id } });
  refresh(t);
}

export async function endTenancy(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await ownTenancy(val(fd, "tenancyId"));
  if (!t) return fail("Tenancy not found.");
  if (t.status === "ENDED") return fail("This tenancy has already ended.");
  const endedAt = parseDay(val(fd, "endedAt"));
  if (!endedAt || endedAt < t.startDate) return fail("Enter the day the tenant moved out (on or after the start date).");
  const depositStatus = val(fd, "depositStatus");
  if (t.depositGmd && !DEPOSIT_STATUS[depositStatus]) return fail("Say what happened to the deposit.");
  await db.tenancy.update({
    where: { id: t.id },
    data: { status: "ENDED", endedAt, depositStatus: t.depositGmd ? depositStatus : null, depositNote: val(fd, "depositNote").slice(0, 300) || null },
  });
  // Rent falling due on or after the move-out day isn't owed.
  await db.rentCharge.deleteMany({ where: { tenancyId: t.id, dueDate: { gte: endedAt, gt: t.startDate } } });
  refresh(t);
  return { ok: true, message: `Tenancy ended on ${fmtDay(endedAt)}. No more rent is charged and reminders have stopped.` };
}

export async function newTenantLink(fd: FormData) {
  const t = await ownTenancy(val(fd, "tenancyId"));
  if (!t) return;
  const updated = await db.tenancy.update({ where: { id: t.id }, data: { token: newTenantToken() } });
  revalidatePath(`/tenant/${t.token}`);
  refresh(updated);
}

export async function addRepair(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await ownTenancy(val(fd, "tenancyId"));
  if (!t) return fail("Tenancy not found.");
  const title = val(fd, "title").slice(0, 100);
  if (title.length < 3) return fail("Say what needs fixing.");
  const priority = REPAIR_PRIORITY[val(fd, "priority")] ? val(fd, "priority") : "NORMAL";
  await db.repair.create({ data: { tenancyId: t.id, title, details: val(fd, "details").slice(0, 2000), priority, reportedBy: "LANDLORD", contractor: val(fd, "contractor").slice(0, 100) || null, costGmd: money(val(fd, "costGmd")) } });
  refresh(t);
  return { ok: true, message: "Repair added." };
}

export async function updateRepair(_prev: FormState, fd: FormData): Promise<FormState> {
  const r = await db.repair.findUnique({ where: { id: val(fd, "repairId") } });
  const t = r ? await ownTenancy(r.tenancyId) : null;
  if (!r || !t) return fail("Repair not found.");
  const status = REPAIR_STATUS[val(fd, "status")] ? val(fd, "status") : r.status;
  const landlordNote = val(fd, "landlordNote").slice(0, 500) || null;
  await db.repair.update({
    where: { id: r.id },
    data: {
      status,
      costGmd: money(val(fd, "costGmd")),
      contractor: val(fd, "contractor").slice(0, 100) || null,
      landlordNote,
      resolvedAt: status === "DONE" || status === "CANCELLED" ? (r.resolvedAt ?? new Date()) : null,
    },
  });
  const tell = status !== r.status || landlordNote !== r.landlordNote;
  if (tell && t.status === "ACTIVE") after(() => notifyRepairUpdate(r.id));
  refresh(t);
  return { ok: true, message: tell && t.status === "ACTIVE" ? "Saved. The tenant is told on WhatsApp." : "Saved." };
}

/** From the tenant's private link: no account needed, the link is the key. */
export async function reportRepair(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await db.tenancy.findUnique({ where: { token: val(fd, "token") } });
  if (!t || t.status !== "ACTIVE") return fail("This link is no longer active. Contact your landlord.");
  const title = val(fd, "title").slice(0, 100);
  const details = val(fd, "details").slice(0, 2000);
  if (title.length < 3) return fail("Say what needs fixing, e.g. \"Kitchen tap leaking\".");
  if (details.length < 10) return fail("Describe the problem in a sentence or two: where it is and since when.");
  const [open, today] = await Promise.all([
    db.repair.count({ where: { tenancyId: t.id, status: { in: ["REPORTED", "IN_PROGRESS"] } } }),
    db.repair.count({ where: { tenancyId: t.id, reportedBy: "TENANT", createdAt: { gte: new Date(Date.now() - DAY) } } }),
  ]);
  if (open >= 15 || today >= 5) return fail("You have reported a lot of repairs recently. Please contact your landlord directly.");
  const priority = val(fd, "priority") === "URGENT" ? "URGENT" : "NORMAL";
  const r = await db.repair.create({ data: { tenancyId: t.id, title, details, priority, reportedBy: "TENANT" } });
  after(() => notifyRepairReported(r.id));
  refresh(t);
  return { ok: true, message: "Thank you. Your landlord has been told, and you'll get a WhatsApp message when it's updated." };
}
