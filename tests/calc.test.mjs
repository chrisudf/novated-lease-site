import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  incomeTax, medicareLevy, helpRepayment, surcharge, leasePayment, impliedRate, leaseBalance, loanPayment,
  statutoryRate, luxuryAdjustment, compute, repeatPayment, terms, payLines, roundTogether, division293,
} from '../src/calc.mjs';
import { RUNNING } from '../src/rules.mjs';

const near = (actual, expected, within = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= within, `${actual} is not within ${within} of ${expected}`);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('income tax matches the ATO table at each step', () => {
  // Above $66,667 there is no low income offset left, so these are the published amounts.
  near(incomeTax(135000), 31020);
  near(incomeTax(190000), 51370);
  near(incomeTax(100000), 4020 + 55000 * 0.3);
  // At $45,000 the published $4,020 less a $325 offset.
  near(incomeTax(45000), 4020 - 325);
  assert.equal(incomeTax(18200), 0);
});

test('Medicare levy phases in as in the ATO example', () => {
  near(medicareLevy(29000), 98.9);
  assert.equal(medicareLevy(28011), 0);
  near(medicareLevy(100000), 2000);
});

test('HELP repayments follow the 2026–27 table', () => {
  assert.equal(helpRepayment(69528), 0);
  near(helpRepayment(80000), 1570.8);
  near(helpRepayment(129717), 9028.35);
  near(helpRepayment(200000), 20000);
});

test('Medicare levy surcharge matches the ATO example', () => {
  near(surcharge(90000, 27000), 1170);
  assert.equal(surcharge(105000, 0), 0);
});

test('lease payment matches two published quotes', () => {
  near(leasePayment(58150, 16231.01, 60, 8.41), 1005.96);
  near(leasePayment(58150, 16231.01, 60, 11.5), 1115.6, 0.02);
});

test('the rate is found again from the same two quotes', () => {
  near(impliedRate(58150, 16231.01, 60, 1005.96), 8.41);
  near(impliedRate(58150, 16231.01, 60, 1115.6), 11.5);
});

test('a payment that no rate explains gives no rate', () => {
  assert.ok(Number.isNaN(impliedRate(58150, 16231.01, 60, 500)));
  assert.ok(Number.isNaN(impliedRate(58150, 16231.01, 60, 9000)));
  // The model retains the term median. The UI blocks an unusable quote.
  const r = compute({ hasQuote: true, quotePayment: 50 });
  assert.equal(r.flags.quoteOdd, true);
  assert.equal(r.quote, null);
  assert.equal(r.input.rate, 9.6);
});

test('the estimate, typed back in as a quote, gives the same result', () => {
  for (const input of [{}, { carType: 'petrol', price: 45000, years: 3, payPeriods: 12 }, { price: 90000, years: 1, payPeriods: 52, rate: 12 }]) {
    const estimate = compute(input);
    const quoted = compute({ ...input, rate: undefined, hasQuote: true, quoteResidual: estimate.residualWithGst,
      quoteUnit: String(estimate.input.payPeriods), quoteCount: estimate.input.years * 12 - 2,
      quotePayment: (estimate.payment * (estimate.input.years * 12 - 2)) / (estimate.input.payPeriods * estimate.input.years) });
    near(quoted.input.rate, estimate.input.rate, 1e-6);
    near(quoted.savedAYear.vsLoan, estimate.savedAYear.vsLoan);
    assert.equal(quoted.flags.lowResidual, false);
  }
});

test('a residual typed without its GST is pointed out', () => {
  const { residual, residualWithGst } = compute({});
  const flags = (quoteResidual) => {
    const { ownResidual, lowResidual } = compute({ hasQuote: true, quoteResidual }).flags;
    return { ownResidual, lowResidual };
  };
  assert.deepEqual(flags(residual), { ownResidual: true, lowResidual: true });
  assert.deepEqual(flags(20000), { ownResidual: true, lowResidual: false });
  // Not typed yet, or the same as the smallest allowed.
  assert.deepEqual(flags(undefined), { ownResidual: false, lowResidual: false });
  assert.deepEqual(flags(residualWithGst), { ownResidual: false, lowResidual: false });
});

