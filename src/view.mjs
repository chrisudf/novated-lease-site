// Turns a calculation into HTML. build.mjs uses it for the example, app.mjs for the visitor's numbers.
import { payLines, roundTogether, terms } from './calc.mjs';
import { CAR_LIMIT, CCS_STEP, DIV293, EV_BILL, LCT_FUEL_EFFICIENT, MEDICARE, PARENTAL_PAY, QUOTES, RESIDUAL, SUPER_BASE, TAX_BRACKETS } from './rules.mjs';

export function money(n) {
  const r = Math.round(n);
  return `${r < 0 ? '−' : ''}$${Math.abs(r).toLocaleString('en-AU')}`;
}
const signed = (n) => (Math.round(n) > 0 ? '+' : '') + money(n);
const percent = (x) => +(x * 100).toFixed(2);

// Put values into a sentence. A name with no value is a mistake in the text, so it throws.
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => {
  if (!(name in values)) throw new Error(`No value for {${name}} in: ${text}`);
  return values[name];
});
export const count = (text, n) => fill(n === 1 ? text.one : text.many, { n });

// Figures from the law and from the survey of quotes that the text mentions.
const middle = TAX_BRACKETS[2];
export const LIMITS = {
  bracket: money(middle.over),
  cents: Math.round((middle.rate + MEDICARE.rate) * 100),
  gstMax: money(CAR_LIMIT / 11),
  carLimit: money(CAR_LIMIT),
  lct: money(LCT_FUEL_EFFICIENT),
  cap: money(EV_BILL.priceCap),
  ccsStep: money(CCS_STEP),
  superBase: money(SUPER_BASE),
  div293Over: money(DIV293.over),
  plp: money(PARENTAL_PAY.single),
  plpFamily: money(PARENTAL_PAY.family),
  quotes: QUOTES.count,
  low: QUOTES.low,
  middle: QUOTES.middle,
  high: QUOTES.high,
};

// Rows of label, bar and amount, all drawn from the same zero line. Pass `full` when the bars
// are shares of a whole.
export function bars(rows, full) {
  const low = Math.min(0, ...rows.map((r) => r.value));
  const span = (full ?? Math.max(0, ...rows.map((r) => r.value))) - low || 1;
  return `<ul class="bars${full ? ' shares' : ''}">${rows.map((r) => {
    const left = ((Math.min(r.value, 0) - low) / span) * 100;
    const width = (Math.abs(r.value) / span) * 100;
    const kind = r.kind ?? (r.value < 0 ? 'minus' : 'plus');
    return `<li class="${kind}"><span>${r.label}</span><i aria-hidden="true"><b style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></b></i><em>${r.text ?? money(r.value)}</em></li>`;
  }).join('')}</ul>`;
}

export function payslip(r, t) {
  const p = payLines(r);
  const s = t.out.slip;
  const cell = (v, minus) => (v ? money(minus ? -v : v) : '–');
  const row = (key, cls = '') => `<tr class="${cls}"><th scope="row">${s[key]}</th><td>${cell(p.before[key], key !== 'gross')}</td><td>${cell(p.after[key], key !== 'gross')}</td></tr>`;
  return `<table class="slip"><caption>${s.title[r.input.payPeriods]}</caption>
<thead><tr><td></td><th scope="col">${s.without}</th><th scope="col">${s.with}</th></tr></thead>
<tbody>${row('gross')}${row('preTax', 'car')}${row('tax')}${r.input.help ? row('help') : ''}${p.after.postTax ? row('postTax', 'car') : ''}</tbody>
<tfoot><tr><th scope="row">${s.net}</th><td>${money(p.before.net)}</td><td>${money(p.after.net)}</td></tr></tfoot></table>`;
}

function lead(r, t, per) {
  const p = payLines(r);
  const figure = (text, amount, cls) => `<p class="${cls}"><span>${fill(text.label, { per })}</span> <strong>${money(amount)}</strong> <span>${fill(text.unit, { per })}</span></p>`;
  const saved = (name, amount) => (Math.round(amount) >= 0
    ? figure(t.out[`${name}Ahead`], amount, 'ahead')
    : figure(t.out[`${name}Behind`], -amount, 'behind'));
  return figure(t.out.drop, p.less, 'drop') + saved('loan', r.savedAYear.vsLoan) + saved('cash', r.savedAYear.vsCash);
}

