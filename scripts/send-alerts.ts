// Sends saved-search alerts that are due, switches off featured listings and Pro plans that have
// ended, emails Pro agents 5 days before their plan ends, and sends tenants rent reminders. Schedule it (every 15–60 minutes is plenty):
//
//   npm run alerts:send              send for real (emails go through SMTP_URL, or are only recorded)
//   npm run alerts:send -- --dry-run show what would be sent, change nothing
//
// On a host, a scheduler can call GET /api/cron/alerts with "Authorization: Bearer $CRON_SECRET" instead.
import { db } from "../src/lib/db";
import { runSavedSearchAlerts } from "../src/lib/alerts";
import { expireBoosts, sendPlanReminders } from "../src/lib/agent-plans";
import { sendRentReminders } from "../src/lib/rentals";

const dryRun = process.argv.includes("--dry-run");
async function main() {
  const s = await runSavedSearchAlerts({ dryRun });
  const expired = dryRun ? null : await expireBoosts(true);
  const reminders = await sendPlanReminders({ dryRun });
  const rent = await sendRentReminders({ dryRun });
  return { s, expired, reminders, rent };
}

main()
  .then(({ s, expired, reminders, rent }) => {
    console.log(
      `${dryRun ? "[dry run] " : ""}${s.searches} searches with alerts on, ${s.due} due${s.unverified ? `, ${s.unverified} waiting for the person to confirm their email` : ""}. ` +
        `${s.people} ${s.people === 1 ? "person has" : "people have"} news: ${s.listings} new listings, ${s.cuts} price cuts. ` +
        `${dryRun ? "Would send" : "Sent"} ${s.emails} emails and ${s.whatsapp} WhatsApp messages.`,
    );
    if (expired) console.log(`Ended: ${expired.listings} featured listings, ${expired.agents} Pro plans, ${expired.reservations} plot reservations.`);
    console.log(`Pro plan reminders: ${reminders.due} due, ${dryRun ? "would send" : "sent"} ${reminders.sent}.`);
    console.log(`Rent: ${rent.tenancies} active tenancies, ${dryRun ? "would send" : "sent"} ${rent.dueSoon} "due soon" and ${rent.overdue} overdue reminders.`);
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
