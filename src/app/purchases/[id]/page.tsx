import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { Price } from "@/components/CurrencyProvider";
import { DocumentUpload, MoneyField, StepForm, field, fieldLabel } from "@/components/PurchaseForms";
import { DOCUMENT_KINDS, EVENT_TEXT, PURCHASE_STAGES, caseRef, purchaseAccess } from "@/lib/purchases";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Assisted purchase — Gambia Homes", robots: { index: false } };

const when = (d: Date | null) => (d ? d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const section = "rounded-xl border border-slate-200 bg-white p-5";

export default async function PurchaseCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await auth())?.user) redirect(`/signin?callbackUrl=/purchases/${id}`);
  const access = await purchaseAccess(id);
  if (!access) notFound();
  const { role } = access;
  const staff = role !== "BUYER";

  const c = await db.purchaseCase.findUniqueOrThrow({
    where: { id },
    include: {
      property: { include: { agent: true } },
      lawyer: { select: { name: true, email: true, phone: true } },
      documents: { orderBy: { createdAt: "asc" } },
      events: { orderBy: { createdAt: "desc" } },
    },
  });
  const people = await db.user.findMany({
    where: { id: { in: [...new Set([...c.events.map((e) => e.byId), ...c.documents.map((d) => d.uploadedById)].filter((x): x is string => !!x))] } },
    select: { id: true, name: true, email: true, role: true },
  });
  const nameOf = (uid: string | null) => {
    const p = people.find((x) => x.id === uid);
    if (!p) return "";
    if (p.id === c.userId) return role === "BUYER" ? "You" : c.name;
    return p.role === "LAWYER" ? `${p.name ?? "Lawyer"} (lawyer)` : p.role === "ADMIN" ? "Gambia Homes team" : p.name ?? "";
  };
  const lawyers = role === "ADMIN" ? await db.user.findMany({ where: { role: "LAWYER" }, select: { id: true, name: true, email: true } }) : [];
  const closed = c.status === "COMPLETED" || c.status === "CANCELLED";
  const stageIndex = c.stage === "DONE" ? PURCHASE_STAGES.length : PURCHASE_STAGES.findIndex((s) => s.key === c.stage);
  const detailsOk = !!c.paymentDetailsConfirmedAt;
  const verified = await db.verificationOrder.findFirst({ where: { propertyId: c.propertyId, userId: c.userId, level: "FULL", status: "COMPLETE" }, select: { outcome: true } });

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div>
        <Link href={staff ? (role === "ADMIN" ? "/admin?tab=purchases" : "/work") : "/account#purchases"} className="text-sm text-slate-500 hover:underline">← Back</Link>
        <h1 className="mt-1 text-2xl font-bold">Assisted purchase {caseRef(c.id)}</h1>
        <p className="text-slate-600">
          <Link href={`/property/${c.property.slug}`} className="font-medium text-brand-700 hover:underline">{c.property.title}</Link> · {c.property.area} · asking <Price gmd={c.property.priceGmd} />
        </p>
      </div>

      {c.status === "CANCELLED" && <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-800"><strong>Cancelled.</strong> {c.cancelledReason}</p>}
      {c.status === "COMPLETED" && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><strong>Purchase complete.</strong> The transfer is registered and the money was released to the seller {when(c.releasedAt)}.</p>}
      {c.status === "REQUESTED" && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {staff ? "Waiting for a partner lawyer to be assigned." : "Thanks. We're assigning a partner lawyer, who will contact you within 2 working days. Don't pay anyone yet."}
        </p>
      )}

      {/* Stage tracker */}
      <ol className="grid gap-2 sm:grid-cols-5">
        {PURCHASE_STAGES.map((s, i) => {
          const done = i < stageIndex;
          const current = i === stageIndex && !closed && c.status === "ACTIVE";
          return (
            <li key={s.key} className={`rounded-lg border p-3 text-sm ${done ? "border-emerald-200 bg-emerald-50" : current ? "border-brand-600 bg-brand-50" : "border-slate-200 bg-white"}`}>
              <p className="font-semibold">{done ? "✓ " : `${i + 1}. `}{s.label}</p>
              <p className="mt-0.5 text-xs text-slate-600">{s.who}</p>
            </li>
          );
        })}
      </ol>

      {!verified && !closed && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {staff
            ? "The buyer has no completed full verification report for this property. Confirm the registry search and boundaries before the contract."
            : <>We strongly recommend a <Link href={`/property/${c.property.slug}?tab=verify`} className="font-semibold underline">full verification report</Link> before you sign or pay anything.</>}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {/* Money */}
          <section className={section}>
            <h2 className="mb-3 text-lg font-semibold">Money</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-slate-500">Agreed price</dt><dd className="font-semibold">{c.agreedPriceGmd ? <Price gmd={c.agreedPriceGmd} showDalasi /> : "Not agreed yet"}</dd></div>
              <div><dt className="text-slate-500">Held by lawyer</dt><dd className="font-semibold">{c.fundsReceivedGmd ? <><Price gmd={c.fundsReceivedGmd} /> since {when(c.fundsReceivedAt).split(",")[0]}</> : "Nothing yet"}</dd></div>
              <div><dt className="text-slate-500">Released to seller</dt><dd className="font-semibold">{c.releasedAt ? when(c.releasedAt) : "No"}</dd></div>
            </dl>

            {(c.stage === "FUNDS" || c.accountNumber) && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <h3 className="font-semibold">Where to pay</h3>
                {role === "BUYER" && !detailsOk && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
                    <strong>Don&apos;t pay yet.</strong> The lawyer&apos;s client account details will appear here once our team has checked them. We will never ask you to pay by email or WhatsApp.
                  </p>
                )}
                {(staff || detailsOk) && c.accountNumber && (
                  <div className={`rounded-lg border p-3 text-sm ${detailsOk ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
                    <p className="mb-2 font-semibold">{detailsOk ? `✓ Checked by Gambia Homes ${when(c.paymentDetailsConfirmedAt).split(",")[0]}` : "Waiting for a second check. Hidden from the buyer."}</p>
                    <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                      <dt className="text-slate-600">Account name</dt><dd className="font-medium">{c.payeeName}</dd>
                      <dt className="text-slate-600">Bank</dt><dd className="font-medium">{c.bankName}</dd>
                      <dt className="text-slate-600">Account number</dt><dd className="font-mono font-medium">{c.accountNumber}</dd>
                      {c.swiftIban && <><dt className="text-slate-600">SWIFT / IBAN</dt><dd className="font-mono font-medium">{c.swiftIban}</dd></>}
                      <dt className="text-slate-600">Reference</dt><dd className="font-mono font-medium">{c.paymentReference || caseRef(c.id)}</dd>
                    </dl>
                    {role === "BUYER" && (
                      <p className="mt-2 text-xs text-slate-700">
                        This is your lawyer&apos;s client account{c.lawyer?.name ? ` (${c.lawyer.name})` : ""}, not the seller&apos;s. Before a large transfer, phone your lawyer on the number you already have to confirm these details. If they ever change, we&apos;ll hide them and warn you.
                      </p>
                    )}
                  </div>
                )}
                {role === "BUYER" && c.stage === "FUNDS" && detailsOk && !c.buyerPaidAt && (
                  <StepForm id={c.id} step="paid" label="I've sent the money" tone="brand">
                    <MoneyField name="amount" label="How much you sent" />
                    <p className="text-xs text-slate-500">Then upload your bank&apos;s confirmation below as proof of payment.</p>
                  </StepForm>
                )}
                {c.buyerPaidAt && !c.fundsReceivedAt && <p className="text-sm text-slate-700">Buyer reported sending about <Price gmd={c.buyerPaidGmd ?? 0} /> on {when(c.buyerPaidAt).split(",")[0]}. Waiting for the lawyer to confirm it arrived.</p>}
              </div>
            )}
          </section>

          {/* Lawyer / admin actions for the current stage */}
          {staff && c.status === "ACTIVE" && (
            <section className={section}>
              <h2 className="mb-3 text-lg font-semibold">Next step</h2>
              {c.stage === "OFFER" && (
                <StepForm id={c.id} step="offer" label="Record agreed price">
                  <p className="text-sm text-slate-600">Buyer&apos;s offer: {c.offerGmd ? <Price gmd={c.offerGmd} showDalasi /> : "none given"}. Asking: <Price gmd={c.property.priceGmd} showDalasi />.</p>
                  <MoneyField name="price" label="Price agreed with the seller" defaultCurrency="GMD" />
                </StepForm>
              )}
              {c.stage === "CONTRACT" && (
                <StepForm id={c.id} step="contract" label="Mark contract signed">
                  <p className="text-sm text-slate-600">Upload the signed sale agreement below first.</p>
                  <input name="note" placeholder="Note for the timeline (optional)" className={field} />
                </StepForm>
              )}
              {c.stage === "FUNDS" && (
                <div className="space-y-6">
                  {!c.fundsReceivedAt && (
                    <StepForm id={c.id} step="details" label={c.accountNumber ? "Update payment details" : "Save payment details"} confirm={c.paymentDetailsConfirmedAt ? "Changing the details hides them from the buyer and warns them not to pay until they're re-checked. Continue?" : undefined}>
                      <p className="text-sm text-slate-600">Your client account or the escrow account. Never the seller&apos;s or an agent&apos;s account.</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label><span className={fieldLabel}>Account name</span><input name="payeeName" defaultValue={c.payeeName ?? ""} className={field} /></label>
                        <label><span className={fieldLabel}>Bank</span><input name="bankName" defaultValue={c.bankName ?? ""} className={field} /></label>
                        <label><span className={fieldLabel}>Account number</span><input name="accountNumber" defaultValue={c.accountNumber ?? ""} className={field} /></label>
                        <label><span className={fieldLabel}>SWIFT / IBAN (for transfers from abroad)</span><input name="swiftIban" defaultValue={c.swiftIban ?? ""} className={field} /></label>
                        <label><span className={fieldLabel}>Payment reference</span><input name="paymentReference" defaultValue={c.paymentReference ?? caseRef(c.id)} className={field} /></label>
                      </div>
                    </StepForm>
                  )}
                  {role === "ADMIN" && c.accountNumber && !detailsOk && (
                    <StepForm id={c.id} step="confirmDetails" label="Confirm details are correct" tone="brand">
                      <label className="flex items-start gap-2 text-sm">
                        <input type="checkbox" name="checkedByPhone" className="mt-1" />
                        <span>I phoned the lawyer on their known number and they confirmed this account is their client account (or the escrow account).</span>
                      </label>
                    </StepForm>
                  )}
                  {detailsOk && (
                    <StepForm id={c.id} step="funds" label="Confirm money received">
                      <MoneyField name="amount" label="Amount that arrived in the client account" defaultCurrency="GMD" />
                    </StepForm>
                  )}
                </div>
              )}
              {c.stage === "TRANSFER" && (
                <StepForm id={c.id} step="transfer" label="Mark transfer registered">
                  <p className="text-sm text-slate-600">Upload the registered transfer deed or lease below first. The buyer is then asked to approve the release.</p>
                  <input name="note" placeholder="e.g. Registered at the Ministry of Lands on…" className={field} />
                </StepForm>
              )}
              {c.stage === "RELEASE" && (
                c.releaseApprovedAt ? (
                  <StepForm id={c.id} step="release" label="Record money released to seller" tone="brand">
                    <p className="text-sm text-emerald-800">The buyer approved the release on {when(c.releaseApprovedAt)}.</p>
                    <input name="note" placeholder="e.g. Paid to seller's account, bank reference…" className={field} />
                  </StepForm>
                ) : (
                  <p className="text-sm text-slate-600">Waiting for the buyer to check the documents and approve releasing the money.</p>
                )
              )}
            </section>
          )}

          {role === "BUYER" && c.stage === "RELEASE" && !c.releaseApprovedAt && !closed && (
            <section className={`${section} border-brand-300`}>
              <h2 className="mb-2 text-lg font-semibold">Approve releasing the money</h2>
              <p className="mb-3 text-sm text-slate-700">Your lawyer has registered the transfer. Check the transfer deed below. When you&apos;re happy, approve, and your lawyer will pay the seller.</p>
              <StepForm id={c.id} step="approveRelease" label="Approve release to the seller" tone="brand" confirm="Once released, the money goes to the seller. Approve?">
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" className="mt-1" /><span>I&apos;ve checked the transfer documents and I&apos;m happy for my lawyer to pay the seller.</span></label>
              </StepForm>
            </section>
          )}

          {/* Documents */}
          <section className={section}>
            <h2 className="mb-3 text-lg font-semibold">Documents</h2>
            {c.documents.length ? (
              <ul className="mb-4 divide-y divide-slate-100 text-sm">
                {c.documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium">{DOCUMENT_KINDS.find((k) => k.value === d.kind)?.label}</span>: {d.fileName}
                      <span className="block text-xs text-slate-500">{nameOf(d.uploadedById)} · {when(d.createdAt)}</span>
                    </span>
                    <a href={`/api/purchases/${c.id}/documents/${d.id}`} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">Open</a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-sm text-slate-500">No documents yet.</p>
            )}
            {!closed && c.status === "ACTIVE" && <DocumentUpload caseId={c.id} kinds={staff ? DOCUMENT_KINDS : DOCUMENT_KINDS.filter((k) => k.value === "PROOF_OF_PAYMENT" || k.value === "OTHER")} />}
          </section>

          {/* Timeline */}
          <section className={section}>
            <h2 className="mb-3 text-lg font-semibold">Timeline</h2>
            <ol className="space-y-3 text-sm">
              {c.events.map((e) => (
                <li key={e.id} className="border-l-2 border-slate-200 pl-3">
                  <p className="font-medium">{EVENT_TEXT[e.kind] ?? e.kind}</p>
                  {e.note && <p className="whitespace-pre-line text-slate-700">{e.note}</p>}
                  <p className="text-xs text-slate-500">{[nameOf(e.byId), when(e.createdAt)].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ol>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <StepForm id={c.id} step="note" label="Add note">
                <textarea name="note" rows={2} placeholder={staff ? "Note for the buyer and team" : "Question or note for your lawyer"} className={field} />
              </StepForm>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className={section}>
            <h2 className="mb-2 font-semibold">People</h2>
            <dl className="space-y-2 text-sm">
              <div><dt className="text-slate-500">Buyer</dt><dd>{c.name}{staff && <span className="block text-slate-600">{c.email} · {c.phone}{c.country ? ` · ${c.country}` : ""}</span>}</dd></div>
              <div><dt className="text-slate-500">Partner lawyer</dt><dd>{c.lawyer ? <>{c.lawyer.name ?? c.lawyer.email}<span className="block text-slate-600">{[c.lawyer.phone, c.lawyer.email].filter(Boolean).join(" · ")}</span></> : "Not assigned yet"}</dd></div>
              <div><dt className="text-slate-500">Seller&apos;s agent</dt><dd>{c.property.agent.agency ?? c.property.agent.name}</dd></div>
            </dl>
          </section>

          {role === "ADMIN" && !closed && (
            <section className={section}>
              <h2 className="mb-2 font-semibold">Admin</h2>
              <StepForm id={c.id} step="assign" label={c.lawyerId ? "Change lawyer" : "Assign lawyer"}>
                <select name="lawyerId" defaultValue={c.lawyerId ?? ""} aria-label="Partner lawyer" className={field}>
                  <option value="">Choose a partner lawyer…</option>
                  {lawyers.map((l) => <option key={l.id} value={l.id}>{l.name ?? l.email}</option>)}
                </select>
                {!lawyers.length && <p className="text-xs text-amber-800">No partner lawyers yet. Add one under Admin → Team.</p>}
              </StepForm>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <StepForm id={c.id} step="cancel" label="Cancel case" tone="danger" confirm="Cancel this purchase case? The buyer is told the reason.">
                  <input name="reason" placeholder="Reason (the buyer sees this)" className={field} />
                  {c.fundsReceivedAt && <p className="text-xs text-red-800">The lawyer holds the buyer&apos;s money: make sure its return is arranged.</p>}
                </StepForm>
              </div>
            </section>
          )}

          <section className="rounded-xl bg-red-50 p-4 text-sm text-red-900">
            <p className="font-semibold">How your money is protected</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>You pay your lawyer&apos;s client account or escrow, never the seller, an agent or Gambia Homes.</li>
              <li>Payment details only appear after a second person checks them, and are never sent by email.</li>
              <li>The money is released only after the transfer is registered and you approve.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
