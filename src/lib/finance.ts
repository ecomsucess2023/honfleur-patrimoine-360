import { rules } from "./rules";

export type Amount = number | null;
export const sumKnown = (values: Amount[]): Amount =>
  values.some(value => value === null) ? null : values.reduce<number>((sum, value) => sum + (value ?? 0), 0);

export function fullYears(from: string, to: string) {
  const yearGap = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  return Math.max(0, yearGap - Number(to.slice(5) < from.slice(5)));
}

export function abatements(years: number) {
  return {
    ir: Math.min(1, Math.max(0, Math.min(years, 21) - 5) * .06 + (years >= 22 ? .04 : 0)),
    social: Math.min(1, Math.max(0, Math.min(years, 21) - 5) * .0165 +
      (years >= 22 ? .016 : 0) + Math.max(0, years - 22) * .09),
  };
}

export function surcharge(base: number) {
  if (base <= 50000) return 0;
  for (const [start, end, rate, smoothing] of [
    [50000, 100000, .02, .05],
    [100000, 150000, .03, .1],
    [150000, 200000, .04, .15],
    [200000, 250000, .05, .2],
    [250000, Infinity, .06, .25],
  ]) {
    if (base <= end) return base * rate - Math.max(0, start + 10000 - base) * smoothing;
  }
  return 0;
}

export function salePrices(price: number, format: "net" | "fai", rate: number, fixed: Amount, payer: "buyer" | "seller") {
  const fee = fixed ?? (format === "fai" && payer === "seller"
    ? price * rate : format === "fai" ? price * rate / (1 + rate)
    : payer === "seller" ? price * rate / (1 - rate) : price * rate);
  const net = format === "net" ? price : price - fee;
  return {fee, net, buyer: net + fee, fiscal: payer === "seller" ? net + fee : net,
    deductibleFee: payer === "seller" ? fee : 0};
}

export function privateTax(input: {
  netPrice: number; deductible: number; purchase: number; acquisition: number; works: number;
  amortisation: number; ownership: number; from: string; to: string; socialRate: number;
  exemption: "none" | "full" | "nonResident" | "reinvest"; reinvest?: number;
}) {
  const years = fullYears(input.from, input.to);
  const basis = input.purchase + input.acquisition + input.works -
    (input.to >= rules.lmnpSince ? input.amortisation : 0);
  const gross = (input.netPrice - input.deductible - basis) * input.ownership;
  const relief = abatements(years);
  const share = input.exemption === "full" ? 0 : input.exemption === "reinvest" ? 1 - (input.reinvest ?? 0) : 1;
  const cap = input.exemption === "nonResident" ? rules.nonResidentCap : 0;
  const irBase = Math.max(0, gross * (1 - relief.ir) * share - cap);
  const socialBase = Math.max(0, gross * (1 - relief.social) * share - cap);
  const ir = irBase * rules.income;
  const social = socialBase * input.socialRate;
  const extra = surcharge(irBase);
  return {years, basis, gross, relief, irBase, socialBase, ir, social, extra, total: ir + social + extra};
}

export function preliminaryProfessional(input: {
  price: number; professionalBasis: number; bookValue: number; completeYears: number;
  relief151: number; shortRate: number; longRate: number; shortSocial: number;
}) {
  const gain = input.price - input.bookValue;
  const short = input.completeYears < 2 || gain < 0 ? gain : Math.min(gain, Math.max(0, input.professionalBasis - input.bookValue));
  const long = Math.max(0, gain - short);
  const shortBase = Math.max(0, short) * (1 - input.relief151);
  const longBase = long * (1 - input.relief151) * (1 - Math.min(1, Math.max(0, input.completeYears - 5) * .1));
  const tax = shortBase * input.shortRate + longBase * input.longRate + Math.max(0, short) * input.shortSocial;
  return {gain, short, long, shortBase, longBase, tax};
}

export function loan(balance: number, annualRate: number, payment: number, months: number) {
  const monthlyRate = annualRate / 12;
  let remaining = balance;
  let interest = 0;
  let paid = 0;
  for (let i = 0; i < months && remaining > 0; i++) {
    const charge = remaining * monthlyRate;
    const instalment = Math.min(remaining + charge, payment);
    remaining += charge - instalment;
    interest += charge;
    paid += instalment;
  }
  return {balance: remaining, interest, paid, principal: balance - remaining};
}

export function iraCap(balance: number, annualRate: number) {
  return Math.min(balance * annualRate / 2, balance * .03);
}

export function rent(input: {
  gross: number; vacancy: number; defaultRate: number; management: number; fixed: number;
  debt: number; principal: number; tax: Amount; value: number; equity: Amount;
}) {
  const receipts = input.gross * (1 - input.vacancy) * (1 - input.defaultRate);
  const operating = receipts * (1 - input.management) - input.fixed;
  const beforeTax = operating - input.debt;
  const afterTax = input.tax === null ? null : beforeTax - input.tax;
  const denominator = (1 - input.vacancy) * (1 - input.defaultRate) * (1 - input.management);
  return {receipts, operating, beforeTax, afterTax, breakEven: denominator ? (input.fixed + input.debt) / denominator : null,
    grossYield: input.gross / input.value, netYield: operating / input.value,
    afterTaxYield: input.tax === null ? null : (operating - input.tax) / input.value,
    wealth: afterTax === null ? null : afterTax + input.principal,
    equityReturn: afterTax === null || input.equity === null || input.equity <= 0 ? null : (afterTax + input.principal) / input.equity};
}

export function xnpv(rate: number, flows: {date: string; amount: number}[]) {
  if (!flows.length || rate <= -1) return null;
  const start = Math.min(...flows.map(flow => Date.parse(flow.date)));
  return flows.reduce((acc, flow) => acc + flow.amount / (1 + rate) ** ((Date.parse(flow.date) - start) / 31557600000), 0);
}

export function xirr(flows: {date: string; amount: number}[]) {
  const ordered = [...flows].sort((a,b) => a.date.localeCompare(b.date)).filter(flow => flow.amount !== 0);
  if (new Set(ordered.map(flow => flow.date)).size < 2) return null;
  const changes = ordered.slice(1).filter((f, i) => Math.sign(f.amount) !== Math.sign(ordered[i].amount)).length;
  if (changes !== 1) return null;
  let low = -.999, high = 10;
  const lowValue = xnpv(low, ordered)!;
  if (Math.sign(lowValue) === Math.sign(xnpv(high, ordered)!)) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (Math.sign(xnpv(mid, ordered)!) === Math.sign(lowValue)) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}
