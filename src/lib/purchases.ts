import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { auth } from "@/auth";
import { db } from "./db";
import { saveFile } from "./storage";
import { send } from "./notify";
import { siteUrl } from "./stripe";

// Assisted purchase cases. The buyer's money goes to a partner lawyer's client account or a
// licensed escrow, never to Gambia Homes or the seller directly, and is released only after
// the transfer is registered and the buyer approves.

export const PURCHASE_STAGES = [
  { key: "OFFER", label: "Offer agreed", who: "Lawyer records the agreed price with the seller." },
  { key: "CONTRACT", label: "Contract signed", who: "Lawyer checks and uploads the signed sale agreement." },
  { key: "FUNDS", label: "Money held by lawyer", who: "You pay the lawyer's client account; the lawyer confirms it arrived." },
  { key: "TRANSFER", label: "Transfer registered", who: "Lawyer registers the transfer or lease and uploads the deed." },
  { key: "RELEASE", label: "Money released", who: "You approve, then the lawyer pays the seller." },
] as const;
export type PurchaseStage = (typeof PURCHASE_STAGES)[number]["key"] | "DONE";

export const DOCUMENT_KINDS = [
  { value: "SALE_AGREEMENT", label: "Sale agreement" },
  { value: "PROOF_OF_PAYMENT", label: "Proof of payment" },
  { value: "TRANSFER_DEED", label: "Transfer deed / lease" },
  { value: "RECEIPT", label: "Receipt" },
  { value: "OTHER", label: "Other" },
] as const;

export const EVENT_TEXT: Record<string, string> = {
  REQUESTED: "Assisted purchase requested",
  ASSIGNED: "Partner lawyer assigned",
  OFFER_AGREED: "Offer agreed with the seller",
  CONTRACT_SIGNED: "Sale agreement signed",
  DETAILS_SET: "Payment details entered (waiting for a second check)",
  DETAILS_CONFIRMED: "Payment details checked and confirmed",
  BUYER_PAID: "Buyer says they've paid",
  FUNDS_RECEIVED: "Lawyer confirmed the money arrived in the client account",
  TRANSFER_REGISTERED: "Transfer registered",
  RELEASE_APPROVED: "Buyer approved releasing the money",
  RELEASED: "Money released to the seller. Purchase complete",
  DOCUMENT: "Document uploaded",
  NOTE: "Note",
  CANCELLED: "Case cancelled",
};

/** Short status for lists: "Waiting for a lawyer", "Contract signed", "Complete"… */
export function purchaseStatus(status: string, stage: string) {
  if (status === "REQUESTED") return "Waiting for a lawyer";
  if (status === "CANCELLED") return "Cancelled";
  if (status === "COMPLETED") return "Complete";
  const i = PURCHASE_STAGES.findIndex((s) => s.key === stage);
  return i > 0 ? `${PURCHASE_STAGES[i - 1].label}; next: ${PURCHASE_STAGES[i].label.toLowerCase()}` : `Next: ${PURCHASE_STAGES[0].label.toLowerCase()}`;
}

export const caseRef = (id: string) => `GH-P-${id.slice(-6).toUpperCase()}`;
export const maskAccount = (n: string | null) => (n ? `•••• ${n.replace(/\s/g, "").slice(-4)}` : "");

export type PurchaseRole = "BUYER" | "LAWYER" | "ADMIN";

/** The signed-in person's relationship to a case, or null if they mustn't see it. */
export async function purchaseAccess(caseId: string) {
  const user = (await auth())?.user;
  if (!user?.id) return null;
  const c = await db.purchaseCase.findUnique({ where: { id: caseId } });
  if (!c) return null;
  const role: PurchaseRole | null = user.role === "ADMIN" ? "ADMIN" : c.lawyerId === user.id ? "LAWYER" : c.userId === user.id ? "BUYER" : null;
  return role ? { user, c, role } : null;
}

export async function logEvent(caseId: string, kind: string, byId: string | null, note?: string | null) {
  await db.purchaseEvent.create({ data: { caseId, kind, byId, note: note?.slice(0, 1000) || null } });
}

const MAX_FILES_PER_CASE = 40;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** Stores a case document privately (PDF, or a photo re-encoded as JPEG without location data). */
export async function saveCaseDocument(caseId: string, kind: string, file: File, userId: string) {
  if ((await db.purchaseDocument.count({ where: { caseId } })) >= MAX_FILES_PER_CASE) throw new Error(`Up to ${MAX_FILES_PER_CASE} files per case.`);
  if (file.size > MAX_FILE_BYTES) throw new Error(`"${file.name}" is too large (max 15 MB).`);
  const buf = Buffer.from(await file.arrayBuffer());
  const id = randomUUID().replace(/-/g, "");
  let key: string;
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") {
    key = `purchases/${caseId}/${id}.pdf`;
    await saveFile(key, buf);
  } else {
    const meta = await sharp(buf).metadata().catch(() => null);
    if (!meta?.format || !["jpeg", "png", "webp", "heif", "avif"].includes(meta.format)) throw new Error(`"${file.name}" isn't a PDF or photo.`);
    key = `purchases/${caseId}/${id}.jpg`;
    await saveFile(key, await sharp(buf).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer());
  }
  return db.purchaseDocument.create({ data: { caseId, kind, key, fileName: file.name.slice(0, 200), uploadedById: userId } });
}

