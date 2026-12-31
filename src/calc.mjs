import {
  CHILD_INCREMENT, FIRST_BAND_CUT, TAX_BRACKETS, LITO, MEDICARE, HELP, SURCHARGE, CAR_LIMIT, LCT_FUEL_EFFICIENT, RESIDUAL,
  FBT, EV_BILL, SUPER_RATE, SUPER_BASE, CCS_STEP, GST, COMPANY_TAX, DEFERRED_MONTHS, MOST_DEFERRED, DEFAULTS, DIV293, LIKELY_RATES, LOW_RATE, TERM_QUOTES, RUNNING,
} from './rules.mjs';
import { RANGES } from './fields.mjs';

export function incomeTax(taxable, yearEnding = 2027) {
  const b = TAX_BRACKETS.find((x) => taxable > x.over);
  const gross = b ? b.base + (taxable - b.over) * b.rate : 0;
  // The first taxable band drops from 15% to 14% on 1 July 2027.
  const cut = yearEnding >= FIRST_BAND_CUT.from
    ? Math.max(0, Math.min(TAX_BRACKETS.at(-2).over, taxable) - TAX_BRACKETS.at(-1).over) * FIRST_BAND_CUT.rate : 0;
  return Math.max(0, gross - cut - lowIncomeOffset(taxable));
}

export function lowIncomeOffset(taxable) {
  if (taxable <= LITO.first) return LITO.full;
  if (taxable <= LITO.second) return LITO.full - (taxable - LITO.first) * LITO.firstTaper;
  return Math.max(0, LITO.secondBase - (taxable - LITO.second) * LITO.secondTaper);
}

export function medicareLevy(taxable) {
  const phased = Math.max(0, taxable - MEDICARE.lowIncome) * MEDICARE.phaseIn;
  return Math.min(taxable * MEDICARE.rate, phased);
}

const taxAndLevy = (taxable, year) => incomeTax(taxable, year) + medicareLevy(taxable);

// Division 293 tax: 15% of the before-tax super contributions that sit above the line once they
// are stacked on top of income.
export function division293(income, contributions) {
  return DIV293.rate * Math.max(0, Math.min(contributions, income + contributions - DIV293.over));
}

export function helpRepayment(repaymentIncome) {
  const b = HELP.find((x) => repaymentIncome > x.over);
  if (!b) return 0;
  return b.flat ? repaymentIncome * b.flat : b.base + (repaymentIncome - b.over) * b.rate;
}

// The household determines the tier. Charge only this employee's own income.
function tiers(i) {
  if (!i.family) return SURCHARGE;
  const extra = CHILD_INCREMENT * Math.max(0, i.children - 1);
  return SURCHARGE.map(({ over, rate }) => ({ over: 2 * over + extra, rate }));
}

export function surcharge(taxable, reportable, i = {}) {
  const income = taxable + reportable;
  if (i.family && income <= MEDICARE.lowIncome) return 0;
  const combined = income + (i.family ? i.partner : 0);
  const b = tiers(i).find((x) => combined > x.over);
  return b ? income * b.rate : 0;
}

// Payment in advance (lag 0) or arrears (lag 1), residual at the end.
export function leasePayment(financed, residual, months, yearlyRate, deferred = DEFERRED_MONTHS, lag = 0) {
  const r = yearlyRate / 100 / 12;
  let factor = 0;
  for (let k = deferred; k < months; k++) factor += (1 + r) ** -(k + lag);
  return (financed - residual * (1 + r) ** -months) / factor;
}

// The yearly rate that a quoted payment works out at, or NaN when none fits. The payment goes up
// with the rate, so halving the range closes in on it. An interest-free quote is 0%, and so is one
// that falls short of it by no more than `slack`, which is what rounding the quote can take off.
export function impliedRate(financed, residual, months, payment, slack = 0, deferred = DEFERRED_MONTHS, lag = 0) {
  let [low, high] = [0, RANGES.rate[1]];
  const tooLow = (rate) => leasePayment(financed, residual, months, rate, deferred, lag) < payment;
  if (leasePayment(financed, residual, months, low, deferred, lag) > payment + slack || tooLow(high)) return NaN;
  for (let k = 0; k < 40; k++) {
    const middle = (low + high) / 2;
    if (tooLow(middle)) low = middle; else high = middle;
  }
  return high;
}

