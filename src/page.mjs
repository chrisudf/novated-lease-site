// The whole page as one HTML string, for one language.
import { skyline } from './skyline.mjs';
import { budget, compute, payLines, roundTogether, statutoryRate, withDefaults } from './calc.mjs';
import { CHOICES, RANGES } from './fields.mjs';
import { CHECKED, DEFAULTS, EV_BILL, FBT, FUEL, LCT_FUEL_EFFICIENT, RESIDUAL, SOURCES, TAX_YEAR, TERM_QUOTES } from './rules.mjs';
import en from './text/en.mjs';
import { LIMITS, bars, count, fill, loanExtra, money, results, signed } from './view.mjs';

const SYMBOLS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="mark" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#113556"/>
<path fill="#94f0dc" d="M8 46 24 17h11L19 46Zm17 0 16-29h14L39 46Z"/><path fill="#fff" d="m44 46 9-17 4 17Z"/></symbol>
<symbol id="car" viewBox="0 0 340 122">
  <clipPath id="shell"><path d="M22 93C12 92 8 84 9 72 10 62 13 56 20 50 29 39 39 26 54 20 78 12 120 10 156 11 184 12 202 20 222 36L236 47C272 50 302 55 318 64 328 70 331 78 330 86 329 91 325 93 318 93H293A31 31 0 0 0 231 93H105A31 31 0 0 0 43 93Z"/></clipPath>
  <g clip-path="url(#shell)">
    <path fill="#64caed" d="M0 0H340V122H0Z"/>
    <path fill="#256996" d="M0 78C70 84 230 84 340 80V122H0Z"/>
    <path fill="none" stroke="#bff8ff" stroke-width="3" d="M16 57C90 51 214 51 326 70"/>
  </g>
  <path fill="#10233f" d="M60 46 73 29C92 22 112 20 137 20L141 47ZM149 20C172 21 186 27 204 40L212 47H152Z"/>
  <path fill="#7cc4e8" opacity=".55" d="M96 23C108 21 118 20 128 20L112 46H82ZM172 22C180 24 188 28 196 34L186 47H168Z"/>
  <path fill="none" stroke="#11527f" stroke-width="1.6" d="M146 47C147 62 146 76 143 87M72 46C70 58 74 66 82 72M214 48C222 58 224 70 222 84"/>
  <path fill="#11527f" d="M120 57h14v3.4h-14zM188 58h14v3.4h-14z"/>
  <path fill="#fff1b8" d="M302 58C314 61 323 67 327 74L311 72C305 69 302 64 302 58Z"/>
  <path fill="#7d160c" d="M14 56 28 54 26 65 10 67Z"/>
  <g fill="#10233f"><circle cx="74" cy="94" r="27"/><circle cx="262" cy="94" r="27"/></g>
  <g fill="#dfe8ef"><circle cx="74" cy="94" r="16"/><circle cx="262" cy="94" r="16"/></g>
  <g stroke="#10233f" stroke-width="4"><path d="M74 80V108M61 87 87 101M61 101 87 87"/><path d="M262 80V108M249 87 275 101M249 101 275 87"/></g>