// The rate behind the visitor's own quote, and where it sits among the quotes in the survey.
function quote(r, t, per) {
  const o = t.out.quote;
  if (!r.input.hasQuote) return '';
  if (r.flags.countOdd) return `<p class="bad">${fill(o.countOdd, { rate: r.input.rate })}</p>`;
  if (r.flags.residualOdd) return `<p class="bad">${fill(o.residualOdd, { rate: r.input.rate })}</p>`;
  if (r.flags.quoteOdd) return `<p class="bad">${fill(o.odd, { per, rate: r.input.rate })}</p>`;
  if (!r.quote) return `<p class="note">${fill(o.waiting, { rate: r.input.rate })}</p>`;
  const rate = Math.round(r.input.rate * 10) / 10;
  const values = { ...LIMITS, rate: rate.toFixed(1), extra: money(Math.abs(r.quote.extra)) };
  const verdict = rate < QUOTES.low ? o.cheap : rate > QUOTES.high ? o.dear
    : rate < QUOTES.middle ? o.less : rate > QUOTES.middle ? o.more : o.same;
  // The scale runs from 5% to 15%, which takes in nearly all of the survey.
  const at = (x) => Math.min(100, Math.max(0, (x - 5) * 10)).toFixed(1);
  const label = (x) => `<span style="left:${at(x)}%">${x}%</span>`;
  return `<h4>${fill(o.title, values)}</h4>
<div class="scale" aria-hidden="true"><i style="left:${at(QUOTES.low)}%;width:${(at(QUOTES.high) - at(QUOTES.low)).toFixed(1)}%"></i><b style="left:${at(QUOTES.middle)}%"></b><em style="left:${at(rate)}%"></em>${[QUOTES.low, QUOTES.middle, QUOTES.high].map(label).join('')}</div>
<p>${fill(verdict, values)}</p><p class="note">${fill(o.scale, values)}</p><p class="note">${r.input.quoteCount === undefined ? o.note : fill(o.noteCount, { n: r.input.quoteCount })}</p>`;
}

// The same answer in a line under the two numbers from the quote, where it was typed. On a phone
// the results are a long way below.
function rated(r, t, per) {
  const o = t.out.quote;
  const bad = (text) => `<span class="bad">${fill(text, { ...LIMITS, per, rate: r.input.rate })}</span>`;
  if (!r.input.hasQuote) return '';
  if (r.flags.countOdd) return bad(o.countOdd);
  if (r.flags.residualOdd) return bad(o.residualOdd);
  if (r.flags.quoteOdd) return bad(o.odd);
  if (r.flags.highResidual) return bad(t.out.notices.highResidual);
  if (r.flags.lowResidual) return bad(t.out.notices.lowResidual);
  return r.quote ? fill(o.title, { rate: (Math.round(r.input.rate * 10) / 10).toFixed(1) }) : '';
}

function notices(r, t) {
  const n = t.out.notices;
  const values = {
    ...LIMITS, pct: Math.round(r.flags.heavy * 100), adjustment: money(r.luxuryAdjustment),
    gap: money(Math.abs(r.luxuryGap)), onRoad: money(r.input.onRoad),
    before: money(r.input.salary), after: money(r.incomeTest.after), step: money(r.incomeTest.step),
    due: money(r.taxTime.total), fbt: money(r.fbt), div293: money(r.div293.change),
  };
  return [
    r.flags.lowResidual && ['bad', n.lowResidual],
    r.flags.highResidual && ['bad', n.highResidual],
    r.flags.heavy > 0.4 && ['bad', n.heavy],
    r.flags.overLuxuryLimit && ['bad', n.overLuxuryLimit],
    Math.round(r.fbt) > 0 && ['', n.fbtLeft],
    r.flags.nearLuxuryLimit && (r.flags.overLuxuryLimit ? ['', n.nearOver] : ['bad', n.nearUnder]),
    Math.round(r.taxTime.total) > 0 && ['', n.taxTime],
    Math.round(r.div293.change) > 0 && ['', n.div293],
    r.incomeTest.step && r.input.hospitalCover && ['', n.rebateStep],
    r.flags.bill && ['', n.bill],
    r.flags.overCarLimit && ['', n.overCarLimit],
    r.luxuryAdjustment >= 1 && ['', n.luxuryAdjustment],
  ].filter(Boolean).map(([cls, text]) => `<p class="${cls}">${fill(text, values)}</p>`).join('');
}