test('a residual larger than the car is not used', () => {
  for (const quotePayment of [undefined, 446.35]) {
    const r = compute({ hasQuote: true, quoteResidual: 169620, quotePayment });
    assert.equal(r.flags.residualOdd, true);
    assert.equal(r.quote, null);
    near(r.residual, compute({}).residual);
    near(r.payment, compute({ hasQuote: true }).payment);
  }
});

test('a payment follows a change in how often the visitor is paid', () => {
  // 967.09 a month, 446.35 a fortnight and 223.18 a week are the same 9.7% quote.
  near(repeatPayment({ quotePayment: 446.35 }, 12), 967.09, 0.01);
  near(repeatPayment({ quotePayment: 967.09, payPeriods: 12 }, 52), 223.17, 0.01);
  // Typed from the quote while the form still said a fortnight: already right, so it stays.
  for (const [payPeriods, yearly] of [[12, 967.09 * 12], [52, 967.09 * 12]]) {
    const quotePayment = yearly / payPeriods;
    near(repeatPayment({ quotePayment }, payPeriods), quotePayment);
    near(compute({ hasQuote: true, quotePayment, payPeriods, quoteUnit: String(payPeriods), quoteCount: 58 }).input.rate, 9.7, 0.01);
  }
  // A cheap monthly quote read as a fortnight comes to 38%, which no real quote does.
  assert.equal(repeatPayment({ quotePayment: 942 }, 12), 942);
  // A dear quote is still a quote. At 26% a fortnight's payment would be a month's at under 2%,
  // which is no likelier, so it is turned.
  const dear = compute({ rate: 26 }).rentals / 130;
  const twoOff = { hasQuote: true, quoteCount: 58 };
  near(compute({ ...twoOff, quoteUnit: '26', quotePayment: dear }).input.rate, 26, 0.001);
  near(repeatPayment({ quotePayment: dear }, 12), (dear * 26) / 12, 0.001);
  near(compute({ ...twoOff, quoteUnit: '12', payPeriods: 12, quotePayment: repeatPayment({ quotePayment: dear }, 12) }).input.rate, 26, 0.001);
  // With a residual that cannot be right the payment has no rate, and it still follows the period.
  near(repeatPayment({ quotePayment: 446.35, quoteResidual: 300000 }, 12), 967.09, 0.01);
});

test('a quote that lists its monthly payments is read with that many of them', () => {
  // The default car over three years at 9%, with 35 payments: one month without a payment.
  const base = compute({ years: 3 });
  const quotePayment = leasePayment(base.financed, base.residual, 36, 9, 1);
  for (const payPeriods of [52, 26, 12]) {
    const r = compute({ hasQuote: true, years: 3, payPeriods, quotePayment, quoteCount: 35 });
    near(r.input.rate, 9, 0.001);
    near(r.rentals, quotePayment * 35, 0.01);
    near(r.payment, quotePayment, 0.01);
    near(repeatPayment({ quotePayment, quoteCount: 35, years: 3 }, payPeriods), quotePayment);
  }
  // Without the number, a payment is read as one of 36, which reads too high here.
  assert.ok(compute({ hasQuote: true, years: 3, payPeriods: 12, quotePayment }).input.rate > 9.5);
  // 34 payments over three years is the usual two months without one. So is the same money as a budget.
  const usual = leasePayment(base.financed, base.residual, 36, 9);
  near(compute({ hasQuote: true, years: 3, quotePayment: usual, quoteCount: 34 }).input.rate, 9, 0.001);
  near(compute({ hasQuote: true, years: 3, payPeriods: 12, quoteUnit: '12', quoteCount: 34, quotePayment: (usual * 34) / 36 }).input.rate, 9, 0.001);
  // A payment in every month is fine too.
  const every = leasePayment(base.financed, base.residual, 36, 9, 0);
  near(compute({ hasQuote: true, years: 3, quotePayment: every, quoteCount: 36 }).input.rate, 9, 0.001);
  near(compute({ hasQuote: true, years: 3, quoteUnit: 'rental', quotePayment: every }).input.rate, 9, 0.001);
});