// What is still owed on the lease after `elapsed` months if no interest is charged for the time
// after that, before GST and any fee.
export function leaseBalance(payment, residual, months, yearlyRate, elapsed, deferred = DEFERRED_MONTHS, lag = 0) {
  const r = yearlyRate / 100 / 12;
  let owed = residual * (1 + r) ** -(months - elapsed);
  for (let k = Math.max(elapsed, deferred); k < months; k++) owed += payment * (1 + r) ** -(k + lag - elapsed);
  return owed;
}

export function loanPayment(principal, months, yearlyRate) {
  const r = yearlyRate / 100 / 12;
  return principal / annuity(months, r);
}

// The share of the car's value that counts as a taxable benefit each year, and why.
export function statutoryRate(carType, baseValue, signing) {
  if (carType !== 'ev') return { rate: FBT.statutory, rule: 'not-ev' };
  if (baseValue > LCT_FUEL_EFFICIENT) return { rate: FBT.statutory, rule: 'ev-over-limit' };
  if (signing === 'now') return { rate: 0, rule: 'ev-exempt' };
  if (signing === '2027' && baseValue <= EV_BILL.priceCap) return { rate: 0, rule: 'ev-full-discount' };
  return { rate: EV_BILL.discounted, rule: 'ev-part-discount' };
}

// What an employer that pays company tax may add to the package, a month, for a car over the car
// limit. Its own deductions stop at the limit, so it passes on the extra tax. SG Fleet's formula,
// August 2025. Shown as a warning only: not every employer charges it.
export function luxuryAdjustment(financed, residual, months, carLimit = CAR_LIMIT) {
  const lostDeductions = (financed - residual) * (1 - carLimit / financed);
  return Math.max(0, (lostDeductions * COMPANY_TAX) / (1 - COMPANY_TAX) / months);
}

// On-road costs are a guess until the visitor types them, and the electric car exemption turns on
// the price without them. Within this much of the threshold, the guess could decide the answer.
export const NEAR_LIMIT = 3000;

// The GST in the price that the finance company claims back.
const gstOnCar = (i) => Math.min(i.price - i.onRoad, CAR_LIMIT) / 11;

// Fill in anything the visitor has not typed. A field given as undefined counts as not typed.
export function withDefaults(given) {
  const input = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined));
  const i = { ...DEFAULTS, ...RUNNING[input.carType ?? DEFAULTS.carType], ...input };
  // A rate from an older link or an explicit model input is a fixed rate.
  i.rateMode = input.rateMode ?? (input.rate === undefined ? 'auto' : 'manual');
  if (i.rateMode === 'auto' || input.rate === undefined) i.rate = TERM_QUOTES[i.years].middle;
  // Old shared links had no unit. Counted rentals were monthly, budgets followed pay.
  i.quoteUnit ??= input.quoteCount === undefined ? String(i.payPeriods) : 'rental';
  i.onRoadGuessed = input.onRoad === undefined;
  i.onRoad = input.onRoad ?? Math.round((i.price * i.onRoadShare) / 100) * 100;
  i.quoteResidual = input.quoteResidual ?? Math.round((i.price - gstOnCar(i)) * RESIDUAL[i.years] * (1 + GST));
  return i;
}

function packageSplit(cost, base, rate) {
  const taxableValue = base * rate;
  const postTax = Math.min(taxableValue, cost * (1 + GST));
  const fbt = (taxableValue - postTax) * FBT.grossUpType1 * FBT.rate;
  const preTax = cost - postTax / (1 + GST) + fbt;
  const benefit = Math.max(0, base * FBT.statutory - postTax);
  return { preTax, postTax, fbt, benefit };
}

