// Rental yield and return maths for the investment calculator. Pure functions, all money in dalasi.
// These are estimates from the user's own assumptions, not financial advice.

export type InvestmentInputs = {
  price: number;
  buyCostsPct: number; // lawyer, survey, registration, verification
  setupCosts: number; // furnishing, repairs, or building on a plot
  setupAddsValue: boolean; // true for building or extending (it raises the value), false for furnishing
  mode: "MONTHLY" | "NIGHTLY";
  monthlyRent: number;
  vacancyMonths: number; // months a year with no tenant (monthly lets)
  nightlyRate: number;
  occupancyPct: number; // short lets
  managementPct: number; // % of rent collected
  maintenancePct: number; // % of the property's value per year
  otherAnnual: number; // insurance, rates, utilities, cleaning…
  taxPct: number; // tax on rental profit
  loanPct: number; // % of the price borrowed (0 = cash purchase)
  interestPct: number;
  loanYears: number;
  growthPct: number; // property value growth per year
  rentGrowthPct: number;
  years: number; // how long you hold it
  sellCostsPct: number;
};

export const DEFAULTS: Omit<InvestmentInputs, "price" | "monthlyRent" | "nightlyRate"> = {
  buyCostsPct: 6,
  setupCosts: 0,
  setupAddsValue: false,
  mode: "MONTHLY",
  vacancyMonths: 1,
  occupancyPct: 45,
  managementPct: 10,
  maintenancePct: 1,
  otherAnnual: 0,
  taxPct: 0,
  loanPct: 0,
  interestPct: 10,
  loanYears: 15,
  growthPct: 3,
  rentGrowthPct: 3,
  years: 10,
  sellCostsPct: 3,
};

/** Fixed yearly repayment on a repayment loan. */
export function annualLoanPayment(principal: number, ratePct: number, years: number) {
  if (principal <= 0 || years <= 0) return 0;
  const r = ratePct / 100;
  if (r === 0) return principal / years;
  return (principal * r) / (1 - (1 + r) ** -years);
}

function loanBalance(principal: number, ratePct: number, years: number, paidYears: number) {
  if (principal <= 0) return 0;
  if (paidYears >= years) return 0;
  const r = ratePct / 100;
  const pay = annualLoanPayment(principal, ratePct, years);
  if (r === 0) return principal - pay * paidYears;
  return principal * (1 + r) ** paidYears - (pay * ((1 + r) ** paidYears - 1)) / r;
}

/** Internal rate of return of yearly cash flows (first is the money put in, negative). Null if it can't be found. */
export function irr(flows: number[]) {
  const npv = (rate: number) => flows.reduce((s, f, t) => s + f / (1 + rate) ** t, 0);
  let lo = -0.99;
  let hi = 1;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export type YearRow = { year: number; rent: number; costs: number; cashFlow: number; value: number };

export function calculate(i: InvestmentInputs) {
  const baseValue = i.price + (i.setupAddsValue ? i.setupCosts : 0);
  const buyCosts = (i.price * i.buyCostsPct) / 100;
  const allIn = i.price + buyCosts + i.setupCosts; // total cost of the investment
  const loan = (i.price * i.loanPct) / 100;
  const cashIn = allIn - loan; // your own money
  const debtService = annualLoanPayment(loan, i.interestPct, i.loanYears);

  const yearFigures = (y: number) => {
    const g = (1 + i.rentGrowthPct / 100) ** (y - 1);
    const grossRent = (i.mode === "MONTHLY" ? i.monthlyRent * 12 : i.nightlyRate * 365 * (i.occupancyPct / 100)) * g;
    const collected = i.mode === "MONTHLY" ? (grossRent * Math.max(0, 12 - i.vacancyMonths)) / 12 : grossRent;
    const value = baseValue * (1 + i.growthPct / 100) ** (y - 1);
    const costs = (collected * i.managementPct) / 100 + (value * i.maintenancePct) / 100 + i.otherAnnual * g;
    const profit = collected - costs;
    const tax = Math.max(0, profit - (y <= i.loanYears ? interestPart(y) : 0)) * (i.taxPct / 100);
    const cashFlow = profit - tax - (y <= i.loanYears ? debtService : 0);
    return { grossRent, collected, costs, profit, tax, cashFlow };
  };
  // Interest paid in year y (tax relief on loan interest is assumed; most tax systems allow it in some form).
  function interestPart(y: number) {
    if (!loan) return 0;
    return (loanBalance(loan, i.interestPct, i.loanYears, y - 1) * i.interestPct) / 100;
  }

  const y1 = yearFigures(1);
  const rows: YearRow[] = [];
  for (let y = 1; y <= i.years; y++) {
    const f = yearFigures(y);
    rows.push({ year: y, rent: f.collected, costs: f.costs + f.tax, cashFlow: f.cashFlow, value: baseValue * (1 + i.growthPct / 100) ** y });
  }
  const saleValue = baseValue * (1 + i.growthPct / 100) ** i.years;
  const saleProceeds = saleValue * (1 - i.sellCostsPct / 100) - loanBalance(loan, i.interestPct, i.loanYears, i.years);
  const totalCashFlow = rows.reduce((s, r) => s + r.cashFlow, 0);
  const totalProfit = totalCashFlow + saleProceeds - cashIn;
  const flows = [-cashIn, ...rows.map((r, k) => r.cashFlow + (k === rows.length - 1 ? saleProceeds : 0))];

  return {
    buyCosts,
    allIn,
    loan,
    cashIn,
    debtService,
    grossRent: y1.grossRent,
    collected: y1.collected,
    costs: y1.costs,
    tax: y1.tax,
    netIncome: y1.profit - y1.tax,
    cashFlow: y1.cashFlow,
    grossYield: i.price + i.setupCosts > 0 ? (y1.grossRent / (i.price + i.setupCosts)) * 100 : 0,
    netYield: allIn > 0 ? ((y1.profit - y1.tax) / allIn) * 100 : 0,
    cashOnCash: cashIn > 0 ? (y1.cashFlow / cashIn) * 100 : 0,
    paybackYears: y1.cashFlow > 0 ? cashIn / y1.cashFlow : null,
    rows,
    saleValue,
    saleProceeds,
    totalCashFlow,
    totalProfit,
    annualReturn: cashIn > 0 ? irr(flows) : null,
  };
}