test('a number of payments that does not fit the lease length leaves the estimate as it was', () => {
  const plain = compute({ years: 3 });
  const waiting = compute({ hasQuote: true, years: 3 });
  for (const [quoteCount, odd] of [[29, true], [30, false], [36, false], [37, true]]) {
    const r = compute({ hasQuote: true, years: 3, quotePayment: 1200, quoteCount });
    assert.equal(r.flags.countOdd, odd, quoteCount);
    if (odd) { assert.equal(r.quote, null); near(r.rentals, waiting.rentals); }
  }
  // It belongs to the quote, so without one it changes nothing.
  assert.deepEqual(compute({ years: 3, quoteCount: 35 }).totals, plain.totals);
});

test('an interest-free quote is 0%, even after rounding, and not a mistake', () => {
  const free = compute({ rate: 0.1 });
  const exact = leasePayment(free.financed, free.residual, 60, 0);
  near(impliedRate(free.financed, free.residual, 60, exact), 0, 1e-6);
  assert.ok(Number.isNaN(impliedRate(free.financed, free.residual, 60, exact - 0.01)));
  near(impliedRate(free.financed, free.residual, 60, exact - 0.01, 0.02), 0, 1e-6);
  const aPay = (exact * 58) / 130;
  for (const quotePayment of [aPay, Math.floor(aPay * 100) / 100, Math.round(aPay)]) {
    const r = compute({ hasQuote: true, quotePayment });
    assert.equal(r.flags.quoteOdd, false, quotePayment);
    near(r.input.rate, 0, 0.01);
  }
  // A dollar under that is less than the car costs, which no lease is.
  assert.equal(compute({ hasQuote: true, quotePayment: Math.round(aPay) - 1.5 }).flags.quoteOdd, true);
});

test('ending a lease early is shown at its full price, and at the least it can come to', () => {
  // 1,000.44 a month before GST, 36 payments left after two years, residual 16,962 with GST.
  const { payment, residualWithGst, leaving } = compute({ rate: 9.7 });
  const [, second] = leaving.owed;
  assert.equal(second.year, 2);
  near(second.full, 36 * payment * 1.1 + residualWithGst);
  near(second.full, 56580, 1);
  near(second.least, 47226, 1);
  for (const { full, least } of leaving.owed) assert.ok(least < full);
  assert.equal(compute({ years: 1 }).leaving.owed.length, 0);
});

test('lease balance runs from the amount financed down to the residual', () => {
  const p = leasePayment(50000, 15000, 48, 9);
  near(leaseBalance(p, 15000, 48, 9, 0), 50000);
  near(leaseBalance(p, 15000, 48, 9, 48), 15000);
  assert.ok(leaseBalance(p, 15000, 48, 9, 12) > leaseBalance(p, 15000, 48, 9, 24));
});

test('loan payment clears the loan', () => {
  near(loanPayment(12000, 12, 0), 1000);
  let owed = 60000;
  const p = loanPayment(60000, 60, 7.59);
  for (let k = 0; k < 60; k++) owed = owed * (1 + 0.0759 / 12) - p;
  near(owed, 0, 1e-6);
});

test('electric car rules: today, and in the bill', () => {
  const rate = (...a) => statutoryRate(...a).rate;
  assert.equal(rate('petrol', 40000, 'now'), 0.2);
  assert.equal(rate('hybrid', 40000, 'now'), 0.2);
  assert.equal(rate('ev', 91661, 'now'), 0);
  assert.equal(rate('ev', 91662, 'now'), 0.2);
  assert.equal(rate('ev', 75000, '2027'), 0);
  assert.equal(rate('ev', 90000, '2027'), 0.15);
  assert.equal(rate('ev', 95000, '2027'), 0.2);
  assert.equal(rate('ev', 60000, '2029'), 0.15);
});