</symbol>
<symbol id="you" viewBox="0 0 96 96"><circle cx="48" cy="28" r="17" fill="#10233f"/><path fill="#64caed" d="M10 96C10 68 26 54 48 54S86 68 86 96Z"/><path fill="#fff" d="M39 54 48 68 57 54Z"/></symbol>
<symbol id="employer" viewBox="0 0 96 96"><path fill="#1f7fbd" d="M14 10H66V96H14Z"/><path fill="#10233f" d="M66 34H86V96H66Z"/><path fill="#d9eefa" d="M23 20h12v10H23zM45 20h12v10H45zM23 40h12v10H23zM45 40h12v10H45zM23 60h12v10H23zM45 60h12v10H45z"/><path fill="#fff" d="M33 80H47V96H33Z"/><path fill="#7cc4e8" d="M72 44h8v8h-8zM72 60h8v8h-8zM72 76h8v8h-8z"/></symbol>
<symbol id="finance" viewBox="0 0 96 96"><path fill="#10233f" d="M48 8 92 36H4Z"/><path fill="#1f7fbd" d="M14 44H26V78H14ZM42 44H54V78H42ZM70 44H82V78H70Z"/><path fill="#10233f" d="M6 82H90V96H6Z"/><circle cx="48" cy="25" r="6" fill="#ffd34e"/></symbol>
</svg>`;

// A date from rules.mjs the way each language writes it: 23 December 2026, 2026 年 12 月 23 日.
function day(iso, code) {
  const text = new Intl.DateTimeFormat(code === 'en' ? 'en-AU' : code, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
  return code === 'en' ? text : text.replace(/\D/g, ' $& ').trim(); // spaces around 年, 月 and 日, as elsewhere in the Chinese
}

const STUDIO = '<a href="https://nomad403.cc" target="_blank" rel="noopener noreferrer">nomad403</a>';
const EMAIL = '<a href="mailto:cheng@nomad403.cc">cheng@nomad403.cc</a>';

const energyHint = (t) => Object.fromEntries(Object.entries(t.calc.energy.hint)
  .map(([carType, text]) => [carType, fill(text, { price: FUEL.price, litres: FUEL[carType] })]));

function form(t) {
  const c = t.calc;
  const d = t.ui.d;
  const lite = t.ui.lite;
  const i = withDefaults({});
  const sample = TERM_QUOTES[i.years];
  const initial = results(compute({}), t);
  const show = (n) => (n === undefined ? '' : n.toLocaleString('en-AU', { maximumFractionDigits: 2 }));
  const hint = (name, text) => (text ? `<small id="${name}-hint">${text}</small>` : '');
  // What describes a field: its hint, and under it the place where app.mjs says a number is wrong.
  const described = (name, text) => `aria-describedby="${text ? `${name}-hint ` : ''}${name}-error"`;

  const choice = (name, note) => `<fieldset class="seg"><legend>${c[name].label}</legend><div>${CHOICES[name].map((value) => `<label><input type="radio" name="${name}" value="${value}"${i[name] === value ? ' checked' : ''}><span>${c[name][value] ?? value}</span></label>`).join('')}</div>${hint(name, note)}</fieldset>`;

  // The two main amounts also get a slider: [from, to, step].
  const amount = (name, slider) => {
    const { label, unit } = c[name];
    const [min, max] = RANGES[name];
    const caption = `<label for="${name}">${label}</label>`;
    const heading = name !== 'rate' ? caption : `<div class="rate-title">${caption}
      <div id="rate-info">
        <button type="button" id="rate-info-button" aria-label="${lite.rateInfo}" aria-controls="rate-info-panel" aria-expanded="false"><span aria-hidden="true">i</span></button>
        <div id="rate-info-panel" hidden>
          <strong id="rate-info-stat">${fill(lite.rateStat, { term: count(t.years, i.years), n: sample.count, rate: sample.middle })}</strong>
          <p>${lite.rateCaution}</p>
          <a href="${SOURCES.rates}" target="_blank" rel="noopener noreferrer">novatedlease.guide ↗</a> · ${lite.rateDate}
        </div>
      </div>
    </div>`;
    const text = name === 'rate' ? fill(t.ui.rateHint, { term: count(t.years, i.years), n: sample.count })
      : name === 'energy' ? energyHint(t)[i.carType] : c[name].hint && fill(c[name].hint, { ...LIMITS, per: t.per[i.payPeriods] });
    return `<div class="amount" id="${name}-row">${heading}<span class="box">${unit ? '' : '<i>$</i>'}<input id="${name}" name="${name}"${name === 'loanRate' ? ' form="form"' : ''} type="text" inputmode="decimal" autocomplete="off" value="${show(i[name])}"${c[name].empty ? ` placeholder="${fill(c[name].empty, { n: i.years * 12 })}"` : ''} ${described(name, text)} data-range="${fill(['quoteCount', 'children'].includes(name) ? c.rangeWhole : c.range, { min: show(min), max: show(max) })}">${unit ? `<i>${unit}</i>` : ''}</span>${slider ? `<input type="range" data-for="${name}" min="${slider[0]}" max="${slider[1]}" step="${slider[2]}" value="${i[name]}" aria-label="${label}">` : ''}${name === 'rate' ? '' : hint(name, text)}<small class="error" id="${name}-error" role="alert"></small></div>`;
  };
  const select = (name) => `<div class="amount wide" id="${name}-row"><label for="${name}">${c[name].label}</label><select name="${name}" id="${name}">${CHOICES[name].map((v) => `<option value="${v}"${i[name] === v ? ' selected' : ''}>${c[name][v]}</option>`).join('')}</select></div>`;
  const tick = (name) => `<label class="tick"><input type="checkbox" id="${name}" name="${name}"${i[name] ? ' checked' : ''}><span>${c[name].label}</span></label>`;
  const group = (name, body) => `<fieldset class="group"><legend>${c.groups[name]}</legend>${body}</fieldset>`;

  const pair = (a, b) => `<div class="pair">${amount(a)}${amount(b)}</div>`;
  const options = (id, title, body) => `<details class="options" id="${id}"><summary>${title}</summary><div>${body}</div></details>`;

  return `<form id="form" aria-label="${c.inputs}" novalidate>
