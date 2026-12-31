// Turns a calculation into HTML. build.mjs uses it for the example, app.mjs for the visitor's numbers.
import { market, atRate, ceiling, offsetSeries } from './decisions.mjs';
import { ownership, budget, cashBreakEven, compute, policyChecks, project, payLines, roundTogether, terms } from './calc.mjs';
import { CAR_LIMIT, CCS_STEP, DIV293, EV_BILL, LCT_FUEL_EFFICIENT, MEDICARE, PARENTAL_PAY, QUOTES, TERM_QUOTES, RESIDUAL, SUPER_BASE, TAX_BRACKETS, LOW_RATE } from './rules.mjs';

export function money(n) {
  const r = Math.round(n);
  return `${r < 0 ? '−' : ''}$${Math.abs(r).toLocaleString('en-AU')}`;
}
export const signed = (n) => (Math.round(n) > 0 ? '+' : '') + money(n);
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
  lowRate: LOW_RATE,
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
    return `<li class="${kind}"><span>${r.label}</span><i aria-hidden="true"><b style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></b></i><em>${r.text ?? money(r.value)}</em>${r.note ? `<small>${r.note}</small>` : ''}</li>`;
  }).join('')}</ul>`;
}

// What the car loan adds to the cash total, as the page shows it: the gap between the two totals
// after rounding. Rounded by itself it can be a dollar away. This is the interest and any monthly
// fees, or the interest alone when that is passed in.
export function loanExtra(r, charges = r.loanCharges) {
  const cash = r.input.price + r.runningRetail * r.input.years;
  return Math.round(cash + charges) - Math.round(cash);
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

// A gap this small turns on an insurance bill or a fee, so it is not called a saving or a loss.
export const CLOSE = 0.02;
function comparison(r, t) {
  const { comparison, years } = r.input;
  const gap = r.totals[comparison] - r.totals.novated;
  const close = Math.abs(gap) < r.totals[comparison] * CLOSE;
  const term = count(t.years, years);
  const ahead = Math.round(gap) >= 0;
  return { term, gap, years, ahead, close, label: t.ui[comparison] };
}

function rateImpact(r, t) {
  if (r.input.hasQuote) return '';
  const u = t.ui;
  const diff = Math.round(r.rateDifference);
  const total = fill(u.interest, { term: count(t.years, r.input.years), amount: money(r.leaseInterest) });
  const change = fill(diff > 0 ? u.rateMore : u.rateLess, { rate: TERM_QUOTES[r.input.years].middle, amount: money(Math.abs(diff)) });
  return `<strong>${total}</strong>${diff ? `<span class="${diff > 0 ? 'higher' : 'lower'}">${change}</span>` : ''}`;
}

function lead(r, t, per) {
  const p = payLines(r);
  const { term, gap, years, ahead, close, label } = comparison(r, t);
  const u = t.ui;
  const title = fill(close ? u.even : ahead ? u.saves : u.costs, { term });
  const plan = budget(r);
  // The payslip shows the smaller pay. What the visitor has to put by on top of it opens underneath.
  const lines = [[u.payDrop, p.less], [u.forResidual, plan.reserve, fill(u.residualWhy, { term, sum: money(r.residualWithGst) })], [u.forTax, plan.due, u.taxWhy], [u.forCharging, plan.charging]]
    .filter(([, v], n) => !n || v).map(([name, v, why]) => `<div><dt>${name}${why ? `<small>${why}</small>` : ''}</dt><dd>${money(v)}</dd></div>`).join('');
  const rateLabel = fill(r.quote ? u.inferredRate : u.leaseRate, { rate: +r.input.rate.toFixed(2) });
  const annual = close ? fill(ahead ? u.evenAhead : u.evenBehind, { pct: CLOSE * 100 }) : fill(u.lite.annual, { sum: money(Math.abs(gap) / years) });
  return `<div class="headline"><h3>${title}</h3>
    <strong class="${close ? 'even' : ahead ? 'saving' : 'extra'}">${money(Math.abs(gap))}</strong>
    <a class="rate-summary" href="#${r.quote ? 'quotePayment' : 'rate'}">${rateLabel}</a> <span>${label} · ${annual}${r.input.earnRate ? ' · ' + basis(r,u) : ''}</span></div>
    <div class="metrics"><div>${fill(t.out.mini.drop, { per, amount: money(p.less) })}<b>${money(p.before.net)} → ${money(p.after.net)}</b></div>
      <div>${u.tail}<b>${money(r.residualWithGst)}</b>${fill(u.reserve, { per, sum: money(plan.reserve) })}</div></div>
    <details class="budget"><summary>${fill(u.setAside, { per, sum: money(plan.total) })}</summary><dl>${lines}</dl></details>`;
}

function projection(r, t) {
  const rows = project(r);
  if (!rows.length) return '';
  const u = t.ui;
  const lease = rows.reduce((sum, x) => sum + x.cost, r.residualWithGst);
  const running = r.runningRetail * r.input.years;
  const totals = fill(u.projected, { lease: money(lease), cash: money(r.input.price + running),
    loan: money(r.input.deposit + r.loanMonthly * 12 * r.input.years + running) });
  return `<h4>${u.schedule}</h4><div class="scroll"><table><thead><tr>${u.cols.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(x => `<tr><th scope="row">${x.year}</th><td>${money(x.taxSaved)}</td><td>${money(x.reportable)}</td><td>${money(x.help)}</td><td>${money(x.cost)}</td></tr>`).join('')}</tbody></table></div>
    <p>${totals}</p><p class="note">${u.projection}</p>`;
}

// The two medians beside the rate. The first fills the box unless the visitor types a rate. The
// second takes only the quotes for cars at a similar price, and is left out when there are too few.
// Under them is what the rates count, or what a typed one should.
function medians(r, t, sample) {
  const { years, rateMode } = r.input;
  const all = fill(t.ui.lite.termMedian, { years, rate: TERM_QUOTES[years].middle });
  const basis = `<small>${rateMode === 'manual' ? t.ui.lite.typedBasis : t.ui.lite.medianBasis}</small>`;
  return (sample.width ? `<span>${all}</span><a href="#market">${fill(t.ui.lite.median, { rate: sample.middle })}</a>`
    : `<a href="#market">${all}</a>`) + basis;
}

// What to settle before the rate means anything: it is lower than quotes go, or brokerage may be
// missing from it.
function doubts(r, t) {
  const o = t.out.quote;
  const text = [r.flags.lowRate && fill(o.tooLow, LIMITS), r.flags.brokerageUnknown && o.noBrokerage].filter(Boolean);
  return text.map((x) => `<p class="doubt">${x}</p>`).join('');
}

// The same quote before brokerage, with it, and with the yearly fee as well.
function threeRates(r, t) {
  const o = t.out.quote.rates;
  const { base, withFees } = r.quote;
  const pct = (x) => `${x.toFixed(2)}%`;
  const rows = [
    [o.base, base === null ? r.input.brokerage === undefined ? o.ask : o.baseOdd : pct(base), base === null ? 'none' : ''],
    [r.flags.brokerageUnknown ? o.unsure : o.all, pct(r.quote.rate), 'main'],
    withFees !== null && [fill(o.fees, { fee: money(r.input.adminFee) }), pct(withFees)],
  ].filter(Boolean);
  return `<dl class="rates">${rows.map(([name, value, cls]) => `<div${cls ? ` class="${cls}"` : ''}><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

// The rate behind the visitor's own quote, and where it sits among the quotes in the survey.
function quote(r, t, per) {
  const o = t.out.quote;
  if (!r.input.hasQuote) return '';
  if (r.flags.countOdd) return `<p class="bad">${fill(o.countOdd, { rate: r.input.rate })}</p>`;
  if (r.flags.residualOdd) return `<p class="bad">${fill(o.residualOdd, { rate: r.input.rate })}</p>`;
  if (r.flags.quoteOdd) return `<p class="bad">${fill(o.odd, { per, rate: r.input.rate })}</p>`;
  if (!r.quote) return `<p class="note">${fill(o.waiting, { rate: r.input.rate })}</p>`;
  const rate = +r.input.rate.toFixed(2);
  const sample = TERM_QUOTES[r.input.years];
  const values = { ...LIMITS, ...sample, quotes: sample.count, term: count(t.years, r.input.years), rate, extra: money(Math.abs(r.quote.extra)) };
  // A low rate in doubt is not called cheap. One above the median is dear either way.
  const doubtful = r.flags.lowRate || (r.flags.brokerageUnknown && rate <= sample.middle);
  const months = r.input.years * 12;
  const timing = r.input.quoteCount !== undefined ? fill(o.noteCount, { n: r.input.quoteCount })
    : fill(o.note, { n: months }) + (r.quote.deferred === null ? '' : `</p><p class="note">${fill(o.noteDeferred, { rate: +r.quote.deferred.toFixed(2) })}`);
  const verdict = rate < sample.low ? o.cheap : rate > sample.high ? o.dear
    : rate < sample.middle ? o.less : rate > sample.middle ? o.more : o.same;
  // The scale runs from 5% to 15%, which takes in nearly all of the survey.
  const at = (x) => Math.min(100, Math.max(0, (x - 5) * 10)).toFixed(1);
  const label = (x) => `<span style="left:${at(x)}%">${x}%</span>`;
  return `<h4>${fill(o.title, values)}</h4>
${threeRates(r, t)}
<div class="scale" aria-hidden="true"><i style="left:${at(sample.low)}%;width:${(at(sample.high) - at(sample.low)).toFixed(1)}%"></i><b style="left:${at(sample.middle)}%"></b><em style="left:${at(rate)}%"></em>${[sample.low, sample.middle, sample.high].map(label).join('')}</div>
${doubtful ? '' : `<p>${fill(verdict, values)}</p>`}${doubts(r, t)}<p class="note">${fill(o.scale, values)}</p><p class="note">${timing}</p>`;
}

// Show the rate beside the quote inputs as well. On a phone
// the results are a long way below. Until there is a rate the box says so and is as tall as the
// title it will hold, because the fields under it would jump if it only appeared with the result.
export const unrated = (t) => `<span class="wait" data-title="${fill(t.out.quote.title, { rate: 12.34 })}"><span>${t.ui.rateHere}</span></span>`;
function rated(r, t, per) {
  const o = t.out.quote;
  const bad = (text) => `<span class="bad">${fill(text, { ...LIMITS, per, rate: r.input.rate })}</span>`;
  if (!r.input.hasQuote) return '';
  if (r.flags.countOdd) return bad(o.countOdd);
  if (r.flags.residualOdd) return bad(o.residualOdd);
  if (r.flags.quoteOdd) return bad(o.odd);
  if (r.flags.highResidual) return bad(t.out.notices.highResidual);
  if (r.flags.lowResidual) return bad(t.out.notices.lowResidual);
  if (!r.quote) return unrated(t);
  const title = fill(o.title, { rate: +r.input.rate.toFixed(2) });
  return r.flags.lowRate ? `${title}${bad(o.tooLow)}` : title;
}

function notices(r, t) {
  const n = t.out.notices;
  const values = {
    ...LIMITS, pct: Math.round(r.flags.heavy * 100), adjustment: money(r.luxuryAdjustment),
    gap: money(Math.abs(r.luxuryGap)), onRoad: money(r.input.onRoad),
    before: money(r.input.salary), after: money(r.incomeTest.after), step: money(r.incomeTest.step),
    due: money(r.taxTime.total), fbt: money(r.fbt), div293: money(r.div293.change),
  };
  const alerts = [
    r.flags.lowRate && ['bad', t.out.quote.tooLow],
    r.adjustment && ['', t.ui.adjusted],
    r.flags.lowResidual && ['bad', n.lowResidual],
    r.flags.highResidual && ['bad', n.highResidual],
    r.flags.heavy > 0.4 && ['bad', n.heavy],
    r.flags.overLuxuryLimit && ['bad', n.overLuxuryLimit],
    Math.round(r.fbt) > 0 && ['', n.fbtLeft],
    r.flags.nearLuxuryLimit && (r.flags.overLuxuryLimit ? ['', n.nearOver] : ['bad', n.nearUnder]),
    Math.round(r.taxTime.total) > 0 && ['', n.taxTime],
    Math.round(r.div293.change) > 0 && ['', n.div293],

    r.input.help && r.input.helpBalance !== undefined && ['', t.ui.debt],
    r.flags.uncertain && ['bad', fill(t.ui.uncertain, {
      sum: money(compute({ ...r.input, firstUse: 'since', lctHistory: 'no' }).totals.novated),
    })],
    r.fbtRule.rule === 'ev-ineligible' && ['', t.ui.excluded],
    r.flags.bill && ['', n.bill],
    r.flags.overCarLimit && ['', n.overCarLimit],
    r.luxuryAdjustment >= 1 && ['', n.luxuryAdjustment],
  ].filter(Boolean).map(([cls, text]) => `<p class="${cls}">${fill(text, values)}</p>`).join('');
  const rebate = r.incomeTest.step && r.input.hospitalCover
    ? `<details class="rebate"><summary>${t.ui.lite.medicare}</summary><p>${fill(r.input.family ? t.ui.familyStep : n.rebateStep, values)}</p></details>` : '';
  return alerts + rebate;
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
  const cash = r.input.comparison === 'cash';
  const total = cash ? r.savedAYear.vsCash : r.savedAYear.vsLoan;
  const breakdown = { ...r.breakdown };
  if (cash) {
    breakdown.loanFees = 0;
    breakdown.interest -= r.loanInterest / r.input.years;
    breakdown.earned += total - r.savedAYear.vsLoan + r.loanCharges / r.input.years;
  }
  const labels = cash ? { ...p, interest: t.ui.cashInterest, earned: t.ui.cashEarned } : p;
  const rows = Object.entries(roundTogether(breakdown, total)).filter(([, v]) => v)
    .map(([k, value]) => ({ label: labels[k], value, text: signed(value) }));
  const title = Math.round(total) >= 0 ? p.ahead : p.behind;
  const paid = r.brokerage ? `<p class="note">${fill(t.out.quote.inInterest, { sum: money(r.brokerage) })}</p>` : '';
  return [fill(title, { amount: money(Math.abs(total)) }), `${bars(rows)}${paid}<p class="note">${cash ? t.ui.cashNote : fill(p.note, { loanRate: r.input.loanRate })}</p>`];
}

// What the lease takes over the whole term. Study loan repayments move with taxable pay as well, but
// they clear the visitor's own debt and are not a cost, so the label says they are left out.
function leaseParts(r, t) {
  const { years, help, superOnReduced } = r.input;
  const o = t.out.totals;
  const residual = Math.round(r.residualWithGst);
  const yearly = { pay: r.preTax - r.taxSaved + r.postTax, charging: r.chargeGap, super: superOnReduced ? r.superLost : 0 };
  yearly.surcharge = r.novatedYearly - yearly.pay - yearly.charging - yearly.super;
  const term = Object.fromEntries(Object.entries(yearly).map(([k, v]) => [k, v * years]));
  const labels = { pay: fill(help ? o.payHelp : o.pay, { years }), charging: o.charging, super: t.out.parts.super, surcharge: t.out.parts.surcharge };
  const taken = Object.entries(roundTogether(term, Math.round(r.totals.novated) - residual));
  return [...taken.filter(([, v]) => v).map(([k, v]) => [labels[k], v]), [o.residual, residual]];
}

function totals(r, t) {
  const o = t.out.totals;
  const rows = ['novated', 'loan', 'cash'].map((k) => ({
    label: fill(o[k], { loanRate: r.input.loanRate }), value: r.totals[k], kind: k === 'novated' ? 'plus' : 'other',
  }));
  // Nobody expects a cash price to include years of running costs, so the parts of each total are spelled out.
  // With an offset rate the total is a value at one date, and these would not add up to it.
  const [lease, loan, cash] = rows;
  rows.sort((a, b) => a.value - b.value);
  rows.forEach((x, n) => {
    x.kind = n ? 'other' : 'best';
    if (!n) x.label += ` · ${t.ui.cheapest}`;
  });
  const price = [o.price, Math.round(r.input.price)];
  const running = [o.running, Math.round(cash.value) - price[1]];
  const interest = [r.input.loanFee ? o.interestFees : o.interest, loanExtra(r)];
  const sign = (value, n) => (n ? (value < 0 ? '− ' : '+ ') : '') + money(n ? Math.abs(value) : value);
  const parts = (...items) => (r.input.earnRate ? '' : `<span class="parts">${items.map(([label, value], n) =>
    `<span>${label} <strong>${sign(value, n)}</strong></span>`).join(' ')}</span> `);
  const link = `<a href="#vehicle-settings">${o.setRunning}</a>`;
  lease.note = parts(...leaseParts(r, t));
  cash.note = parts(price, running) + link;
  loan.note = parts(price, interest, running) + link;
  const note = r.input.earnRate && r.input.valuation === 'future' ? fill(t.ui.d.futureNote, {rate:r.input.earnRate})
    : r.input.earnRate ? fill(o.noteEarn, { earnRate: r.input.earnRate }) : o.note;
  return [fill(t.ui.period, { term: count(t.years, r.input.years) }) + (r.input.earnRate ? ' · ' + basis(r, t.ui) : ''), `${bars(rows)}<p class="note">${note}</p>`];
}

function termTable(r, t, per) {
  const o = t.out.terms;
  const columns = [...o.cols];
  const note = r.quote ? o.quoted : r.input.rateMode === 'auto' ? t.ui.tableAuto : t.ui.tableManual;
  const key = r.input.comparison === 'cash' ? 'vsCash' : 'vsLoan';
  if (key === 'vsCash') columns[2] = t.ui.cashAnnual;
  const cells = (x) => (x.flags.unaffordable
    ? `<td colspan="3">${o.tooMuch}</td>`
    : `<td>${money(payLines(x).less)}</td><td>${money(x.savedAYear[key])}<small>${fill(o.inAll, { amount: money(x.savedAYear[key] * x.input.years) })}</small></td><td>${money(x.residualWithGst)}</td>`);
  const rows = terms(r.input).map((x) => `<tr${x.input.years === r.input.years ? ' class="now"' : ''}><th scope="row">${count(t.years, x.input.years)}<small>${+x.input.rate.toFixed(2)}%</small></th>${cells(x)}</tr>`);
  return [o.title, `<table class="plain"><thead><tr>${columns.map((c) => `<th scope="col">${fill(c, { per })}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table><p class="note">${note}</p>`];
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
    ['price', money(r.input.price)], ['gst', money(-r.gstCredit)], ['setup', money(r.input.setupFee)],
    ...(r.adjustment || r.input.extras || r.upfrontInsurance ? [['adjustment', money(r.adjustment + r.input.extras + r.upfrontInsurance)]] : []),
    ...(r.brokerage ? [['brokerage', money(r.brokerage)]] : []), ['financed', money(r.financed + r.brokerage), 'sum'],
    ['payment', money(r.payment)], ['interest', money(r.leaseInterest - r.brokerage)], ['residual', money(r.residual)],
  ].map(([k, v, cls]) => `<tr class="${cls ?? ''}"><th scope="row">${o[k]}</th><td>${v}</td></tr>`).join('');
  return [o.title, `<table class="plain"><tbody>${lines}<tr><th scope="row">${o.fbt}</th><td>${percent(r.fbtRule.rate)}%</td></tr></tbody></table><p class="note">${fill(o.rules[r.fbtRule.rule], LIMITS)}</p>`];
}

// The bar at the foot of a phone screen. It says where things stand, and goes to what comes next.
function mini(r, t, per) {
  const o = t.out.mini;
  const { term, gap, ahead, close, label } = comparison(r, t);
  const change = close ? t.ui.about : `${ahead ? t.ui.plus : t.ui.minus} ${money(Math.abs(gap))}`;
  const first = r.quote ? fill(o.rate, { rate: +r.input.rate.toFixed(2) }) : fill(o.drop, { amount: money(payLines(r).less), per });
  return { mini: `<span>${first}</span> <span>${term} · ${label} · ${change}</span>`,
    'mini-go': r.quote ? o.toQuote : o.toResults, go: r.quote ? 'r-quote' : 'results' };
}
// The same bar when a field has to be filled in or put right first.
export const miniTo = (text, go) => ({ mini: `<span>${text} →</span>`, 'mini-go': '', go });

// Why saved plans differ. When only the quotes differ, the gap to the cheapest one is split into its
// parts. When the plans are for different cars or people, it names what is different instead.
const PLAN_CONDITIONS = {
  carType: (r) => [r.input.carType, r.fbtRule.rule], price: (r) => [r.input.price, r.baseValue], salary: (r) => r.input.salary, term: (r) => r.input.years,
  running: (r) => [r.runningRetail, r.chargeGap], policy: (r) => [r.input.superOnReduced, r.input.gstPassedOn],
  personal: ({ input: i }) => [i.hospitalCover, i.help && [i.helpBalance], i.family && [i.partner, i.children]],
  offset: ({ input: i }) => i.earnRate && [i.earnRate, i.valuation], loan: ({ input: i }) => [i.deposit, i.loanRate, i.loanFee, i.loanPeriods],
};
export function planDifferences(list) {
  return Object.keys(PLAN_CONDITIONS).filter((k) => new Set(list.map((r) => JSON.stringify(PLAN_CONDITIONS[k](r)))).size > 1);
}
export function planGap(r, best) {
  const { years } = r.input;
  const more = (...keys) => keys.reduce((sum, k) => sum + (best.breakdown[k] - r.breakdown[k]) * years, 0);
  return roundTogether({
    interest: more('interest'), fees: more('fees'), adjustment: more('adjustment'), tax: more('taxSaved'),
    gst: more('gstCar', 'gstRunning', 'gstKept', 'gstResidual', 'gstPostTax'), fbt: more('fbt'),
    surcharge: more('surcharge'), super: more('super'), earned: more('earned', 'loanFees'),
  }, Math.round(r.totals.novated) - Math.round(best.totals.novated));
}
export function planNotes(list, t) {
  if (list.length < 2) return '';
  const d = t.ui.d;
  const different = planDifferences(list);
  if (different.length) return `<p class="caution">${fill(d.different, { list: different.map((k) => d.differ[k]).join(d.comma) })}</p>`;
  const letter = (r) => String.fromCharCode(65 + list.indexOf(r));
  const best = list.reduce((a, b) => (Math.round(b.totals.novated) < Math.round(a.totals.novated) ? b : a));
  return `<ul class="gaps">${list.filter((r) => r !== best).map((r) => {
    const parts = Object.entries(planGap(r, best)).filter(([, v]) => v).sort(([, a], [, b]) => Math.abs(b) - Math.abs(a));
    const total = Math.round(r.totals.novated) - Math.round(best.totals.novated);
    const values = { plan: letter(r), best: letter(best), sum: money(total) };
    return `<li>${total ? `<b>${fill(d.gap, values)}</b> ${parts.map(([k, v]) => `<span>${d.gapParts[k]} ${signed(v)}</span>`).join(' ')}` : fill(d.gapNone, values)}</li>`;
  }).join('')}</ul>`;
}

// The assumptions that move the result most, so that nobody has to open the panel to see them.
const assumed = (r, t) => fill(t.out.assumed, {
  road: money(r.input.onRoad), rego: money(r.input.rego), service: money(r.input.service),
});

const basis = (r, u) => r.input.valuation === 'future' ? u.d.future : u.pv;

function benchmark(r, t, sample) {
  const { ui: u } = t;
  const d = u.d;
  const { count: n, width, low, high, middle, rank, below } = sample;
  const at = x => Math.max(0, Math.min(100, x / Math.max(16, r.input.rate + 1, high + 2) * 100));
  const source = fill(width ? d.marketHint : d.marketFallback, {
    n, width, base: money(r.baseValue), term: count(t.years, r.input.years),
  });
  const rate = +r.input.rate.toFixed(2);
  return `<div class="check-heading"><h3>${d.marketTitle}</h3><a href="https://novatedlease.guide/tools/quote-lookup/" target="_blank" rel="noreferrer">novatedlease.guide ↗</a></div>
    <p class="note">${source}${width === 20 ? ' ' + d.wider : ''}</p>
    <div class="bench-line" aria-hidden="true"><i style="left:${at(low)}%;width:${at(high)-at(low)}%"></i>
      <b style="left:${at(middle)}%"></b><em style="left:${at(rate)}%"></em></div>
    <div class="facts"><span>${d.marketRange}<strong>${low}–${high}%</strong></span>
    <span>${d.median}<strong>${middle}%</strong></span><span>${d.me}<strong>${rate}%</strong></span></div>
    <div class="sample-note"><b>${fill(d.rank, { n: below, pct: rank })}</b><small>${d.source}</small></div>${r.quote ? doubts(r, t) : ''}`;
}

function negotiation(r, t, sample, thresholds) {
  const u = t.ui, d = u.d;
  const target = r.input.targetRate ?? sample.middle;
  const test = atRate(r, target);
  const diff = Math.round(r.totals.novated - test.totals.novated);
  const cells = ['cash', 'loan'].map(key => {
    const value = thresholds[key];
    return `<div>${u[key]}<strong>${value}</strong></div>`;
  }).join('');
  const message = test.flags.unaffordable ? t.out.terms.tooMuch : fill(diff > 0 ? d.negSave : diff < 0 ? d.negCost : d.negEqual, { rate: target, sum: money(Math.abs(diff)) });
  return `<p class="offer ${diff < 0 ? 'negative' : ''}">${message}</p>
    <h4>${d.cap}</h4><div class="caps">${cells}</div><small>${d.capNote}</small>`;
}

function impact(r, t) {
  const d = t.ui.d;
  const { gap, close } = comparison(r, t);
  const messages = [];
  if (r.input.carType === 'ev' && r.input.charging !== 'budget') {
    messages.push(fill(d.powerOutput, { budget: money(r.energy), real: money(r.actual), gap: signed(r.chargeGap) }));
  }
  if (r.input.extras) messages.push(fill(d.feeInfo, { sum: money(r.input.extras) }));
  if (r.input.firstIns) messages.push(fill(d.feeOn, { sum: money(r.upfrontInsurance) }));
  if (Math.abs(r.adjustment) >= 1) messages.push(fill(r.adjustment > 0 ? d.feeOff : d.feeShort, { sum: money(Math.abs(r.adjustment)) }));
  if (close) messages.push(d.close);
  const sg = `<div class="facts cash-split">
    <span>${d.cashOnly}<strong>${signed(gap + r.superCost)}</strong></span>
    <span>${d.sg}<strong>${money(-r.superCost)}</strong></span>
    <span>${d.net}<strong>${signed(gap)}</strong></span></div>`;
  return sg + (r.superCost ? `<small>${d.sgHelp}</small>` : '') +
    messages.map(x => `<p class="caution">${x}</p>`).join('');
}

function offsetChart(r, t) {
  if (!r.input.earnRate) return '';
  const points = offsetSeries(r);
  const min = Math.min(...points), range = Math.max(...points) - min || 1;
  const coords = points.map((v, n) => [8 + n * 464 / (points.length - 1), 84 - (v - min) / range * 76]);
  return `<div class="sample-note"><b>${t.ui.d.curve}</b><b>${signed(points.at(-1))}</b></div>
    <svg aria-hidden="true" viewBox="0 0 480 94"><path d="M8 ${coords[0][1]} H472" stroke="#d3e0ed"/>
      <polyline fill="none" stroke="#197e80" stroke-width="3" points="${coords.join(' ')}"/>
      ${coords.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#197e80"/>`).join('')}</svg>
    <div class="axis">${points.map((x,n) => `<span>${n ? count(t.years,n) : '0'}<b>${money(x)}</b></span>`).join('')}</div>
    <small>${t.ui.d.curveHint}</small>`;
}

function keepPanel(r, t) {
  const i = r.input, u = t.ui, d = u.d;
  if (!i.keepCar) return '';
  const heading = `<h3>${d.ownership} · ${count(t.years,i.years)}${i.earnRate ? ' · '+basis(r,u) : ''}</h3>`;
  if (i.newEnd === undefined || i.oldEnd === undefined) return heading + `<a href="#oldEnd">${d.needSales}</a>`;
  const rows = Object.entries(ownership(r)).map(([key,value]) => ({
    label: key === 'keep' ? d.keep : fill(t.out.totals[key], {loanRate:i.loanRate}), value,
  })).sort((a,b) => a.value-b.value);
  rows[0].kind = 'best';
  rows[0].label += ' · ' + u.cheapest;
  return heading + bars(rows) + `<p class="note">${d.keepNote}</p>`;
}

function checkPanel(r, t, checks) {
  const u = t.ui;
  const cell = (n, flip = false) => {
    const label = n ? fill(n > 0 ? u.gain : u.loss, { sum: money(Math.abs(n)) }) : u.equal;
    return `<td class="${n < 0 ? 'loss' : 'gain'}">${label}${flip ? `<small>${u.reverses}</small>` : ''}</td>`;
  };
  const bases = ['loan', 'cash'];
  const current = bases.map(key => cell(Math.round(r.totals[key] - r.totals.novated))).join('');
  const rows = checks.map(({ key, enabled, values, flips, unaffordable }) => {
    const cells = unaffordable ? `<td colspan="2">${t.out.terms.tooMuch}</td>`
      : bases.map(k => cell(values[k], flips.includes(k))).join('');
    return `<tr><th scope="row">${u[key][enabled]}</th>${cells}</tr>`;
  }).join('');
  const flips = checks.some(x => x.flips.length && !x.unaffordable);
  const intro = fill(u.checkIntro, { term: count(t.years, r.input.years) });
  return `<div class="check-heading"><h3>${u.checks}</h3><a href="#employer-settings">${u.review}</a></div>
    <p class="note">${intro}${r.input.earnRate ? ' · ' + basis(r, u) : ''}</p>
    <table><thead><tr><th scope="col">${u.scenario}</th><th scope="col">${u.loan}</th><th scope="col">${u.cash}</th></tr></thead>
    <tbody><tr><th scope="row">${u.current}</th>${current}</tr>${rows}</tbody></table>
    ${flips ? `<p class="alert">${u.verify}</p>` : ''}<p class="note">${u.checkNote}</p>`;
}

// The parts under a heading that opens and closes. Each gives its title and what is under it.
const FOLDS = { bills, parts, totals, terms: termTable, end, leave, other, workings };

// Every part of the results, by the name of the element it goes in.
export function results(r, t) {
  const per = t.per[r.input.payPeriods];
  const quotePer = t.per[r.input.quoteUnit === 'rental' ? 12 : r.input.quoteUnit];
  if (r.input.hasQuote && !r.quote) {
    const message = quote(r, t, quotePer);
    const next = r.flags.countOdd ? miniTo(t.ui.quoteInvalid, 'quoteCount') : r.flags.residualOdd ? miniTo(t.ui.quoteInvalid, 'quoteResidual')
      : miniTo(r.input.quotePayment === undefined ? t.ui.update : t.ui.quoteInvalid, 'quotePayment');
    return { quote: message, rated: rated(r, t, quotePer), ...next, notices: message, assumed: '' };
  }
  if (r.flags.unaffordable) {
    const why = t.out.notices.unaffordable;
    return { notices: `<p class="bad">${why}</p>`, ...miniTo(why, 'price'), assumed: assumed(r, t) };
  }
  const point = cashBreakEven(r);
  const plan = budget(r);
  const sample = market(r);
  const d = t.ui.d;
  const lite = t.ui.lite;
  const checks = policyChecks(r);
  const cache = new Map();
  const thresholds = {};
  for (const key of ['cash', 'loan']) {
    const c = ceiling(r, key, cache);
    thresholds[key] = c.kind === 'cross' ? c.rate + '%' : c.kind === 'step' ? c.rate + '% · ' + d.step : d[c.kind];
  }
  const selected = r.input.comparison;
  const flip = checks.some(x => !x.unaffordable && x.flips.length);
  const out = {
    threshold: `<span>${selected === 'cash' ? lite.thresholdCash : lite.thresholdLoan}</span><strong>${thresholds[selected]}</strong>`,
    warning: flip ? `${lite.flip}&nbsp;· <a href="#r-checks">${lite.policyLink}</a>` : '',
    nearby: medians(r, t, sample),
    bench: benchmark(r, t, sample),
    negotiation: negotiation(r, t, sample, thresholds),
    ownership: keepPanel(r, t),
    curve: offsetChart(r, t),
    impact: impact(r, t),
    payment: fill(d.repayment, { pay: money(r.loanInstalment), fee: money(r.input.loanFee), interest: money(loanExtra(r, r.loanInterest)) }),
    power: fill(d.powerOutput, { budget: money(r.energy), real: money(r.actual), gap: signed(r.chargeGap) }),
    checks: checkPanel(r, t, checks),
    interest: rateImpact(r, t),
    projection: projection(r, t),
    budget: fill(plan.due ? t.ui.cashFlow : t.ui.cashBasic, { per, sum: money(plan.total), due: money(plan.due) }) + (r.chargeGap > 0 ? ' ' + d.powerBuffer : ''),
    balance: point === null ? fill(t.ui.baseline, { rate: r.input.earnRate })
      : fill(t.ui.balance, { rate: point.toFixed(2) }),
    lead: lead(r, t, per), quote: quote(r, t, quotePer), rated: rated(r, t, quotePer), notices: notices(r, t), slip: payslip(r, t),
    ...mini(r, t, per), assumed: assumed(r, t),
  };
  for (const [name, make] of Object.entries(FOLDS)) [out[`${name}-title`], out[name]] = make(r, t, per);
  return out;
}
