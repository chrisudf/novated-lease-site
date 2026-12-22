// The finished pages: nothing missing, nothing left unfilled, both languages the same shape.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { pages } from '../build.mjs';
import { compute } from '../src/calc.mjs';
import { SOURCES } from '../src/rules.mjs';
import en from '../src/text/en.mjs';
import zh from '../src/text/zh.mjs';
import { readNumber, results } from '../src/view.mjs';

const app = await readFile(new URL('../src/app.mjs', import.meta.url), 'utf8');

// Every name in a text file, with the {values} each sentence uses.
function shape(node, path = '') {
  if (typeof node !== 'object') return [`${path}: ${[...new Set(node.match(/\{\w+\}/g))].sort()}`];
  return Object.entries(node).flatMap(([k, v]) => shape(v, `${path}.${k}`));
}

// Things that only show up when a value is missing or a sum went wrong.
const broken = (html) => html.match(/undefined|NaN|Infinity|\[object|\{\w+\}/g);

test('Chinese and English have the same parts and use the same values', () => {
  // Chinese says how often you are paid before the amount, English after it.
  const moved = /^\.out\.drop\.(label|unit)/;
  const list = (t) => shape(t).filter((x) => !moved.test(x));
  assert.deepEqual(list(zh), list(en));
});

test('every source has a name in both languages, and no name is left over', () => {
  assert.deepEqual(Object.keys(en.sources.items).sort(), Object.keys(SOURCES).sort());
});

for (const [path, html] of Object.entries(pages)) {
  // The JSON at the foot of the page holds the unfilled sentences for app.mjs.
  const visible = html.replace(/<script type="application\/json"[\s\S]*?<\/script>/, '');

  test(`${path}: nothing is missing or unfilled`, () => {
    assert.equal(broken(visible), null);
  });

  test(`${path}: ids are unique, and links, labels and scripts point at real ones`, () => {
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    const wanted = [
      ...[...html.matchAll(/(?:href="#|for="|aria-describedby=")([\w-]+)"/g)].map((m) => m[1]),
      ...[...app.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]),
    ];
    assert.deepEqual(wanted.filter((id) => !ids.includes(id)), []);
  });

  test(`${path}: every part of the results has a place on the page`, () => {
    const t = path.startsWith('zh') ? zh : en;
    for (const name of Object.keys(results(compute({}), t))) assert.match(html, new RegExp(` id="r-${name}"`));
  });
}

test('a study loan bill at tax time is shown even when the yearly total falls', () => {
  const r = compute({ price: 90000, salary: 170000, years: 1, help: true });
  assert.ok(r.helpExtra < 0 && r.taxTime.help > 5000);
  for (const t of [en, zh]) assert.ok(results(r, t).other.includes('$5,485'));
});

test('lease lengths the pay cannot cover are marked in the table', () => {
  const r = compute({ price: 40000, salary: 20000 });
  assert.equal(r.flags.unaffordable, false);
  for (const t of [en, zh]) assert.equal(results(r, t).terms.split(t.out.terms.tooMuch).length, 2);
});

test('typed numbers are read in the forms people use', () => {
  for (const text of ['60,000', '$60 000', '60，000', '６００００']) assert.equal(readNumber(text), 60000);
  for (const text of ['', ' ', 'abc']) assert.ok(Number.isNaN(readNumber(text)));
});

test('the results read properly for every kind of visitor', () => {
  const choices = {
    carType: ['ev', 'hybrid', 'petrol'],
    price: [5000, 60000, 85000, 120000, 400000],
    salary: [20000, 45000, 100000, 180000, 1000000],
    years: [1, 3, 5],
    signing: ['now', '2027', '2029'],
    you: [{}, { help: true, hospitalCover: false, superOnReduced: true, gstPassedOn: false, payPeriods: 52 }, { payPeriods: 12, km: 0, energy: 0, rego: 0, insurance: 0, service: 0, adminFee: 0, setupFee: 0, loanRate: 0 }],
  };
  const all = Object.entries(choices).reduce((rows, [k, values]) => rows.flatMap((row) => values.map((v) => (k === 'you' ? { ...row, ...v } : { ...row, [k]: v }))), [{}]);
  assert.equal(all.length, 2025);
  for (const input of all) {
    const r = compute(input);
    for (const t of [en, zh]) {
      const html = Object.values(results(r, t)).join('');
      assert.equal(broken(html), null, JSON.stringify(input));
      assert.doesNotMatch(html, /(left|width):-/, JSON.stringify(input));
    }
  }
});
