// Viewing slots. The Gambia uses GMT (UTC+0) all year with no daylight saving, so a
// Banjul wall-clock time is the same as UTC. Buyers abroad see each slot in their own
// time zone too.

export const BANJUL_TZ = "Africa/Banjul";

export type ViewingHours = { enabled: boolean; days: number[]; start: number; end: number; slotMinutes: number };

/** Used until an agent sets their own hours: Monday to Saturday, 9am to 5pm Banjul time, 30-minute slots. */
export const DEFAULT_HOURS: ViewingHours = { enabled: true, days: [1, 2, 3, 4, 5, 6], start: 9, end: 17, slotMinutes: 30 };

export const BOOKING_DAYS = 14; // how far ahead buyers can book
export const LEAD_HOURS = 12; // earliest booking, so the agent has time to prepare

export function parseHours(json: string | null | undefined): ViewingHours {
  try {
    const v = JSON.parse(json ?? "null");
    if (!v) return DEFAULT_HOURS;
    const days = Array.isArray(v.days) ? v.days.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6) : DEFAULT_HOURS.days;
    const start = Number.isInteger(v.start) && v.start >= 0 && v.start < 24 ? v.start : DEFAULT_HOURS.start;
    const end = Number.isInteger(v.end) && v.end > start && v.end <= 24 ? v.end : Math.max(start + 1, DEFAULT_HOURS.end);
    const slotMinutes = v.slotMinutes === 60 ? 60 : 30;
    return { enabled: v.enabled !== false, days, start, end, slotMinutes };
  } catch {
    return DEFAULT_HOURS;
  }
}

/** Every slot start (UTC) in the booking window that isn't already taken. */
export function openSlots(hours: ViewingHours, taken: { startsAt: Date; minutes: number }[], now = new Date()): Date[] {
  if (!hours.enabled || !hours.days.length) return [];
  const earliest = now.getTime() + LEAD_HOURS * 3_600_000;
  const out: Date[] = [];
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let d = 0; d <= BOOKING_DAYS; d++) {
    const day = today + d * 86_400_000;
    if (!hours.days.includes(new Date(day).getUTCDay())) continue;
    for (let m = hours.start * 60; m + hours.slotMinutes <= hours.end * 60; m += hours.slotMinutes) {
      const start = day + m * 60_000;
      const end = start + hours.slotMinutes * 60_000;
      if (start < earliest) continue;
      const clash = taken.some((t) => start < t.startsAt.getTime() + t.minutes * 60_000 && t.startsAt.getTime() < end);
      if (!clash) out.push(new Date(start));
    }
  }
  return out;
}

/** "Sat 6 Dec, 10:00" in a time zone. */
export function formatSlot(d: Date, timeZone: string, withDay = true) {
  return d.toLocaleString("en-GB", {
    timeZone,
    ...(withDay ? { weekday: "short", day: "numeric", month: "short" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** A readable name for a time zone: "London", "New York". */
export const zoneCity = (tz: string) => (tz === BANJUL_TZ ? "Banjul" : (tz.split("/").pop() ?? tz).replace(/_/g, " "));

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Both times for messages: "Sat 6 Dec, 10:00 Banjul time (10:00 London time)". */
export function bothTimes(d: Date, timeZone: string) {
  const banjul = `${formatSlot(d, BANJUL_TZ)} Banjul time`;
  if (timeZone === BANJUL_TZ || formatSlot(d, timeZone) === formatSlot(d, BANJUL_TZ)) return banjul;
  return `${banjul} (${formatSlot(d, timeZone)} ${zoneCity(timeZone)} time)`;
}

/** A calendar file (.ics) so the viewing lands in the buyer's or agent's calendar at the right local time. */
export function icsFile(v: { id: string; startsAt: Date; minutes: number; title: string; description: string; location: string }) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gambia Homes//Viewings//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${v.id}@gambiahomes`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(v.startsAt)}`,
    `DTEND:${stamp(new Date(v.startsAt.getTime() + v.minutes * 60_000))}`,
    `SUMMARY:${esc(v.title)}`,
    `DESCRIPTION:${esc(v.description)}`,
    `LOCATION:${esc(v.location)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Viewing in 1 hour",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
