"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormSubmit } from "./useFormSubmit";
import { useAccount } from "./AccountProvider";
import { orderVerification, reportScam, sendEnquiry, type FormState } from "@/app/actions";
import { VERIFICATION_PRODUCTS } from "@/lib/constants";
import { bookViewing } from "@/app/viewing-actions";
import { BANJUL_TZ, zoneCity } from "@/lib/viewings";

const input = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";

function Status({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p role="status" className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
      {state.message}
    </p>
  );
}

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <button disabled={pending} className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
      {pending ? "Sending…" : children}
    </button>
  );
}

function ContactFields() {
  const { user } = useAccount();
  return (
    <>
      <input name="name" placeholder="Your name" className={input} autoComplete="name" defaultValue={user?.name ?? ""} />
      <input name="email" type="email" placeholder="Email" className={input} autoComplete="email" defaultValue={user?.email ?? ""} />
      <div className="grid grid-cols-2 gap-2">
        <input name="phone" placeholder="Phone / WhatsApp" className={input} autoComplete="tel" defaultValue={user?.phone ?? ""} />
        <input name="country" placeholder="Country you live in" className={input} autoComplete="country-name" defaultValue={user?.country ?? ""} />
      </div>
    </>
  );
}

function EnquiryForm({ propertyId, kind }: { propertyId: string; kind: "MESSAGE" | "VIDEO_VIEWING" }) {
  const [state, onSubmit, pending] = useFormSubmit(sendEnquiry);
  if (state?.ok) return <Status state={state} />;
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="kind" value={kind} />
      <ContactFields />
      <textarea
        name="message"
        rows={3}
        className={input}
        defaultValue={
          kind === "VIDEO_VIEWING"
            ? "I'd like a live video viewing of this property. My preferred days and times (with time zone) are: "
            : "Hello, I'm interested in this property. Is it still available?"
        }
      />
      <Status state={state} />
      <Submit pending={pending}>{kind === "VIDEO_VIEWING" ? "Request video viewing" : "Send message"}</Submit>
    </form>
  );
}

// ---------- viewing booking ----------

export type ViewingOptions = { slots: string[]; minutes: number } | null;

// Where most of the diaspora lives, plus home. The visitor's own zone is added if it isn't here.
const COMMON_ZONES = [
  "Africa/Banjul",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Amsterdam",
  "Europe/Stockholm",
  "Europe/Oslo",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "Africa/Dakar",
  "Africa/Lagos",
  "Asia/Dubai",
  "Australia/Sydney",
];

