import test from 'node:test';
import assert from 'node:assert/strict';
import { compute, factorAtEnd, ownership, project, withDefaults } from '../src/calc.mjs';
import { atRate, ceiling, invalidFields, market, offsetSeries } from '../src/decisions.mjs';
import { observations } from '../src/market.mjs';
import { TERM_QUOTES } from '../src/rules.mjs';
import { fromQuery } from '../src/fields.mjs';
import { results } from '../src/view.mjs';
import zh from '../src/text/zh.mjs';
import en from '../src/text/en.mjs';

function close(a, b, tol = 1e-6) {
  assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);
}
const quote = { hasQuote: true, quotePayment: 527.83, quoteUnit: '26', quoteResidual: 16962.39 };
const ev = { rate: 15, comparison: 'cash' };

test('FBT base, lease term and strict percentile match the historical sample', () => {
  for (const [term, rows] of Object.entries(observations)) {
    assert.equal(rows.length, 2 * TERM_QUOTES[term].count);
    assert.ok(rows.every(x => Number.isFinite(x) && x > 0));
  }
  assert.deepEqual(market(compute(ev)), {
    count: 126, width: 10, below: 125, rank: 99.2, low: 8.4, middle: 9.3, high: 10.6,
  });
  assert.equal(market(compute({ years: 1 })).width, 20);
  const rare = market(compute({ price: 350000, salary: 400000 }));
  assert.equal(rare.width, 0);
  assert.equal(rare.count, 476);
  assert.equal(market(compute({ ...ev, price: 65000, onRoad: 8000 })).count, 126);
});

test('negotiation and crossings preserve quote structure including nonstandard timing', () => {
  const inputs = [ev, quote, { ...quote, quotePrincipal: 57000, timing: 'arrears', quoteCount: 59,
    earnRate: 6, deposit: 13000, loanFee: 15, loanPeriods: 26, quoteResidual: 19000 }];
  for (const input of inputs) {
    const r = compute(input);
    const same = atRate(r, r.input.rate);
    close(same.totals.novated, r.totals.novated);
    for (const base of ['loan', 'cash']) {
      const { rate, kind } = ceiling(r, base);
      assert.equal(kind, 'cross');
      assert.ok(atRate(r, rate - .01).totals.novated < r.totals[base]);
      assert.ok(atRate(r, rate + .01).totals.novated > r.totals[base]);
    }
  }
  const r = compute(ev);
  assert.equal(ceiling(r, 'cash').rate, 17.71);
  assert.equal(ceiling(r, 'loan').rate, 26.08);
  assert.equal(Math.round(r.totals.novated - atRate(r, 9.3).totals.novated), 7733);
  assert.equal(r.input.rate, 15);
});

test('no crossing, and an unaffordable crossing, have explicit outcomes', () => {
  assert.equal(ceiling(compute({ carType: 'petrol', km: 0, rego: 0, service: 0, insurance: 0 }), 'cash').kind, 'below');
  assert.equal(ceiling(compute({ loanRate: 40, loanFee: 1000 }), 'loan').kind, 'above');
  assert.equal(ceiling(compute({ years: 1, salary: 22000 }), 'cash').kind, 'payLimit');
});

test('mix and actual charging use identical out-of-pocket costs on all paths', () => {
  const r = compute({ charging: 'mix', solarShare: 40, publicShare: 10 });
  close(r.actual, 15000 / 100 * 17 * (.5 * .30 + .4 * .08 + .1 * .60));
  const manual = compute({ charging: 'actual', actualEnergy: r.actual });
  const base = compute({});
  for (const k of ['cash', 'novated', 'loan']) {
    close(r.totals[k], manual.totals[k]);
    close(r.totals[k] - base.totals[k], r.chargeGap * 5);
  }
  close(r.bills.energy, base.bills.energy);
  const petrol = compute({ carType: 'petrol', charging:'actual', actualEnergy: 450 });
  close(petrol.chargeGap, 0);
  const dated = a => project(compute({ start: '2027-02-18', ...a })).reduce((sum,x) => sum + x.cost,0);
  close(dated({charging:'mix',solarShare:40,publicShare:10}) - dated({}), r.chargeGap * 5);
});