// Scenario overrides preserve the principal, timing and residual of an actual quote.
export function compute(input, { scenarioRate } = {}) {
  const i = withDefaults(input);
  const months = i.years * 12;
  const exGst = (x) => x / (1 + GST);
  // What the package pays for a bill that has GST in it. Some employers keep the credit.
  const packaged = (x) => (i.gstPassedOn ? exGst(x) : x);

  // The car and the finance.
  if (i.onRoad >= i.price) throw new RangeError('onRoad');
  const baseValue = i.price - i.onRoad;
  const gstCredit = gstOnCar(i);
  const cost = i.price - gstCredit;
  const credit = i.gstPassedOn;
  const cover = i.insurance - (credit ? i.insuranceGST ?? i.insurance / 11 : 0);
  const upfrontInsurance = i.firstIns ? cover : 0;
  const estimated = cost + i.setupFee + i.extras + upfrontInsurance;
  // A quote's amount financed has the brokerage in it, and none of that goes on the car. It is taken
  // out here, so that the rate counts it as a cost, as the survey does. Without a quoted amount the
  // estimate never had it in.
  const brokerage = i.hasQuote ? i.brokerage ?? 0 : 0;
  const financed = i.hasQuote && i.quotePrincipal !== undefined ? i.quotePrincipal - brokerage : estimated;
  const adjustment = financed - estimated;
  const lag = Number(i.hasQuote && i.timing === 'arrears');
  // Count sets timing, independently of the amount unit.
  const counted = i.hasQuote && i.quoteCount !== undefined;
  const countOdd = counted && (i.quoteCount > months || months - i.quoteCount > MOST_DEFERRED);
  // The estimate follows the survey. A quote with no count is read as a payment in every month:
  // taking two off it would make a quote look cheaper than it is.
  const deferred = !i.hasQuote ? DEFERRED_MONTHS : counted && !countOdd ? months - i.quoteCount : 0;
  const payments = months - deferred;
  // A quote brings its own residual and payment, and the rate follows from them. The amount taken
  // from each pay runs over the whole lease, the payments behind it only start after the deferral.
  // Until there is a payment that makes sense, the assumed rate stands.
  const smallest = cost * RESIDUAL[i.years];
  // A residual as large as the finance leaves nothing to pay off, so it is a slip of the keyboard.
  const residualOdd = i.hasQuote && exGst(i.quoteResidual) >= financed;
  const residual = i.hasQuote && !residualOdd ? exGst(i.quoteResidual) : smallest;
  const typed = i.hasQuote && !residualOdd && !countOdd && i.quotePayment !== undefined;
  // A quote may be rounded to the dollar, which moves each pay by up to 50 cents.
  const perPayment = (n) => (i.quoteUnit === 'rental' ? 1 : (Number(i.quoteUnit) * i.years) / n);
  const perMonth = perPayment(payments);
  const quotedRate = typeof scenarioRate === 'number' ? scenarioRate : typed ? impliedRate(financed, residual, months, i.quotePayment * perMonth, 0.5 * perMonth, deferred, lag) : NaN;
  const quoted = typed && !Number.isNaN(quotedRate);
  if (quoted) i.rate = quotedRate;
  if (typeof scenarioRate === 'number') i.rate = scenarioRate;
  const payment = leasePayment(financed, residual, months, i.rate, deferred, lag);
  const rentals = payment * payments;
  // The same quote seen three more ways: on everything borrowed, which is the rate a provider names,
  // with the yearly fee counted as well, and as it would be with the survey's two months off.
  // Each is null when it is not known or when no rate fits.
  const rateOf = (principal, pay, off = deferred) => {
    const rate = impliedRate(principal, residual, months, pay, 0.5 * perPayment(months - off), off, lag);
    return Number.isNaN(rate) ? null : rate;
  };
  const others = quoted && scenarioRate === undefined ? {
    base: i.brokerage === undefined ? null : rateOf(financed + brokerage, payment),
    withFees: rateOf(financed, payment + (i.adminFee * i.years) / payments),
    deferred: counted ? null : rateOf(financed, i.quotePayment * perPayment(months - DEFERRED_MONTHS), DEFERRED_MONTHS),
  } : {};
  const gstKept = i.gstPassedOn ? 0 : rentals * GST;

  // Registration includes CTP. Both are paid for year one in the drive-away price.
  const energy = (i.km * i.energy) / 100;
  const unitCost = ((100 - i.publicShare - i.solarShare) * i.homePrice
    + i.publicShare * i.publicPrice + i.solarShare * i.solarPrice) / 10000;
  const actual = i.carType !== 'ev' || i.charging === 'budget' ? energy
    : i.charging === 'mix' ? i.km / 100 * i.power * unitCost : i.actualEnergy;
  const chargeGap = actual - energy;
  const renewals = (i.years - 1) / i.years;
  const runningRetail = actual + i.rego * renewals + i.insurance + i.service;
  const bills = {
    lease: (rentals + gstKept) / i.years,
    energy: i.carType === 'ev' ? energy : packaged(energy),
    rego: (i.rego - (credit ? i.regoGST + i.ctpGST : 0)) * renewals,
    insurance: cover - upfrontInsurance / i.years,
    service: packaged(i.service),
    admin: i.adminFee,
  };
  const runningPackaged = bills.energy + bills.rego + bills.insurance + bills.service;
  const packageCost = bills.lease + runningPackaged + bills.admin;

  // Fringe benefits tax. Paying the taxable value from after-tax pay brings it to nil; the
  // employer sends 1/11 of that payment on as GST and the rest pays for the car.
  // A car that costs less a year than its taxable value cannot pay it all off this way, and FBT is
  // left on the rest. The employer may elect the operating cost method for that car and year
  // (FBTAA s 10), where the taxable value is the cost itself and nothing is left. That is the
  // employer's choice to make, so the sum stays with the statutory formula and the page says so.
  const usedEV = i.carType === 'ev' && i.vehicle === 'used';
  const excluded = usedEV && (i.firstUse === 'before' || i.lctHistory === 'yes');
  const uncertain = usedEV && !excluded && (i.firstUse === 'unknown' || i.lctHistory === 'unknown');
  const normal = statutoryRate(i.carType, baseValue, i.signing);
  const fbtRule = (excluded || uncertain) && normal.rule !== 'ev-over-limit'
    ? { rate: FBT.statutory, rule: uncertain ? 'ev-unknown' : 'ev-ineligible' } : normal;
  const { preTax, postTax, fbt, benefit } = packageSplit(packageCost, baseValue, fbtRule.rate);
  bills.fbt = fbt;
  bills.gstPostTax = postTax - exGst(postTax);

  // Tax. The reportable amount always uses the full 20%, even when no FBT is payable.
  const taxable = Math.max(0, i.salary - preTax);
  const reportable = benefit > FBT.reportableOver ? benefit * FBT.grossUpType2 : 0;
  const taxBefore = taxAndLevy(i.salary);
  const taxAfter = taxAndLevy(taxable);
  const taxSaved = taxBefore - taxAfter;
  const superOn = (pay) => Math.min(pay, SUPER_BASE) * SUPER_RATE;
  const superLost = superOn(i.salary) - superOn(taxable);

  // Payroll works out HELP on taxable pay alone. The reportable amount is added at tax time,
  // and so is the Medicare levy surcharge.
  const debt = i.help ? i.helpBalance ?? Infinity : 0;
  const helpBefore = Math.min(debt, helpRepayment(i.salary));
  const helpWithheld = Math.min(debt, helpRepayment(taxable));
  const helpAfter = Math.min(debt, helpRepayment(taxable + reportable));
  const surchargeBefore = i.hospitalCover ? 0 : surcharge(i.salary, 0, i);
  const surchargeAfter = i.hospitalCover ? 0 : surcharge(taxable, reportable, i);
  const surchargeExtra = surchargeAfter - surchargeBefore;

  // Totals over the term, each ending with the car owned outright. A bigger HELP repayment
  // clears the visitor's own debt sooner, so it is cash out but not a cost.
  const residualWithGst = residual * (1 + GST);
  const novatedYearly = preTax - taxSaved + postTax + chargeGap + surchargeExtra + (i.superOnReduced ? superLost : 0);
  const loanInstalment = (i.price - i.deposit) / annuity(i.years * i.loanPeriods, i.loanRate / (100 * i.loanPeriods));
  const loanMonthly = loanInstalment * i.loanPeriods / 12 + i.loanFee;
  const plain = {
    novated: novatedYearly * i.years + residualWithGst,
    loan: i.deposit + loanMonthly * months + runningRetail * i.years,
  };
  // Money that is paid later can earn something in the meantime: in an offset account, the home
  // loan rate. So each total is what would have to be set aside today, earning that rate, to meet
  // its payments. Cash pays for the car on day one, the others month by month, and the residual
  // falls due on the last day. With no rate these are the plain sums.
  const { novated, loan, cash } = presentCosts(i, novatedYearly, residualWithGst, loanMonthly, runningRetail);

  // The same difference, item by item and per year. The items add up to (loan - novated) / years.
  const leaseInterest = rentals + residual - financed;
  // Same principal, residual and payment schedule, changing only the nominal rate.
  const rateDifference = rentals - leasePayment(financed, residual, months, TERM_QUOTES[i.years].middle, deferred, lag) * payments;
  // The instalments can add up to a hair less than the price on a loan with no interest. On a total
  // that ends in 50 cents that would show as a dollar.
  const tidy = (x) => Math.round(x * 1e6) / 1e6;
  const loanInterest = tidy(loanInstalment * i.loanPeriods * i.years - (i.price - i.deposit));
  const loanCharges = loanInterest + i.loanFee * months;
  const breakdown = {
    taxSaved,
    gstCar: gstCredit / i.years,
    gstRunning: runningRetail - runningPackaged - chargeGap - upfrontInsurance / i.years,
    gstKept: -gstKept / i.years,
    gstResidual: (-residual * GST) / i.years,
    gstPostTax: -bills.gstPostTax,
    adjustment: -(adjustment + i.extras) / i.years,
    loanFees: i.loanFee * 12,
    fees: -(i.setupFee / i.years + i.adminFee),
    interest: (loanInterest - leaseInterest) / i.years,
    earned: (loan - plain.loan - (novated - plain.novated)) / i.years,
    surcharge: -surchargeExtra,
    fbt: -fbt,
    super: i.superOnReduced ? -superLost : 0,
  };

  const afterTaxTime = helpAfter - helpWithheld + surchargeExtra;
  // Division 293 counts the reportable amount as income, so an exempt car can lift it and a
  // petrol car lower it. Only the employer's contributions on this salary are known here, and the
  // ATO bills it apart from the tax return, where it can be paid out of super. So it is shown, and
  // left out of the totals.
  const div293Before = division293(i.salary, superOn(i.salary));
  const div293After = division293(taxable + reportable, superOn(i.superOnReduced ? taxable : i.salary));
  // The surcharge and the private health rebate go by steps of income, and the reportable amount
  // can lift the visitor over one. The highest step crossed, if any.
  const incomeAfter = taxable + reportable;
  const partner = i.family ? i.partner : 0;
  const step = tiers(i).map((x) => x.over).find((over) => i.salary + partner <= over && incomeAfter + partner > over) ?? 0;
  const luxuryGap = LCT_FUEL_EFFICIENT - baseValue;
  const takeHomeBefore = i.salary - taxBefore - helpBefore;
  const payslip = {
    before: { gross: i.salary, preTax: 0, tax: taxBefore, help: helpBefore, postTax: 0 },
    after: { gross: i.salary, preTax, tax: taxAfter, help: helpWithheld, postTax },
  };

  return {
    input: i, novatedYearly, rateDifference, loanCharges, loanInstalment, actual, energy, chargeGap, upfrontInsurance,
    superCost: i.superOnReduced ? yearlyValue(i, superLost) : 0,
    baseValue, gstCredit, adjustment, financed, residual, residualWithGst, payment, rentals, leaseInterest, brokerage,
    runningRetail, runningPackaged, packageCost, bills,
    fbtRule, preTax, postTax, fbt, taxable, reportable,
    taxSaved,
    payslip,
    taxTime: { help: helpAfter - helpWithheld, surcharge: surchargeExtra, total: afterTaxTime },
    helpExtra: helpAfter - helpBefore,
    totals: { novated, loan: tidy(loan), cash },
    loanMonthly, loanInterest,
    savedAYear: { vsLoan: (loan - novated) / i.years, vsCash: (cash - novated) / i.years },
    breakdown,
    superLost,
    div293: { before: div293Before, after: div293After, change: div293After - div293Before },
    // Difference from the median quote for the same term.
    quote: quoted ? { rate: quotedRate, extra: rateDifference, ...others } : null,
    luxuryAdjustment: baseValue > CAR_LIMIT ? luxuryAdjustment(financed + brokerage, residual, months) : 0,
    incomeTest: { change: reportable - preTax, ccsPoints: (reportable - preTax) / CCS_STEP, after: incomeAfter, step },
    luxuryGap,
    leaving: {
      monthly: payment * (1 + GST),
      // The bill for ending the lease after each full year. `full` is every payment that is left
      // plus the residual, as Easi and FleetPartners describe it, so it still has the interest for
      // the years ahead in it. `least` has none of that interest.
      owed: Array.from({ length: i.years - 1 }, (_, k) => {
        const elapsed = (k + 1) * 12;
        return {
          year: k + 1,
          full: (payment * (months - Math.max(elapsed, deferred)) + residual) * (1 + GST),
          // Brokerage has been spent, so a payout is worked out on everything borrowed.
          least: leaseBalance(payment, residual, months, others.base ?? i.rate, elapsed, deferred, lag) * (1 + GST),
        };
      }),
    },
    flags: {
      uncertain: fbtRule.rule === 'ev-unknown',
      residualOdd,
      countOdd,
      quoteOdd: typed && !quoted,
      lowRate: quoted && i.rate < LOW_RATE,
      // The amount financed may have brokerage in it that the rate then misses.
      brokerageUnknown: quoted && i.quotePrincipal !== undefined && i.brokerage === undefined,
      // A residual of the visitor's own, and one below the smallest allowed. The second leaves some
      // room, because the price here may be a little different from the one on the quote.
      ownResidual: Math.abs(residual - smallest) >= 1,
      lowResidual: residual < smallest * 0.98,
      // Four fifths of the car still owing at the end is more than any lease leaves. It is usually
      // the price or the amount financed typed in the wrong box.
      highResidual: i.hasQuote && !residualOdd && residual > cost * 0.8,
      unaffordable: payLines({ input: i, payslip }).after.net <= 0,
      heavy: (preTax - taxSaved + postTax) / takeHomeBefore,
      bill: ['ev-full-discount', 'ev-part-discount'].includes(fbtRule.rule),
      overLuxuryLimit: fbtRule.rule === 'ev-over-limit',
      nearLuxuryLimit: i.carType === 'ev' && i.onRoadGuessed && Math.abs(luxuryGap) <= NEAR_LIMIT,
      overCarLimit: baseValue > CAR_LIMIT,
    },
  };
}

