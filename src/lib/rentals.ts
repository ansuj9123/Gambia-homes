// Property management (G12): rent charges, balances, reminders.
// The Gambia is on GMT all year with no daylight saving, so dates are stored as UTC midnight
// and a UTC date is also the local date.
import { randomBytes } from "node:crypto";
import type { RentCharge, RentPayment, Tenancy } from "@prisma/client";
import { db } from "./db";
import { send } from "./notify";
import { siteUrl } from "./stripe";
import { tellAgent } from "./agent-plans";

import { D, fmtDay, methodLabel, periodOf, REPAIR_STATUS } from "./rental-constants";
export * from "./rental-constants";

/** Days before the due date that the tenant is reminded, and days late before the overdue notice. */
export const REMINDER_DAYS_BEFORE = 3;
export const OVERDUE_NOTICE_DAYS = 3;
/** Charges appear this many days before they're due, so the tenant and landlord see what's coming. */
const LOOKAHEAD_DAYS = 7;
const DAY = 86_400_000;


export const newTenantToken = () => randomBytes(24).toString("base64url");
export const tenantUrl = (token: string, origin = siteUrl()) => `${origin}/tenant/${token}`;

/** Midnight UTC of the given day (today by default). */
export function startOfDay(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Parses "YYYY-MM-DD" from a date input. */
export function parseDay(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}
export const dayInput = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");

/** The start date moved on by whole months, keeping the day of the month (31 Jan + 1 month = 28/29 Feb). */
function addMonths(start: Date, months: number) {
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), last)));
}

/** The n-th due date (0 = the start date). */
export const dueDateAt = (t: Pick<Tenancy, "startDate" | "period">, n: number) => addMonths(t.startDate, n * periodOf(t.period).months);

function periodLabel(t: Pick<Tenancy, "startDate" | "period">, n: number) {
  const from = dueDateAt(t, n);
  const to = new Date(dueDateAt(t, n + 1).getTime() - DAY);
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
  if (from.getUTCDate() !== 1) return `${from.getUTCFullYear() === to.getUTCFullYear() ? fmt(from, { day: "numeric", month: "short" }) : fmtDay(from)} – ${fmtDay(to)}`; // 15 Jan – 14 Feb 2027
  if (periodOf(t.period).months === 1) return fmt(from, { month: "long", year: "numeric" }); // January 2027
  return from.getUTCFullYear() === to.getUTCFullYear() ? `${fmt(from, { month: "short" })} – ${fmt(to, { month: "short", year: "numeric" })}` : `${fmt(from, { month: "short", year: "numeric" })} – ${fmt(to, { month: "short", year: "numeric" })}`;
}

/** The last day rent can fall due: the day the tenancy ended, if it has. */
const lastDueDay = (t: Pick<Tenancy, "status" | "endedAt">) => (t.status === "ENDED" && t.endedAt ? t.endedAt : null);

/**
 * Creates the rent charges that have fallen due (or fall due within a week) and don't exist yet.
 * Amounts already charged never change; a new rent applies from the next charge.
 */
export async function ensureCharges(t: Tenancy, now = new Date()) {
  const until = new Date(startOfDay(now).getTime() + LOOKAHEAD_DAYS * DAY);
  const end = lastDueDay(t);
  const existing = new Set((await db.rentCharge.findMany({ where: { tenancyId: t.id }, select: { dueDate: true } })).map((c) => c.dueDate.getTime()));
  const rows: { tenancyId: string; dueDate: Date; periodLabel: string; amountGmd: number }[] = [];
  for (let n = 0; n < 1200; n++) {
    const due = dueDateAt(t, n);
    if (due > until || (end && due >= end && n > 0) || (end && due > end)) break;
    if (!existing.has(due.getTime())) rows.push({ tenancyId: t.id, dueDate: due, periodLabel: periodLabel(t, n), amountGmd: t.rentGmd });
  }
  for (const r of rows) await db.rentCharge.create({ data: r }).catch(() => null); // unique (tenancy, due date): a parallel request made it
  return rows.length;
}

export async function ensureChargesFor(tenancies: Tenancy[], now = new Date()) {
  for (const t of tenancies) if (t.status === "ACTIVE" || t.endedAt) await ensureCharges(t, now);
}

export type RentPosition = {
  charged: number; // charges due so far
  paid: number;
  balance: number; // > 0 owed, < 0 in credit
  /** The first due date not covered by payments (projected past today if paid ahead). */
  paidUntil: Date | null;
  overdueSince: Date | null;
  daysLate: number;
  nextDue: { date: Date; amount: number } | null;
};

/**
 * Where the tenant stands. Payments pay off the oldest charges first; money left over pays future
 * periods at the current rent, which gives "paid until".
 */
