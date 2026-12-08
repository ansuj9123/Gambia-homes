import Link from "next/link";
import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { validUnsubscribe } from "@/lib/alerts";

export const metadata: Metadata = { title: "Stop search alerts — Gambia Homes", robots: { index: false } };

type Props = { searchParams: Promise<{ s?: string; t?: string; done?: string }> };

async function stopAlerts(fd: FormData) {
  "use server";
  const id = String(fd.get("s") ?? "");
  const token = String(fd.get("t") ?? "");
  if (!validUnsubscribe(id, token)) return;
  await db.savedSearch.updateMany({ where: { id }, data: { alertEmail: false, alertWhatsApp: false } });
  revalidatePath("/account");
  redirect(`/alerts/unsubscribe?s=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}&done=1`);
}

// A button rather than an instant unsubscribe, so email link-scanners can't turn alerts off by visiting the link.
export default async function UnsubscribePage({ searchParams }: Props) {
  const { s = "", t = "", done } = await searchParams;
  const search = validUnsubscribe(s, t) ? await db.savedSearch.findUnique({ where: { id: s }, select: { name: true, alertEmail: true, alertWhatsApp: true } }) : null;

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      {!search ? (
        <>
          <h1 className="text-2xl font-bold">This link doesn&apos;t work</h1>
          <p className="mt-2 text-slate-600">The search may have been deleted. You can manage all your alerts in your account.</p>
        </>
      ) : done || (!search.alertEmail && !search.alertWhatsApp) ? (
        <>
          <h1 className="text-2xl font-bold">Alerts stopped</h1>
          <p className="mt-2 text-slate-600">You won&apos;t get any more alerts for &ldquo;{search.name}&rdquo;. The search is still saved, so you can turn alerts back on any time.</p>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">Stop alerts for this search?</h1>
          <p className="mt-2 text-slate-600">&ldquo;{search.name}&rdquo;</p>
          <form action={stopAlerts} className="mt-6">
            <input type="hidden" name="s" value={s} />
            <input type="hidden" name="t" value={t} />
            <button className="rounded-lg bg-brand-600 px-5 py-2.5 font-semibold text-white hover:bg-brand-700">Stop these alerts</button>
          </form>
        </>
      )}
      <p className="mt-6 text-sm">
        <Link href="/account#searches" className="text-brand-700 underline">Manage all your saved searches</Link>
      </p>
    </div>
  );
}
