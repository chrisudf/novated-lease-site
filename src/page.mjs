// The whole page as one HTML string, for one language.
import { compute, payLines, statutoryRate, withDefaults } from './calc.mjs';
import { CHOICES, RANGES } from './fields.mjs';
import { CHECKED, DEFAULTS, EV_BILL, FBT, FUEL, LCT_FUEL_EFFICIENT, RESIDUAL, SOURCES, TAX_YEAR } from './rules.mjs';
import en from './text/en.mjs';
import { LIMITS, bars, count, fill, money, payslip, results } from './view.mjs';

const SYMBOLS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="car" viewBox="0 0 340 122">
  <clipPath id="shell"><path d="M22 93C12 92 8 84 9 72 10 62 13 56 20 50 29 39 39 26 54 20 78 12 120 10 156 11 184 12 202 20 222 36L236 47C272 50 302 55 318 64 328 70 331 78 330 86 329 91 325 93 318 93H293A31 31 0 0 0 231 93H105A31 31 0 0 0 43 93Z"/></clipPath>
  <g clip-path="url(#shell)">
    <path fill="#e5402f" d="M0 0H340V122H0Z"/>
    <path fill="#b92a1c" d="M0 78C70 84 230 84 340 80V122H0Z"/>
    <path fill="none" stroke="#ff8b7a" stroke-width="3" d="M16 57C90 51 214 51 326 70"/>
  </g>
  <path fill="#10233f" d="M60 46 73 29C92 22 112 20 137 20L141 47ZM149 20C172 21 186 27 204 40L212 47H152Z"/>
  <path fill="#7cc4e8" opacity=".55" d="M96 23C108 21 118 20 128 20L112 46H82ZM172 22C180 24 188 28 196 34L186 47H168Z"/>
  <path fill="none" stroke="#8f1f14" stroke-width="1.6" d="M146 47C147 62 146 76 143 87M72 46C70 58 74 66 82 72M214 48C222 58 224 70 222 84"/>
  <path fill="#8f1f14" d="M120 57h14v3.4h-14zM188 58h14v3.4h-14z"/>
  <path fill="#fff1b8" d="M302 58C314 61 323 67 327 74L311 72C305 69 302 64 302 58Z"/>
  <path fill="#7d160c" d="M14 56 28 54 26 65 10 67Z"/>
  <g fill="#10233f"><circle cx="74" cy="94" r="27"/><circle cx="262" cy="94" r="27"/></g>
  <g fill="#dfe8ef"><circle cx="74" cy="94" r="16"/><circle cx="262" cy="94" r="16"/></g>
  <g stroke="#10233f" stroke-width="4"><path d="M74 80V108M61 87 87 101M61 101 87 87"/><path d="M262 80V108M249 87 275 101M249 101 275 87"/></g>
