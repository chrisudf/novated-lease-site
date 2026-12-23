import {
  TAX_BRACKETS, LITO, MEDICARE, HELP, SURCHARGE, CAR_LIMIT, LCT_FUEL_EFFICIENT, RESIDUAL,
  FBT, EV_BILL, SUPER_RATE, SUPER_BASE, CCS_STEP, GST, COMPANY_TAX, DEFERRED_MONTHS, MOST_DEFERRED, DEFAULTS, DIV293, LIKELY_RATES, QUOTES, RUNNING,
} from './rules.mjs';
import { RANGES } from './fields.mjs';

export function incomeTax(taxable) {
  const b = TAX_BRACKETS.find((x) => taxable > x.over);
  const gross = b ? b.base + (taxable - b.over) * b.rate : 0;
  return Math.max(0, gross - lowIncomeOffset(taxable));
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

const taxAndLevy = (taxable) => incomeTax(taxable) + medicareLevy(taxable);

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

// Worked out on taxable income plus reportable fringe benefits, for a single person.
export function surcharge(taxable, reportable) {
  const income = taxable + reportable;
  const b = SURCHARGE.find((x) => income > x.over);
  return b ? income * b.rate : 0;
}

// Payment at the start of each month after the deferral, with the residual at the end.
export function leasePayment(financed, residual, months, yearlyRate, deferred = DEFERRED_MONTHS) {
  const r = yearlyRate / 100 / 12;
  let factor = 0;
  for (let k = deferred; k < months; k++) factor += (1 + r) ** -k;
  return (financed - residual * (1 + r) ** -months) / factor;
}

// The yearly rate that a quoted payment works out at, or NaN when none fits. The payment goes up
// with the rate, so halving the range closes in on it. An interest-free quote is 0%, and so is one
// that falls short of it by no more than `slack`, which is what rounding the quote can take off.
export function impliedRate(financed, residual, months, payment, slack = 0, deferred = DEFERRED_MONTHS) {
  let [low, high] = [0, RANGES.rate[1]];
  const tooLow = (rate) => leasePayment(financed, residual, months, rate, deferred) < payment;
  if (leasePayment(financed, residual, months, low, deferred) > payment + slack || tooLow(high)) return NaN;
  for (let k = 0; k < 40; k++) {
    const middle = (low + high) / 2;
    if (tooLow(middle)) low = middle; else high = middle;
  }
  return high;
}

// What is still owed on the lease after `elapsed` months if no interest is charged for the time
// after that, before GST and any fee.
export function leaseBalance(payment, residual, months, yearlyRate, elapsed, deferred = DEFERRED_MONTHS) {
  const r = yearlyRate / 100 / 12;
  let owed = residual * (1 + r) ** -(months - elapsed);
  for (let k = Math.max(elapsed, deferred); k < months; k++) owed += payment * (1 + r) ** -(k - elapsed);
  return owed;
}

export function loanPayment(principal, months, yearlyRate) {
  const r = yearlyRate / 100 / 12;
  return r ? (principal * r) / (1 - (1 + r) ** -months) : principal / months;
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
const NEAR_LIMIT = 3000;

// The GST in the price that the finance company claims back.
const gstOnCar = (i) => Math.min(i.price - i.onRoad, CAR_LIMIT) / 11;

// Fill in anything the visitor has not typed. A field given as undefined counts as not typed.
export function withDefaults(given) {
  const input = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined));
  const i = { ...DEFAULTS, ...RUNNING[input.carType ?? DEFAULTS.carType], ...input };
  i.onRoadGuessed = input.onRoad === undefined;
  i.onRoad = Math.min(i.price, input.onRoad ?? Math.round((i.price * i.onRoadShare) / 100) * 100);
  i.quoteResidual = input.quoteResidual ?? Math.round((i.price - gstOnCar(i)) * RESIDUAL[i.years] * (1 + GST));
  return i;
}