// The payment on a quote after a change in how often the visitor is paid. It is turned into the
// new period, unless it was an unlikely quote for the old one and is a likely one for the new one
// as it stands: then it was typed for the new period already.
export function repeatPayment(input, payPeriods) {
  if (input.quoteUnit !== undefined || input.quoteCount !== undefined) return input.quotePayment; // a monthly payment, whatever the pay
  const likely = (periods) => {
    const { quote } = compute({ ...input, hasQuote: true, payPeriods: periods });
    return quote !== null && quote.rate >= LIKELY_RATES[0] && quote.rate <= LIKELY_RATES[1];
  };
  const before = withDefaults(input).payPeriods;
  return !likely(before) && likely(payPeriods) ? input.quotePayment : (input.quotePayment * before) / payPeriods;
}

// The same car and salary over each lease length. A quote covers its own length only, so the
// others take its rate and the smallest residual allowed.
export function terms(input) {
  const selected = compute(input);
  const i = selected.input;
  return Object.keys(RESIDUAL).map(Number).map(years => {
    if (years === i.years) return selected;
    return compute({ ...i, years, hasQuote: false, rateMode: selected.quote ? 'manual' : i.rateMode });
  });
}

// What happens if HR confirms a different policy? Change only one input per row.
// Reuse the same costs and discounting as the headline, including the user's quote.
export function policyChecks(r) {
  const gaps = x => ({
    loan: Math.round(x.totals.loan - x.totals.novated),
    cash: Math.round(x.totals.cash - x.totals.novated),
  });
  const current = gaps(r);
  return ['superOnReduced', 'gstPassedOn'].map(key => {
    const enabled = !r.input[key];
    const alt = compute({ ...r.input, [key]: enabled });
    const values = gaps(alt);
    const flips = ['loan', 'cash'].filter(k => current[k] * values[k] < 0);
    return { key, enabled, values, flips, unaffordable: alt.flags.unaffordable };
  });
}