/**
 * Emails whoever needs to act after a step. Bank details are never put in an email: people
 * sign in to see them, so a forged email can't redirect a payment.
 */
export async function notifyPurchase(caseId: string, kind: string, origin = siteUrl()) {
  const c = await db.purchaseCase.findUnique({ where: { id: caseId }, include: { property: true, lawyer: { select: { name: true, email: true } } } });
  if (!c) return;
  const link = `${origin}/purchases/${c.id}`;
  const ref = caseRef(c.id);
  const title = c.property.title;
  const toBuyer = (subject: string, lines: string[]) =>
    send({
      channel: "EMAIL",
      kind: `PURCHASE_${kind}`,
      to: c.email,
      relatedId: c.id,
      subject: `${subject} (${ref})`,
      body: [`Hello ${c.name.split(" ")[0]},`, ``, ...lines, ``, `Your purchase: ${link}`, ``, SAFETY, `— Gambia Homes`].join("\n"),
    });
  const toLawyer = (subject: string, line: string) =>
    c.lawyer?.email
      ? send({ channel: "EMAIL", kind: `PURCHASE_${kind}`, to: c.lawyer.email, relatedId: c.id, subject: `${subject} (${ref})`, body: [`${line}`, ``, `Case: ${link}`, `— Gambia Homes`].join("\n") })
      : Promise.resolve();
  const toAdmins = async (subject: string, line: string) => {
    const admins = await db.user.findMany({ where: { role: "ADMIN", email: { not: null } }, select: { email: true } });
    await Promise.all(admins.map((a) => send({ channel: "EMAIL", kind: `PURCHASE_${kind}`, to: a.email!, relatedId: c.id, subject: `${subject} (${ref})`, body: `${line}\n\nCase: ${link}` })));
  };

  switch (kind) {
    case "REQUESTED":
      await toBuyer(`We've received your purchase request: ${title}`, [`Thank you. We'll assign a partner lawyer and contact you within 2 working days.`, `Don't pay anyone yet.`]);
      await toAdmins(`New assisted purchase: ${title}`, `${c.name} (${c.email}) wants help buying "${title}". Assign a partner lawyer.`);
      break;
    case "ASSIGNED":
      await toBuyer(`Your lawyer is ${c.lawyer?.name ?? "assigned"}`, [`A partner lawyer${c.lawyer?.name ? `, ${c.lawyer.name},` : ""} will now handle your purchase of "${title}" and agree the price and contract with the seller.`]);
      await toLawyer(`New purchase case: ${title}`, `You've been assigned an assisted purchase of "${title}".`);
      break;
    case "OFFER_AGREED":
    case "CONTRACT_SIGNED":
    case "TRANSFER_REGISTERED":
    case "RELEASED":
      await toBuyer(`${EVENT_TEXT[kind]}: ${title}`, [
        EVENT_TEXT[kind] + ".",
        kind === "TRANSFER_REGISTERED" ? "Please check the transfer deed in your case, then approve releasing the money to the seller." : "Sign in to see the details and any documents.",
      ]);
      break;
    case "DETAILS_SET":
      await toAdmins(`Check payment details: ${title}`, `Payment details were entered on ${ref}. A second person must check them with the lawyer by phone before the buyer can see them.`);
      break;
    case "DETAILS_CONFIRMED":
      await toBuyer(`Payment details are ready: ${title}`, [
        `The lawyer's client account details are now in your case. For your safety they are not in this email.`,
        `Before you pay, phone your lawyer on the number you already have to confirm them.`,
      ]);
      break;
    case "DETAILS_CHANGED":
      await toBuyer(`IMPORTANT: payment details changed. Don't pay yet: ${title}`, [
        `The payment details on your case were changed and are hidden until our team re-checks them.`,
        `If you were asked to pay a different account by email or WhatsApp, don't. Call us or your lawyer first.`,
      ]);
      break;
    case "BUYER_PAID":
    case "RELEASE_APPROVED":
      await toLawyer(`${EVENT_TEXT[kind]}: ${title}`, `${c.name}: ${EVENT_TEXT[kind].toLowerCase()} on ${ref}.`);
      break;
    case "FUNDS_RECEIVED":
      await toBuyer(`Your money is safely held: ${title}`, [`Your lawyer confirmed your payment arrived in their client account. It stays there until the transfer is registered and you approve.`]);
      break;
    case "CANCELLED":
      await toBuyer(`Purchase case cancelled: ${title}`, [`Your assisted purchase case was cancelled.${c.cancelledReason ? ` Reason: ${c.cancelledReason}` : ""}`, c.fundsReceivedAt ? `Your lawyer will arrange the return of your money.` : ``]);
      await toLawyer(`Case cancelled: ${title}`, `${ref} was cancelled.`);
      break;
  }
}

const SAFETY =
  "Stay safe: only ever pay the account shown in your Gambia Homes case after it shows \"Checked\". Never pay the seller or an agent directly, and never pay an account sent by email or WhatsApp.";
