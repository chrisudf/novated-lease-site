// What the result card, the bar on a phone and the table of saved plans say.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { pages } from '../build.mjs';
import { budget, compute } from '../src/calc.mjs';
import { CHOICES, RANGES } from '../src/fields.mjs';
import en from '../src/text/en.mjs';
import zh from '../src/text/zh.mjs';
import { CLOSE, money, planDifferences, planGap, planNotes, results } from '../src/view.mjs';

const app = await readFile(new URL('../src/app.mjs', import.meta.url), 'utf8');
const dollars = (html) => [...html.matchAll(/\$([\d,]+)/g)].map((m) => Number(m[1].replaceAll(',', '')));

test('only the switch changes what the lease is compared with', () => {
  assert.ok(!/changed\.comparison\s*=/.test(app));
});

test('the parts of the budget on the card add up, and those that are nil are left out', () => {
  for (const [input, rows] of [[{}, 2], [{ help: true, hospitalCover: false }, 3], [{ charging: 'actual', actualEnergy: 3000 }, 3], [{ payPeriods: 12, years: 1 }, 2]]) {
    const r = compute(input);
    for (const t of [en, zh]) {
      const { lead } = results(r, t);
      const parts = [...lead.matchAll(/<dd>(.*?)<\/dd>/g)].flatMap((m) => dollars(m[1]));
      assert.equal(parts.length, rows);
      assert.equal(parts.reduce((a, b) => a + b, 0), budget(r).total);
      assert.match(lead, /<details class="budget"><summary>/); // closed until asked for
      assert.ok(lead.match(/<summary>(.*?)<\/summary>/)[1].includes(money(budget(r).total)));
    }
  }
});

test('a gap under 2% of the total is not shown as a saving or a loss', () => {
  // Find the lease rate where the example breaks even with cash, then step to either side of it.
  const gap = (rate) => { const { totals } = compute({ rate }); return totals.cash - totals.novated; };
  let [low, high] = [0, 40];
  for (let n = 0; n < 40; n++) { const mid = (low + high) / 2; if (gap(mid) > 0) low = mid; else high = mid; }
  for (const t of [en, zh]) {
    for (const [rate, kind] of [[low - 2, 'saving'], [low - 0.1, 'even'], [low + 0.1, 'even'], [low + 2, 'extra']]) {
      const r = compute({ rate });
      assert.equal(Math.abs(gap(rate)) < r.totals.cash * CLOSE, kind === 'even');
      const out = results(r, t);
      assert.ok(out.lead.includes(`<strong class="${kind}">`), `${t.code} ${rate}`);
      assert.equal(out.mini.includes(t.ui.about), kind === 'even');
      assert.equal(out.impact.includes(t.ui.d.close), kind === 'even');
    }
  }
});

test('the bar on a phone leads to what has to be filled in, or to the results', () => {
  for (const [input, go] of [
    [{}, 'results'],
    [{ hasQuote: true }, 'quotePayment'],
    [{ hasQuote: true, quotePayment: 1 }, 'quotePayment'],
    [{ hasQuote: true, quotePayment: 1000, quoteResidual: 100000 }, 'quoteResidual'],
    [{ hasQuote: true, quotePayment: 1000, quoteCount: 12 }, 'quoteCount'],
    [{ hasQuote: true, quotePayment: 1000, quoteUnit: 'rental' }, 'r-quote'],
    [{ price: 150000, salary: 20000 }, 'price'],
  ]) {
    for (const t of [en, zh]) assert.equal(results(compute(input), t).go, go, JSON.stringify(input));
    for (const html of Object.values(pages)) assert.ok(html.includes(` id="${go}"`), go);
  }
});

test('the gap between two quotes is split into parts that add up to it', () => {
  const base = { hasQuote: true, quoteUnit: 'rental', quotePayment: 1000 };
  const best = compute(base);
  for (const change of [{ quotePayment: 1100 }, { setupFee: 1500, quotePayment: 1020 }, { quoteResidual: 20000 }, { quotePrincipal: 58000, quotePayment: 1080 }, { adminFee: 900 }]) {
    for (const same of [{}, { carType: 'petrol' }, { earnRate: 6 }, { gstPassedOn: false, superOnReduced: true }]) {
      const [a, b] = [compute({ ...base, ...same }), compute({ ...base, ...same, ...change })];
      assert.deepEqual(planDifferences([a, b]), []);
      const parts = Object.values(planGap(b, a)).reduce((x, y) => x + y, 0);
      assert.equal(parts, Math.round(b.totals.novated) - Math.round(a.totals.novated));
      // Before rounding as well: nothing is hidden in a part that was only made to fit.
      const exact = Object.keys(a.breakdown).reduce((s, k) => s + (a.breakdown[k] - b.breakdown[k]) * 5, 0);
      assert.ok(Math.abs(exact - (b.totals.novated - a.totals.novated)) < 0.01);
    }
  }
  assert.ok(planGap(compute({ ...base, quotePayment: 1100 }), best).interest > 0);
  assert.equal(planNotes([best], en), '');
});

test('plans for different cars or people say what differs instead', () => {
  const list = [compute({}), compute({ price: 70000, salary: 150000 })];
  assert.deepEqual(planDifferences(list), ['price', 'salary']);
  for (const t of [en, zh]) for (const k of ['price', 'salary']) assert.ok(planNotes(list, t).includes(t.ui.d.differ[k]));
  for (const [input, key] of [[{ carType: 'petrol' }, 'carType'], [{ years: 3 }, 'term'], [{ insurance: 3000 }, 'running'], [{ help: true }, 'personal'],
    [{ gstPassedOn: false }, 'policy'], [{ earnRate: 6 }, 'offset'], [{ loanRate: 1.2 }, 'loan']]) {
    assert.ok(planDifferences([compute({}), compute(input)]).includes(key), key);
  }
});

test('a link leaves out what the visitor earns and owes unless they tick the box', () => {
  const names = [...app.match(/const PERSONAL = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  for (const name of names) assert.ok(name in RANGES || name in CHOICES, name);
  for (const name of ['salary', 'partner', 'children', 'helpBalance', 'hospitalCover']) assert.ok(names.includes(name), name);
  for (const html of Object.values(pages)) assert.match(html, /<input type="checkbox" id="share-personal"(?![^>]*checked)/);
});

test('the colour of a result close to break-even stays on the result card', async () => {
  // Two-column layouts are called .even as well, and a white .even once hid the text in them.
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.headline \.even \{ color/);
  assert.doesNotMatch(css, /^\s*\.even \{[^}]*color/m);
});
