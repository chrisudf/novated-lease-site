// Turns a calculation into HTML. build.mjs uses it for the example, app.mjs for the visitor's numbers.
import { payLines, roundTogether, terms } from './calc.mjs';
import { CAR_LIMIT, CCS_STEP, EV_BILL, LCT_FUEL_EFFICIENT, MEDICARE, RESIDUAL, SUPER_BASE, TAX_BRACKETS } from './rules.mjs';

export function money(n) {
  const r = Math.round(n);
  return `${r < 0 ? '−' : ''}$${Math.abs(r).toLocaleString('en-AU')}`;
}
// A typed number, or NaN. NFKC turns the full-width digits and commas of Chinese keyboards into plain ones.
export function readNumber(text) {
  const plain = text.normalize('NFKC').replace(/[,$%\s]/g, '');
  return plain === '' ? NaN : Number(plain);
}

const signed = (n) => (Math.round(n) > 0 ? '+' : '') + money(n);
const percent = (x) => +(x * 100).toFixed(2);

// Put values into a sentence. A name with no value is a mistake in the text, so it throws.
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => {
  if (!(name in values)) throw new Error(`No value for {${name}} in: ${text}`);
  return values[name];
});
export const count = (text, n) => fill(n === 1 ? text.one : text.many, { n });

// Amounts set by the law that the text mentions.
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

function notices(r, t) {
  const n = t.out.notices;
  const values = { ...LIMITS, pct: Math.round(r.flags.heavy * 100), adjustment: money(r.luxuryAdjustment) };
  if (r.flags.unaffordable) return `<p class="bad">${n.unaffordable}</p>`;
  return [
    r.flags.heavy > 0.4 && ['bad', n.heavy],
    r.flags.overLuxuryLimit && ['bad', n.overLuxuryLimit],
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
  return `<h4>${fill(t.out.bills.title, { amount: money(total), per })}</h4>${bars(rows)}<p class="note">${t.out.bills.note}</p>`;
}

function parts(r, t) {
  const p = t.out.parts;
  const total = r.savedAYear.vsLoan;
  const rows = Object.entries(roundTogether(r.breakdown, total)).filter(([, v]) => v)
    .map(([k, value]) => ({ label: p[k], value, text: signed(value) }));
  const title = Math.round(total) >= 0 ? p.ahead : p.behind;
  return `<h4>${fill(title, { amount: money(Math.abs(total)) })}</h4>${bars(rows)}<p class="note">${fill(p.note, { loanRate: r.input.loanRate })}</p>`;
}

function totals(r, t) {
  const o = t.out.totals;
  const rows = ['novated', 'loan', 'cash'].map((k) => ({
    label: fill(o[k], { loanRate: r.input.loanRate }), value: r.totals[k], kind: k === 'novated' ? 'plus' : 'other',
  }));
  return `<h4>${fill(o.title, { years: count(t.years, r.input.years) })}</h4>${bars(rows)}<p class="note">${o.note}</p>`;
}

function termTable(r, t, per) {
  const o = t.out.terms;
  const cells = (x) => (x.flags.unaffordable
    ? `<td colspan="3">${o.tooMuch}</td>`
    : `<td>${money(payLines(x).less)}</td><td>${money(x.savedAYear.vsLoan)}</td><td>${money(x.residualWithGst)}</td>`);
  const rows = terms(r.input).map((x) => `<tr${x.input.years === r.input.years ? ' class="now"' : ''}><th scope="row">${count(t.years, x.input.years)}</th>${cells(x)}</tr>`);
  return `<h4>${o.title}</h4><table class="plain"><thead><tr>${o.cols.map((c) => `<th scope="col">${fill(c, { per })}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function end(r, t) {
  const o = t.out.end;
  const residual = Math.round(r.residual);
  const total = Math.round(r.residualWithGst);
  const values = { residual: money(residual), gst: money(total - residual), years: count(t.years, r.input.years), pct: percent(RESIDUAL[r.input.years]) };
  return `<h4>${fill(o.title, { amount: money(total) })}</h4><p>${fill(o.text, values)}</p>`;
}

function leave(r, t) {
  const o = t.out.leave;
  const rows = r.leaving.owed.map((x) => ({ label: count(o.after, x.year), value: x.amount, kind: 'other' }));
  const title = `<h4>${fill(o.title, { amount: money(r.leaving.monthly) })}</h4>`;
  if (!rows.length) return `${title}<p>${o.textShort}</p>`;
  return `<div>${title}<p>${o.text}</p></div><div>${bars(rows)}<p class="note">${o.note}</p></div>`;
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
    [o.super, fill(o.superYear, { amount: money(-r.superLost) }), Math.round(r.superLost) ? o.superText : fill(o.superNone, LIMITS)],
  ].filter(Boolean);
  return `<h4>${o.title}</h4><dl>${rows.map(([name, amount, text]) => `<div><dt>${name}</dt><dd><strong>${amount}</strong> ${text}</dd></div>`).join('')}</dl>`;
}

function workings(r, t) {
  const o = t.out.workings;
  const lines = [
    ['price', money(r.input.price)], ['gst', money(-r.gstCredit)], ['setup', money(r.input.setupFee)], ['financed', money(r.financed), 'sum'],
    ['payment', money(r.payment)], ['interest', money(r.leaseInterest)], ['residual', money(r.residual)],
  ].map(([k, v, cls]) => `<tr class="${cls ?? ''}"><th scope="row">${o[k]}</th><td>${v}</td></tr>`).join('');
  return `<h4>${o.title}</h4><table class="plain"><tbody>${lines}<tr><th scope="row">${o.fbt}</th><td>${percent(r.fbtRule.rate)}%</td></tr></tbody></table><p class="note">${fill(o.rules[r.fbtRule.rule], LIMITS)}</p>`;
}

function mini(r, t, per) {
  const o = t.out.mini;
  const saved = r.savedAYear.vsLoan;
  return `<span>${fill(o.drop, { amount: money(payLines(r).less), per })}</span> <span>${fill(Math.round(saved) >= 0 ? o.ahead : o.behind, { amount: money(Math.abs(saved)) })}</span>`;
}

// Every part of the results, by the name of the element it goes in.
export function results(r, t) {
  const per = t.per[r.input.payPeriods];
  if (r.flags.unaffordable) return { notices: notices(r, t), mini: `<span>${t.out.notices.unaffordable}</span>` };
  return {
    lead: lead(r, t, per),
    notices: notices(r, t),
    slip: payslip(r, t),
    bills: bills(r, t, per),
    parts: parts(r, t),
    totals: totals(r, t),
    terms: termTable(r, t, per),
    end: end(r, t),
    leave: leave(r, t),
    other: other(r, t),
    workings: workings(r, t),
    mini: mini(r, t, per),
  };
}