export function rentPosition(t: Tenancy, charges: Pick<RentCharge, "dueDate" | "amountGmd">[], payments: Pick<RentPayment, "amountGmd">[], now = new Date()): RentPosition {
  const today = startOfDay(now);
  const sorted = [...charges].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const due = sorted.filter((c) => c.dueDate <= today);
  const charged = due.reduce((s, c) => s + c.amountGmd, 0);
  const paid = payments.reduce((s, p) => s + p.amountGmd, 0);
  let left = paid;
  let paidUntil: Date | null = null;
  for (const c of sorted) {
    if (left >= c.amountGmd) left -= c.amountGmd;
    else {
      paidUntil = c.dueDate;
      break;
    }
  }
  const end = lastDueDay(t);
  if (!paidUntil && t.rentGmd > 0) {
    // Every charge so far is paid: project forward.
    let n = sorted.length;
    while (n < 1200) {
      const d = dueDateAt(t, n);
      if (end && d >= end) break;
      if (left >= t.rentGmd) {
        left -= t.rentGmd;
        n++;
      } else {
        paidUntil = d;
        break;
      }
    }
  }
  const overdueSince = paidUntil && paidUntil < today ? paidUntil : null;
  const upcoming = sorted.find((c) => c.dueDate > today);
  const nextDate = upcoming?.dueDate ?? (t.status === "ACTIVE" ? dueDateAt(t, sorted.length) : null);
  return {
    charged,
    paid,
    balance: charged - paid,
    paidUntil,
    overdueSince,
    daysLate: overdueSince ? Math.round((today.getTime() - overdueSince.getTime()) / DAY) : 0,
    nextDue: nextDate && (!end || nextDate < end) ? { date: nextDate, amount: upcoming?.amountGmd ?? t.rentGmd } : null,
  };
}