test('CTP is inside rego, GST uses actual amounts and year one is excluded once', () => {
  const costs = { ctp: 350, ctpGST: 21, regoGST: 10, insuranceGST: 172 };
  const r = compute(costs);
  close(r.bills.rego, (900-31)*4/5);
  close(r.bills.insurance, 2440-172);
  close(compute({...costs, years:1}).bills.rego, 0);
  close(compute({...costs, gstPassedOn:false}).bills.rego, 720);
  close(compute({...costs, gstPassedOn:false}).bills.insurance, 2440);
  close(r.totals.cash, compute({}).totals.cash);
});

test('financing the premium never also packages year one, or adds to a quoted principal', () => {
  const base = compute({insuranceGST: 180});
  const r = compute({ firstIns:true, extras: 400, insuranceGST: 180 });
  close(r.financed, base.financed + 2260 + 400);
  close(r.bills.insurance * 5, 2260 * 4);
  close(r.totals.cash, base.totals.cash);
  const q = compute({ ...quote, quotePrincipal:r.financed, firstIns:true, insuranceGST:180, extras:400 });
  close(q.financed, r.financed);
  close(q.adjustment, 0);
  close(compute({ firstIns:true, years:1 }).bills.insurance, 0);
});

test('loan periods are independent of payroll, with deposit paid today and fees monthly', () => {
  const r = compute({loanPeriods:26, payPeriods:52});
  close(r.loanInstalment * 130, 72189.871516, .001);
  const z = compute({ loanRate:0, loanPeriods:52, loanFee:25, deposit:10000 });
  close(z.loanInstalment, 50000/260);
  close(z.totals.loan - z.totals.cash, 1500);
  close(compute({deposit:60000}).loanInterest,0);
});

test('present and end value reconcile, including lost super, cash-flow interest and resale', () => {
  const opts = {earnRate:6,superOnReduced:true,deposit:15000,loanPeriods:26,loanFee:30,firstIns:true,
    keepCar:true,oldValue:24000,oldEnd:12000,newEnd:22000,oldRun:6200,charging:'mix',extras:600};
  const r = compute(opts);
  const end = compute({...opts,valuation:'future'});
  const zero = compute({...opts,earnRate:0});
  const growth = factorAtEnd(r.input);
  for (const k of Object.keys(ownership(r))) close(ownership(end)[k],ownership(r)[k]*growth);
  close(ownership(zero).keep, 43000);
  close(end.superCost,r.superCost*growth);
  close(offsetSeries(r).at(-1), (end.savedAYear.vsCash - zero.savedAYear.vsCash)*5);
  for (const x of [r,end,zero]) close(Object.values(x.breakdown).reduce((a,b)=>a+b),x.savedAYear.vsLoan);
});

test('linked controls are validated and incompatible assumptions are rejected', () => {
  const input = fromQuery('deposit=65000&loanPeriods=13&charging=mix&solarShare=80&publicShare=40&targetRate=6.88&firstIns=true&valuation=future');
  assert.equal(input.loanPeriods, undefined);
  assert.equal(input.targetRate, 6.88);
  assert.equal(input.firstIns, true);
  assert.equal(input.valuation, 'future');
  assert.deepEqual(invalidFields(withDefaults(input)), {deposit:'badDeposit',solarShare:'badShares'});
  assert.deepEqual(invalidFields(withDefaults({ctp:1000,insuranceGST:500})),{ctp:'badCtp',insuranceGST:'badGST'});
});

test('both languages report the same benchmark, super, resale and scenario data', () => {
  for (const t of [zh,en]) {
    const out = results(compute(ev),t);
    assert.match(out.bench, /99\.2%/);
    assert.match(out.negotiation, /7,733/);
    assert.match(out.negotiation, /17\.71%/);
    const s = results(compute({...ev,superOnReduced:true}),t);
    for (const figure of ['3,816','11,051','7,235']) assert.ok(s.impact.includes(figure));
    const x = results(compute({...ev,keepCar:true,oldEnd:12000,newEnd:22000,earnRate:6,valuation:'future'}),t);
    assert.ok(x.ownership.includes(t.ui.d.keep));
    assert.ok(x.lead.includes(t.ui.d.future));
    assert.match(x.curve, /polyline/);
    assert.doesNotMatch(Object.values(x).join(''), /NaN|undefined|Infinity/);
  }
});