// One pay, in whole dollars. The nets are added up from the rounded lines, so that what the
// visitor sees on the payslip always sums.
export function payLines(r) {
  const column = (c) => {
    const line = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v / r.input.payPeriods)]));
    return { ...line, net: line.gross - line.preTax - line.tax - line.help - line.postTax };
  };
  const before = column(r.payslip.before);
  const after = column(r.payslip.after);
  return { before, after, less: before.net - after.net };
}

// Round a set of amounts so that they still add up to the rounded total.
export function roundTogether(amounts, total) {
  const keys = Object.keys(amounts);
  const out = Object.fromEntries(keys.map((k) => [k, Math.round(amounts[k])]));
  let gap = Math.round(total) - keys.reduce((s, k) => s + out[k], 0);
  const byError = [...keys].sort((a, b) => (amounts[b] - out[b] - (amounts[a] - out[a])) * Math.sign(gap));
  for (const k of byError) {
    if (!gap) break;
    out[k] += Math.sign(gap);
    gap -= Math.sign(gap);
  }
  return out;
}

// Stable near zero as well as at the normal range of interest rates.
function annuity(months, rate) {
  return rate ? -Math.expm1(-months * Math.log1p(rate)) / rate : months;
}

export function factorAtEnd(i) {
  return (1 + i.earnRate / 1200) ** (12 * i.years);
}

