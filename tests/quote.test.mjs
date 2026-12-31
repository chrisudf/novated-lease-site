// The rate in a quote: how many payments, brokerage, and a rate too low to believe. The quotes here
// are made up. The expected rates were worked out separately, by discounting every payment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compute, leaseBalance } from '../src/calc.mjs';
import { accept, fromLink } from '../src/fields.mjs';
import { LOW_RATE, TERM_QUOTES } from '../src/rules.mjs';
import { observations } from '../src/market.mjs';
import { fill, money, results } from '../src/view.mjs';
import { pages } from '../build.mjs';
import en from '../src/text/en.mjs';
import zh from '../src/text/zh.mjs';

const near = (a, b, within = 0.001) => assert.ok(Math.abs(a - b) < within, `${a} vs ${b}`);
const two = { hasQuote: true, quoteUnit: 'rental', years: 2, setupFee: 0, quotePayment: 1390 };
const RATES = { all: 11.06448, twoOff: 7.55573, base: 8.51004, withFees: 11.77163 };
const show = (input, t) => results(compute(input), t);

test('a quote with no number of payments is read as one every month, and says what two months off would do', () => {
  const blank = compute(two);
  near(blank.input.rate, RATES.all);
  assert.equal(blank.input.rate, compute({ ...two, quoteCount: 24 }).input.rate);
  near(blank.quote.deferred, RATES.twoOff);
  near(blank.quote.deferred, compute({ ...two, quoteCount: 22 }).input.rate, 1e-6);
  near(blank.rentals, 1390 * 24, 0.01);
  // A budget is the same money however many payments it is spread over.
  const budget = { ...two, quoteUnit: '12' };
  near(compute(budget).quote.deferred, compute({ ...budget, quoteCount: 22 }).input.rate, 1e-6);
  for (const t of [en, zh]) {
    const o = t.out.quote;
    const note = fill(o.noteDeferred, { rate: +blank.quote.deferred.toFixed(2) });
    assert.ok(show(two, t).quote.includes(fill(o.note, { n: 24 })) && show(two, t).quote.includes(note));
    assert.ok(!show({ ...two, quoteCount: 24 }, t).quote.includes(note));
  }
  // The quick estimate still follows the survey.
  near(compute({ years: 2 }).rentals, compute({ years: 2 }).payment * 22, 1e-6);
});

test('brokerage is a cost in the rate, however the amount financed was given', () => {
  const left = compute({ ...two, brokerage: 2000 });
  const printed = compute({ ...two, brokerage: 2000, quotePrincipal: left.financed + 2000 });
  for (const r of [left, printed]) {
    near(r.quote.rate, RATES.all);
    near(r.quote.base, RATES.base);
    near(r.quote.withFees, RATES.withFees);
    assert.equal(r.brokerage, 2000);
    near(r.adjustment, 0, 1e-6);
  }
  assert.deepEqual(left.totals, compute(two).totals);
  near(printed.totals.novated, left.totals.novated, 1e-6);
  // None at all: the two rates are one.
  const none = compute({ ...two, brokerage: 0 });
  near(none.quote.base, none.quote.rate, 1e-6);
  // Without a quote it changes nothing.
  assert.deepEqual(compute({ brokerage: 2000 }).totals, compute({}).totals);
  // Ending early: the balance is on everything borrowed.
  near(left.leaving.owed[0].least, leaseBalance(1390, left.residual, 24, left.quote.base, 12, 0) * 1.1, 0.01);
});

test('an amount financed with no brokerage beside it is not called cheap', () => {
  const { financed } = compute(two);
  const input = { ...two, quotePrincipal: financed + 2000 };
  assert.ok(compute(input).input.rate < TERM_QUOTES[2].middle);
  for (const t of [en, zh]) {
    const o = t.out.quote;
    const words = (key) => o[key].split('{')[0];
    const unsure = show(input, t);
    for (const part of ['quote', 'bench']) assert.ok(unsure[part].includes(o.noBrokerage), part);
    assert.ok(!unsure.quote.includes(words('cheap')) && !unsure.quote.includes(words('less')));
    assert.ok(unsure.quote.includes(o.rates.unsure) && unsure.quote.includes(o.rates.ask));
    // Dear is dear either way, and saying how much brokerage there is settles it.
    const dear = show({ ...input, quotePayment: 1700 }, t).quote;
    assert.ok(dear.includes(words('dear')) && dear.includes(o.noBrokerage));
    for (const brokerage of [0, 2000]) assert.ok(!show({ ...input, brokerage }, t).quote.includes(o.noBrokerage));
    // The finance adds up line by line, and the brokerage is not counted as interest twice.
    const r = compute({ ...input, brokerage: 2000 });
    const { workings, parts } = results(r, t);
    assert.ok(workings.includes(money(financed + 2000)) && workings.includes(money(r.leaseInterest - 2000)));
    assert.ok(parts.includes(fill(o.inInterest, { sum: '$2,000' })));
    // More brokerage than the payments leave room for.
    assert.ok(show({ ...two, brokerage: 20000 }, t).quote.includes(o.rates.baseOdd));
  }
});

test('a rate that quotes do not reach is to be checked, not called cheap', () => {
  const all = Object.values(observations).flatMap((list) => list.filter((_, n) => n % 2));
  assert.equal(all.length, 833);
  assert.equal(all.filter((rate) => rate < LOW_RATE * 100).length, 1);
  for (const t of [en, zh]) {
    const o = t.out.quote;
    const text = fill(o.tooLow, { lowRate: LOW_RATE });
    const low = show({ ...two, quotePayment: 1210 }, t);
    for (const part of ['quote', 'rated', 'notices', 'bench']) assert.ok(low[part].includes(text), part);
    assert.ok(!low.quote.includes(o.cheap.split('{')[0]));
    const fine = show(two, t);
    for (const part of ['quote', 'rated', 'notices', 'bench']) assert.ok(!fine[part].includes(text), part);
    // An estimate at a low rate is the visitor's own choice.
    assert.ok(!show({ rate: 3 }, t).notices.includes(text));
  }
});

test('the new field is in the form, and a link carries it', async () => {
  assert.equal(accept('brokerage', '0'), 0);
  assert.equal(accept('brokerage', '20,001'), undefined);
  assert.equal(fromLink('#calculator?brokerage=2000').brokerage, 2000);
  for (const page of ['index.html', 'zh/index.html']) {
    const html = pages[page];
    assert.match(html, /<input id="brokerage"/);
    assert.match(html, /<input id="quoteCount"[^>]*placeholder="[^"]*60"/);
    assert.match(html, /"countEmpty":"[^"]*\{n\}"/);
  }
  assert.match(await readFile(new URL('../src/app.mjs', import.meta.url), 'utf8'), /\$\('quoteCount'\)\.placeholder/);
});

test('wherever a median is given, the page says that brokerage is in it', () => {
  for (const [t, word, page] of [[en, /brokerage/, 'index.html'], [zh, /佣金/, 'zh/index.html']]) {
    const { lite, d } = t.ui;
    for (const text of [lite.medianBasis, lite.typedBasis, lite.rateCaution, d.source, d.targetHint, t.out.quote.scale]) assert.match(text, word);
    for (const part of ['nearby', 'bench']) assert.match(show({}, t)[part], word);
    assert.match(show(two, t).quote, word);
    assert.ok(pages[page].includes(lite.medianBasis));
  }
});
