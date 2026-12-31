import test from 'node:test';
import assert from 'node:assert/strict';
import { budget, cashBreakEven, compute, incomeTax, leasePayment, payLines, policyChecks, project, surcharge, terms } from '../src/calc.mjs';
import { TERM_QUOTES, QUOTES } from '../src/rules.mjs';
import { accept, fromLink } from '../src/fields.mjs';
import { results } from '../src/view.mjs';
import en from '../src/text/en.mjs';
import zh from '../src/text/zh.mjs';

const close = (a, b, tolerance = 0.001) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
const monthly = { hasQuote: true, quoteUnit: 'rental', quotePayment: 800, quoteCount: 58 };

test('explicit quote units never follow pay frequency, and a blank count means every month', () => {
  for (const payPeriods of [52, 26, 12]) {
    for (const [quoteCount, n, rental, budget] of [[undefined, 60, 4.544588, 32.770907], [58, 58, 3.58049, 31.23189]]) {
      const r = compute({ ...monthly, payPeriods, quoteCount });
      close(r.input.rate, rental);
      close(r.rentals, 800 * n);
      const budgetQuote = compute({ ...monthly, payPeriods, quoteCount, quoteUnit: '26' });
      close(budgetQuote.input.rate, budget);
      close(budgetQuote.rentals, 800 * 26 * 5);
    }
  }
  close(compute({ ...monthly, quoteCount: 59 }).rentals, 800 * 59);
});

test('legacy links and unit-aware links preserve different quote conventions', () => {
  const link = '#calculator?hasQuote=true&quotePayment=800';
  close(compute(fromLink(link)).input.rate, 32.770907);
  close(compute(fromLink(link + '&quoteCount=58')).input.rate, 3.58049);
  close(compute(fromLink(link + '&quoteCount=58&quoteUnit=26')).input.rate, 31.23189);
});

test('actual financed amount, fees and timing reconcile without double counting', () => {
  for (const timing of ['advance', 'arrears']) {
    const payment = leasePayment(57000, 16000, 60, 8, 2, Number(timing === 'arrears'));
    const r = compute({ ...monthly, quotePayment: payment, timing, quotePrincipal: 57000, quoteResidual: 17600 });
    close(r.input.rate, 8);
    close(r.financed, 57000);
    close(Object.values(r.breakdown).reduce((x, y) => x + y, 0), r.savedAYear.vsLoan);
    for (const t of [zh, en]) assert.ok(results(r, t).workings.includes(t.out.workings.adjustment));
  }
});

test('invalid quotes block results, including the phone summary, in either language', () => {
  for (const fields of [{ quoteCount: 35 }, { quoteResidual: 70000 }, { quotePayment: 10 }, { quotePayment: undefined }]) {
    for (const t of [zh, en]) {
      const out = results(compute({ ...monthly, ...fields }), t);
      assert.equal(out.lead, undefined);
      assert.equal(out.totals, undefined);
      assert.ok(out.mini && out.notices);
      assert.doesNotMatch(out.mini, /\$4,662/);
    }
  }
  for (const onRoad of [50000, 60000]) assert.throws(() => compute({ price: 50000, onRoad }), RangeError);
});

test('a used EV keeps its energy costs but exemption needs both historical conditions', () => {
  const used = { vehicle: 'used', firstUse: 'since', lctHistory: 'no' };
  const r = compute(used);
  assert.equal(r.fbtRule.rate, 0);
  for (const input of [{ firstUse: 'before' }, { lctHistory: 'yes' }, { lctHistory: 'unknown' }]) {
    const x = compute({ ...used, ...input });
    assert.equal(x.fbtRule.rate, 0.2);
    assert.equal(x.bills.energy, r.bills.energy);
  }
  const unknown = compute({ vehicle: 'used' });
  assert.ok(unknown.flags.uncertain);
  for (const t of [zh, en]) assert.match(results(unknown, t).notices, /72,250/);
  assert.equal(compute({ ...used, price: 120000 }).fbtRule.rate, 0.2);
});