const offsetLabel = (tz: string, at: Date) => {
  try {
    const part = new Intl.DateTimeFormat("en-GB", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName");
    return part?.value ?? "";
  } catch {
    return "";
  }
};
const fmt = (iso: string, tz: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("en-GB", { timeZone: tz, ...o });
const dayKey = (iso: string, tz: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: tz });
const timeOf = (iso: string, tz: string) => fmt(iso, tz, { hour: "2-digit", minute: "2-digit" });

function ViewingBooker({ propertyId, options }: { propertyId: string; options: NonNullable<ViewingOptions> }) {
  const [state, onSubmit, pending] = useFormSubmit(bookViewing);
  const [tz, setTz] = useState<string | null>(null);
  const [kind, setKind] = useState<"VIDEO" | "IN_PERSON">("VIDEO");
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);

  useEffect(() => {
    let detected = "Europe/London";
    try {
      detected = Intl.DateTimeFormat().resolvedOptions().timeZone || detected;
    } catch {}
    setTz(detected === "UTC" || detected === "Etc/UTC" ? "Africa/Banjul" : detected);
  }, []);

  const zones = useMemo(() => (tz && !COMMON_ZONES.includes(tz) ? [tz, ...COMMON_ZONES] : COMMON_ZONES), [tz]);
  const days = useMemo(() => {
    if (!tz) return [];
    const map = new Map<string, string[]>();
    for (const s of options.slots) map.set(dayKey(s, tz), [...(map.get(dayKey(s, tz)) ?? []), s]);
    return [...map.entries()].map(([key, slots]) => ({ key, slots }));
  }, [options.slots, tz]);
  const activeDay = days.find((d) => d.key === day) ?? days[0];

  if (state?.ok) {
    return (
      <div role="status" className="space-y-2 rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">
        <p className="font-semibold">✓ Viewing booked</p>
        <p>{state.when}</p>
        <p>The agent will confirm{kind === "VIDEO" ? " and video call you on WhatsApp" : " and send you directions"}. We&apos;ve emailed you the details.</p>
        <a href={`/api/viewings/${state.viewingId}/ics?token=${state.token}`} className="inline-block rounded-md border border-emerald-700 px-3 py-1.5 font-medium">
          Add to my calendar
        </a>
      </div>
    );
  }
  if (!tz) return <p className="text-sm text-slate-500">Loading available times…</p>;

  const sameAsBanjul = (iso: string) => timeOf(iso, tz) === timeOf(iso, BANJUL_TZ) && dayKey(iso, tz) === dayKey(iso, BANJUL_TZ);
  const now = new Date();

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="timeZone" value={tz} />
      <input type="hidden" name="startsAt" value={slot ?? ""} />

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm" role="radiogroup" aria-label="Type of viewing">
        {(
          [
            ["VIDEO", "Video call"],
            ["IN_PERSON", "In person"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`rounded-md px-2 py-1.5 font-medium ${kind === k ? "bg-white shadow-sm" : "text-slate-600"}`}>
            {label}
          </button>
        ))}
      </div>

      <label className="block text-sm">
        <span className="font-medium text-slate-700">Show times in</span>
        <select value={tz} onChange={(e) => { setTz(e.target.value); setDay(null); }} className={`${input} mt-1`}>
          {zones.map((z) => (
            <option key={z} value={z}>
              {zoneCity(z)} ({offsetLabel(z, now)}){z === BANJUL_TZ ? " · Gambia time" : ""}
            </option>
          ))}
        </select>
      </label>

      <div>
        <p className="mb-1 text-sm font-medium text-slate-700">Choose a day</p>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {days.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => { setDay(d.key); setSlot(null); }}
              aria-pressed={activeDay?.key === d.key}
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-center text-xs ${activeDay?.key === d.key ? "border-brand-600 bg-brand-50 font-semibold text-brand-800" : "border-slate-200 bg-white"}`}
            >
              {fmt(d.slots[0], tz, { weekday: "short" })}
              <span className="block text-sm">{fmt(d.slots[0], tz, { day: "numeric", month: "short" })}</span>
            </button>
          ))}
        </div>
      </div>

      {activeDay && (
        <div>
          <p className="mb-1 text-sm font-medium text-slate-700">
            Choose a time <span className="font-normal text-slate-500">({options.minutes} minutes)</span>
          </p>
          <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto">
            {activeDay.slots.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSlot(s)}
                aria-pressed={slot === s}
                className={`rounded-lg border px-2 py-1.5 text-left text-sm ${slot === s ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white hover:border-brand-600"}`}
              >
                <span className="font-semibold">{timeOf(s, tz)}</span>
                {tz !== BANJUL_TZ && (
                  <span className={`block text-xs ${slot === s ? "text-white/80" : "text-slate-500"}`}>
                    {sameAsBanjul(s) ? "same in Banjul" : `${timeOf(s, BANJUL_TZ)} Banjul${dayKey(s, tz) !== dayKey(s, BANJUL_TZ) ? `, ${fmt(s, BANJUL_TZ, { weekday: "short" })}` : ""}`}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {slot && (
        <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-800">
          <strong>{fmt(slot, tz, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</strong> your time
          {tz !== BANJUL_TZ && <> · {fmt(slot, BANJUL_TZ, { weekday: "short", hour: "2-digit", minute: "2-digit" })} in Banjul</>}
        </p>
      )}

      <ContactFields />
      <textarea name="note" rows={2} placeholder={kind === "VIDEO" ? "Anything you'd like the agent to show you? (optional)" : "Anything the agent should know? (optional)"} className={input} />
      {kind === "VIDEO" && <p className="text-xs text-slate-500">The agent will video call you on WhatsApp, so please include your WhatsApp number.</p>}
      <Status state={state} />
      <Submit pending={pending}>{slot ? "Book this viewing" : "Choose a time to book"}</Submit>
    </form>
  );
}

function VerificationForm({ propertyId, paymentsOn }: { propertyId: string; paymentsOn: boolean }) {
  const [state, onSubmit, pending] = useFormSubmit(orderVerification);
  const { user } = useAccount();
  useEffect(() => {
    if (state?.redirectUrl) window.location.assign(state.redirectUrl);
  }, [state]);
  if (state?.ok) return <Status state={state} />;
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="propertyId" value={propertyId} />
      <fieldset className="space-y-2">
        {VERIFICATION_PRODUCTS.map((p, i) => (
          <label key={p.value} className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
            <input type="radio" name="level" value={p.value} defaultChecked={i === 1} className="mt-1" />
            <span>
              <span className="font-semibold">{p.label} · £{p.priceGbp}</span>
              <span className="block text-sm text-slate-600">{p.detail}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <input name="name" placeholder="Your name" className={input} autoComplete="name" defaultValue={user?.name ?? ""} />
      <input name="email" type="email" placeholder="Email" className={input} autoComplete="email" defaultValue={user?.email ?? ""} />
      <input name="country" placeholder="Country you live in" className={input} autoComplete="country-name" defaultValue={user?.country ?? ""} />
      <Status state={state} />
      <Submit pending={pending}>{paymentsOn ? "Continue to payment" : "Request verification report"}</Submit>
      <p className="text-xs text-slate-500">
        {paymentsOn
          ? "Next you choose how to pay: card, Wave or Afrimoney (whichever are available). If we can't check this property, we refund you in full."
          : "We'll email you a secure payment link."}{" "}
        Reports state exactly which checks were done.
      </p>
    </form>
  );
}

function ScamForm({ propertyId }: { propertyId: string }) {
  const [state, onSubmit, pending] = useFormSubmit(reportScam);
  if (state?.ok) return <Status state={state} />;
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <input type="hidden" name="propertyId" value={propertyId} />
      <textarea name="reason" rows={3} placeholder="What looks wrong? e.g. asked for a deposit before viewing, same plot listed elsewhere" className={input} />
      <input name="contact" placeholder="Your email or phone (optional)" className={input} />
      <Status state={state} />
      <Submit pending={pending}>Report listing</Submit>
    </form>
  );
}

const TABS = [
  { id: "message", label: "Message" },
  { id: "video", label: "Book viewing" },
  { id: "verify", label: "Verify" },
  { id: "report", label: "Report" },
] as const;

export function PropertyForms({
  propertyId,
  paymentsOn = false,
  startTab = "message",
  viewing = null,
}: {
  propertyId: string;
  paymentsOn?: boolean;
  viewing?: ViewingOptions;
  startTab?: (typeof TABS)[number]["id"];
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>(startTab);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div role="tablist" className="mb-4 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 text-sm">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-md px-2 py-1.5 font-medium ${tab === t.id ? "bg-white shadow" : "text-slate-600"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "message" && <EnquiryForm propertyId={propertyId} kind="MESSAGE" />}
      {tab === "video" &&
        (viewing ? (
          <ViewingBooker propertyId={propertyId} options={viewing} />
        ) : (
          <>
            <p className="mb-2 text-sm text-slate-600">No times are open for booking right now. Ask for a viewing and the agent will suggest a time.</p>
            <EnquiryForm propertyId={propertyId} kind="VIDEO_VIEWING" />
          </>
        ))}
      {tab === "verify" && <VerificationForm propertyId={propertyId} paymentsOn={paymentsOn} />}
      {tab === "report" && <ScamForm propertyId={propertyId} />}
    </div>
  );
}
