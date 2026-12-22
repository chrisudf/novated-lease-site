import {
  TAX_BRACKETS, LITO, MEDICARE, HELP, SURCHARGE, CAR_LIMIT, LCT_FUEL_EFFICIENT, RESIDUAL,
  FBT, EV_BILL, SUPER_RATE, SUPER_BASE, CCS_STEP, GST, COMPANY_TAX, DEFERRED_MONTHS, DEFAULTS, RUNNING,
} from './rules.mjs';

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
export function leasePayment(financed, residual, months, yearlyRate) {
  const r = yearlyRate / 100 / 12;
  let factor = 0;
  for (let k = DEFERRED_MONTHS; k < months; k++) factor += (1 + r) ** -k;
  return (financed - residual * (1 + r) ** -months) / factor;
}

// What is still owed on the lease after `elapsed` months, before GST and any break fee.
export function leaseBalance(payment, residual, months, yearlyRate, elapsed) {
  const r = yearlyRate / 100 / 12;
  let owed = residual * (1 + r) ** -(months - elapsed);
  for (let k = Math.max(elapsed, DEFERRED_MONTHS); k < months; k++) owed += payment * (1 + r) ** -(k - elapsed);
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

// Fill in anything the visitor has not typed.
export function withDefaults(input) {
  const i = { ...DEFAULTS, ...RUNNING[input.carType ?? DEFAULTS.carType], ...input };
  i.onRoad = Math.min(i.price, input.onRoad ?? Math.round((i.price * i.onRoadShare) / 100) * 100);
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
  const gstCredit = Math.min(baseValue, CAR_LIMIT) / 11;
  const cost = i.price - gstCredit;
  const financed = cost + i.setupFee;
  const residual = cost * RESIDUAL[i.years];
  const payment = leasePayment(financed, residual, months, i.rate);
  const rentals = payment * (months - DEFERRED_MONTHS);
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
  const novated = i.years * (preTax - taxSaved + postTax + surchargeExtra) + residualWithGst
    + (i.superOnReduced ? superLost * i.years : 0);
  const loanMonthly = loanPayment(i.price, months, i.loanRate);
  const loan = loanMonthly * months + runningRetail * i.years;
  const cash = i.price + runningRetail * i.years;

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
    surcharge: -surchargeExtra,
    fbt: -fbt,
    super: i.superOnReduced ? -superLost : 0,
  };

  const afterTaxTime = helpAfter - helpWithheld + surchargeExtra;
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
    luxuryAdjustment: baseValue > CAR_LIMIT ? luxuryAdjustment(financed, residual, months) : 0,
    incomeTest: { change: reportable - preTax, ccsPoints: (reportable - preTax) / CCS_STEP },
    leaving: {
      monthly: payment * (1 + GST),
      owed: Array.from({ length: i.years - 1 }, (_, k) => ({
        year: k + 1,
        amount: leaseBalance(payment, residual, months, i.rate, (k + 1) * 12) * (1 + GST),
      })),
    },
    flags: {
      unaffordable: payLines({ input: i, payslip }).after.net <= 0,
      heavy: (preTax - taxSaved + postTax) / takeHomeBefore,
      bill: ['ev-full-discount', 'ev-part-discount'].includes(fbtRule.rule),
      overLuxuryLimit: fbtRule.rule === 'ev-over-limit',
      overCarLimit: baseValue > CAR_LIMIT,
    },
  };
}

// The same car and salary over each lease length.
export const terms = (input) => Object.keys(RESIDUAL).map((years) => compute({ ...input, years: Number(years) }));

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
