// Labels and formatting for property management, safe to use in client components.

export const RENT_PERIODS = [
  { value: "MONTH", label: "Monthly", every: "month", months: 1 },
  { value: "QUARTER", label: "Every 3 months", every: "3 months", months: 3 },
  { value: "HALF_YEAR", label: "Every 6 months", every: "6 months", months: 6 },
  { value: "YEAR", label: "Yearly", every: "year", months: 12 },
] as const;
export type RentPeriod = (typeof RENT_PERIODS)[number]["value"];
export const periodOf = (v: string) => RENT_PERIODS.find((p) => p.value === v) ?? RENT_PERIODS[0];

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "WAVE", label: "Wave" },
  { value: "AFRIMONEY", label: "Afrimoney" },
  { value: "QMONEY", label: "QMoney" },
  { value: "BANK", label: "Bank transfer" },
  { value: "OTHER", label: "Other" },
  { value: "OPENING", label: "Paid before this record" },
] as const;
export const methodLabel = (v: string) => PAYMENT_METHODS.find((m) => m.value === v)?.label ?? v;

export const REPAIR_STATUS: Record<string, { label: string; badge: string }> = {
  REPORTED: { label: "Reported", badge: "bg-red-100 text-red-800" },
  IN_PROGRESS: { label: "Being fixed", badge: "bg-amber-100 text-amber-800" },
  DONE: { label: "Fixed", badge: "bg-emerald-100 text-emerald-800" },
  CANCELLED: { label: "Cancelled", badge: "bg-slate-100 text-slate-600" },
};
export const REPAIR_PRIORITY: Record<string, string> = { LOW: "Low", NORMAL: "Normal", URGENT: "Urgent" };
export const DEPOSIT_STATUS: Record<string, string> = { HELD: "Held", RETURNED: "Returned in full", PART_RETURNED: "Part returned", KEPT: "Kept" };

export const D = (gmd: number) => `${gmd < 0 ? "-" : ""}D${Math.abs(gmd).toLocaleString("en-GB")}`;
export const fmtDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
