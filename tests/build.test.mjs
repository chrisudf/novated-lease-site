// The finished pages: nothing missing, nothing left unfilled, both languages the same shape.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { assets, files, pages } from '../build.mjs';
import { verdict } from '../check-links.mjs';
import { compute } from '../src/calc.mjs';
import { CHOICES, RANGES, accept, fromLink, fromQuery, readNumber } from '../src/fields.mjs';
import { CHECKED, PARENTAL_PAY, REVIEW_BY, SOURCES } from '../src/rules.mjs';
import en from '../src/text/en.mjs';
import zh from '../src/text/zh.mjs';
import { fill, results } from '../src/view.mjs';

const read = (file) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const app = await read('app.mjs');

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

test('the weekly check only calls a source gone when its site says so', () => {
  for (const status of [200, 204, 301, 304]) assert.equal(verdict(status), 'ok');
  for (const status of [404, 410, 400]) assert.equal(verdict(status), 'broken');
  // Turned away, or the site is having a bad day: neither says the page has gone.
  for (const status of [401, 403, 429, 500, 503]) assert.equal(verdict(status), 'unsure');
  for (const url of Object.values(SOURCES)) assert.equal(new URL(url).protocol, 'https:');
});

test('every source has a name in both languages, and no name is left over', () => {
  assert.deepEqual(Object.keys(en.sources.items).sort(), Object.keys(SOURCES).sort());
});

test('both pages give the income limits for Parental Leave Pay that are in the rules', () => {
  const shown = (n) => `$${n.toLocaleString('en-AU')}`;
  for (const [path, html] of Object.entries(pages)) {
    for (const limit of Object.values(PARENTAL_PAY)) assert.ok(html.includes(shown(limit)), `${path} ${limit}`);
  }
  // The income those limits are tested against, for the example: taxable income plus the reportable amount.
  const r = compute({});
  assert.equal(Math.round(r.incomeTest.after), Math.round(r.taxable + r.reportable));
  assert.ok(pages['index.html'].includes(shown(Math.round(r.incomeTest.after))));
});

test('Division 293 tax is mentioned only to someone it reaches', () => {
  for (const t of [en, zh]) {
    const shown = (input) => results(compute(input), t);
    assert.ok(!shown({}).notices.includes('293') && !shown({}).other.includes('293'));
    assert.ok(shown({ salary: 220000 }).notices.includes('$250,000'));
    assert.ok(shown({ salary: 220000 }).other.includes('+$247'));
    // Lower with a petrol car: a line under the other effects, and no notice.
    assert.ok(!shown({ salary: 240000, carType: 'petrol' }).notices.includes('293'));
    assert.ok(shown({ salary: 240000, carType: 'petrol' }).other.includes('−$1,000'));
  }
});

test('every module the browser asks for is copied to the site', async () => {
  for (const file of files.filter((x) => x.endsWith('.mjs'))) {
    const wanted = [...(await read(file)).matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1]);
    assert.deepEqual(wanted.filter((x) => !files.includes(x)), [], file);
  }
});