export function compute(input) {
  const i = withDefaults(input);
  const months = i.years * 12;
  const exGst = (x) => x / (1 + GST);
  // What the package pays for a bill that has GST in it. Some employers keep the credit.
  const packaged = (x) => (i.gstPassedOn ? exGst(x) : x);

  // The car and the finance.
  const baseValue = i.price - i.onRoad;
  const gstCredit = gstOnCar(i);
  const cost = i.price - gstCredit;
  const financed = cost + i.setupFee;
  // A quote that lists its monthly payments says how many there are, and the months without one come
  // first. Its payment is then for a month, however often the visitor is paid.
  const counted = i.hasQuote && i.quoteCount !== undefined;
  const countOdd = counted && (i.quoteCount > months || months - i.quoteCount > MOST_DEFERRED);
  const deferred = counted && !countOdd ? months - i.quoteCount : DEFERRED_MONTHS;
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
  const perMonth = counted ? 1 : (i.payPeriods * i.years) / payments;
  const quotedRate = typed ? impliedRate(financed, residual, months, i.quotePayment * perMonth, 0.5 * perMonth, deferred) : NaN;
  const quoted = !Number.isNaN(quotedRate);
  if (quoted) i.rate = quotedRate;
  const payment = leasePayment(financed, residual, months, i.rate, deferred);
  const rentals = payment * payments;
  const gstKept = i.gstPassedOn ? 0 : rentals * GST;

  // Running costs a year. The first year's rego is already in the drive-away price, rego has no
  // GST, and home charging at the ATO rate has none to claim either.
  const energy = (i.km * i.energy) / 100;
  const rego = (i.rego * (i.years - 1)) / i.years;
  const runningRetail = energy + rego + i.insurance + i.service;
  const bills = {
    lease: (rentals + gstKept) / i.years,
    energy: i.carType === 'ev' ? energy : packaged(energy),
    rego,
    insurance: packaged(i.insurance),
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
  const fbtRule = statutoryRate(i.carType, baseValue, i.signing);
  const taxableValue = baseValue * fbtRule.rate;
  const postTax = Math.min(taxableValue, packageCost * (1 + GST));
  const fbt = (taxableValue - postTax) * FBT.grossUpType1 * FBT.rate;
  const preTax = packageCost - exGst(postTax) + fbt;
  bills.fbt = fbt;
  bills.gstPostTax = postTax - exGst(postTax);

  // Tax. The reportable amount always uses the full 20%, even when no FBT is payable.
  const taxable = Math.max(0, i.salary - preTax);
  const benefit = Math.max(0, baseValue * FBT.statutory - postTax);
  const reportable = benefit > FBT.reportableOver ? benefit * FBT.grossUpType2 : 0;
  const taxBefore = taxAndLevy(i.salary);
  const taxAfter = taxAndLevy(taxable);
  const taxSaved = taxBefore - taxAfter;
  const superOn = (pay) => Math.min(pay, SUPER_BASE) * SUPER_RATE;
  const superLost = superOn(i.salary) - superOn(taxable);

  // Payroll works out HELP on taxable pay alone. The reportable amount is added at tax time,
  // and so is the Medicare levy surcharge.
  const helpBefore = i.help ? helpRepayment(i.salary) : 0;
  const helpWithheld = i.help ? helpRepayment(taxable) : 0;
  const helpAfter = i.help ? helpRepayment(taxable + reportable) : 0;
  const surchargeBefore = i.hospitalCover ? 0 : surcharge(i.salary, 0);
  const surchargeAfter = i.hospitalCover ? 0 : surcharge(taxable, reportable);
  const surchargeExtra = surchargeAfter - surchargeBefore;

  // Totals over the term, each ending with the car owned outright. A bigger HELP repayment
  // clears the visitor's own debt sooner, so it is cash out but not a cost.
  const residualWithGst = residual * (1 + GST);
  const novatedYearly = preTax - taxSaved + postTax + surchargeExtra + (i.superOnReduced ? superLost : 0);
  const loanMonthly = loanPayment(i.price, months, i.loanRate);
  const plain = {
    novated: novatedYearly * i.years + residualWithGst,
    loan: loanMonthly * months + runningRetail * i.years,
  };
  // Money that is paid later can earn something in the meantime: in an offset account, the home
  // loan rate. So each total is what would have to be set aside today, earning that rate, to meet
  // its payments. Cash pays for the car on day one, the others month by month, and the residual
  // falls due on the last day. With no rate these are the plain sums.
  const e = i.earnRate / 100 / 12;
  const today = (monthly) => (e ? (monthly * (1 - (1 + e) ** -months)) / e : monthly * months);
  const novated = today(novatedYearly / 12) + residualWithGst * (1 + e) ** -months;
  const loan = today(loanMonthly + runningRetail / 12);
  const cash = i.price + today(runningRetail / 12);

  // The same difference, item by item and per year. The items add up to (loan - novated) / years.
  const leaseInterest = rentals + residual - financed;
  const loanInterest = loanMonthly * months - i.price;
  const breakdown = {
    taxSaved,
    gstCar: gstCredit / i.years,
    gstRunning: runningRetail - runningPackaged,
    gstKept: -gstKept / i.years,
    gstResidual: (-residual * GST) / i.years,
    gstPostTax: -bills.gstPostTax,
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
  const step = SURCHARGE.map((x) => x.over).find((over) => i.salary <= over && incomeAfter > over) ?? 0;
  const luxuryGap = LCT_FUEL_EFFICIENT - baseValue;
  const takeHomeBefore = i.salary - taxBefore - helpBefore;
  const payslip = {
    before: { gross: i.salary, preTax: 0, tax: taxBefore, help: helpBefore, postTax: 0 },
    after: { gross: i.salary, preTax, tax: taxAfter, help: helpWithheld, postTax },
  };

  return {
    input: i,
    baseValue, gstCredit, financed, residual, residualWithGst, payment, rentals, leaseInterest,
    runningRetail, runningPackaged, packageCost, bills,
    fbtRule, preTax, postTax, fbt, taxable, reportable,
    taxSaved,
    payslip,
    taxTime: { help: helpAfter - helpWithheld, surcharge: surchargeExtra, total: afterTaxTime },
    helpExtra: helpAfter - helpBefore,
    totals: { novated, loan, cash },
    loanMonthly, loanInterest,
    savedAYear: { vsLoan: (loan - novated) / i.years, vsCash: (cash - novated) / i.years },
    breakdown,
    superLost,
    div293: { before: div293Before, after: div293After, change: div293After - div293Before },
    // How much more the lease payments come to than at the middle rate of the survey.
    quote: quoted ? { rate: quotedRate, extra: rentals - leasePayment(financed, residual, months, QUOTES.middle, deferred) * payments } : null,
    luxuryAdjustment: baseValue > CAR_LIMIT ? luxuryAdjustment(financed, residual, months) : 0,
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
          least: leaseBalance(payment, residual, months, i.rate, elapsed, deferred) * (1 + GST),
        };
      }),
    },
    flags: {
      residualOdd,
      countOdd,
      quoteOdd: typed && !quoted,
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
  if (input.quoteCount !== undefined) return input.quotePayment; // a monthly payment, whatever the pay
  const likely = (periods) => {
    const { quote } = compute({ ...input, hasQuote: true, payPeriods: periods });
    return quote !== null && quote.rate >= LIKELY_RATES[0] && quote.rate <= LIKELY_RATES[1];
  };
  const before = withDefaults(input).payPeriods;
  return !likely(before) && likely(payPeriods) ? input.quotePayment : (input.quotePayment * before) / payPeriods;
}

// The same car and salary over each lease length. A quote covers its own length only, so the
// others take its rate and the smallest residual allowed.
export const terms = (input) => Object.keys(RESIDUAL).map(Number)
  .map((years) => compute({ ...input, years, hasQuote: input.hasQuote && years === input.years }));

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
