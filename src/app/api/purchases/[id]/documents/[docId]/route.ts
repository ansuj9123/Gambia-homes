import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { readStoredFile } from "@/lib/storage";
import { purchaseAccess } from "@/lib/purchases";

// View or download one case document: only the buyer, the assigned lawyer and admins.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  if (!(await purchaseAccess(id))) return new NextResponse("Not found", { status: 404 });
  const doc = await db.purchaseDocument.findFirst({ where: { id: docId, caseId: id } });
  if (!doc) return new NextResponse("Not found", { status: 404 });
  const data = await readStoredFile(doc.key);
  if (!data) return new NextResponse("File missing", { status: 404 });
  const pdf = doc.key.endsWith(".pdf");
  const name = doc.fileName.replace(/[^\w.\- ]/g, "_");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "content-type": pdf ? "application/pdf" : "image/jpeg",
      "content-disposition": `${req.nextUrl.searchParams.has("download") ? "attachment" : "inline"}; filename="${name}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