test('offset crossing is a present-value root and the residual is reserved just once', () => {
  const petrol = { carType: 'petrol' };
  const rate = cashBreakEven(compute(petrol));
  close(rate, 4.33813);
  close(compute({ ...petrol, earnRate: rate }).savedAYear.vsCash, 0);
  assert.equal(cashBreakEven(compute({})), null);
  assert.deepEqual(budget(compute({})), { reserve: 131, due: 0, charging: 0, total: 556 });
  const r = compute({ help: true });
  assert.equal(payLines(r).less, 331);
  assert.equal(budget(r).due, 125);
  assert.deepEqual(r.totals, compute({}).totals);
});

test('family tier applies to personal MLS base with extra children after the first', () => {
  const family = { family: true, partner: 110000, children: 1 };
  assert.equal(surcharge(100000, 0, family), 0);
  close(surcharge(100000, 1000, family), 1010);
  assert.equal(surcharge(100000, 1000, { ...family, children: 2 }), 0);
  assert.equal(accept('children', '1.5'), undefined);
});

test('calendar dates, the 2027 tax cut and March/June boundaries', () => {
  assert.equal(accept('start', '2027-02-29'), undefined);
  assert.equal(accept('start', '2028-02-29'), '2028-02-29');
  assert.equal(accept('start', '2026-06-30'), undefined);
  close(incomeTax(45000, 2027) - incomeTax(45000, 2028), 268);
  assert.deepEqual(project(compute({})), []);
  const rows = project(compute({ years: 1, start: '2027-04-01' }));
  assert.deepEqual(rows.map(x => x.year), [2027, 2028]);
  assert.equal(rows[0].reportable, 0);
  close(rows[1].reportable, 57000 * 0.2 * 1.8868);
  const july = project(compute({ years: 1, start: '2026-07-01' }));
  assert.equal(july.at(-1).year, 2028);
  assert.equal(july.at(-1).cost, 0);
  assert.ok(july.at(-1).reportable > 0);
});

test('dated estimates exhaust HELP and apply the one-third reduction only in the eligible FBT year', () => {
  const start = '2027-04-01';
  const rows = project(compute({ start, help: true, helpBalance: 5000 }));
  close(rows.reduce((sum, x) => sum + x.help, 0), 5000);
  assert.equal(rows.at(-1).help, 0);
  close(rows.at(-1).reportable, 57000 * 0.2 * 1.8868 * 2 / 3);
  const later = project(compute({ start: '2027-04-02' }));
  close(later.find(x => x.year === 2032).reportable, 57000 * 0.2 * 1.8868);
  for (const t of [zh, en]) {
    const out = results(compute({ start: '2028-02-29', helpBalance: 5000, help: true }), t);
    assert.match(out.projection, /2028/);
    assert.doesNotMatch(out.projection, /undefined|NaN|Infinity/);
  }
});

test('cash selection updates the term table and itemised breakdown', () => {
  for (const t of [en, zh]) {
    const r = compute({ comparison: 'cash', earnRate: 6 });
    const out = results(r, t);
    assert.ok(out.terms.includes(t.ui.cashAnnual));
    assert.ok(out.parts.includes(t.ui.cashNote));
    assert.ok(out.parts.includes(t.ui.cashInterest));
    assert.ok(out.parts.includes(t.ui.cashEarned));
    assert.match(out.lead, /19,936/);
  }
});

test('the highlighted lease rate matches the mode and isolates the pre-tax interest difference', () => {
  for (const t of [en, zh]) {
    const estimate = results(compute({ rate: 15 }), t);
    assert.match(estimate.lead, /href="#rate"[^>]*>[^<]*15%/);
    assert.match(estimate.interest, /28,721/);
    assert.match(estimate.interest, /10,788/);
    const quote = results(compute({ ...monthly, rate: 15 }), t);
    assert.equal(quote.interest, '');
    assert.match(quote.lead, /href="#quotePayment"[^>]*>[^<]*3\.58%/);
    assert.match(quote.rated, /3\.58%/);
    assert.match(quote.quote, /3\.58%/);
  }
});