/** Statement lines, oldest first, with a running balance. */
export function statement(charges: RentCharge[], payments: RentPayment[], now = new Date()) {
  const today = startOfDay(now);
  type Line = { id: string; date: Date; kind: "CHARGE" | "PAYMENT"; label: string; charge: number; payment: number; balance: number; upcoming: boolean; receiptNo?: string };
  const lines: Line[] = [
    ...charges.map((c) => ({ id: c.id, date: c.dueDate, kind: "CHARGE" as const, label: `Rent: ${c.periodLabel}`, charge: c.amountGmd, payment: 0, balance: 0, upcoming: c.dueDate > today })),
    ...payments.map((p) => ({ id: p.id, date: p.paidAt, kind: "PAYMENT" as const, label: `Payment, ${methodLabel(p.method)}${p.reference ? ` (${p.reference})` : ""}`, charge: 0, payment: p.amountGmd, balance: 0, upcoming: false, receiptNo: p.receiptNo })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || (a.kind === "CHARGE" ? -1 : 1));
  let bal = 0;
  for (const l of lines) {
    if (!l.upcoming) bal += l.charge - l.payment;
    l.balance = bal;
  }
  return lines;
}

/** e.g. R-7K3Q9A: short enough to read out on the phone. */
export async function newReceiptNo() {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  for (;;) {
    const bytes = randomBytes(6);
    const code = `R-${[...bytes].map((b) => alphabet[b % alphabet.length]).join("")}`;
    if (!(await db.rentPayment.findUnique({ where: { receiptNo: code } }))) return code;
  }
}

/** Landlord's name as shown to the tenant. */
export const landlordName = (a: { agency: string | null; name: string }) => a.agency ?? a.name;

/** WhatsApp receipt to the tenant (the link is kept out of the stored copy). */
export async function sendReceipt(paymentId: string) {
  const p = await db.rentPayment.findUnique({ where: { id: paymentId }, include: { tenancy: { include: { agent: true, charges: true, payments: true } } } });
  if (!p) return;
  const t = p.tenancy;
  const pos = rentPosition(t, t.charges, t.payments);
  const where = pos.balance > 0 ? `Still owed: ${D(pos.balance)}.` : pos.paidUntil ? `Rent is paid until ${fmtDay(pos.paidUntil)}.` : "Your rent is fully paid.";
  const text = `Receipt ${p.receiptNo} from ${landlordName(t.agent)}: ${D(p.amountGmd)} rent received on ${fmtDay(p.paidAt)} for ${t.unitName}. ${where}`;
  await send({ channel: "WHATSAPP", kind: "RENT_RECEIPT", to: t.tenantPhone, relatedId: p.id, body: `${text} Statement: ${tenantUrl(t.token)}`, storedBody: `${text} Statement: [tenant link]` });
}

/** Tells the tenant their repair moved on. */
export async function notifyRepairUpdate(repairId: string) {
  const r = await db.repair.findUnique({ where: { id: repairId }, include: { tenancy: { include: { agent: true } } } });
  if (!r) return;
  const t = r.tenancy;
  const text = `${landlordName(t.agent)}: your repair "${r.title}" is now ${REPAIR_STATUS[r.status]?.label.toLowerCase() ?? r.status}.${r.landlordNote ? ` Note: ${r.landlordNote}` : ""}`;
  await send({ channel: "WHATSAPP", kind: "REPAIR_UPDATE", to: t.tenantPhone, relatedId: r.id, body: `${text} ${tenantUrl(t.token)}`, storedBody: `${text} [tenant link]` });
}

/** Tells the landlord a tenant reported a repair. */
export async function notifyRepairReported(repairId: string) {
  const r = await db.repair.findUnique({ where: { id: repairId }, include: { tenancy: true } });
  if (!r) return;
  const url = `${siteUrl()}/agent/rentals/${r.tenancyId}`;
  await tellAgent(r.tenancy.agentId, {
    kind: "REPAIR_REPORTED",
    relatedId: r.id,
    subject: `${r.priority === "URGENT" ? "URGENT repair" : "Repair"} reported at ${r.tenancy.unitName}`,
    body: (name) => `Hello ${name},\n\n${r.tenancy.tenantName} reported a repair at ${r.tenancy.unitName}:\n\n${r.title}\n${r.details}\n\nUpdate it here (the tenant is told when you do): ${url}\n\n— Gambia Homes`,
    whatsapp: `Gambia Homes: ${r.priority === "URGENT" ? "URGENT " : ""}repair reported by ${r.tenancy.tenantName} at ${r.tenancy.unitName}: "${r.title}". ${url}`,
  });
}

/**
 * Rent reminders, run by the scheduled job: "due soon" to the tenant a few days before, and
 * "overdue" to the tenant and landlord a few days after, once per charge.
 */
export async function sendRentReminders({ dryRun = false, now = new Date() } = {}) {
  const tenancies = await db.tenancy.findMany({ where: { status: "ACTIVE" }, include: { agent: true } });
  if (!dryRun) await ensureChargesFor(tenancies, now);
  const today = startOfDay(now);
  let dueSoon = 0;
  let overdue = 0;
  for (const t of tenancies) {
    const [charges, payments] = await Promise.all([db.rentCharge.findMany({ where: { tenancyId: t.id } }), db.rentPayment.findMany({ where: { tenancyId: t.id }, select: { amountGmd: true } })]);
    const pos = rentPosition(t, charges, payments, now);
    if (!pos.paidUntil) continue;
    const link = tenantUrl(t.token);
    for (const c of charges) {
      if (c.dueDate < pos.paidUntil) continue; // paid
      const daysTo = Math.round((c.dueDate.getTime() - today.getTime()) / DAY);
      if (!c.reminderAt && daysTo >= 0 && daysTo <= REMINDER_DAYS_BEFORE) {
        dueSoon++;
        if (dryRun) continue;
        const text = `Reminder from ${landlordName(t.agent)}: rent of ${D(c.amountGmd)} for ${t.unitName} (${c.periodLabel}) is due on ${fmtDay(c.dueDate)}.`;
        await send({ channel: "WHATSAPP", kind: "RENT_DUE", to: t.tenantPhone, relatedId: c.id, body: `${text} Your statement: ${link}`, storedBody: `${text} Your statement: [tenant link]` });
        await db.rentCharge.update({ where: { id: c.id }, data: { reminderAt: now } });
      } else if (!c.overdueNoticeAt && daysTo <= -OVERDUE_NOTICE_DAYS) {
        overdue++;
        if (dryRun) break; // one notice per tenancy
        const text = `${landlordName(t.agent)}: rent for ${t.unitName} is overdue. ${D(pos.balance)} is owed (due since ${fmtDay(pos.overdueSince ?? c.dueDate)}). Please pay or contact your landlord.`;
        await send({ channel: "WHATSAPP", kind: "RENT_OVERDUE", to: t.tenantPhone, relatedId: c.id, body: `${text} Statement: ${link}`, storedBody: `${text} Statement: [tenant link]` });
        await tellAgent(t.agentId, {
          kind: "RENT_OVERDUE_LANDLORD",
          relatedId: c.id,
          subject: `Rent overdue: ${t.unitName}`,
          body: (name) => `Hello ${name},\n\n${t.tenantName} owes ${D(pos.balance)} for ${t.unitName}, due since ${fmtDay(pos.overdueSince ?? c.dueDate)}. We've sent them a reminder on WhatsApp.\n\n${siteUrl()}/agent/rentals/${t.id}\n\n— Gambia Homes`,
          whatsapp: `Gambia Homes: ${t.tenantName} owes ${D(pos.balance)} rent for ${t.unitName} (due since ${fmtDay(pos.overdueSince ?? c.dueDate)}). We've reminded them. ${siteUrl()}/agent/rentals/${t.id}`,
        });
        // One notice covers every charge unpaid so far.
        await db.rentCharge.updateMany({ where: { tenancyId: t.id, dueDate: { lte: c.dueDate }, overdueNoticeAt: null }, data: { overdueNoticeAt: now } });
        break;
      }
    }
  }
  return { tenancies: tenancies.length, dueSoon, overdue };
}