function bills(r, t, per) {
  const p = payLines(r);
  const total = p.after.preTax + p.after.postTax;
  const perPay = Object.fromEntries(Object.entries(r.bills).map(([k, v]) => [k, v / r.input.payPeriods]));
  const rows = Object.entries(roundTogether(perPay, total)).filter(([, v]) => v)
    .map(([k, value]) => ({ label: k === 'energy' ? t.out.bills.energy[r.input.carType] : t.out.bills[k], value }));
  return [fill(t.out.bills.title, { amount: money(total), per }), `${bars(rows)}<p class="note">${t.out.bills.note}</p>`];
}

function parts(r, t) {
  const p = t.out.parts;
  const total = r.savedAYear.vsLoan;
  const rows = Object.entries(roundTogether(r.breakdown, total)).filter(([, v]) => v)
    .map(([k, value]) => ({ label: p[k], value, text: signed(value) }));
  const title = Math.round(total) >= 0 ? p.ahead : p.behind;
  return [fill(title, { amount: money(Math.abs(total)) }), `${bars(rows)}<p class="note">${fill(p.note, { loanRate: r.input.loanRate })}</p>`];
}

function totals(r, t) {
  const o = t.out.totals;
  const rows = ['novated', 'loan', 'cash'].map((k) => ({
    label: fill(o[k], { loanRate: r.input.loanRate }), value: r.totals[k], kind: k === 'novated' ? 'plus' : 'other',
  }));
  const note = r.input.earnRate ? fill(o.noteEarn, { earnRate: r.input.earnRate }) : o.note;
  return [fill(o.title, { years: count(t.years, r.input.years) }), `${bars(rows)}<p class="note">${note}</p>`];
}

