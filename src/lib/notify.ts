import nodemailer, { type Transporter } from "nodemailer";
import { db } from "./db";
import { siteUrl } from "./stripe";
import { whatsappLink } from "./format";
import { BANJUL_TZ, bothTimes, formatSlot, zoneCity } from "./viewings";

type Message = {
  channel: "EMAIL" | "WHATSAPP";
  kind: string;
  to: string;
  subject?: string;
  body: string;
  relatedId?: string;
  /** What to keep in the Notification table instead of the body, e.g. with a secret link removed. */
  storedBody?: string;
};

let transporter: Transporter | null | undefined;
function mailer() {
  if (transporter !== undefined) return transporter;
  // Any SMTP provider works: Resend, SendGrid, Postmark, Mailgun, Google Workspace...
  // e.g. SMTP_URL="smtps://resend:API_KEY@smtp.resend.com:465"
  transporter = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
  return transporter;
}

/**
 * Sends one message and records it in the Notification table. Never throws, so a
 * delivery problem can't break the action that triggered it. With no provider
 * configured the message is only recorded (status LOGGED) and visible in admin.
 */
export async function send(msg: Message) {
  let status = "LOGGED";
  let error: string | undefined;
  try {
    if (msg.channel === "EMAIL" && mailer()) {
      await mailer()!.sendMail({
        from: process.env.EMAIL_FROM ?? "Gambia Homes <no-reply@localhost>",
        to: msg.to,
        subject: msg.subject,
        text: msg.body,
      });
      status = "SENT";
    }
    // WhatsApp: business-initiated messages need the WhatsApp Business Platform
    // and pre-approved templates. Until that's set up, messages are only logged.
  } catch (e) {
    status = "FAILED";
    error = (e as Error).message.slice(0, 500);
    console.error(`[notify] ${msg.channel} to ${msg.to} failed:`, error);
  }
  if (status === "LOGGED") console.log(`[notify] (not sent: no ${msg.channel.toLowerCase()} provider) ${msg.kind} to ${msg.to}`);
  try {
    const { storedBody, ...rest } = msg;
    await db.notification.create({ data: { ...rest, body: storedBody ?? msg.body, status, error } });
  } catch (e) {
    console.error("[notify] could not record notification", e);
  }
}

/** Tells the agent about a new enquiry and sends the buyer a receipt. */
export async function notifyNewEnquiry(enquiryId: string, origin = siteUrl()) {
  const e = await db.enquiry.findUnique({
    where: { id: enquiryId },
    include: { property: { include: { agent: { include: { user: { select: { email: true } } } } } } },
  });
  if (!e) return;
  const { property: p } = e;
  const agent = p.agent;
  const agentName = agent.agency ?? agent.name;
  const what = e.kind === "VIDEO_VIEWING" ? "a live video viewing" : "a message";
  const listingUrl = `${origin}/property/${p.slug}`;
  const leadsUrl = `${origin}/agent?tab=leads`;
  const contact = [e.email, e.phone, e.country && `lives in ${e.country}`].filter(Boolean).join(" · ");

  const agentEmail = agent.email ?? agent.user?.email;
  const jobs: Promise<void>[] = [];

  if (agentEmail) {
    jobs.push(
      send({
        channel: "EMAIL",
        kind: "NEW_LEAD",
        to: agentEmail,
        relatedId: e.id,
        subject: `New lead: ${p.title}`,
        body: [
          `Hello ${agent.name},`,
          ``,
          `${e.name} has requested ${what} about "${p.title}".`,
          `Contact: ${contact}`,
          ``,
          `Their message:`,
          e.message,
          ``,
          e.phone ? `Reply on WhatsApp: ${whatsappLink(e.phone, `Hello ${e.name}, thank you for your enquiry about "${p.title}".`)}` : `Reply by email: ${e.email}`,
          `All your leads: ${leadsUrl}`,
          ``,
          `Buyers who hear back within an hour are far more likely to view.`,
          `— Gambia Homes`,
        ].join("\n"),
      }),
    );
  }

  jobs.push(
    send({
      channel: "WHATSAPP",
      kind: "NEW_LEAD",
      to: agent.phone,
      relatedId: e.id,
      body: `Gambia Homes: new lead from ${e.name} for "${p.title}". ${e.phone ? `WhatsApp them on ${e.phone}` : `Email ${e.email}`}. See all leads: ${leadsUrl}`,
    }),
  );

  jobs.push(
    send({
      channel: "EMAIL",
      kind: "ENQUIRY_RECEIPT",
      to: e.email,
      relatedId: e.id,
      subject: `We've sent your enquiry: ${p.title}`,
      body: [
        `Hello ${e.name},`,
        ``,
        `We've sent your request for ${what} to ${agentName}. They'll reply by email${e.phone ? " or WhatsApp" : ""}.`,
        ``,
        `Property: ${p.title} (${p.area})`,
        listingUrl,
        ``,
        `Stay safe: never pay a deposit before a viewing and verification. Pay only through a lawyer's client account or our escrow partner.`,
        `Want certainty first? Order a verification report from the listing page.`,
        ``,
        `— Gambia Homes`,
      ].join("\n"),
    }),
  );

  await Promise.all(jobs);
}

