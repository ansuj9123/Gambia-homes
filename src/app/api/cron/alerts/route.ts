import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runSavedSearchAlerts } from "@/lib/alerts";
import { expireBoosts, sendPlanReminders } from "@/lib/agent-plans";
import { siteUrl } from "@/lib/stripe";
import { sendRentReminders } from "@/lib/rentals";

export const dynamic = "force-dynamic";

/**
 * For hosted schedulers (Vercel Cron, Azure, GitHub Actions, cron-job.org…): call this with
 * "Authorization: Bearer <CRON_SECRET>". Disabled until CRON_SECRET is set.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Set CRON_SECRET to enable scheduled alerts." }, { status: 503 });
  const given = Buffer.from(req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const summary = await runSavedSearchAlerts({ origin: siteUrl(), dryRun });
  const expired = dryRun ? null : await expireBoosts(true);
  const planReminders = await sendPlanReminders({ dryRun });
  const rent = await sendRentReminders({ dryRun });
  return NextResponse.json({ ...summary, expired, planReminders, rent });
}