test('reportable fringe benefit on an exempt electric car', () => {
  near(compute({ price: 78500, onRoad: 3000 }).reportable, 15100 * 1.8868);
});

// The same cases entered in the calculator at novatedlease.guide on 23 December 2026.
// "payments" is its "Lease: payments incl. running costs" line.
test('agrees with an independent calculator to the dollar', () => {
  const cases = [
    [{ carType: 'ev', price: 60000, salary: 100000, years: 5 }, 55421, 16962],
    [{ carType: 'petrol', price: 60000, salary: 100000, years: 5 }, 79788, 16962],
    [{ carType: 'ev', price: 85000, salary: 150000, years: 5, signing: '2027' }, 91895, 24336],
    [{ carType: 'ev', price: 70000, salary: 170000, years: 3 }, 38026, 32980],
  ];
  for (const [input, payments, residual] of cases) {
    // The external examples used the original pooled 9.7% rate.
    const r = compute({ ...input, rate: 9.7 });
    near(r.input.years * (r.preTax - r.taxSaved + r.postTax), payments, 1);
    near(r.residualWithGst, residual, 1);
  }
});

const GRID = [];
for (const carType of ['ev', 'hybrid', 'petrol'])
  for (const price of [25000, 60000, 80000, 130000])
    for (const salary of [40000, 100000, 260000])
      for (const years of [1, 3, 5])
        for (const other of [
          {}, { signing: '2027' }, { signing: '2029', help: true }, { hospitalCover: false },
          { superOnReduced: true, gstPassedOn: false },
        ]) GRID.push({ carType, price, salary, years, ...other });

test('the items in the breakdown add up to the saving', () => {
  for (const input of GRID) {
    const r = compute(input);
    near(sum(r.breakdown), r.savedAYear.vsLoan, 1e-6);
  }
});

test('the bills add up to what leaves the pay', () => {
  for (const input of GRID) {
    const r = compute(input);
    near(sum(r.bills), r.preTax + r.postTax, 1e-6);
  }
});

test('payslip lines add up in whole dollars', () => {
  for (const input of GRID) for (const payPeriods of [52, 26, 12]) {
    const p = payLines(compute({ ...input, payPeriods }));
    for (const c of [p.before, p.after]) {
      assert.equal(c.gross - c.preTax - c.tax - c.help - c.postTax, c.net);
      for (const v of Object.values(c)) assert.ok(Number.isInteger(v));
    }
    assert.equal(p.less, p.before.net - p.after.net);
  }
});

test('a petrol car pays its way out of FBT, an exempt electric car has none', () => {
  const petrol = compute({ carType: 'petrol' });
  near(petrol.postTax, petrol.baseValue * 0.2);
  assert.equal(petrol.reportable, 0);
  const ev = compute({ carType: 'ev' });
  assert.equal(ev.postTax, 0);
  assert.equal(ev.fbt, 0);
});

test('a car whose costs are below its taxable value leaves some FBT to pay', () => {
  const r = compute({ carType: 'petrol', price: 60000, km: 0, insurance: 0, service: 0, rego: 0, rate: 0.01, adminFee: 0, setupFee: 0, years: 5 });
  assert.ok(r.fbt > 0);
  near(sum(r.breakdown), r.savedAYear.vsLoan, 1e-6);
});

test('luxury vehicle adjustment matches SG Fleet’s example, and only applies over the car limit', () => {
  near(luxuryAdjustment(75782.32, 28418.37, 48, 69674), 34.09);
  assert.equal(compute({ price: 70000 }).luxuryAdjustment, 0);
  assert.ok(compute({ price: 85000 }).luxuryAdjustment > 0);
});