function yearlyValue(i, annual) {
  return annual / 12 * annuity(i.years * 12, i.earnRate / 1200) * (i.valuation === 'future' ? factorAtEnd(i) : 1);
}

function presentCosts(i, yearly, residual, monthlyLoan, running) {
  const growth = factorAtEnd(i);
  const basis = i.valuation === 'future' ? growth : 1;
  const perPeriod = Math.expm1(Math.log1p(i.earnRate / 1200) * 12 / i.loanPeriods);
  const payment = (monthlyLoan - i.loanFee) * 12 / i.loanPeriods;
  const loanPV = i.deposit + payment * annuity(i.years * i.loanPeriods, perPeriod);
  return {
    novated: yearlyValue(i, yearly) + residual * basis / growth,
    loan: loanPV * basis + yearlyValue(i, running + i.loanFee * 12),
    cash: i.price * basis + yearlyValue(i, running),
  };
}

// Compare vehicles on the same time basis, including what is owned at either end.
// Keeping a debt-free car ties up the cash that selling it today would release.
export function ownership(r) {
  const i = r.input;
  const end = factorAtEnd(i);
  const basis = i.valuation === 'future' ? end : 1;
  const newSale = i.newEnd * basis / end;
  return {
    novated: r.totals.novated - newSale, loan: r.totals.loan - newSale,
    cash: r.totals.cash - newSale,
    keep: (i.oldValue - i.oldEnd / end) * basis + yearlyValue(i, i.oldRun),
  };
}

