"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Property } from "@prisma/client";
import { sendFamilyFeedback } from "@/app/shortlist-actions";
import { FAMILY_COOKIE } from "@/lib/constants";
import { PropertyCard } from "./PropertyCard";
import { useFormSubmit } from "./useFormSubmit";

export type PublicFeedback = { id: string; name: string; vote: string | null; note: string | null; updatedAt: string; mine: boolean };


const NAME_KEY = "gh.familyName";

/** Who said what about a property. Used on the shared page and the owner's Saved page. */
export function FeedbackList({ items }: { items: PublicFeedback[] }) {
  if (!items.length) return null;
  const ups = items.filter((f) => f.vote === "UP").length;
  const downs = items.filter((f) => f.vote === "DOWN").length;
  return (
    <div className="space-y-1 text-sm">
      {(ups > 0 || downs > 0) && (
        <p className="font-medium text-slate-700">
          {ups > 0 && <span className="mr-3">👍 {ups}</span>}
          {downs > 0 && <span>👎 {downs}</span>}
        </p>
      )}
      <ul className="space-y-1">
        {items.map((f) => (
          <li key={f.id} className="text-slate-700">
            <span className="font-medium">
              {f.vote === "UP" ? "👍 " : f.vote === "DOWN" ? "👎 " : ""}
              {f.name}
              {f.mine && <span className="font-normal text-slate-500"> (you)</span>}
            </span>
            {f.note && <span>: {f.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function randomId() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function FeedbackForm({ token, propertyId, name, visitorId, mine }: { token: string; propertyId: string; name: string; visitorId: string; mine?: PublicFeedback }) {
  const router = useRouter();
  const [vote, setVote] = useState<string | null>(mine?.vote ?? null);
  const [state, onSubmit, pending] = useFormSubmit(sendFamilyFeedback);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  const voteButton = (v: "UP" | "DOWN", label: string) => (
    <button
      type="button"
      aria-pressed={vote === v}
      onClick={() => setVote(vote === v ? null : v)}
      className={`rounded-lg border px-3 py-1.5 text-sm ${vote === v ? "border-brand-600 bg-brand-50 font-semibold" : "border-slate-300 bg-white"}`}
    >
      {label}
    </button>
  );
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="visitorId" value={visitorId} />
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="vote" value={vote ?? ""} />
      <div className="flex gap-2">
        {voteButton("UP", "👍 Like it")}
        {voteButton("DOWN", "👎 Not for us")}
      </div>
      <div className="flex gap-2">
        <input name="note" maxLength={280} defaultValue={mine?.note ?? ""} placeholder="Add a note (optional)" aria-label="Your note" className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
        <button disabled={pending || !name} className="shrink-0 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "…" : mine ? "Update" : "Send"}
        </button>
      </div>
      {state && <p role={state.ok ? "status" : "alert"} className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.message}</p>}
    </form>
  );
}

/** The shared shortlist as family see it: their name once at the top, then a vote and note on each home. */
export function SharedShortlist({ token, properties, feedback }: { token: string; properties: Property[]; feedback: Record<string, PublicFeedback[]> }) {
  const [name, setName] = useState("");
  const [visitorId, setVisitorId] = useState("");

  useEffect(() => {
    try {
      setName(localStorage.getItem(NAME_KEY) ?? "");
    } catch {}
    const existing = document.cookie.match(new RegExp(`(?:^|; )${FAMILY_COOKIE}=([^;]+)`))?.[1];
    const id = existing ?? randomId();
    // A cookie (not just local storage) so the page can show which notes are yours.
    if (!existing) document.cookie = `${FAMILY_COOKIE}=${id}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setVisitorId(id);
  }, []);
  const saveName = (v: string) => {
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v);
    } catch {}
  };

  return (
    <div className="space-y-6">
      <label className="block max-w-sm rounded-xl border border-slate-200 bg-white p-4">
        <span className="text-sm font-medium text-slate-700">Your name</span>
        <input value={name} onChange={(e) => saveName(e.target.value.slice(0, 40))} placeholder="e.g. Mum, Lamin, Aunty Fatou" autoComplete="name" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <span className="mt-1 block text-xs text-slate-500">Shown next to your votes and notes.</span>
      </label>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {properties.map((p) => {
          const items = feedback[p.id] ?? [];
          return (
            <div key={p.id} className="flex flex-col gap-3">
              <PropertyCard p={p} />
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
                <FeedbackList items={items} />
                {visitorId && <FeedbackForm key={items.find((f) => f.mine)?.id ?? "new"} token={token} propertyId={p.id} name={name.trim()} visitorId={visitorId} mine={items.find((f) => f.mine)} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
