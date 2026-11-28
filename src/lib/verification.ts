import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { auth } from "@/auth";
import { db } from "./db";
import { saveFile } from "./storage";

export const STAFF_ROLES = [
  { value: "FIELD_AGENT", label: "Field agent" },
  { value: "LAWYER", label: "Partner lawyer" },
  { value: "SURVEYOR", label: "Surveyor" },
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number]["value"];

export const STAGES = {
  SITE: { label: "Site visit", role: "FIELD_AGENT" },
  SURVEY: { label: "GPS survey", role: "SURVEYOR" },
  REGISTRY: { label: "Registry search", role: "LAWYER" },
} as const;
export type Stage = keyof typeof STAGES;

export const OUTCOMES = [
  { value: "VERIFIED", label: "Verified: no problems found", tone: "good" },
  { value: "ISSUES_FOUND", label: "Issues found", tone: "bad" },
  { value: "COULD_NOT_VERIFY", label: "Could not verify", tone: "warn" },
] as const;

export const REGISTRY_OUTCOMES = [
  { value: "CLEAR", label: "Clear: seller's right to sell confirmed" },
  { value: "ISSUES", label: "Issues found" },
  { value: "UNABLE", label: "Unable to confirm" },
] as const;

export { gpsToLines, parseGps, parseGpsLines, type GpsPoint } from "./geo";

/**
 * Who is looking at this case and what they may do. Admins can do everything;
 * partners only see cases assigned to them, and only edit their own stage.
 */
export async function caseAccess(orderId: string) {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return null;
  const order = await db.verificationOrder.findUnique({
    where: { id: orderId },
    select: { id: true, status: true, fieldAgentId: true, lawyerId: true, surveyorId: true },
  });
  if (!order) return null;
  const isAdmin = user.role === "ADMIN";
  const can = {
    SITE: isAdmin || order.fieldAgentId === user.id,
    SURVEY: isAdmin || order.surveyorId === user.id,
    REGISTRY: isAdmin || order.lawyerId === user.id,
  } satisfies Record<Stage, boolean>;
  if (!isAdmin && !can.SITE && !can.SURVEY && !can.REGISTRY) return null;
  return { user, order, isAdmin, can };
}

const MAX_EVIDENCE_PER_CASE = 60;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** Stores evidence privately. Photos keep their EXIF (GPS, time) as proof of the visit. */
export async function saveEvidence(orderId: string, stage: Stage, files: File[], userId: string, caption?: string) {
  const existing = await db.verificationEvidence.count({ where: { orderId } });
  if (existing + files.length > MAX_EVIDENCE_PER_CASE) throw new Error(`Up to ${MAX_EVIDENCE_PER_CASE} files per case.`);

  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) throw new Error(`"${file.name}" is too large (max 15 MB).`);
    const buf = Buffer.from(await file.arrayBuffer());
    const id = randomUUID().replace(/-/g, "");
    let kind: "PHOTO" | "DOCUMENT";
    let key: string;
    if (buf.subarray(0, 5).toString("latin1") === "%PDF-") {
      kind = "DOCUMENT";
      key = `evidence/${orderId}/${id}.pdf`;
      await saveFile(key, buf);
    } else {
      const meta = await sharp(buf).metadata().catch(() => null);
      if (!meta?.format || !["jpeg", "png", "webp", "heif", "avif"].includes(meta.format)) {
        throw new Error(`"${file.name}" isn't a photo or PDF.`);
      }
      kind = "PHOTO";
      key = `evidence/${orderId}/${id}.jpg`;
      const jpeg = await sharp(buf).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).keepExif().jpeg({ quality: 85 }).toBuffer();
      await saveFile(key, jpeg);
    }
    await db.verificationEvidence.create({
      data: { orderId, stage, kind, key, fileName: file.name.slice(0, 200), caption: caption?.slice(0, 300) || null, uploadedById: userId },
    });
  }
}