<noscript><p class="notice">${c.noscript}</p></noscript>
<div class="form-title">${choice('hasQuote')}<button type="reset">↺ ${c.reset}</button></div>
<p id="undone" role="status" hidden><span></span> <button type="button">${t.ui.d.takeBack}</button></p>
${choice('carType')}
<div class="pair">${amount('price', [20000, 150000, 1000])}${amount('salary', [40000, 300000, 1000])}</div>
${choice('years')}
<div id="lease-rate">
  ${choice('rateMode')}
  ${amount('rate')}
  <div class="nearby" id="r-nearby">${initial.nearby}</div>
</div>
<div class="quoted" id="quote-fields" hidden>
  <p class="rated" id="r-rated"></p>
  ${select('quoteUnit')}${amount('quotePayment')}${amount('quoteCount')}${amount('quoteResidual')}
  ${amount('quotePrincipal')}${amount('brokerage')}${select('timing')}
  <div id="quote-fees"></div><small>${c.quoteMore}</small>
</div>
<div id="threshold-costs"></div>
<details id="assumptions" class="drawer"><summary>${lite.assume}<span id="custom" hidden>${lite.custom}</span></summary>
<div class="settings-body">
  <div id="term-presets">
    <h3>${lite.moreRate}</h3>
    ${hint('rate',fill(t.ui.rateHint,{term:count(t.years,i.years), n:sample.count}))}
    <div class="benchmarks" role="group" aria-label="${c.samples}">
    ${['low', 'middle', 'high'].map(k => `<button type="button" data-band="${k}" data-rate="${sample[k]}" aria-pressed="${i.rate === sample[k]}">${k === 'middle' ? c.median + ' ' : ''}${sample[k]}%</button>`).join('')}
  </div>
  <p id="r-interest">${initial.interest}</p>
  <small id="mode-note">${t.ui.auto}</small>
  </div>
  <section class="form-section" id="vehicle-settings">
    <h2>${lite.car}</h2>
    <small>${c.carType.hint}</small>
    ${pair('km','insurance')}${amount('energy')}${amount('service')}${amount('rego')}
${options('electric-settings', d.detailsPower, `${choice('charging')}<small>${d.powerNote}</small>
  <div id="tariffs"><small>${d.mixHelp}</small>${pair('power','homePrice')}${pair('publicShare','publicPrice')}${pair('solarShare','solarPrice')}</div>
  ${amount('actualEnergy')}<small id="r-power">${initial.power}</small>`)}
${options('finance-settings', d.detailsFees, `${amount('extras')}${tick('firstIns')}<small>${d.feeHelp}</small>`)}
${choice('payPeriods')}
<div id="ev-fields">
  ${choice('vehicle')}
  <div id="history" hidden>${select('firstUse')}${select('lctHistory')}</div>
  ${select('signing')}
</div>
  </section>
<section class="form-section" id="compare-inputs">
  <h2>${c.second}</h2>
  <div class="pair" id="rates">${amount('loanRate')}${amount('earnRate')}</div>
  <div id="offset-choices" class="benchmarks" role="group" aria-label="${t.ui.earnOptions}">
    ${[0, 5, 6, 7].map(v => `<button type="button" data-offset="${v}" aria-pressed="${i.earnRate === v}">${v}%</button>`).join('')}
  </div>
  <small>${t.ui.offsetHint}</small>
  <div id="value-mode">${choice('valuation')}</div>
  ${options('loan-settings', d.detailsLoan, pair('deposit','loanFee') + choice('loanPeriods') + `<small id="r-payment">${initial.payment}</small>`)}
  ${tick('keepCar')}
  <div id="keep-fields"><small>${d.keepHelp}</small>${pair('oldValue','oldRun')}${pair('oldEnd','newEnd')}</div>
</section>
<section class="form-section" id="employer-settings" tabindex="-1">
  <h2>${c.third}</h2>
  ${tick('gstPassedOn')}${tick('superOnReduced')}
  ${tick('help')}${amount('helpBalance')}${tick('hospitalCover')}
</section>

<details id="advanced"><summary><span>${c.more}<small id="r-assumed">${initial.assumed}</small></span></summary>
<div class="amount wide"><label for="start">${c.start.label}</label>
<input type="date" id="start" name="start" min="2026-07-01" max="2099-12-31" data-range="${t.ui.date}" aria-describedby="start-hint start-error">
${hint('start', c.start.hint)}<small class="error" id="start-error" role="alert"></small></div>
<div id="advanced-fees">
  <div id="fees" class="pair">${amount('setupFee')}${amount('adminFee')}</div>
  ${amount('onRoad')}
