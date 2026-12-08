import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { DOCUMENT_KINDS, logEvent, purchaseAccess, saveCaseDocument } from "@/lib/purchases";

// Upload a document to a purchase case: multipart "file" and "kind". Buyers may add proof of
// payment and other papers; the lawyer and admins may add anything. Documents can't be deleted,
// so the case keeps a full record.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await purchaseAccess(id);
  if (!access) return NextResponse.json({ error: "You don't have access to this case." }, { status: 403 });
  if (access.c.status === "COMPLETED" || access.c.status === "CANCELLED") return NextResponse.json({ error: "This case is closed." }, { status: 400 });
  const form = await req.formData();
  const kind = String(form.get("kind") ?? "");
  if (!DOCUMENT_KINDS.some((k) => k.value === kind)) return NextResponse.json({ error: "Choose what kind of document it is." }, { status: 400 });
  if (access.role === "BUYER" && !["PROOF_OF_PAYMENT", "OTHER"].includes(kind)) {
    return NextResponse.json({ error: "Buyers can upload proof of payment or other papers." }, { status: 403 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
  try {
    const doc = await saveCaseDocument(id, kind, file, access.user.id);
    await logEvent(id, "DOCUMENT", access.user.id, `${DOCUMENT_KINDS.find((k) => k.value === kind)?.label}: ${doc.fileName}`);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Upload failed." }, { status: 400 });
  }
  revalidatePath(`/purchases/${id}`);
  return NextResponse.json({ ok: true });
}
