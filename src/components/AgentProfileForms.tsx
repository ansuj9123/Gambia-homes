"use client";

import { useState } from "react";
import { replyToReview, saveAgentProfile, saveReview } from "@/app/agent-profile-actions";
import type { FormState } from "@/app/actions";
import { useFormSubmit } from "./useFormSubmit";

const field = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
const label = "mb-1 block text-sm font-medium text-slate-700";

function Status({ state }: { state: FormState }) {
  if (!state) return null;
  return <p role={state.ok ? "status" : "alert"} className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{state.message}</p>;
}

/** Five stars, read-only. */
export function Stars({ value, size = "text-base" }: { value: number; size?: string }) {
  const full = Math.round(value);
  return (
    <span className={`${size} tracking-tight text-amber-500`} aria-label={`${value} out of 5 stars`} title={`${value} out of 5`}>
      {"★".repeat(full)}
      <span className="text-slate-300">{"★".repeat(5 - full)}</span>
    </span>
  );
}

export function ReviewForm({ agentId, basisLabel, existing }: { agentId: string; basisLabel: string; existing?: { rating: number; body: string } }) {
  const [state, onSubmit, pending] = useFormSubmit(saveReview);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [hover, setHover] = useState(0);
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="agentId" value={agentId} />
      <input type="hidden" name="rating" value={rating || ""} />
      <div>
        <span className={label}>Your rating</span>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className={`text-3xl leading-none ${(hover || rating) >= n ? "text-amber-500" : "text-slate-300"}`}
            >
              ★
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className={label}>Your experience</span>
        <textarea name="body" rows={4} defaultValue={existing?.body} maxLength={2000} placeholder="How quickly did they reply? Were the details accurate? Would you deal with them again?" className={field} />
      </label>
      <p className="text-xs text-slate-500">Shown with your first name and &ldquo;{basisLabel}&rdquo;. Be fair and factual; reviews with abuse or personal details are removed.</p>
      <Status state={state} />
      <button disabled={pending} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{pending ? "Saving…" : existing ? "Update review" : "Post review"}</button>
    </form>
  );
}

export function AgentProfileForm({ bio, areasServed, languages }: { bio: string; areasServed: string; languages: string }) {
  const [state, onSubmit, pending] = useFormSubmit(saveAgentProfile);
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className={label}>About you</span>
        <textarea name="bio" rows={4} maxLength={1500} defaultValue={bio} placeholder="Who you are, how long you've worked in property, what you specialise in" className={field} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className={label}>Areas you cover (comma-separated)</span><input name="areasServed" defaultValue={areasServed} placeholder="Brusubi, Bijilo, Kololi" className={field} /></label>
        <label className="block"><span className={label}>Languages (comma-separated)</span><input name="languages" defaultValue={languages} placeholder="English, Wolof, Mandinka" className={field} /></label>
      </div>
      <Status state={state} />
      <button disabled={pending} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{pending ? "Saving…" : "Save profile"}</button>
    </form>
  );
}

export function ReplyForm({ reviewId }: { reviewId: string }) {
  const [state, onSubmit, pending] = useFormSubmit(replyToReview);
  if (state?.ok) return <Status state={state} />;
  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-2">
      <input type="hidden" name="id" value={reviewId} />
      <textarea name="reply" rows={2} maxLength={1000} placeholder="Reply publicly (once). Thank them, or explain politely." className={field} />
      <Status state={state} />
      <button disabled={pending} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{pending ? "Posting…" : "Post reply"}</button>
    </form>
  );
}