</div>
${options('tax-settings', d.detailsGST, `<small>${d.gstHelp}</small>${amount('ctp')}${pair('regoGST','ctpGST')}${amount('insuranceGST')}`)}
${group('you', tick('family') + amount('partner') + amount('children'))}
</details>
</div></details>
<p class="foot"><small>${c.privacy}</small></p>
</form>`;
}

function formTarget(t) {
  const c = t.calc;
  const [min, max] = RANGES.targetRate;
  return `<label for="targetRate">${c.targetRate.label}</label><span class="box"><input id="targetRate" name="targetRate" type="text" form="form" inputmode="decimal" autocomplete="off" aria-describedby="target-hint targetRate-error" data-range="${fill(c.range, { min, max })}"><i>%</i></span>`;
}

function payoffTable(t) {
  const p = t.payoff;
  const cell = (n) => `<td${Math.round(n) < 0 ? ' class="neg"' : ''}>${money(n)}</td>`;
  const rows = [60000, 100000, 150000, 200000].map((salary) => {
    const saved = ['ev', 'petrol'].map((carType) => compute({ carType, salary }).savedAYear);
    return `<tr><th scope="row">${money(salary)}</th>${saved.map((s) => cell(s.vsLoan) + cell(s.vsCash)).join('')}</tr>`;
  });
  return `<div class="scroll"><table class="plain payoff"><caption>${fill(p.caption, { price: money(DEFAULTS.price) })}</caption>
<thead><tr><th scope="col" rowspan="2">${p.salary}</th><th scope="colgroup" colspan="2">${p.ev}</th><th scope="colgroup" colspan="2">${p.petrol}</th></tr>
<tr><th scope="col">${p.loan}</th><th scope="col">${p.cash}</th><th scope="col">${p.loan}</th><th scope="col">${p.cash}</th></tr></thead>
<tbody>${rows.join('')}</tbody></table></div><p class="note">${p.note}</p>`;
}

// The example's saving against cash over the whole lease, line by line. The lines are the
// calculator's own breakdown, rounded so that they add up to the saving at the top of the page.
function worthTable(r, t, say) {
  const w = t.worth;
  const { taxSaved, gstCar, gstRunning, gstResidual, fees } = r.breakdown;
  const { years } = r.input;
  const total = r.totals.cash - r.totals.novated;
  const items = { taxSaved, gstCar, gstRunning, interest: -r.leaseInterest / years, fees, gstResidual };
  const whole = roundTogether(Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v * years])), total);
  const group = (title, keys) => `<tbody><tr><th scope="colgroup" colspan="2">${title}</th></tr>${keys.map((k) => `<tr><th scope="row">${w.rows[k]}</th><td${whole[k] < 0 ? ' class="neg"' : ''}>${signed(whole[k])}</td></tr>`).join('')}</tbody>`;
  return `<table class="plain worth"><caption>${say(w.caption)}</caption>${group(w.saves, ['taxSaved', 'gstCar', 'gstRunning'])}${group(w.adds, ['interest', 'fees', 'gstResidual'])}<tbody><tr class="sum"><th scope="row">${w.ahead}</th><td>${money(total)}</td></tr></tbody></table>`;
}

// How much of the price is taxed, for each kind of car and signing date. It asks the same rule as
// the calculator.
function datesTable(t, say) {
  const f = t.fbt;
  const cars = [['ev', EV_BILL.priceCap], ['ev', LCT_FUEL_EFFICIENT], ['ev', LCT_FUEL_EFFICIENT + 1], ['petrol', DEFAULTS.price]];
  const rows = cars.map(([carType, price], k) => `<tr><th scope="row">${say(f.kinds[k])}</th>${CHOICES.signing.map((when) => `<td>${statutoryRate(carType, price, when).rate * 100}%</td>`).join('')}</tr>`);
  return `<table class="plain dates"><caption>${f.datesCaption}</caption>
<thead><tr><td></td><th scope="colgroup">${f.law}</th><th scope="colgroup" colspan="2">${f.bill}</th></tr>
<tr><th scope="col">${f.signed}</th>${CHOICES.signing.map((when) => `<th scope="col">${f.when[when]}</th>`).join('')}</tr></thead>
<tbody>${rows.join('')}</tbody></table>`;
}

// On a phone each row turns into a small block, which takes the table roles away from the browser's
// own markup, so they are spelled out.
function compareTable(t, say) {
  const c = t.compare;
  const ways = ['novated', 'loan', 'cash'];
  return `<table class="plain compare" role="table"><thead role="rowgroup"><tr role="row"><td role="cell"></td>${ways.map((w) => `<th scope="col" role="columnheader">${c[w]}</th>`).join('')}</tr></thead>