/** Emails the buyer a private download link when their report is published. */
export async function notifyReportReady(orderId: string, origin = siteUrl()) {
  const o = await db.verificationOrder.findUnique({ where: { id: orderId }, include: { property: true } });
  if (!o) return;
  const link = `${origin}/api/reports/${o.id}?token=${o.accessToken}`;
  const outcome =
    o.outcome === "VERIFIED" ? "Our checks found no problems." : o.outcome === "ISSUES_FOUND" ? "Our checks found issues you should read before going further." : "We couldn't complete every check; the report explains why.";
  await send({
    channel: "EMAIL",
    kind: "REPORT_READY",
    to: o.email,
    relatedId: o.id,
    subject: `Your verification report is ready: ${o.property.title}`,
    body: [
      `Hello ${o.name},`,
      ``,
      `Your verification report for "${o.property.title}" (${o.property.area}) is ready.`,
      outcome,
      ``,
      `Download your report (private link, don't share it):`,
      link,
      ``,
      `If you have an account, it's also under Account → Verification reports.`,
      `Talk to your own lawyer before paying, and pay only through a lawyer's client account or escrow.`,
      ``,
      `— Gambia Homes`,
    ].join("\n"),
  });
}

const VIEWING_HOW: Record<string, string> = { VIDEO: "live video viewing (WhatsApp video call)", IN_PERSON: "in-person viewing" };

async function loadViewing(id: string) {
  return db.viewing.findUnique({
    where: { id },
    include: { property: true, agent: { include: { user: { select: { email: true } } } } },
  });
}

/** Tells the agent about a booked viewing (in Banjul time) and sends the buyer a confirmation with both times and a calendar link. */
export async function notifyViewingBooked(viewingId: string, origin = siteUrl()) {
  const v = await loadViewing(viewingId);
  if (!v) return;
  const { property: p, agent } = v;
  const how = VIEWING_HOW[v.kind] ?? "viewing";
  const banjul = bothTimes(v.startsAt, BANJUL_TZ);
  const buyerTime = bothTimes(v.startsAt, v.timeZone);
  const calendar = `${origin}/api/viewings/${v.id}/ics?token=${v.accessToken}`;
  const viewingsUrl = `${origin}/agent?tab=viewings`;
  const contact = [v.email, v.phone].filter(Boolean).join(" · ");
  const agentEmail = agent.email ?? agent.user?.email;
  const jobs: Promise<void>[] = [];

  if (agentEmail) {
    jobs.push(
      send({
        channel: "EMAIL",
        kind: "VIEWING_BOOKED",
        to: agentEmail,
        relatedId: v.id,
        subject: `Viewing booked: ${p.title}, ${banjul}`,
        body: [
          `Hello ${agent.name},`,
          ``,
          `${v.name} has booked a ${how} of "${p.title}" for ${banjul}.`,
          v.timeZone !== BANJUL_TZ ? `That's ${formatSlot(v.startsAt, v.timeZone)} for them (${zoneCity(v.timeZone)} time).` : ``,
          `Contact: ${contact}`,
          v.note ? `\nTheir note: ${v.note}` : ``,
          ``,
          `Please confirm it with them, or cancel it if you can't make that time: ${viewingsUrl}`,
          v.phone ? `WhatsApp them: ${whatsappLink(v.phone, `Hello ${v.name}, this is ${agent.name} confirming your viewing of "${p.title}" on ${buyerTime}.`)}` : ``,
          `Add to your calendar: ${calendar}`,
          ``,
          `— Gambia Homes`,
        ]
          .filter((l, i, a) => l !== `` || a[i - 1] !== ``)
          .join("\n"),
      }),
    );
  }
  jobs.push(
    send({
      channel: "WHATSAPP",
      kind: "VIEWING_BOOKED",
      to: agent.phone,
      relatedId: v.id,
      body: `Gambia Homes: ${v.name} booked a ${how} of "${p.title}" for ${banjul}. Confirm or cancel: ${viewingsUrl}`,
    }),
  );
  jobs.push(
    send({
      channel: "EMAIL",
      kind: "VIEWING_RECEIPT",
      to: v.email,
      relatedId: v.id,
      subject: `Viewing booked: ${p.title}`,
      body: [
        `Hello ${v.name},`,
        ``,
        `Your ${how} of "${p.title}" (${p.area}) is booked for:`,
        buyerTime,
        ``,
        `${agent.agency ?? agent.name} will confirm${v.kind === "VIDEO" ? " and video call you on WhatsApp" : " and send directions"}${v.phone ? ` (${v.phone})` : ""}. If plans change, reply to them directly.`,
        `Add it to your calendar: ${calendar}`,
        `Listing: ${origin}/property/${p.slug}`,
        ``,
        `Stay safe: never pay a deposit before a viewing and verification.`,
        ``,
        `— Gambia Homes`,
      ].join("\n"),
    }),
  );
  await Promise.all(jobs);
}

/** Tells the buyer when the agent confirms or cancels their viewing. */
export async function notifyViewingStatus(viewingId: string, origin = siteUrl()) {
  const v = await loadViewing(viewingId);
  if (!v || !["CONFIRMED", "CANCELLED"].includes(v.status)) return;
  const who = v.agent.agency ?? v.agent.name;
  const when = bothTimes(v.startsAt, v.timeZone);
  await send({
    channel: "EMAIL",
    kind: v.status === "CONFIRMED" ? "VIEWING_CONFIRMED" : "VIEWING_CANCELLED",
    to: v.email,
    relatedId: v.id,
    subject: `${v.status === "CONFIRMED" ? "Viewing confirmed" : "Viewing cancelled"}: ${v.property.title}`,
    body: [
      `Hello ${v.name},`,
      ``,
      v.status === "CONFIRMED"
        ? `${who} has confirmed your viewing of "${v.property.title}" on ${when}.`
        : `${who} can't do your viewing of "${v.property.title}" on ${when}, so it has been cancelled. Please book another time:`,
      v.status === "CONFIRMED" ? `Add it to your calendar: ${origin}/api/viewings/${v.id}/ics?token=${v.accessToken}` : `${origin}/property/${v.property.slug}?tab=video`,
      ``,
      `— Gambia Homes`,
    ].join("\n"),
  });
}
