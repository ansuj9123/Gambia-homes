"use client";

import { useEffect, useState } from "react";
import { whatsappLink } from "@/lib/format";

/**
 * Share buttons for a link. On phones (and browsers that support it) "More apps" opens the
 * device's own share menu, which lists Instagram, TikTok, Facebook, Messenger, Telegram, SMS
 * and anything else installed. Instagram and TikTok offer no way for a website to share a link
 * directly, so on computers the hint says to copy the link and paste it into a message there.
 */
export function ShareMenu({ url, message, subject }: { url: string; message: string; subject: string }) {
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  const full = `${message} ${url}`;
  const btn = "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {canShare && (
          <button
            type="button"
            onClick={() => navigator.share({ title: subject, text: message, url }).catch(() => {})}
            className={`${btn} bg-slate-900 text-white`}
          >
            Share to Instagram, TikTok and more
          </button>
        )}
        <a href={whatsappLink("", full)} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#25d366] text-white`}>
          WhatsApp
        </a>
        <a
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn} bg-[#1877f2] text-white`}
        >
          Facebook
        </a>
        <a href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(full)}`} className={`${btn} border border-slate-300 bg-white text-slate-800`}>
          Email
        </a>
        <button type="button" onClick={copy} className={`${btn} border border-slate-300 bg-white text-slate-800`}>
          {copied ? "✓ Link copied" : "Copy link"}
        </button>
      </div>
      <p className="text-xs text-slate-500">
        {canShare
          ? "\"Share to Instagram, TikTok and more\" opens your phone's share menu with every app you have."
          : "For Instagram or TikTok: copy the link and paste it into a message there (on a phone you'll also see a share button for them)."}
      </p>
    </div>
  );
}