function termTable(r, t, per) {
  const o = t.out.terms;
  const cells = (x) => (x.flags.unaffordable
    ? `<td colspan="3">${o.tooMuch}</td>`
    : `<td>${money(payLines(x).less)}</td><td>${money(x.savedAYear.vsLoan)}<small>${fill(o.inAll, { amount: money(x.savedAYear.vsLoan * x.input.years) })}</small></td><td>${money(x.residualWithGst)}</td>`);
  const rows = terms(r.input).map((x) => `<tr${x.input.years === r.input.years ? ' class="now"' : ''}><th scope="row">${count(t.years, x.input.years)}</th>${cells(x)}</tr>`);
  return [o.title, `<table class="plain"><thead><tr>${o.cols.map((c) => `<th scope="col">${fill(c, { per })}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${r.quote ? `<p class="note">${o.quoted}</p>` : ''}`];
}

function end(r, t) {
  const o = t.out.end;
  const residual = Math.round(r.residual);
  const total = Math.round(r.residualWithGst);
  const values = { residual: money(residual), gst: money(total - residual), years: count(t.years, r.input.years), pct: percent(RESIDUAL[r.input.years]) };
  return [fill(o.title, { amount: money(total) }), `<p>${fill(r.flags.ownResidual ? o.quoted : o.text, values)}</p>`];
}

function leave(r, t) {
  const o = t.out.leave;
  const rows = r.leaving.owed.map((x) => `<tr><th scope="row">${count(t.years, x.year)}</th><td>${money(x.full)}</td><td>${money(x.least)}</td></tr>`);
  const title = fill(o.title, { amount: money(r.leaving.monthly) });
  return [title, rows.length ? `<p>${o.text}</p><div><table class="plain"><thead><tr>${o.cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table><p class="note">${o.note}</p></div>` : `<p>${o.textShort}</p>`];
}

function other(r, t) {
  const o = t.out.other;
  const pick = (n, more, less, same) => fill(Math.round(n) > 0 ? more : Math.round(n) < 0 ? less : same, { extra: money(Math.abs(n)) });
  const due = Math.round(r.taxTime.help) > 0 ? fill(o.helpDue, { due: money(r.taxTime.help) }) : '';
  const rows = [
    [o.reportable, money(r.reportable), r.reportable ? o.reportableText : o.reportableNone],
    [o.income, signed(r.incomeTest.change), fill(o.incomeText, LIMITS)],
    r.input.help && [o.help, signed(r.helpExtra), pick(r.helpExtra, o.helpMore, o.helpLess, o.helpSame) + due],
    !r.input.hospitalCover && [o.surcharge, signed(r.taxTime.surcharge), pick(r.taxTime.surcharge, o.surchargeMore, o.surchargeLess, o.surchargeSame)],
    (r.div293.before > 0 || r.div293.after > 0) && [o.div293, signed(r.div293.change), pick(r.div293.change, o.div293More, o.div293Less, o.div293Same)],
    [o.super, fill(o.superYear, { amount: money(-r.superLost) }), Math.round(r.superLost) ? o.superText : fill(o.superNone, LIMITS)],
  ].filter(Boolean);
  return [o.title, `<dl>${rows.map(([name, amount, text]) => `<div><dt>${name}</dt><dd><strong>${amount}</strong> ${text}</dd></div>`).join('')}</dl>`];
}

function workings(r, t) {
  const o = t.out.workings;
  const lines = [
    ['price', money(r.input.price)], ['gst', money(-r.gstCredit)], ['setup', money(r.input.setupFee)], ['financed', money(r.financed), 'sum'],
    ['payment', money(r.payment)], ['interest', money(r.leaseInterest)], ['residual', money(r.residual)],
  ].map(([k, v, cls]) => `<tr class="${cls ?? ''}"><th scope="row">${o[k]}</th><td>${v}</td></tr>`).join('');
  return [o.title, `<table class="plain"><tbody>${lines}<tr><th scope="row">${o.fbt}</th><td>${percent(r.fbtRule.rate)}%</td></tr></tbody></table><p class="note">${fill(o.rules[r.fbtRule.rule], LIMITS)}</p>`];
}

function mini(r, t, per) {
  const o = t.out.mini;
  const saved = r.savedAYear.vsLoan;
  return `<span>${fill(o.drop, { amount: money(payLines(r).less), per })}</span> <span>${fill(Math.round(saved) >= 0 ? o.ahead : o.behind, { amount: money(Math.abs(saved)) })}</span>`;
}

// The assumptions that move the result most, so that nobody has to open the panel to see them.
const assumed = (r, t) => fill(r.quote ? t.out.assumed.quoted : t.out.assumed.usual, {
  rate: r.input.rate, km: r.input.km.toLocaleString('en-AU'), insurance: money(r.input.insurance),
});

// The parts under a heading that opens and closes. Each gives its title and what is under it.
const FOLDS = { bills, parts, totals, terms: termTable, end, leave, other, workings };

// Every part of the results, by the name of the element it goes in.
export function results(r, t) {
  const per = t.per[r.input.payPeriods];
  if (r.flags.unaffordable) {
    const why = t.out.notices.unaffordable;
    return { notices: `<p class="bad">${why}</p>`, mini: `<span>${why}</span>`, assumed: assumed(r, t) };
  }
  const quotePer = r.input.quoteCount === undefined ? per : t.per[12]; // what the payment on the quote is for
  const out = {
    lead: lead(r, t, per), quote: quote(r, t, quotePer), rated: rated(r, t, quotePer), notices: notices(r, t), slip: payslip(r, t),
    mini: mini(r, t, per), assumed: assumed(r, t),
  };
  for (const [name, make] of Object.entries(FOLDS)) [out[`${name}-title`], out[name]] = make(r, t, per);
  return out;
}
