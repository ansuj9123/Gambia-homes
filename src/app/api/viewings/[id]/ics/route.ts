import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { icsFile } from "@/lib/viewings";
import { requestOrigin } from "@/lib/request-origin";

const sameToken = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Calendar file for a viewing. Allowed with the private link (?token=), or for the buyer's account, the listing's agent or an admin. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await db.viewing.findUnique({ where: { id }, include: { property: true, agent: true } });
  if (!v) return new NextResponse("Not found", { status: 404 });

  const token = req.nextUrl.searchParams.get("token") ?? "";
  const session = await auth();
  const allowed =
    (token && sameToken(token, v.accessToken)) ||
    session?.user?.role === "ADMIN" ||
    (v.userId !== null && session?.user?.id === v.userId) ||
    (v.agent.userId !== null && session?.user?.id === v.agent.userId);
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  const origin = await requestOrigin();
  const who = v.agent.agency ?? v.agent.name;
  const body = icsFile({
    id: v.id,
    startsAt: v.startsAt,
    minutes: v.minutes,
    title: `${v.kind === "VIDEO" ? "Video viewing" : "Viewing"}: ${v.property.title}`,
    description: [
      `${v.kind === "VIDEO" ? "Live video viewing on WhatsApp" : "In-person viewing"} of ${v.property.title}.`,
      `Agent: ${who} (${v.agent.phone})`,
      `Buyer: ${v.name}${v.phone ? ` (${v.phone})` : ""}`,
      `${origin}/property/${v.property.slug}`,
      v.status === "CANCELLED" ? "This viewing has been cancelled." : "",
    ]
      .filter(Boolean)
      .join("\n"),
    location: v.kind === "VIDEO" ? "WhatsApp video call" : `${v.property.area}, ${v.property.region}, The Gambia`,
  });
  return new NextResponse(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="viewing-${v.property.slug.slice(0, 40)}.ics"`,
      "cache-control": "private, no-store",
    },
  });
}