test('HELP: less is withheld during the year and more is due at tax time', () => {
  const r = compute({ help: true });
  assert.ok(r.payslip.after.help < r.payslip.before.help);
  near(r.taxTime.help, helpRepayment(r.taxable + r.reportable) - helpRepayment(r.taxable));
  near(r.helpExtra, r.taxTime.help - (r.payslip.before.help - r.payslip.after.help));
  // It pays off the visitor's own debt, so the cost comparison does not move.
  near(r.savedAYear.vsLoan, compute({ help: false }).savedAYear.vsLoan, 1e-9);
});

test('an employer that keeps the GST credit makes the lease dearer', () => {
  const passed = compute({});
  const kept = compute({ gstPassedOn: false });
  assert.ok(kept.savedAYear.vsLoan < passed.savedAYear.vsLoan);
  assert.equal(kept.breakdown.gstRunning, 0);
});

test('terms covers one to five years', () => {
  const list = terms({ price: 60000 });
  assert.deepEqual(list.map((r) => r.input.years), [1, 2, 3, 4, 5]);
  for (let k = 1; k < 5; k++) assert.ok(list[k].residual < list[k - 1].residual);
});

test('a car that costs more than the salary is flagged', () => {
  assert.equal(compute({ price: 150000, salary: 30000, years: 1 }).flags.unaffordable, true);
  assert.equal(compute({}).flags.unaffordable, false);
  // Less than the salary, but nothing is left once tax is paid.
  assert.equal(compute({ price: 130000, salary: 35000, years: 4 }).flags.unaffordable, true);
});

test('the notice about the bill only shows when the bill changes the sum', () => {
  assert.equal(compute({ price: 85000, signing: '2027' }).flags.bill, true);
  assert.equal(compute({ price: 120000, signing: '2027' }).flags.bill, false);
  assert.equal(compute({}).flags.bill, false);
});

test('employer super stops at the maximum contributions base', () => {
  assert.equal(compute({ salary: 300000 }).superLost, 0);
  near(compute({}).superLost, compute({}).preTax * 0.12);
  const across = compute({ salary: 275000 });
  near(across.superLost, (270830 - across.taxable) * 0.12);
});

test('registration is not tied to the kind of car', () => {
  assert.ok(Object.values(RUNNING).every((x) => !('rego' in x)));
  assert.equal(compute({ carType: 'petrol' }).input.rego, 900);
});

test('rounding together keeps the total', () => {
  assert.equal(sum(roundTogether({ a: 1.4, b: 1.4, c: 1.4 }, 4.2)), 4);
  assert.equal(sum(roundTogether({ a: 2.6, b: -1.4, c: 0.6 }, 1.8)), 2);
  for (const input of GRID) {
    const r = compute(input);
    assert.equal(sum(roundTogether(r.breakdown, r.savedAYear.vsLoan)), Math.round(r.savedAYear.vsLoan));
  }
});

test('the example on the page keeps its headline figures', () => {
  const r = compute({});
  assert.equal(Math.round(r.savedAYear.vsLoan), 4689);
  assert.equal(Math.round(r.savedAYear.vsCash), 2230);
  assert.deepEqual(Object.values(r.totals).map(Math.round), [72250, 95693, 83403]);
  assert.equal(payLines(r).less, 425);
});

test('a field given as undefined counts as not typed', () => {
  const plain = compute({});
  const r = compute({ rate: undefined, salary: undefined, onRoad: undefined });
  assert.equal(r.payment, plain.payment);
  assert.equal(r.taxSaved, plain.taxSaved);
});