<tbody role="rowgroup">${c.rows.map((x) => `<tr role="row"><th scope="row" role="rowheader">${x.name}</th>${ways.map((w) => `<td role="cell" data-way="${c[w]}">${say(x[w])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

// A reader asked about a 1.2% loan against a lease at the median rate. It stands for any cheap one.
const LOW_LOAN = 1.2;
// How far the lease on the example car ends up ahead of a loan at this rate.
const aheadOfLoan = (carType, loanRate) => {
  const { totals } = compute({ carType, loanRate });
  return totals.loan - totals.novated;
};

// The car loan rate at which the loan and the lease on the example car cost the same.
function evenLoanRate(carType) {
  let [low, high] = RANGES.loanRate;
  for (let n = 0; n < 26; n++) {
    const mid = (low + high) / 2;
    if (aheadOfLoan(carType, mid) < 0) low = mid;
    else high = mid;
  }
  return low.toFixed(1);
}

export function page(t, { root, otherHref }) {
  const r = compute({});
  const out = results(r, t);
  const petrol = compute({ carType: 'petrol' });
  const values = {
    ...LIMITS,
    price: money(r.input.price),
    salary: money(r.input.salary),
    taxSaved: money(r.taxSaved),
    gstCar: money(r.gstCredit),
    gstRunning: money(r.breakdown.gstRunning),
    drop: money(payLines(r).less),
    leaveMonthly: money(r.leaving.monthly),
    owedFull: money(r.leaving.owed[1].full),
    owedLeast: money(r.leaving.owed[1].least),
    residual: money(r.residualWithGst),
    reserve: money(budget(r).reserve),
    rfba: money(r.reportable),
    incomeAfter: money(r.incomeTest.after),
    share: FBT.statutory * 100,
    grossUp: FBT.grossUpType1,
    fbtRate: FBT.rate * 100,
    petrolBase: money(petrol.baseValue),
    benefit: money(petrol.postTax),
    fbtOwed: money(petrol.postTax * FBT.grossUpType1 * FBT.rate),
    postTaxGst: money(petrol.bills.gstPostTax),
    petrolPreTax: money(petrol.preTax),
    evPreTax: money(r.preTax),
    term: count(t.years, r.input.years),
    leaseRate: r.input.rate,
    loanInterest: money(loanExtra(r)),
    aheadLoan: money(r.totals.loan - r.totals.novated),
    petrolBehind: money(petrol.totals.novated - petrol.totals.cash),
    lowLoan: LOW_LOAN,
    evAheadLow: money(aheadOfLoan('ev', LOW_LOAN)),
    evAheadFree: money(aheadOfLoan('ev', 0)),
    petrolBehindLow: money(-aheadOfLoan('petrol', LOW_LOAN)),
    petrolEven: evenLoanRate('petrol'),
    point: money(compute({ rate: r.input.rate + 1 }).rentals - r.rentals),
    super: money(r.superLost),
    rate: LIMITS.middle,
    loanRate: r.input.loanRate,
    checked: day(CHECKED, t.code),
    taxYear: TAX_YEAR,
    site: t.site,
  };
  const say = (text) => fill(text, values);
  const strong = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, `<b>${v}</b>`]));
  const fold = (name, wide) => `<details class="fold${wide ? ' wide' : ''}" open><summary><h4 id="r-${name}-title">${out[`${name}-title`]}</h4></summary><div id="r-${name}">${out[name]}</div></details>`;
  // A link into the calculator. "quote" opens it with the fields for a quote showing.
  const go = (x) => (x.to ? ` <a href="#calculator"${x.to === 'quote' ? ' data-quote' : ''}>${x.go}</a>` : '');
  const sourceList = (label, keep) => {
    const links = Object.entries(SOURCES).filter(([, url]) => new URL(url).hostname.endsWith('.gov.au') === keep);
    return `<details class="qa"><summary>${label} (${links.length})</summary><ul class="links">${links.map(([k, url]) => `<li><a href="${url.replace(/&/g, '&amp;')}">${sources.items[k]}</a> <small>${new URL(url).hostname.replace('www.', '')}</small></li>`).join('')}</ul></details>`;
  };
  const list = (items) => `<ul>${items.map((x) => `<li>${say(x)}</li>`).join('')}</ul>`;
  const questions = items => items.map(x => `<details class="qa"><summary>${x.q}</summary><p>${say(x.a)}</p></details>`).join('');
  const lite = t.ui.lite;
  const { how, why, payoff, worth, compare, fbt, calc, risks, steps, ask, faq, sources, about, footer } = t;

  return `<!doctype html>
<html lang="${t.code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<meta name="description" content="${t.description}">
<meta name="theme-color" content="#102d51">
<meta property="og:title" content="${t.title}">
<meta property="og:description" content="${t.description}">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="preload" href="${root}fonts/overpass-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}style.css">
</head>
<body id="top">
${SYMBOLS}
<a class="skip" href="#calculator">${t.skip}</a>
<header class="bar">
  <a class="brand" href="#top"><svg aria-hidden="true" viewBox="0 0 64 64"><use href="#mark"/></svg>${t.site}</a>
  <nav id="menu" aria-label="${t.nav.label}">${['calculator', 'how', 'risks', 'faq'].map((id) => `<a href="#${id}">${t.nav[id]}</a>`).join('')}</nav>
  <a class="lang" id="lang" href="${otherHref}" hreflang="${t.other.code}" lang="${t.other.code}" aria-label="${t.other.aria}">${t.other.label}</a>
</header>
<main>
<section class="band start">
  <div class="hero"><h1>${t.hero.h1.replace('，', '，<wbr>')}</h1><p>${lite.intro}</p></div>
  ${skyline}
</section>
<section class="band sky" id="calculator">
  <div class="head print-head"><h2>${calc.h2}</h2><p class="intro">${calc.intro}</p><p class="printed">${say(calc.printed)}</p></div>
  <div class="sheet">
    <div class="inputs">${form(t)}<a class="mini" id="mini" href="#results"><span id="r-mini">${out.mini}</span> <b id="r-mini-go">${out['mini-go']}</b></a></div>
    <div class="results" id="results" tabindex="-1">
      <h3 class="hide">${t.out.h3}</h3>
      <div class="ticket">
        <fieldset class="switch"><legend class="hide">${calc.comparison.label}</legend>
          ${['cash','loan'].map((v) => `<label><input type="radio" form="form" name="comparison" value="${v}"${v === r.input.comparison ? ' checked' : ''}><span>${calc.comparison[v]}</span></label>`).join('')}
        </fieldset>
        <div id="loan-slot"></div>
        <div id="r-lead">${out.lead}</div>
      </div>
      <section class="costs">
        <h3 id="r-totals-title">${out['totals-title']}</h3>
        <div id="r-totals">${out.totals}</div>
        <a class="break-even" id="r-threshold" href="#market">${out.threshold}</a>
        <p id="r-warning">${out.warning}</p>
      </section>
      <section class="costs" id="r-ownership">${out.ownership}</section>
      <div id="r-quote">${out.quote}</div>
      <div id="r-notices">${out.notices}</div>
      <details class="drawer" id="calculation-details">
        <summary>${lite.details}</summary>
        <div class="detail-stack">
      <div class="take"><p><button type="button" id="copy-link">${t.out.take.link}</button> <button type="button" id="print">${t.out.take.print}</button> <a href="#scenarios">${lite.quoteTools}</a> <span id="copied" role="status"></span></p>
        <label class="tick"><input type="checkbox" id="share-personal" aria-describedby="share-note"><span>${t.out.take.personal}</span></label><small id="share-note">${fill(t.out.take.without, { salary: money(DEFAULTS.salary) })}</small></div>
          <section class="costs">
        <div class="comparison"><span id="r-balance">${out.balance}</span> <button type="button" id="offset">${t.ui.offset}</button></div>
        <p id="r-budget">${out.budget}</p>
        <div id="r-impact">${out.impact}</div>
        <div id="r-curve">${out.curve}</div>
          </section>
      <section class="costs checks" id="r-checks">${out.checks}</section>
      <div id="r-projection"></div>
      <section class="costs" id="market">
        <div id="r-bench">${out.bench}</div>
        <div class="target-input">${formTarget(t)}<button type="button" id="use-median">${t.ui.d.testMedian}</button></div>
        <small class="error" id="targetRate-error" role="alert"></small><small id="target-hint">${t.ui.d.targetHint}</small>
        <div id="r-negotiation">${out.negotiation}</div>
      </section>
      <div class="wide" id="r-slip">${out.slip}</div>${fold('bills')}${fold('parts')}${fold('end')}${fold('terms', true)}${fold('leave', true)}${fold('other', true)}${fold('workings')}
      <details class="fold" open><summary><h4>${t.out.left.title}</h4></summary>${list(t.out.left.items)}</details>
        </div>
      </details>
      <details class="drawer" id="scenarios">
        <summary>${t.ui.d.saved} <span id="slot-count"></span></summary>
        <div class="save-controls"><input type="text" id="scenario-name" maxlength="32" placeholder="${t.ui.d.name}" aria-label="${t.ui.d.name}"><button type="button" id="store-plan">＋ ${t.ui.d.save}</button></div>
        <small>${t.ui.d.savedHint}</small><div id="plans"></div><button id="undo-plan" type="button" hidden>${t.ui.d.undo}</button>
        <p role="status" id="plan-status"></p>
      </details>
      <p class="note wide advice">${footer.text}</p>
    </div>
    <p class="hide" id="live" aria-live="polite"></p>
  </div>
</section>
<section class="band learn" id="how">
  <h2>${lite.how}</h2><p class="intro">${lite.howLead}</p>
  <div class="flow">
    ${how.parties.map((p,k) => `<div><svg aria-hidden="true"><use href="#${['you','employer','finance'][k]}"/></svg>${p.name}</div>`).join('<span aria-hidden="true">→</span>')}
  </div>
  <div class="basics">
    ${['tax','fbt','bills','end'].map(key => `<div><h3>${lite[key]}</h3><p>${say(lite[key+'Body'])}${key === 'fbt' ? ` <a href="#fbt">${lite.fbtLink}</a>` : ''}</p></div>`).join('')}
  </div>
  <details class="learn-more"><summary>${lite.guide}</summary>
<section class="topic" id="how-detail">
  <div class="head"><h2>${how.h2}</h2><p class="intro">${how.intro}</p></div>
  <div class="chain">
    ${how.parties.map((p, k) => `<div class="party"><svg aria-hidden="true"><use href="#${['you', 'employer', 'finance'][k]}"/></svg><h3>${p.name}</h3><p>${p.text}</p></div>${k < 2 ? `<p class="arrow"><span>${p.gives}</span></p>` : ''}`).join('')}
    <p class="back"><span><svg aria-hidden="true"><use href="#car"/></svg>${how.parties[2].gives}</span></p>
    <p class="again" aria-hidden="true"><svg><use href="#you"/></svg>${how.parties[0].name}</p>
  </div>
  <div class="split even">
    <div><h3 class="big">${how.endTitle}</h3><p>${how.endText}</p><p>${how.choices}</p>${list(how.options)}<p class="note">${how.note}</p></div>
    <figure><figcaption>${how.chart}</figcaption>${bars(Object.entries(RESIDUAL).map(([n, share]) => ({ label: count(how.lease, Number(n)), value: share, text: `${(share * 100).toFixed(2)}%` })), 1)}</figure>
  </div>
</section>
<section class="topic" id="why">
  <div class="split">
    <div class="head"><h2>${why.h2}</h2><p>${say(why.intro)}</p></div>
    <div class="gains">${why.items.map((x) => `<div><p class="figure"><strong>${say(x.figure)}</strong> ${x.unit}</p><div><h3>${x.title}</h3><p>${say(x.text)}</p></div></div>`).join('')}</div>
  </div>
</section>
<section class="topic" id="payoff">
  <h2>${payoff.h2}</h2>
  <div class="split even">
    <div>${payoffTable(t)}</div>
    <div class="signs"><div class="good"><h3>${payoff.goodTitle}</h3>${list(payoff.good)}</div><div class="bad"><h3>${payoff.badTitle}</h3>${list(payoff.bad)}</div></div>
  </div>
</section>
<section class="topic" id="compare">
  <div class="head"><h2>${compare.h2}</h2><p class="intro">${compare.intro}</p></div>
  ${compareTable(t, say)}
</section>
<section class="topic" id="fbt">
  <h2>${fbt.h2}</h2>
  <div class="split even">
    <div><h3 class="big">${fbt.petrolTitle}</h3><p>${say(fbt.petrolText)}</p>
      <table class="plain"><tbody>${fbt.sum.map((x, k) => `<tr${k === 3 ? ' class="sum"' : ''}><th scope="row">${say(x.name)}</th><td>${say(x.amount)}</td></tr>`).join('')}</tbody></table>
      <p>${say(fbt.petrolAfter)}</p><p class="note">${say(fbt.petrolNote)}</p></div>
    <div><h3 class="big">${fbt.datesTitle}</h3>${datesTable(t, say)}<p class="note">${fbt.datesNote}</p></div>
  </div>
  <h3 class="big">${fbt.rateTitle}</h3>
  <div class="thirds">${fbt.rate.map((x) => `<div><h3>${x.title}</h3><p>${say(x.text)}</p></div>`).join('')}</div>
</section>
  </details>
</section>
<section class="band learn" id="worth">
  <h2>${worth.h2}</h2><p class="intro">${worth.rule}</p>
  <div class="split even">
    <div>${worthTable(r, t, say)}<p class="note">${say(worth.note)}</p></div>
    <dl>${worth.points.map((x) => `<div><dt>${x.title}</dt><dd>${say(x.text)}</dd></div>`).join('')}</dl>
  </div>
</section>
<section class="band learn" id="fit">
  <h2>${lite.fit}</h2>
  <div class="signs fit-columns">
    <div class="good"><h3>${lite.yes}</h3>${list([lite.fit1,lite.fit2,lite.fit3])}</div>
    <div class="bad"><h3>${lite.no}</h3>${list([lite.caution1,lite.caution2,lite.caution3])}</div>
  </div>
</section>
<section class="band learn" id="risks">
  <div class="split">
    <div class="head"><h2>${lite.before}</h2><p class="note">${say(lite.based)}</p>
      <a class="quote-link" href="#calculator" data-quote>${lite.checkQuote} →</a></div>
    <div>${[[3],[2],[0,1,6],[5,4,7,8],[9]].map((items, k) =>
      `<details class="qa"><summary>${lite['risk'+(k+1)]}</summary>
      ${k === 3 || k === 4 ? `<p>${k === 3 ? lite.riskPay : lite.riskFee}</p>` : ''}
      ${items.map(n => `<p>${fill(risks.items[n].text,strong)}</p>`).join('')}</details>`).join('')}
    </div>
  </div>
  <details class="learn-more"><summary>${lite.steps}</summary>
<section class="topic" id="steps">
  <h2>${steps.h2}</h2>
  <ol class="thirds steps">${steps.items.map((x) => `<li><h3>${x.title}</h3><p>${x.text}${go(x)}</p></li>`).join('')}</ol>
</section>
<section class="topic" id="ask">
  <h2>${ask.h2}</h2>
  <h3 class="big">${ask.readTitle}</h3><dl class="read">${ask.read.map((x) => `<div><dt>${x.title}</dt><dd>${say(x.text)}${go(x)}</dd></div>`).join('')}</dl>
  <h3 class="big">${ask.askTitle}</h3><p>${ask.intro}</p>
  <div class="split even" id="asks">${ask.groups.map((g, n) => `
    <div class="ask-group"><h4>${g.title}</h4>
      <ul class="asks">${g.items.map((x, k) => `<li><label><input type="checkbox"${t === en ? '' : ` data-en="${en.ask.groups[n].items[k]}"`}><span>${x}</span></label></li>`).join('')}</ul>
      <p class="take"><button type="button">${g.copy}</button> <span role="status"></span></p></div>`).join('')}
  </div>
</section>
  </details>
</section>
<section class="band learn" id="faq">
  <div class="split">
    <div class="head"><h2>${faq.h2}</h2></div>
    <div>
      ${questions(faq.items.slice(0, 5))}
      <details class="learn-more"><summary>${lite.moreQuestions}</summary>${questions(faq.items.slice(5))}</details>
    </div>
  </div>
</section>
<details class="band learn-more references"><summary>${sources.h2}</summary>
<section class="topic" id="sources">
  <div class="split">
    <div class="head"><h2>${sources.h2}</h2><p>${say(sources.note)}</p></div>
    <div>${sourceList(sources.official, true)}${sourceList(sources.others, false)}</div>
  </div>
</section>
</details>
<section class="band learn" id="about">
  <h2>${about.h2}</h2>
  <div class="basics">
    <div><h3>${about.who}</h3><p>${fill(about.whoText, { studio: STUDIO })}</p></div>
    <div><h3>${about.interest}</h3><p>${about.interestText}</p></div>
    <div><h3>${about.contact}</h3><p>${fill(about.contactText, { email: EMAIL })}</p></div>
  </div>
</section>
</main>
<footer class="band night"><p>${footer.text}</p><p><a href="#top">${footer.top}</a></p></footer>
<script type="application/json" id="text">${JSON.stringify({ median: calc.median, ui: t.ui, per: t.per, years: t.years, out: t.out, energyHint: energyHint(t), paymentHint: calc.quotePayment.hint, countEmpty: calc.quoteCount.empty, done: ask.done }).replace(/</g, '\\u003c')}</script>
<script type="module" src="${root}app.mjs"></script>
</body>
</html>
`;
}