export function cashBreakEven(r) {
  const gap = (earnRate) => {
    const c = presentCosts({ ...r.input, earnRate }, r.novatedYearly, r.residualWithGst, r.loanMonthly, r.runningRetail);
    return c.cash - c.novated;
  };
  let [low, high] = RANGES.earnRate;
  if (gap(low) > 0 || gap(high) < 0) return null;
  for (let j = 0; j < 35; j++) {
    const mid = (high + low) / 2;
    if (gap(mid) < 0) low = mid; else high = mid;
  }
  return high;
}

export function budget(r) {
  const { payPeriods, years } = r.input;
  const reserve = Math.ceil(r.residualWithGst / (years * payPeriods));
  const due = Math.ceil(Math.max(0, r.taxTime.total) / payPeriods);
  const charging = Math.ceil(Math.max(0, r.chargeGap) / payPeriods);
  return { reserve, due, charging, total: payLines(r).less + reserve + due + charging };
}

// Optional dated projection. Allocate annualised package costs by lease anniversaries,
// statutory values by FBT year and taxable pay by financial year. The reportable benefit
// for the year ending in March belongs to the tax return ending that June, even after exit.
export function project(r) {
  const i = r.input;
  if (!i.start) return [];
  const start = +new Date(i.start);
  const first = new Date(start);
  const year = first.getUTCFullYear();
  const anniversary = (n) => Math.min(Date.UTC(year + n, first.getUTCMonth(), first.getUTCDate()),
    Date.UTC(year + n, first.getUTCMonth() + 1, 0));
  const july = (y) => Date.UTC(y, 6, 1);
  const april = (y) => Date.UTC(y, 3, 1);
  const end = anniversary(i.years);
  const rows = new Map();
  const row = (y) => {
    if (!rows.has(y)) rows.set(y, { year: y, pre: 0, post: 0, benefit: 0, electric: 0 });
    return rows.get(y);
  };
  for (let date = start, n = 0; date < end;) {
    const y = new Date(date).getUTCFullYear();
    const fy = date < july(y) ? y : y + 1;
    const fbtYear = date < april(y) ? y : y + 1;
    if (date === anniversary(n + 1)) n++;
    const next = Math.min(july(fy), april(fbtYear), anniversary(n + 1));
    const price = r.baseValue * (april(fbtYear - 1) >= anniversary(4) ? 2 / 3 : 1);
    const cost = r.packageCost * (next - date) / (anniversary(n + 1) - anniversary(n));
    const base = price * (next - date) / (april(fbtYear) - april(fbtYear - 1));
    const split = packageSplit(cost, base, r.fbtRule.rate);
    row(fy).electric += r.chargeGap * (next - date) / (anniversary(n + 1) - anniversary(n));
    row(fy).pre += split.preTax;
    row(fy).post += split.postTax;
    if (split.benefit > 0) row(fbtYear).benefit += split.benefit;
    date = next;
  }
  let debt = i.help ? i.helpBalance ?? Infinity : 0;
  let baseline = debt;
  return [...rows.values()].sort((a, b) => a.year - b.year).map(({ year, pre, post, benefit, electric }) => {
    const reportable = benefit > FBT.reportableOver ? benefit * FBT.grossUpType2 : 0;
    const taxable = Math.max(0, i.salary - pre);
    const taxSaved = taxAndLevy(i.salary, year) - taxAndLevy(taxable, year);
    const levy = i.hospitalCover ? 0 : surcharge(taxable, reportable, i) - surcharge(i.salary, 0, i);
    const superLoss = i.superOnReduced ? (Math.min(i.salary, SUPER_BASE) - Math.min(taxable, SUPER_BASE)) * SUPER_RATE : 0;
    const help = Math.min(debt, helpRepayment(taxable + reportable));
    const without = Math.min(baseline, helpRepayment(i.salary));
    debt -= help;
    baseline -= without;
    return { year, taxSaved, reportable, help, extra: help - without, cost: pre + post - taxSaved + levy + superLoss + electric };
  });
}
