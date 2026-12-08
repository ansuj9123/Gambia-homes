"use client";

import { useEffect, useState } from "react";
import { createShareLink, stopSharing } from "@/app/shortlist-actions";
import { ShareMenu } from "./ShareMenu";

/** Saved page panel: turn on a private link for family, copy it or send it on WhatsApp, or stop sharing. */
export function ShortlistShare({ token, count }: { token: string | null; count: number }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = token && origin ? `${origin}/shortlist/${token}` : "";

  if (!token) {
    return (
      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-700">
          <strong>Deciding with family?</strong> Share this list with a private link. They can vote 👍 or 👎 and leave notes, without an account.
        </p>
        <form action={createShareLink}>
          <button disabled={!count} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">Share with family</button>
        </form>
      </section>
    );
  }
  return (
    <section className="mb-6 space-y-3 rounded-xl border border-brand-200 bg-brand-50 p-4">
      <p className="text-sm text-slate-800">
        <strong>Shared with family.</strong> Anyone with this link can see the homes below and leave votes and notes. Only share it with people you trust.
      </p>
      <input readOnly value={url} aria-label="Share link" onFocus={(e) => e.target.select()} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
      <ShareMenu url={url} subject="Help me choose a home in The Gambia" message="Can you help me choose? These are the homes I've saved on Gambia Homes. Tap 👍 or 👎 and leave a note:" />
      <div className="flex flex-wrap gap-4 text-sm">
        <form action={createShareLink}>
          <input type="hidden" name="renew" value="1" />
          <button className="text-slate-700 underline">Make a new link (the old one stops working)</button>
        </form>
        <form action={stopSharing}>
          <button className="text-red-700 underline">Stop sharing</button>
        </form>
      </div>
    </section>
  );
}