test('automatic rates follow each lease term, including all columns of the comparison', () => {
  const medians = [10.2, 9.6, 10.1, 9.5, 9.6];
  assert.equal(Object.values(TERM_QUOTES).reduce((sum, x) => sum + x.count, 0), QUOTES.count);
  const linked = fromLink('#calculator?years=1&rateMode=auto&rate=15');
  const r = compute(linked);
  assert.equal(r.input.rate, 10.2);
  assert.deepEqual(terms(r.input).map(x => x.input.rate), medians);
  for (const t of [zh, en]) {
    const out = results(r, t);
    for (const rate of medians) assert.ok(out.terms.includes(rate + '%'));
    assert.ok(out.terms.includes(t.ui.tableAuto));
    const manual = results(compute({ years: 1, rate: 15 }), t);
    assert.match(manual.interest, /2,253/);
    assert.ok(manual.terms.includes(t.ui.tableManual));
  }
});

test('legacy rates and manual mode hold steady, and an actual quote takes precedence', () => {
  for (const mode of ['', '&rateMode=manual']) {
    const r = compute(fromLink('#calculator?years=4&rate=15' + mode));
    assert.equal(r.input.rateMode, 'manual');
    assert.deepEqual(terms(r.input).map(x => x.input.rate), Array(5).fill(15));
  }
  for (const rateMode of ['auto', 'manual']) {
    const r = compute({ ...monthly, rateMode, rate: 15 });
    for (const x of terms(r.input)) close(x.input.rate, 3.58049);
    for (const t of [zh, en]) {
      const out = results(r, t);
      assert.match(out.quote, /476/);
      assert.match(out.quote, /9\.6%/);
      assert.ok(out.terms.includes(t.out.terms.quoted));
    }
  }
});

test('the employer checks flag reversals only in the affected comparison', () => {
  const r = compute({ rate: 15 });
  const checks = policyChecks(r);
  assert.deepEqual(checks.map(x => x.values), [{ loan: 5056, cash: -7235 }, { loan: 10471, cash: -1820 }]);
  assert.deepEqual(checks.map(x => x.flips), [['cash'], ['cash']]);
  for (const t of [zh, en]) {
    const html = results(r, t).checks;
    assert.match(html, /3,816/);
    assert.match(html, /7,235/);
    assert.match(html, /1,820/);
    assert.ok(html.includes(t.ui.verify));
    assert.equal(html.split(t.ui.reverses).length - 1, 2);
    assert.equal(results(compute({ hasQuote: true }), t).checks, undefined);
  }
});

test('each employer alternative preserves the actual quote, discounting and personal settings', () => {
  const input = { ...monthly, earnRate: 6, gstPassedOn: false, superOnReduced: true, help: true, helpBalance: 5000 };
  const r = compute(input);
  for (const { key, enabled, values } of policyChecks(r)) {
    assert.equal(enabled, !input[key]);
    const alt = compute({ ...input, [key]: enabled });
    for (const k of ['cash', 'loan']) assert.equal(values[k], Math.round(alt.totals[k] - alt.totals.novated));
    assert.equal(r.input[key], input[key]);
  }
});

// Cross-check against the Guide advanced calculator, 23 Dec 2026. Match the
// finance-only amount per fortnight, with one registration already paid.
test('EV rentals, inclusive payout and lease cost agree across all five terms', () => {
  for (const [years, rate, residual, total] of [
    [1, 10.2, 39575, 58665], [2, 9.6, 33919, 62332], [3, 10.1, 28269, 66339],
    [4, 9.5, 22613, 69094], [5, 9.6, 16962, 72250],
  ]) {
    const r = compute({ comparison: 'cash', price: 60000, onRoad: 3000, salary: 100000, years, rate });
    assert.equal(Math.round(r.residualWithGst), residual);
    assert.equal(Math.round(r.totals.novated), total);
  }
});

test('cash counts only registration renewals and every year of actual charging', () => {
  for (let years = 1; years <= 5; years++) {
    const input = { price: 60000, years, km: 0, energy: 0, insurance: 0, service: 0, rego: 0, earnRate: 0 };
    close(compute(input).totals.cash, 60000);
    close(compute({ ...input, rego: 900 }).totals.cash, 60000 + (years - 1) * 900);
    close(compute({ ...input, charging: 'actual', actualEnergy: 1300 }).totals.cash, 60000 + years * 1300);
  }
});

test('a high-rate offer can tip the comparison towards cash', () => {
  const r = compute({ comparison: 'cash', years: 5, rate: 17.8 });
  assert.equal(Math.round(r.totals.cash - r.totals.novated), -121);
});
