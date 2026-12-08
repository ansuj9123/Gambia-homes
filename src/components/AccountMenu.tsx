"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/account-actions";
import type { AccountUser } from "./AccountProvider";

/** Initials for the avatar: "Ansu Jallow" → "AJ", "Admin" → "A", phone-only accounts → "?". */
function initials(user: AccountUser) {
  const source = user.name?.trim() || user.email?.split("@")[0] || "";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Signed-in avatar with a dropdown menu, in the style of big property portals. */
export function AccountMenu({ user }: { user: AccountUser }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-brand-700";
  const roleLinks = [
    ...(user.role === "ADMIN" ? [{ href: "/admin", label: "Admin" }] : []),
    ...(user.role === "AGENT" || user.role === "ADMIN" ? [{ href: "/agent", label: "Agent portal" }] : []),
    ...(["FIELD_AGENT", "LAWYER", "SURVEYOR"].includes(user.role) ? [{ href: "/work", label: "Work" }] : []),
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Your account menu"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-ocean-900 text-sm font-bold text-white ring-offset-2 hover:ring-2 hover:ring-ocean-900/30 focus-visible:ring-2 focus-visible:ring-brand-600"
      >
        {initials(user)}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="truncate font-semibold text-slate-900">{user.name || "Your account"}</p>
            <p className="truncate text-xs text-slate-500">{user.email ?? user.phone ?? ""}</p>
          </div>
          <Link role="menuitem" href="/saved" className={item}>Saved homes</Link>
          <Link role="menuitem" href="/account#searches" className={item}>Saved searches</Link>
          <Link role="menuitem" href="/account#viewings" className={item}>Viewings and messages</Link>
          <Link role="menuitem" href="/account" className={item}>Account settings</Link>
          {roleLinks.length > 0 && (
            <div className="border-t border-slate-100 py-1">
              {roleLinks.map((l) => (
                <Link key={l.href} role="menuitem" href={l.href} className={`${item} font-medium`}>{l.label}</Link>
              ))}
            </div>
          )}
          <form action={signOutAction} className="border-t border-slate-100">
            <button role="menuitem" className={`${item} w-full text-left`}>Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}