test('each page loads its style, icon, font and script from the one folder named after their contents', () => {
  assert.match(assets, /^a-[0-9a-f]{8}\/$/);
  for (const [path, html] of Object.entries(pages)) {
    const loaded = [...html.matchAll(/(?:href|src)="([^"#]+\.(?:css|svg|mjs|woff2))"/g)].map((m) => m[1]);
    const root = (path.includes('/') ? '../' : '') + assets;
    assert.deepEqual(loaded, ['icon.svg', 'fonts/overpass-latin.woff2', 'style.css', 'app.mjs'].map((file) => root + file), path);
  }
});

test('nothing is loaded from another site, so a visit is not reported to anyone', async () => {
  // Links to sources are for the visitor to follow. Everything the browser fetches by itself is ours.
  for (const html of Object.values(pages)) assert.doesNotMatch(html, /<(?:link|script|img|iframe|source)\b[^>]*(?:href|src)="(?:https?:)?\/\//);
  const style = await read('style.css');
  assert.doesNotMatch(style, /url\((?!["']?fonts\/)/);
  assert.doesNotMatch(style + app, /@import|https?:\/\/(?!www\.w3\.org)/);
  // The font the style sheet names is one of the files that are copied, with its licence.
  const font = style.match(/url\(([^)]+)\)/)[1];
  assert.ok(files.includes(font) && files.includes('fonts/OFL.txt'));
  assert.equal((await readFile(new URL(`../src/${font}`, import.meta.url))).subarray(0, 4).toString(), 'wOF2');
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
      ...[...html.matchAll(/(?:href="#|for="|aria-describedby=")([\w -]+)"/g)].flatMap((m) => m[1].split(' ')),
      ...[...app.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]),
    ];
    assert.deepEqual(wanted.filter((id) => !ids.includes(id)), []);
  });

  test(`${path}: every part of the results has a place on the page`, () => {
    const t = path.startsWith('zh') ? zh : en;
    const { go, ...parts } = results(compute({}), t); // go is where the bar on a phone leads
    for (const name of Object.keys(parts)) assert.match(html, new RegExp(` id="r-${name}"`));
  });

  test(`${path}: every number field has a place for its error, and says what it accepts`, () => {
    for (const name of Object.keys(RANGES)) {
      const field = html.match(new RegExp(`<input id="${name}"[^>]*>`))[0];
      assert.match(field, new RegExp(`aria-describedby="[^"]*${name}-error"`));
      assert.match(field, / data-range="[^"]*\d[^"]*"/);
      assert.match(html, new RegExp(`<small class="error" id="${name}-error" role="alert"></small>`));
    }
  });

  test(`${path}: the form has every field that a link can carry`, () => {
    const names = new Set([...html.matchAll(/<(?:input|select)[^>]* name="(\w+)"/g)].map((m) => m[1]));
    assert.deepEqual([...names].sort(), ['start', ...Object.keys(RANGES), ...Object.keys(CHOICES)].sort());
  });
}

test('the date on the page is the day the rules were checked', () => {
  const [year, month, date] = CHECKED.split('-').map(Number);
  assert.match(pages['index.html'], new RegExp(`Checked on ${date} [A-Z][a-z]+ ${year}\\.`));
  assert.ok(pages['zh/index.html'].includes(`${year} 年 ${month} 月 ${date} 日核对`));
  // On paper there is no menu and no list of sources, so the sheet says where and when it is from.
  for (const html of Object.values(pages)) assert.match(html, /<p class="printed">[^<]*\d{4}[^<]*<\/p>/);
});

test('the rules are not overdue for another look', () => {
  assert.ok(CHECKED < REVIEW_BY);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' });
  assert.ok(today < REVIEW_BY, `Something in src/rules.mjs was due to change on ${REVIEW_BY}. See "When the rules change" in README.md, then move REVIEW_BY.`);
});

test('both pages say who runs the site, that they have no ties to the industry, and how to reach them', () => {
  for (const [path, html] of Object.entries(pages)) {
    const t = path.startsWith('zh') ? zh : en;
    const part = html.slice(html.indexOf('id="about"'), html.indexOf('<footer'));
    assert.ok(part.includes('href="https://nomad403.cc"') && part.includes('href="mailto:cheng@nomad403.cc"'));
    assert.ok(part.includes(t.about.interestText));
  }
});

test('the note that this is not advice sits under the results as well as in the footer', () => {
  for (const [path, html] of Object.entries(pages)) {
    const t = path.startsWith('zh') ? zh : en;
    assert.equal(html.split(t.footer.text).length, 3);
    assert.ok(html.indexOf(t.footer.text) < html.indexOf('id="risks"'));
  }
});

test('a study loan bill at tax time is shown even when the yearly total falls', () => {
  const r = compute({ price: 90000, salary: 170000, years: 1, help: true });
  assert.ok(r.helpExtra < 0 && r.taxTime.help > 5000);
  for (const t of [en, zh]) assert.ok(results(r, t).other.includes('$5,481'));
});

test('what the headline leaves out is said above the results', () => {
  const said = (input, t) => results(compute(input), t).notices;
  for (const t of [en, zh]) {
    // The example's own income passes $105,000 once the reportable amount is added.
    assert.ok(said({}, t).includes('$105,248'));
    assert.ok(!said({ salary: 150000 }, t).includes('$155'));
    // A study loan and no hospital cover: both are settled at tax time.
    assert.ok(said({ help: true, hospitalCover: false }, t).includes('$4,279'));
    // $1,461 under the threshold on a guess of $4,800 for on-road costs.
    assert.ok(said({ price: 95000 }, t).includes('$1,461') && said({ price: 95000 }, t).includes('$4,800'));
    assert.ok(said({ price: 97000 }, t).includes('$439'));
    assert.ok(results(compute({ earnRate: 6 }), t).totals.includes('6%'));
    assert.ok(results(compute({comparison: 'loan'}), t).terms.includes('$23,443'));
    assert.ok(results(compute({}), t).terms.includes('$11,152'));
  }
});

test('fringe benefits tax that after-tax payments cannot clear is pointed out, with the other method', () => {
  const cheap = compute({ carType: 'petrol', km: 0, insurance: 0, service: 0, rego: 0, rate: 3 });
  assert.equal(Math.round(cheap.fbt), 1073);
  for (const t of [en, zh]) {
    assert.ok(results(cheap, t).notices.includes('$1,073') && results(cheap, t).notices.includes('operating cost method'));
    for (const carType of ['ev', 'hybrid', 'petrol']) assert.ok(!results(compute({ carType }), t).notices.includes('operating cost method'));
  }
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

test('a shared link brings back the numbers it was made from', () => {
  const changed = { hasQuote: true, quotePayment: 446.35, carType: 'petrol', price: 71000, years: 3, payPeriods: 12, signing: '2029', help: true, gstPassedOn: false };
  assert.deepEqual(fromQuery(new URLSearchParams(changed).toString()), changed);
  assert.deepEqual(fromQuery(''), {});
});

test('a link can only set known fields, to values the form would take', () => {
  assert.deepEqual(fromQuery('price=1&salary=abc&years=9&carType=<img src=x>&help=1&toString=1&__proto__=1&onRoadShare=2&rate=9.5'), { rate: 9.5 });
  assert.equal(accept('price', '60，000'), 60000);
  assert.equal(accept('price', '400001'), undefined);
  assert.equal(accept('years', '5'), 5);
  assert.equal(accept('years', ''), undefined);
});

test('the rate in a quote is placed among the others', () => {
  const quote = (quotePayment, t) => results(compute({ hasQuote: true, quotePayment, quoteUnit: '26', quoteCount: 58 }), t).quote;
  for (const t of [en, zh]) {
    assert.ok(quote(446.35, t).includes(t.out.quote.title.replace('{rate}', '9.7')));
    for (const [payment, key] of [[425, 'cheap'], [440, 'less'], [444.85, 'same'], [446.35, 'more'], [455, 'more'], [480, 'dear']]) {
      assert.ok(quote(payment, t).includes(t.out.quote[key].split('{')[0]), `${payment}: ${key}`);
    }
  }
});

test('the rate in a quote is also said where the quote was typed', () => {
  const rated = (input, t) => results(compute({ hasQuote: true, quoteUnit: '26', quoteCount: 58, ...input }), t).rated;
  for (const t of [en, zh]) {
    assert.equal(results(compute({}), t).rated, '');
    // The box is there before the rate is, so that the fields under it do not jump.
    assert.ok(rated({}, t).includes(t.ui.rateHere) && !rated({}, t).includes('class="bad"'));
    assert.equal(rated({ quotePayment: 446.35 }, t), t.out.quote.title.replace('{rate}', '9.7'));
    assert.ok(rated({ quotePayment: 1000, quoteResidual: 100 }, t).includes('class="bad"'));
    // The price typed where the residual goes.
    const slip = results(compute({ hasQuote: true, quotePayment: 446.35, quoteResidual: 60000 }), t);
    assert.ok(slip.rated.includes(t.out.notices.highResidual) && slip.notices.includes(t.out.notices.highResidual));
  }
});

test('a number of payments turns the payment on the quote into a monthly one', () => {
  for (const t of [en, zh]) {
    const out = (input) => results(compute({ hasQuote: true, years: 3, ...input }), t);
    const good = out({ quotePayment: 1300, quoteCount: 35 }).quote;
    assert.ok(good.includes(fill(t.out.quote.noteCount, { n: 35 })) && !good.includes(t.out.quote.note));
    const odd = fill(t.out.quote.countOdd, { rate: 9.7 });
    for (const part of ['quote', 'rated']) assert.ok(out({ quotePayment: 1300, quoteCount: 58 })[part].includes(odd));
    // The hint about a payment that does not fit names the month, not the pay.
    assert.ok(out({ quotePayment: 20000, quoteCount: 35 }).quote.includes(fill(t.out.quote.odd, { per: t.per[12], rate: 9.7 })));
  }
  assert.equal(accept('quoteCount', '35'), 35);
  assert.equal(accept('quoteCount', '35.5'), undefined);
  assert.ok(!pages['index.html'].match(/id="quoteCount-row">.*?<\/span>/s)[0].includes('$'));
});

test('only a link to the calculator with a number in it replaces what was entered', () => {
  assert.deepEqual(fromLink('#calculator?price=71000&years=3'), { price: 71000, years: 3 });
  for (const hash of ['', '#calculator', '#calculator?', '#calculator?price=1', '#faq?price=71000', '#faq?', '?price=71000']) {
    assert.equal(fromLink(hash), undefined, hash);
  }
});

test('the Chinese page carries the questions in English, for copying to an employer or a leasing company', () => {
  const carried = (html) => [...html.matchAll(/<input type="checkbox" data-en="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(carried(pages['zh/index.html']), en.ask.groups.flatMap((g) => g.items));
  assert.deepEqual(carried(pages['index.html']), []);
});

test('the table of signing dates follows the same rule as the calculator', () => {
  for (const html of Object.values(pages)) {
    const table = html.match(/<table class="plain dates">[\s\S]*?<\/table>/)[0];
    const shares = [...table.matchAll(/<td>(\d+)%<\/td>/g)].map((m) => Number(m[1]));
    assert.deepEqual(shares, [0, 0, 15, 0, 15, 15, 20, 20, 20, 20, 20, 20]);
  }
});

test('the worked saving adds up to the headline, and to the loan figure beside it', () => {
  const r = compute({});
  const dollars = (n) => `$${Math.round(n).toLocaleString('en-AU')}`;
  for (const html of Object.values(pages)) {
    const part = html.slice(html.indexOf('id="worth"'), html.indexOf('id="fit"'));
    const cells = [...part.matchAll(/<td[^>]*>([^<]*\d[^<]*)<\/td>/g)].map((m) => Number(m[1].replace(/[−–]/, '-').replace(/[^\d-]/g, '')));
    assert.equal(cells.length, 7);
    const total = cells.pop();
    assert.equal(cells.reduce((a, b) => a + b), total);
    assert.equal(total, Math.round(r.totals.cash - r.totals.novated));
    assert.ok(cells.slice(0, 3).every((n) => n > 0) && cells.slice(3).every((n) => n < 0));
    assert.ok(part.includes(`${r.input.rate}%`));
    assert.ok(part.includes(dollars(r.totals.loan - r.totals.novated)));
  }
});

test('the answer about a cheap car loan holds for both kinds of car', () => {
  const ahead = (carType, loanRate) => {
    const { totals } = compute({ carType, loanRate });
    return totals.loan - totals.novated;
  };
  // The words say that the electric lease wins even against a free loan, and that the petrol one loses.
  assert.ok(ahead('ev', 0) > 0);
  assert.ok(ahead('petrol', 1.2) < 0);
  for (const [t, html] of [[en, pages['index.html']], [zh, pages['zh/index.html']]]) {
    const { q } = t.faq.items[1];
    const answer = html.split(`<summary>${q}</summary><p>`)[1].split('</p>')[0];
    for (const n of [ahead('ev', 1.2), ahead('ev', 0), -ahead('petrol', 1.2)]) {
      assert.ok(answer.includes(`$${Math.round(n).toLocaleString('en-AU')}`), `${t.code}: ${n}`);
    }
    // The break-even rate is rounded to a tenth, so the lease loses just below it and wins just above.
    const even = Number(answer.match(/(?:above about|高于约) ([\d.]+)%/)[1]);
    assert.ok(ahead('petrol', even - 0.06) < 0 && ahead('petrol', even + 0.06) > 0, `${t.code}: ${even}`);
    // The way to the field is given by the names on the page.
    for (const name of [t.calc.comparison.loan, t.calc.loanRate.label]) assert.ok(answer.toLowerCase().includes(name.toLowerCase()), name);
  }
});

test('the car loan rate still belongs to the form when it moves beside the result', () => {
  for (const html of Object.values(pages)) {
    assert.match(html, /<input id="loanRate"[^>]* form="form"/);
    assert.ok(html.includes('<div id="loan-slot"></div>'));
    assert.equal(html.split('id="loanRate-row"').length, 2);
  }
});

test('the petrol example adds up', () => {
  for (const html of Object.values(pages)) {
    const part = html.slice(html.indexOf('id="fbt"'), html.indexOf('class="plain dates"'));
    const [price, benefit, tax, left] = [...part.matchAll(/<td>\$([\d,]+)<\/td>/g)].map((m) => Number(m[1].replaceAll(',', '')));
    assert.equal(price, 57000);
    assert.equal(benefit, price * 0.2);
    assert.equal(tax, Math.round(benefit * 2.0802 * 0.47));
    assert.equal(left, 0);
  }
});

test('the results read properly for every kind of visitor', () => {
  const choices = {
    carType: ['ev', 'hybrid', 'petrol'],
    price: [5000, 60000, 85000, 120000, 400000],
    salary: [20000, 45000, 100000, 180000, 1000000],
    years: [1, 3, 5],
    signing: ['now', '2027', '2029'],
    you: [{}, { hasQuote: true }, { hasQuote: true, quotePayment: 446 }, { hasQuote: true, quoteResidual: 100000 }, { hasQuote: true, quotePayment: 1300, quoteCount: 35 }, { hasQuote: true, quoteUnit: 'rental', quotePayment: 1100, quotePrincipal: 60000, brokerage: 2000 }, { help: true, hospitalCover: false, superOnReduced: true, gstPassedOn: false, payPeriods: 52 }, { payPeriods: 12, km: 0, energy: 0, rego: 0, insurance: 0, service: 0, adminFee: 0, setupFee: 0, loanRate: 0 }],
  };
  const all = Object.entries(choices).reduce((rows, [k, values]) => rows.flatMap((row) => values.map((v) => (k === 'you' ? { ...row, ...v } : { ...row, [k]: v }))), [{}]);
  assert.equal(all.length, 5400);
  for (const input of all) {
    const r = compute(input);
    for (const t of [en, zh]) {
      const html = Object.values(results(r, t)).join('');
      assert.equal(broken(html), null, JSON.stringify(input));
      assert.doesNotMatch(html, /(left|width):-/, JSON.stringify(input));
    }
  }
});

test('the Lite page starts with the five main inputs and keeps advanced sections closed', () => {
  for (const html of Object.values(pages)) {
    const quick = html.slice(html.indexOf('<form id="form"'), html.indexOf('<details id="assumptions"'));
    const estimate = quick.slice(0, quick.indexOf('id="quote-fields"'));
    const primary = [...new Set([...estimate.matchAll(/ name="(\w+)"/g)].map(x => x[1]))];
    assert.deepEqual(primary, ['hasQuote', 'carType', 'price', 'salary', 'years', 'rateMode', 'rate']);
    assert.match(quick, /id="quote-fields" hidden/);
    for (const id of ['assumptions', 'calculation-details', 'scenarios']) {
      const tag = html.match(new RegExp(`<details [^>]*id="${id}"[^>]*>`))[0];
      assert.doesNotMatch(tag, /\bopen\b/);
    }
    assert.match(html, /name="comparison" value="cash" checked/);
    assert.ok(html.indexOf('id="r-threshold"') < html.indexOf('id="calculation-details"'));
    assert.ok(html.indexOf('id="market"') > html.indexOf('id="calculation-details"'));
    const menu = html.match(/<nav id="menu".*?<\/nav>/)[0];
    assert.equal(menu.match(/href=/g).length, 4);
  }
});

test('the short result uses the selected break-even rate and flags policy reversals', () => {
  for (const t of [zh, en]) {
    const cash = results(compute({}), t);
    assert.match(cash.lead, /11,152/);
    assert.match(cash.threshold, /17\.71%/);
    assert.equal(cash.warning, '');
    const loan = results(compute({comparison:'loan'}), t);
    assert.match(loan.lead, /23,443/);
    assert.match(loan.threshold, /26\.08%/);
    const high = results(compute({rate:15}),t);
    assert.match(high.warning, /href="#r-checks"/);
    assert.match(high.nearby, /9\.3%/);
    assert.match(high.negotiation, /7,733/);
    assert.equal(results(compute({hasQuote:true}),t).threshold, undefined);
  }
});

test('the rate disclosure starts collapsed and links to the study in both languages', () => {
  for (const [file, t] of [['index.html', en], ['zh/index.html', zh]]) {
    const html = pages[file];
    assert.ok(html.includes('aria-controls="rate-info-panel" aria-expanded="false"'));
    const source = html.split('<div id="rate-info-panel" hidden>')[1].split('</div>')[0];
    assert.ok(source.includes(t.ui.lite.rateCaution));
    assert.ok(source.includes(SOURCES.rates));
    assert.match(source, /476.*9\.6%/);
  }
});

test('the cash total says that it includes running costs, and its two parts add up', () => {
  for (const [name, title] of [['index.html', 'including running costs'], ['zh/index.html', '含养车费']]) {
    const part = pages[name].split('id="r-totals-title"')[1].split('</ul>')[0];
    assert.ok(part.includes(title), name);
    const [, total, split] = part.match(/<em>([^<]+)<\/em><small>(.*?)<\/small>/);
    const [price, running] = split.match(/\$[\d,]+/g).map((x) => Number(x.replace(/[$,]/g, '')));
    assert.equal(price + running, Number(total.replace(/[$,]/g, '')), name);
  }
});

test('every running cost is set in the section that the cash and loan totals link to', () => {
  for (const name of ['index.html', 'zh/index.html']) {
    assert.equal(pages[name].split('<a href="#vehicle-settings">').length, 3, name);
    const section = pages[name].split('id="vehicle-settings"')[1].split('</section>')[0];
    for (const field of ['km', 'energy', 'insurance', 'service', 'rego']) assert.ok(section.includes(`name="${field}"`), `${name}: ${field}`);
  }
});

test('the parts of all three totals add up, and are left out with an offset rate', () => {
  const read = (text) => [...text.matchAll(/(− )?\$([\d,]+)/g)].map((m) => (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, '')));
  const parts = (input, t) => [...Object.values(results(compute(input), t)).join('')
    .matchAll(/<em>([^<]+)<\/em><small>(<span class="parts">.*?)<\/small>/g)].map((m) => [read(m[1])[0], read(m[2]), m[2]]);
  for (const t of [en, zh]) {
    for (const input of [{}, { price: 62918 }, { price: 62918, loanFee: 10, deposit: 5000, years: 3 }, { loanRate: 0 },
      { carType: 'petrol', years: 1 }, { superOnReduced: true }, { charging: 'actual', actualEnergy: 300 }]) {
      const rows = parts(input, t);
      const more = input.superOnReduced || input.charging ? 1 : 0;
      assert.deepEqual(rows.map((x) => x[1].length).sort(), more ? [2, 3, 3] : [2, 2, 3], JSON.stringify(input));
      for (const [total, amounts] of rows) assert.equal(amounts.reduce((a, b) => a + b), total, JSON.stringify(input));
      assert.equal(rows.some((x) => x[2].includes(t.out.totals.interestFees)), Boolean(input.loanFee));
    }
    assert.equal(parts({ earnRate: 6 }, t).length, 0);
  }
});

test('the lease total is pay plus the residual, and names anything else that is in it', () => {
  for (const t of [en, zh]) {
    const { charging, residual } = t.out.totals;
    const [pay, payHelp] = [t.out.totals.pay, t.out.totals.payHelp].map((x) => fill(x, { years: 5 }));
    const { super: lost, surcharge } = t.out.parts;
    const others = (input) => {
      const out = results(compute(input), t);
      const row = out.totals.split(t.out.totals.novated)[1].match(/<small><span class="parts">(.*?)<\/span> <\/small>/)[1];
      const labels = [...row.matchAll(/<span>(.*?) <strong>/g)].map((m) => m[1]);
      // The last part is the residual that the top of the results shows.
      assert.ok(out.lead.includes(row.match(/\+ (\$[\d,]+)<\/strong><\/span>$/)[1]), JSON.stringify(input));
      return [labels, row];
    };
    assert.deepEqual(others({})[0], [pay, residual]);
    assert.ok(others({})[1].includes('$55,288'));
    // A study loan is paid off more slowly with a lease, so the drop in pay on a payslip is smaller.
    assert.deepEqual(others({ help: true })[0], [payHelp, residual]);
    assert.deepEqual(others({ years: 2 })[0], [fill(t.out.totals.pay, { years: 2 }), residual]);
    assert.deepEqual(others({ superOnReduced: true })[0], [pay, lost, residual]);
    assert.deepEqual(others({ salary: 110000, hospitalCover: false })[0], [pay, surcharge, residual]);
    const [labels, row] = others({ charging: 'actual', actualEnergy: 300 });
    assert.deepEqual(labels, [pay, charging, residual]);
    assert.match(row, /<strong>− \$2,60[23]<\/strong>/);
  }
});

test('the interest on the car loan is one figure wherever it is shown', () => {
  const amounts = (text) => text.match(/\$[\d,]+/g).map((x) => Number(x.replace(/[$,]/g, '')));
  const strip = (out, label) => amounts(out.totals.split(`${label} <strong>`)[1])[0];
  for (let price = 20000; price <= 120000; price += 2500) {
    for (const years of [1, 2, 3, 4, 5]) {
      const out = results(compute({ price, years }), en);
      assert.equal(amounts(out.payment).at(-1), strip(out, en.out.totals.interest), `${price} over ${years}`);
      const fees = results(compute({ price, years, loanFee: 10 }), en);
      assert.equal(amounts(fees.payment).at(-1) + 120 * years, strip(fees, en.out.totals.interestFees), `${price} over ${years} with fees`);
      // Cents in the fee must not turn into interest on a loan that has none.
      assert.equal(amounts(results(compute({ price, years, loanRate: 0, loanFee: 7.35 }), en).payment).at(-1), 0);
    }
  }
  // Three totals that end in 50 cents: with no interest, a loan costs what cash does.
  for (const price of [71000, 106000, 115000]) {
    const r = compute({ price, years: 3, loanRate: 0 });
    assert.equal(r.totals.loan, r.totals.cash);
    assert.ok(results(r, en).totals.includes(`${en.out.totals.interest} <strong>+ $0</strong>`), `${price}`);
  }
  for (const [name, t] of [['index.html', en], ['zh/index.html', zh]]) {
    const shown = strip(results(compute({}), t), t.out.totals.interest).toLocaleString('en-AU');
    const [before, after] = t.worth.points[1].text.split('{loanInterest}').map((x) => x.slice(0, 40).split('{')[0]);
    assert.ok(pages[name].includes(`$${shown}${after}`), `${name}: ${before}`);
  }
});

test('the rate card says what each median is, and leaves out the second when few cars are close', () => {
  for (const t of [en, zh]) {
    const near = (input) => results(compute(input), t).nearby;
    const all = (years, rate) => fill(t.ui.lite.termMedian, { years, rate });
    const close = (rate) => fill(t.ui.lite.median, { rate });
    const basis = `<small>${t.ui.lite.medianBasis}</small>`;
    assert.equal(near({}), `<span>${all(5, 9.6)}</span><a href="#market">${close(9.3)}</a>${basis}`);
    assert.equal(near({ years: 3 }), `<span>${all(3, 10.1)}</span><a href="#market">${close(10.9)}</a>${basis}`);
    // The two stay as they are when the visitor types a rate.
    assert.equal(near({ rate: 7, rateMode: 'manual' }), near({}).replace(t.ui.lite.medianBasis, t.ui.lite.typedBasis));
    assert.equal(near({ price: 150000 }), `<a href="#market">${all(5, 9.6)}</a>${basis}`);
  }
});

test('no two sections of a page share a heading', () => {
  for (const [name, html] of Object.entries(pages)) {
    const titles = [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    assert.deepEqual(titles.filter((x, n) => titles.indexOf(x) !== n), [], name);
  }
});

test('what happens to the figures a visitor types is said in the open, not in a folded panel', () => {
  for (const [name, t] of [['index.html', en], ['zh/index.html', zh]]) {
    const parts = pages[name].split(t.calc.privacy);
    assert.equal(parts.length, 2, name);
    assert.equal(parts[0].split('<details').length, parts[0].split('</details>').length, name);
  }
});

test('the middle dot does not come from the font, where it has no width', async () => {
  const faces = [...(await read('style.css')).matchAll(/@font-face \{[^}]+\}/g)].map((m) => m[0]);
  const covers = (face, code) => face.match(/unicode-range: ([^;]+)/)[1].split(', ').some((range) => {
    const [from, to = from] = range.slice(2).split('-').map((x) => parseInt(x, 16));
    return code >= from && code <= to;
  });
  assert.deepEqual(faces.map((face) => covers(face, 0xb7)), [false, true]);
  for (const code of [0xb6, 0xb8]) assert.ok(covers(faces[0], code));
  // A browser joins the two into one font only when the name and the weights are the same.
  assert.equal(new Set(faces.map((face) => face.match(/font-family:[^;]+;\s*font-weight:[^;]+/)[0])).size, 1);
});