</symbol>
<symbol id="you" viewBox="0 0 96 96"><circle cx="48" cy="28" r="17" fill="#10233f"/><path fill="#e5402f" d="M10 96C10 68 26 54 48 54S86 68 86 96Z"/><path fill="#fff" d="M39 54 48 68 57 54Z"/></symbol>
<symbol id="employer" viewBox="0 0 96 96"><path fill="#1f7fbd" d="M14 10H66V96H14Z"/><path fill="#10233f" d="M66 34H86V96H66Z"/><path fill="#d9eefa" d="M23 20h12v10H23zM45 20h12v10H45zM23 40h12v10H23zM45 40h12v10H45zM23 60h12v10H23zM45 60h12v10H45z"/><path fill="#fff" d="M33 80H47V96H33Z"/><path fill="#7cc4e8" d="M72 44h8v8h-8zM72 60h8v8h-8zM72 76h8v8h-8z"/></symbol>
<symbol id="finance" viewBox="0 0 96 96"><path fill="#10233f" d="M48 8 92 36H4Z"/><path fill="#1f7fbd" d="M14 44H26V78H14ZM42 44H54V78H42ZM70 44H82V78H70Z"/><path fill="#10233f" d="M6 82H90V96H6Z"/><circle cx="48" cy="25" r="6" fill="#ffd34e"/></symbol>
</svg>`;

const HILLS = `<svg class="hills" viewBox="0 0 1440 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<path fill="#86c3e4" d="M0 206 96 196 150 170 196 104 214 82 236 70 252 74 300 128 372 176 440 190 520 194 548 168 560 128 566 92 578 78 588 96 594 134 612 172 640 192 760 196 836 178 872 158 900 156 940 176 1010 190 1068 170 1092 122 1112 90 1146 76 1182 84 1206 78 1232 104 1256 154 1290 180 1440 192V260H0Z"/>
<path fill="#6fb2d8" d="M236 70 252 74 300 128 372 176 440 190 520 194 330 210 262 150 248 108ZM578 78 588 96 594 134 612 172 640 192 600 204 584 150ZM900 156 940 176 1010 190 930 200 908 176ZM1206 78 1232 104 1256 154 1290 180 1440 192 1270 206 1222 160 1200 118 1182 84Z"/>
<path fill="#5a9fc8" d="M0 222C160 200 300 214 460 224 640 234 760 206 940 212 1120 218 1280 232 1440 214V260H0Z"/>
<path fill="#2f6f98" d="M0 244C240 230 480 246 720 242 960 238 1200 250 1440 240V260H0Z"/></svg>`;

// A date from rules.mjs the way each language writes it: 23 December 2026, 2026 年 12 月 23 日.
function day(iso, code) {
  const text = new Intl.DateTimeFormat(code === 'en' ? 'en-AU' : code, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
  return code === 'en' ? text : text.replace(/\D/g, ' $& ').trim(); // spaces around 年, 月 and 日, as elsewhere in the Chinese
}

const energyHint = (t) => Object.fromEntries(Object.entries(t.calc.energy.hint)
  .map(([carType, text]) => [carType, fill(text, { price: FUEL.price, litres: FUEL[carType] })]));

function form(t) {
  const c = t.calc;
  const i = withDefaults({});
  const show = (n) => (n === undefined ? '' : n.toLocaleString('en-AU', { maximumFractionDigits: 2 }));
  const hint = (name, text) => (text ? `<small id="${name}-hint">${text}</small>` : '');
  // What describes a field: its hint, and under it the place where app.mjs says a number is wrong.
  const described = (name, text) => `aria-describedby="${text ? `${name}-hint ` : ''}${name}-error"`;

  const choice = (name, note) => `<fieldset class="seg"><legend>${c[name].label}</legend><div>${CHOICES[name].map((value) => `<label><input type="radio" name="${name}" value="${value}"${i[name] === value ? ' checked' : ''}><span>${c[name][value] ?? value}</span></label>`).join('')}</div>${hint(name, note)}</fieldset>`;

  // The two main amounts also get a slider: [from, to, step].
  const amount = (name, slider) => {
    const { label, unit } = c[name];
    const [min, max] = RANGES[name];
    const text = name === 'energy' ? energyHint(t)[i.carType] : c[name].hint && fill(c[name].hint, { ...LIMITS, per: t.per[i.payPeriods] });
    return `<div class="amount" id="${name}-row"><label for="${name}">${label}</label><span class="box">${unit ? '' : '<i>$</i>'}<input id="${name}" name="${name}" type="text" inputmode="decimal" autocomplete="off" value="${show(i[name])}" ${described(name, text)} data-range="${fill(c.range, { min: show(min), max: show(max) })}">${unit ? `<i>${unit}</i>` : ''}</span>${slider ? `<input type="range" data-for="${name}" min="${slider[0]}" max="${slider[1]}" step="${slider[2]}" value="${i[name]}" aria-label="${label}">` : ''}${hint(name, text)}<small class="error" id="${name}-error" role="alert"></small></div>`;
  };
  const tick = (name) => `<label class="tick"><input type="checkbox" name="${name}"${i[name] ? ' checked' : ''}><span>${c[name].label}</span></label>`;
  const group = (name, body) => `<fieldset class="group"><legend>${c.groups[name]}</legend>${body}</fieldset>`;

  return `<form id="form" aria-label="${c.inputs}" novalidate>