test('money that earns elsewhere makes paying later cheaper', () => {
  const plain = compute({});
  const r = compute({ earnRate: 6 });
  // Cash pays for the car on day one, so only its running costs shrink.
  assert.ok(r.totals.cash < plain.totals.cash && r.totals.cash > r.input.price);
  assert.ok(r.totals.novated < plain.totals.novated);
  assert.ok(r.savedAYear.vsCash > plain.savedAYear.vsCash + 1000);
  near(sum(r.breakdown), r.savedAYear.vsLoan, 1e-6);
  assert.equal(plain.breakdown.earned, 0);
  // A petrol car that loses to cash at no rate wins once the cash would sit in an offset account.
  assert.ok(compute({ carType: 'petrol' }).savedAYear.vsCash < 0);
  assert.ok(compute({ carType: 'petrol', earnRate: 6 }).savedAYear.vsCash > 0);
  // One payment a month for a year at 12% a year is worth 11.2551 payments today.
  const year = compute({ years: 1, earnRate: 12, km: 0, rego: 0, insurance: 0, service: 0 });
  near(year.totals.loan / year.loanMonthly, 11.2551, 0.0001);
});

test('a guess at on-road costs close to the exemption threshold is pointed out', () => {
  assert.equal(compute({ price: 60000 }).flags.nearLuxuryLimit, false);
  const under = compute({ price: 95000 });
  assert.ok(under.flags.nearLuxuryLimit && !under.flags.overLuxuryLimit && under.luxuryGap > 0);
  const over = compute({ price: 97000 });
  assert.ok(over.flags.nearLuxuryLimit && over.flags.overLuxuryLimit && over.luxuryGap < 0);
  // The visitor's own figure is not a guess, and a petrol car has no threshold to be near.
  assert.equal(compute({ price: 95000, onRoad: 4800 }).flags.nearLuxuryLimit, false);
  assert.equal(compute({ price: 95000, carType: 'petrol' }).flags.nearLuxuryLimit, false);
});

test('income lifted past a surcharge step by the reportable amount is found', () => {
  assert.equal(compute({}).incomeTest.step, 105000);
  near(compute({}).incomeTest.after, 105248, 1);
  assert.equal(compute({ salary: 150000 }).incomeTest.step, 0);
  assert.equal(compute({ salary: 120000 }).incomeTest.step, 123000);
  assert.equal(compute({ carType: 'petrol' }).incomeTest.step, 0);
});

test('a residual of more than four fifths of the car is taken for a slip', () => {
  const flagged = (input) => compute({ hasQuote: true, ...input }).flags.highResidual;
  assert.equal(compute({}).flags.highResidual, false);
  assert.equal(flagged({}), false);
  assert.equal(flagged({ years: 1 }), false); // 65.63%, the most the tax office asks for
  assert.equal(flagged({ quoteResidual: 40000 }), false);
  assert.equal(flagged({ quoteResidual: 50000 }), true);
  assert.equal(flagged({ quoteResidual: 70000 }), false); // more than the car costs: said another way
  assert.equal(compute({ hasQuote: true, quoteResidual: 70000 }).flags.residualOdd, true);
});

test('Division 293 tax is 15% of the contributions above $250,000, and the car can move it', () => {
  // The tax office's own example: $15,000 of contributions, $5,000 of them above the line.
  near(division293(240000, 15000), 750);
  assert.equal(division293(200000, 30000), 0);
  near(division293(400000, 30000), 4500); // never more than 15% of the contributions
  // Nothing to say at the example salary.
  assert.deepEqual(compute({}).div293, { before: 0, after: 0, change: 0 });
  // An exempt car: the reportable amount is more than the salary given up, so the tax goes up.
  const ev = compute({ salary: 220000 });
  near(ev.div293.before, 0);
  near(ev.div293.after, 0.15 * (ev.taxable + ev.reportable + 220000 * 0.12 - 250000));
  assert.ok(ev.div293.after > 200);
  // A petrol car has nothing reportable, so the lower taxable income brings it down.
  const petrol = compute({ salary: 240000, carType: 'petrol' });
  near(petrol.div293.change, -0.15 * petrol.preTax);
  // It is shown, and stays out of the comparison.
  const quiet = compute({ salary: 215000 });
  near(ev.savedAYear.vsLoan, quiet.savedAYear.vsLoan);
  assert.ok(Math.abs(sum(ev.breakdown) - ev.savedAYear.vsLoan) < 0.01);
});