<noscript><p class="notice">${c.noscript}</p></noscript>
${choice('hasQuote')}
<div class="quoted" id="quote-fields" hidden>${amount('quotePayment')}${amount('quoteResidual')}<p class="rated" id="r-rated"></p><small>${c.quoteMore}</small></div>
${choice('carType', c.carType.hint)}
${amount('price', [20000, 150000, 1000])}
${amount('salary', [40000, 300000, 1000])}
${choice('years')}
${choice('payPeriods')}
<div class="amount wide" id="signing-row"><label for="signing">${c.signing.label}</label><select id="signing" name="signing">${CHOICES.signing.map((v) => `<option value="${v}">${c.signing[v]}</option>`).join('')}</select></div>
${group('employer', tick('gstPassedOn') + tick('superOnReduced'))}
<details><summary><span>${c.more}<small id="r-assumed">${results(compute({}), t).assumed}</small></span></summary>
${group('lease', amount('rate') + amount('setupFee') + amount('adminFee') + amount('onRoad'))}
${group('running', amount('km') + amount('energy') + amount('rego') + amount('insurance') + amount('service'))}
${group('you', tick('help') + tick('hospitalCover'))}
${group('compare', amount('loanRate') + amount('earnRate'))}
</details>
<p class="foot"><button type="reset">${c.reset}</button><small>${c.privacy}</small></p>
</form>`;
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
    rfba: money(r.reportable),
    share: FBT.statutory * 100,
    grossUp: FBT.grossUpType1,
    fbtRate: FBT.rate * 100,
    petrolBase: money(petrol.baseValue),
    benefit: money(petrol.postTax),
    fbtOwed: money(petrol.postTax * FBT.grossUpType1 * FBT.rate),
    postTaxGst: money(petrol.bills.gstPostTax),
    petrolPreTax: money(petrol.preTax),
    evPreTax: money(r.preTax),
    point: money(compute({ rate: DEFAULTS.rate + 1 }).rentals - r.rentals),
    super: money(r.superLost),
    rate: r.input.rate,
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
  const { how, why, payoff, compare, fbt, calc, risks, steps, ask, faq, sources, footer } = t;

  return `<!doctype html>
<html lang="${t.code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<meta name="description" content="${t.description}">
<meta name="theme-color" content="#4aa5db">
<meta property="og:title" content="${t.title}">
<meta property="og:description" content="${t.description}">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Overpass:wght@400;600;800&display=swap">
<link rel="stylesheet" href="${root}style.css">
</head>
<body id="top">
${SYMBOLS}
<a class="skip" href="#calculator">${t.skip}</a>
<header class="bar">
  <a class="brand" href="#top"><svg aria-hidden="true"><use href="#car"/></svg>${t.site}</a>
  <nav id="menu" aria-label="${t.nav.label}">${['how', 'why', 'fbt', 'calculator', 'risks', 'steps', 'faq'].map((id) => `<a href="#${id}">${t.nav[id]}</a>`).join('')}</nav>
  <a class="lang" id="lang" href="${otherHref}" hreflang="${t.other.code}" lang="${t.other.code}" aria-label="${t.other.aria}">${t.other.label}</a>
</header>
<main>
<section class="band sky start">
  <div class="hero">
    <div>
      <h1>${t.hero.h1}</h1>
      <p class="intro">${t.hero.lead}</p>
      <p class="go"><a class="button" href="#calculator">${t.hero.cta}</a><a href="#calculator" data-quote>${t.hero.quote}</a><a href="#how">${t.hero.more}</a></p>
    </div>
    <figure class="paper">
      <svg class="ride" aria-hidden="true"><use href="#car"/></svg><i class="cable" aria-hidden="true"></i>
      ${payslip(r, t)}
      <figcaption>${say(t.hero.caption)}</figcaption>
    </figure>
  </div>
  ${HILLS}
</section>
<section class="band" id="how">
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
<section class="band" id="why">
  <div class="split">
    <div class="head"><h2>${why.h2}</h2><p>${say(why.intro)}</p></div>
    <div class="gains">${why.items.map((x) => `<div><p class="figure"><strong>${say(x.figure)}</strong> ${x.unit}</p><div><h3>${x.title}</h3><p>${say(x.text)}</p></div></div>`).join('')}</div>
  </div>
</section>
<section class="band" id="payoff">
  <h2>${payoff.h2}</h2>
  <div class="split even">
    <div>${payoffTable(t)}</div>
    <div class="signs"><div class="good"><h3>${payoff.goodTitle}</h3>${list(payoff.good)}</div><div class="bad"><h3>${payoff.badTitle}</h3>${list(payoff.bad)}</div></div>
  </div>
</section>
<section class="band" id="compare">
  <div class="head"><h2>${compare.h2}</h2><p class="intro">${compare.intro}</p></div>
  ${compareTable(t, say)}
</section>
<section class="band" id="fbt">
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
<section class="band sky" id="calculator">
  <div class="head"><h2>${calc.h2}</h2><p class="intro">${calc.intro}</p><p class="printed">${say(calc.printed)}</p></div>
  <div class="sheet">
    <div class="inputs">${form(t)}<a class="mini" href="#results"><span id="r-mini">${out.mini}</span> <b>${calc.details}</b></a></div>
    <div class="results" id="results">
      <h3 class="hide">${t.out.h3}</h3>
      <div id="r-lead">${out.lead}</div>
      <div id="r-quote">${out.quote}</div>
      <div id="r-notices">${out.notices}</div>
      <div class="take"><p><button type="button" id="copy-link">${t.out.take.link}</button> <button type="button" id="print">${t.out.take.print}</button> <span id="copied" role="status"></span></p><small>${t.out.take.note}</small></div>
      <div id="r-slip">${out.slip}</div>${fold('bills')}${fold('parts')}<div class="stack">${fold('totals')}${fold('end')}</div>${fold('terms', true)}${fold('leave', true)}${fold('other', true)}${fold('workings')}
      <details class="fold" open><summary><h4>${t.out.left.title}</h4></summary>${list(t.out.left.items)}</details>
      <p class="note wide advice">${footer.text}</p>
    </div>
    <p class="hide" id="live" aria-live="polite"></p>
  </div>
</section>
<section class="band night" id="risks">
  <div class="head"><h2>${risks.h2}</h2><p class="intro">${risks.intro}</p></div>
  <div class="risks">${risks.items.map((x) => `<div><h3>${x.title}</h3><p>${fill(x.text, strong)}</p></div>`).join('')}</div>
</section>
<section class="band" id="steps">
  <h2>${steps.h2}</h2>
  <ol class="thirds steps">${steps.items.map((x) => `<li><h3>${x.title}</h3><p>${x.text}${go(x)}</p></li>`).join('')}</ol>
</section>
<section class="band" id="ask">
  <h2>${ask.h2}</h2>
  <div class="split even">
    <div><h3 class="big">${ask.readTitle}</h3><dl class="read">${ask.read.map((x) => `<div><dt>${x.title}</dt><dd>${say(x.text)}${go(x)}</dd></div>`).join('')}</dl></div>
    <div><h3 class="big">${ask.askTitle}</h3><p>${ask.intro}</p>
      <ul class="asks" id="asks">${ask.items.map((x, k) => `<li><label><input type="checkbox"${t === en ? '' : ` data-en="${en.ask.items[k]}"`}><span>${x}</span></label></li>`).join('')}</ul>
      <p class="take"><button type="button" id="copy-asks">${ask.copy}</button> <span id="asked" role="status"></span></p></div>
  </div>
</section>
<section class="band" id="faq">
  <div class="split">
    <div class="head"><h2>${faq.h2}</h2></div>
    <div>${faq.items.map((x) => `<details class="qa"><summary>${x.q}</summary><p>${say(x.a)}</p></details>`).join('')}</div>
  </div>
</section>
<section class="band" id="sources">
  <div class="split">
    <div class="head"><h2>${sources.h2}</h2><p>${say(sources.note)}</p></div>
    <div>${sourceList(sources.official, true)}${sourceList(sources.others, false)}</div>
  </div>
</section>
</main>
<footer class="band night"><p>${footer.text}</p><p><a href="#top">${footer.top}</a></p></footer>
<script type="application/json" id="text">${JSON.stringify({ per: t.per, years: t.years, out: t.out, energyHint: energyHint(t), paymentHint: calc.quotePayment.hint, done: ask.done }).replace(/</g, '\\u003c')}</script>
<script type="module" src="${root}app.mjs"></script>
</body>
</html>
`;
}
