// Everything that moves in the browser: the calculator first, then copying, printing, the menu and
// the checklist.
import { DEFAULTS, TERM_QUOTES, LCT_FUEL_EFFICIENT } from './rules.mjs';
import { compute, NEAR_LIMIT, withDefaults } from './calc.mjs';
import { accept, fromLink, fromQuery } from './fields.mjs';
import { invalidFields, market } from './decisions.mjs';
import { fill, count, results, miniTo, money, planDifferences, planNotes, unrated } from './view.mjs';

const $ = (id) => document.getElementById(id);
const t = JSON.parse($('text').textContent);
const form = $('form');
const show = (n) => (n === undefined ? '' : n.toLocaleString('en-AU', { maximumFractionDigits: 2 }));

// A visitor can switch storage off. Then nothing is kept, and everything else still works.
const load = (store, key) => { try { return window[store].getItem(key) ?? ''; } catch { return ''; } };
const save = (store, key, text) => { try { window[store].setItem(key, text); } catch { /* not kept */ } };

// Only what the visitor changed. Everything else comes from rules.mjs. It lasts for this tab,
// so that switching language or reloading keeps it, and closing the tab clears it.
const INPUTS = 'novated-lease-inputs';
// Freeze a legacy quote's interpretation before the user edits any of its fields.
function restore(values) {
  const legacy = values.quotePayment !== undefined || values.quoteCount !== undefined;
  // Links and saved plans made before Lite implicitly compared against a loan.
  const comparison = values.comparison ?? (Object.keys(values).length ? 'loan' : 'cash');
  return { ...values, comparison, quoteUnit: values.quoteUnit ?? (legacy ? withDefaults(values).quoteUnit : 'rental') };
}
let changed = restore(fromQuery(load('sessionStorage', INPUTS)));
const query = () => new URLSearchParams(changed).toString();

// Put the current values into every field except the one being typed in. A number that was refused
// stays as it was typed, so that the visitor can see what to fix.
function fillForm(typing) {
  const i = withDefaults(changed);
  for (const el of form.elements) {
    const name = el.dataset?.for ?? el.name;
    if (!(name in i)) continue;
    if (el.type === 'range') el.style.setProperty('--at', `${Math.min(100, Math.max(0, ((i[name] - el.min) / (el.max - el.min)) * 100))}%`);
    if (el === typing) continue;
    if (el.type === 'date' && wrong(el)) continue;
    if (el.type === 'radio') el.checked = el.value === String(i[name]);
    else if (el.type === 'checkbox') el.checked = i[name];
    else if (el.type === 'text') { if (!wrong(el)) el.value = show(i[name]); }
    else el.value = i[name];
  }
  const sample = TERM_QUOTES[i.years];
  $('rate-hint').textContent = fill(t.ui.rateHint, { term: count(t.years, i.years), n: sample.count });
  $('mode-note').textContent = t.ui[i.rateMode];
  $('rate-info-stat').textContent = fill(t.ui.lite.rateStat, { term: count(t.years, i.years), n: sample.count, rate: sample.middle });
  for (const button of $('term-presets').querySelectorAll('[data-band]')) {
    const band = button.dataset.band;
    button.dataset.rate = sample[band];
    button.textContent = (band === 'middle' ? t.median + ' ' : '') + sample[band] + '%';
  }
  // Reuse the same controls, including any validation errors, instead of copying them.
  const fees = i.hasQuote ? $('quote-fees') : $('advanced-fees');
  if ($('fees').parentElement !== fees) fees.prepend($('fees'));
  // Against a loan, its rate sits beside the result it decides.
  const rates = i.comparison === 'loan' ? $('loan-slot') : $('rates');
  if ($('loanRate-row').parentElement !== rates) rates.prepend($('loanRate-row'));
  const near = i.carType === 'ev' && Math.abs(i.price - i.onRoad - LCT_FUEL_EFFICIENT) <= NEAR_LIMIT;
  const roadInvalid = i.onRoad >= i.price || (wrong($('onRoad')) && !$('onRoad').dataset.cross);
  const place = near || roadInvalid ? $('threshold-costs') : $('advanced-fees');
  if ($('onRoad-row').parentElement !== place && document.activeElement !== $('onRoad')) {
    place.append($('onRoad-row'));
  }
  $('energy-hint').textContent = t.energyHint[i.carType];
  $('quotePayment-hint').textContent = fill(t.paymentHint, { per: t.per[i.quoteUnit === 'rental' ? 12 : i.quoteUnit] });
  $('quoteCount').placeholder = fill(t.countEmpty, { n: i.years * 12 });
  $('electric-settings').hidden = i.carType !== 'ev';
  $('tariffs').hidden = i.charging !== 'mix';
  $('actualEnergy-row').hidden = i.charging !== 'actual';
  $('value-mode').hidden = !i.earnRate;
  $('keep-fields').hidden = !i.keepCar;
  $('ev-fields').hidden = i.carType !== 'ev';
  $('history').hidden = i.vehicle !== 'used';
  $('helpBalance-row').hidden = !i.help;
  $('partner-row').hidden = $('children-row').hidden = !i.family;
  $('lease-rate').hidden = $('term-presets').hidden = i.hasQuote;
  $('custom').hidden = !Object.keys(changed).some(name => {
    const field = $(name) || form.querySelector('[name="' + name + '"]');
    return field && $('assumptions').contains(field) && !field.closest('[hidden]') && field.name !== 'rate';
  });
  $('offset').textContent = i.earnRate ? t.ui.zero : t.ui.offset;
  $('quote-fields').hidden = !i.hasQuote;
}

// The error sits under the field and is part of its description. It is empty until it is needed,
// so a screen reader says it when it appears and not before.
const wrong = (el) => el.getAttribute('aria-invalid') === 'true';
const refused = () => [...form.elements].filter((el) => el.id !== 'targetRate' && wrong(el)); // the car loan rate may sit outside the form
function flag(el, bad) {
  el.setAttribute('aria-invalid', bad);
  $(`${el.name}-error`).textContent = bad ? el.dataset.range : '';
}

// What a screen reader hears after a change: the two main figures, and what the quote comes to.
const said = () => [$('r-mini'), ...$('r-quote').querySelectorAll('h4, .bad')].map((el) => el.textContent).join(' ');

let talk;
const shown = new Map(); // what each part holds now
function draw() {
  const i = withDefaults(changed);
  for (const field of form.querySelectorAll('[data-related]')) {
    delete field.dataset.related;
    flag(field, false);
    if (field !== typed) field.value = show(i[field.name]);
  }
  for (const [name, reason] of Object.entries(invalidFields(i))) {
    const field = $(name);
    if (wrong(field)) continue;
    field.dataset.related = 'true';
    flag(field, true);
    $(name+'-error').textContent = t.ui.d[reason];
    for (let el = field.closest('details'); el; el = el.parentElement.closest('details')) el.open = true;
  }
  const road = $('onRoad');
  if (road.dataset.cross) {
    delete road.dataset.cross;
    flag(road, false);
  }
  if (!wrong(road) && i.onRoad >= i.price) {
    road.dataset.cross = 'true';
    flag(road, true);
    $('onRoad-error').textContent = t.ui.road;
  }
  for (const button of $('term-presets').querySelectorAll('[data-rate]')) {
    button.setAttribute('aria-pressed', !wrong($('rate')) && Number(button.dataset.rate) === i.rate);
  }
  for (const button of $('offset-choices').querySelectorAll('[data-offset]')) {
    button.setAttribute('aria-pressed', !wrong($('earnRate')) && Number(button.dataset.offset) === i.earnRate);
  }
  const invalid = refused().find(el => !el.closest('[hidden]'));
  if (invalid) reveal(invalid);
  const message = invalid && (invalid.dataset.cross ? t.ui.road : t.ui.invalid + ' · ' + invalid.labels[0].textContent);
  const out = invalid ? { ...miniTo(message, invalid.id), notices: `<p class="bad">${message}</p>`, rated: unrated(t) } : results(compute(changed), t);
  $('copy-link').disabled = $('print').disabled = !out.lead || wrong($('targetRate'));
  $('store-plan').disabled = plans.length >= 3 || $('print').disabled;
  if (out.lead) $('targetRate').placeholder = String(market({input:i, baseValue:i.price-i.onRoad}).middle);
  if (wrong($('targetRate'))) out.negotiation = '';
  $('use-median').disabled = !wrong($('targetRate')) && i.targetRate === undefined;
  $('copied').textContent = '';
  $('copied').parentElement.querySelector('textarea')?.remove();
  const expanded = ['.rebate', '.budget'].filter((x) => document.querySelector(x)?.open);
  // A part that has not changed is left alone. Replacing it would drop the keyboard focus, or the
  // click, of someone who goes from a field straight to a link in it.
  for (const el of document.querySelectorAll('[id^="r-"]')) {
    const html = out[el.id.slice(2)] ?? '';
    if (shown.get(el) !== html) el.innerHTML = html;
    shown.set(el, html);
  }
  $('mini').hash = out.go;
  for (const x of expanded) document.querySelector(x)?.setAttribute('open', '');
  $('results').classList.toggle('blocked', !out.lead);
  clearTimeout(talk);
  talk = setTimeout(() => { $('live').textContent = said(); }, 700);
}

function update(typing) {
  save('sessionStorage', INPUTS, query());
  if (undone && undone.after !== query()) forget();
  fillForm(typing);
  draw();
}

// Take what a field holds. An empty box goes back to the usual figure. A number that is refused
// changes nothing.
function take(el) {
  const name = el.dataset.for ?? el.name;
  const value = accept(name, el.type === 'checkbox' ? String(el.checked) : el.value);
  const empty = ['date', 'text'].includes(el.type) && !el.validity.badInput && el.value.trim() === '';
  if (value === undefined && !empty) return false;
  if (name === 'rateMode') {
    flag($('rate'), false);
    if (value === 'auto') delete changed.rate;
    else changed.rate = withDefaults(changed).rate;
  }
  if (name === 'rate') changed.rateMode = empty ? 'auto' : 'manual';
  if (name === 'quoteUnit' && changed.quoteUnit !== value) {
    delete changed.quotePayment;
    flag($('quotePayment'), false);
  }
  // Petrol and electricity are measured differently, so that figure starts again with the kind of
  // car. Insurance and servicing that were typed in stay.
  if (name === 'carType') {
    delete changed.energy;
    flag($('energy'), false);
  }
  if (empty) delete changed[name];
  else changed[name] = value;
  return true;
}

// A typed number counts after a pause, so that 85,000 is not worked out as 8,500 on the way there.
// One that is refused hides the results and stops sharing, once the visitor pauses or moves on.
let pause;
let typed; // the field typed in since it was entered
function settle() {
  clearTimeout(pause);
  if (typed) flag(typed, !take(typed));
  typed = undefined;
}
function finish() {
  settle();
  update();
}

function onInput({ target: el }) {
  if (el.type !== 'text') {
    settle();
    if (el.type === 'range') flag($(el.dataset.for), false); // the slider replaces what was typed
    const valid = take(el);
    if (el.type === 'date') flag(el, !valid);
    update(el);
    return;
  }
  typed = el;
  clearTimeout(pause);
  delete el.dataset.cross;
  delete el.dataset.related;
  if (accept(el.name, el.value) === undefined && el.value.trim() !== '') {
    // The 6 of 60,000 is not a mistake yet. Leaving the field says so at once, through finish().
    pause = setTimeout(() => { flag(el, true); draw(); }, 1000);
    return;
  }
  flag(el, false);
  pause = setTimeout(() => { if (take(el)) update(el); }, 250);
}
for (const box of [form, $('loan-slot')]) {
  box.addEventListener('input', onInput);
  box.addEventListener('focusout', ({ target: el }) => { if (el === typed) finish(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === typed) finish(); });
}

// Hover to preview the source, or activate the button to keep the link open.
const rateInfo = $('rate-info');
const rateButton = $('rate-info-button');
const ratePanel = $('rate-info-panel');
let pinned = false;
let hideTimer;
function showSource(open, pin = false) {
  clearTimeout(hideTimer);
  pinned = pin;
  rateButton.setAttribute('aria-expanded', String(open));
  ratePanel.hidden = !open;
  if (open) {
    const space = rateButton.getBoundingClientRect().top - Math.max(0, document.querySelector('.bar').getBoundingClientRect().bottom);
    ratePanel.classList.toggle('below', space < ratePanel.offsetHeight + 12);
  }
}
rateInfo.addEventListener('pointerenter', e => {
  if (e.pointerType === 'mouse' && !pinned) showSource(true);
});
rateInfo.addEventListener('pointerleave', () => {
  if (!pinned && !ratePanel.contains(document.activeElement)) hideTimer = setTimeout(() => showSource(false), 220);
});
rateButton.addEventListener('click', () => showSource(!pinned, !pinned));
rateInfo.addEventListener('focusout', e => {
  if (!rateInfo.contains(e.relatedTarget)) showSource(false);
});
document.addEventListener('pointerdown', e => {
  if (!rateInfo.contains(e.target)) showSource(false);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || ratePanel.hidden) return;
  if (rateInfo.contains(document.activeElement)) rateButton.focus({ preventScroll: true });
  showSource(false);
});
form.addEventListener('reset', () => showSource(false));

// The optional what-if field belongs to the form but sits beside the results.
$('targetRate').addEventListener('input', ({target}) => {
  flag(target, !take(target));
  update(target);
});
$('targetRate').addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
$('use-median').addEventListener('click', () => {
  delete changed.targetRate;
  flag($('targetRate'), false);
  update();
  $('targetRate').focus({ preventScroll: true }); // the button is off now
});
$('term-presets').addEventListener('click', ({ target }) => {
  const button = target.closest('[data-rate]');
  if (!button) return;
  settle();
  flag($('rate'), false);
  // The median restores term-following, other presets pin a specific rate.
  changed.rateMode = button.dataset.band === 'middle' ? 'auto' : 'manual';
  if (changed.rateMode === 'auto') delete changed.rate;
  else changed.rate = Number(button.dataset.rate);
  update();
});

$('offset-choices').addEventListener('click', ({ target }) => {
  const button = target.closest('[data-offset]');
  if (!button) return;
  settle();
  flag($('earnRate'), false);
  changed.earnRate = Number(button.dataset.offset);
  update();
});

document.querySelector('.switch').addEventListener('input', ({ target }) => {
  settle();
  take(target);
  update();
});
$('offset').addEventListener('click', () => {
  settle();
  flag($('earnRate'), false);
  changed.earnRate = changed.earnRate ? 0 : 6;
  update();
});

form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', (e) => {
  e.preventDefault();
  for (const el of document.querySelectorAll('#calculator details[open]')) el.open = false;
  replace({}, t.ui.d.wasReset, document.querySelector('.form-title'), 'after');
});

// Going back to the defaults and loading a plan both replace every number, so both can be undone
// until the next change.
let undone;
function replace(inputs, message, place, where) {
  settle();
  const before = { ...changed };
  start(inputs);
  forget();
  if (new URLSearchParams(before).toString() === query()) return;
  undone = { before, after: query() };
  place[where]($('undone'));
  $('undone').hidden = false;
  $('undone').firstElementChild.textContent = message;
}
function forget() {
  undone = undefined;
  $('undone').hidden = true;
}
$('undone').querySelector('button').addEventListener('click', () => {
  const { before } = undone;
  const results = $('results').contains($('undone'));
  start(before);
  (results ? $('results') : form.querySelector('[type=reset]')).focus({ preventScroll: true });
});

// Begin again from a set of numbers, with nothing half typed and nothing marked wrong.
function start(inputs) {
  clearTimeout(pause);
  typed = undefined;
  for (const el of refused()) flag(el, false);
  flag($('targetRate'), false);
  changed = restore(inputs);
  update();
}

// Reveal only the sections leading to a requested control, including deep links.
function reveal(target) {
  for (let box = target.closest('details'); box; box = box.parentElement.closest('details')) box.open = true;
}
document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="#"]');
  const target = link && $(link.hash.slice(1));
  if (target && !e.ctrlKey && !e.metaKey && !e.shiftKey) reveal(target);
});
// The bar at the foot of a phone screen can lead to a field. It is brought to the middle of the
// screen, clear of the bars above and below, and is ready to type in.
$('mini').addEventListener('click', (e) => {
  const field = $($('mini').hash.slice(1));
  if (!field.matches('input') || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  reveal(field);
  field.focus({ preventScroll: true });
  field.closest('.amount').scrollIntoView({ block: 'center' });
});
function revealHash() {
  const target = $(location.hash.slice(1));
  if (target?.closest('details:not([open])')) {
    reveal(target);
    target.scrollIntoView({ block: 'start' });
  }
}
addEventListener('hashchange', revealHash);

// Links elsewhere on the page that open the fields for a quote.
document.addEventListener('click', ({ target }) => {
  if (!target.closest('[data-quote]')) return;
  settle();
  changed.hasQuote = true;
  update();
});

// A shared link carries the numbers after the #, the part of an address that browsers keep to
// themselves. Reading it replaces whatever was in the form. Any other address leaves the form alone.
function openLink() {
  const shared = fromLink(location.hash);
  if (!shared) return;
  history.replaceState(null, '', '#calculator');
  start(shared);
  $('calculator').scrollIntoView();
}
addEventListener('hashchange', openLink);

// Copy, say so for a few seconds, then put back what that place normally says. Where the browser
// will not copy, the text is shown beside the button, selected and ready to be copied by hand.
async function copy(text, said, normal = () => '') {
  said.parentElement.querySelector('textarea')?.remove();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = document.createElement('textarea');
    box.readOnly = true;
    box.value = text;
    box.rows = Math.min(10, text.split('\n').length);
    box.setAttribute('aria-label', t.out.take.byHand);
    said.textContent = t.out.take.byHand;
    said.after(box);
    box.select();
    return;
  }
  said.textContent = t.out.take.copied;
  setTimeout(() => { said.textContent = normal(); }, 3000);
}
// Do not include inactive quotes, household data or previous HELP balances.
function activeParams() {
  const params = new URLSearchParams(changed);
  for (const field of form.elements) {
    if (field.name && field.closest('[hidden]')) params.delete(field.name);
  }
  if (!params.size) params.set('hasQuote', 'false');
  return params;
}
// People post these links in group chats, so what they earn is only in one if they say so.
const PERSONAL = ['salary', 'family', 'partner', 'children', 'help', 'helpBalance', 'hospitalCover'];
$('share-personal').checked = false; // a reload may bring back an old tick
$('share-personal').addEventListener('change', ({ target }) => {
  $('share-note').textContent = target.checked ? t.out.take.note : fill(t.out.take.without, { salary: money(DEFAULTS.salary) });
});
$('copy-link').addEventListener('click', () => {
  const params = activeParams();
  if (!$('share-personal').checked) for (const name of PERSONAL) params.delete(name);
  if (!params.size) params.set('hasQuote', 'false');
  copy(`${location.origin}${location.pathname}#calculator?${params}`, $('copied'));
});

// Persist only explicitly saved scenarios and treat imported storage as untrusted.
const PLAN_KEY = 'novated-lease-plans-v1';
const words = t.ui.d;
const safe = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function readPlans() {
  try {
    return JSON.parse(load('localStorage', PLAN_KEY)).slice(0, 3).filter(plan => {
      if (typeof plan?.query !== 'string' || typeof plan.name !== 'string') return false;
      const input = withDefaults(fromQuery(plan.query));
      if (input.price <= input.onRoad || Object.keys(invalidFields(input)).length) return false;
      const r = compute(input);
      return !r.flags.unaffordable && (!input.hasQuote || r.quote);
    });
  } catch { return []; }
}
let plans = readPlans();
let undo;
function showPlans() {
  const list = plans.map(x => compute(restore(fromQuery(x.query))));
  $('slot-count').textContent = list.length + ' / 3';
  $('undo-plan').hidden = !undo;
  $('store-plan').disabled = list.length >= 3 || $('print').disabled;
  $('plan-status').textContent = list.length >= 3 ? words.full : '';
  if (!list.length) { $('plans').innerHTML = ''; return; }
  const aligned = !planDifferences(list).length;
  const best = Math.min(...list.map(r => r.totals.novated));
  // Rows that differ are marked. Some only matter, and only show, when they do.
  const row = (label, render, { total, quiet } = {}) => {
    const cells = list.map(render);
    const differs = new Set(cells).size > 1;
    if (quiet && !differs) return '';
    return `<tr class="${total ? 'total' : differs && label ? 'differs' : ''}"><th scope="row">${label}</th>${cells.map(x => `<td>${x}</td>`).join('')}</tr>`;
  };
  const gap = n => fill(n >= 0 ? t.ui.gain : t.ui.loss, {sum:money(Math.abs(n))});
  const costs = r => money(r.totals.novated) + (aligned && list.length > 1 && best === r.totals.novated ? `<small>${words.lowest}</small>` : '');
  const actions = (_, k) => `<button type="button" data-load="${k}">${words.load}</button> <button type="button" data-remove="${k}">${words.remove}</button>`;
  $('plans').innerHTML = `${planNotes(list, t)}
    <div class="scroll" tabindex="0"><table><thead><tr><th>${words.saved}</th>
    ${plans.map((x,k) => `<th scope="col">${String.fromCharCode(65+k)} · ${safe(x.name)}</th>`).join('')}</tr></thead>
    <tbody>${row(words.differ.carType,r=>words.cars[r.input.carType],{quiet:true})}${row(words.price,r=>money(r.input.price))}${row(words.salary,r=>money(r.input.salary),{quiet:true})}${row(words.term,r=>count(t.years,r.input.years))}
    ${row(words.rate,r=>+r.input.rate.toFixed(2)+'%')}${row(words.principal,r=>money(r.financed))}
    ${row(words.fees,r=>money(r.input.setupFee+r.input.adminFee*r.input.years))}
    ${row(words.running,r=>money(r.runningRetail))}${row(t.ui.tail,r=>money(r.residualWithGst))}
    ${row('Offset',r=>r.input.earnRate ? r.input.earnRate+'% · '+words[r.input.valuation] : '0%')}
    ${row(words.savedTotal,costs,{total:true})}${row(words.vsCash,r=>gap(r.totals.cash-r.totals.novated))}
    ${row(words.vsLoan,r=>gap(r.totals.loan-r.totals.novated))}
    ${row('',actions)}</tbody></table></div>`;
}
function persist(next, removed) {
  try { localStorage.setItem(PLAN_KEY, JSON.stringify(next)); }
  catch { $('plan-status').textContent = words.failed; return false; }
  plans = next;
  undo = removed;
  showPlans();
  return true;
}
$('store-plan').addEventListener('click', () => {
  finish();
  if (plans.length >= 3 || $('print').disabled) return;
  const name = $('scenario-name').value.trim() || words.saved + ' ' + (plans.length + 1);
  const item = { name, query: activeParams().toString() };
  if (persist([...plans, item])) $('scenario-name').value = '';
  if ($('store-plan').disabled) toPlans();
});
$('plans').addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.load !== undefined) {
    const item = plans[button.dataset.load];
    replace(fromQuery(item.query), fill(words.wasLoaded, { name: item.name }), $('results'), 'prepend');
    $('scenario-name').value = item.name;
    $('results').focus({ preventScroll: true });
    $('results').scrollIntoView({block: 'start'});
  } else if (button.dataset.remove !== undefined) {
    if (persist(plans.filter((_, k) => k !== Number(button.dataset.remove)), plans)) $('undo-plan').focus();
  }
});
$('undo-plan').addEventListener('click', () => { if (undo && persist(undo)) toPlans(); });
// The button just pressed is gone or off, so the keyboard goes on from the heading of this part.
function toPlans() { $('scenarios').querySelector('summary').focus(); }
showPlans();
// The other language is often open in another tab. Without this, saving here would drop its plans.
addEventListener('storage', (e) => {
  if (e.key !== PLAN_KEY && e.key !== null) return;
  plans = readPlans();
  undo = undefined;
  showPlans();
});
// A closed part would be missing on paper, so all of them open for printing and close again after.
let closed = [];
addEventListener('beforeprint', () => {
  finish();
  closed = [...document.querySelectorAll('#calculator details:not([open])')];
  for (const el of closed) el.open = true;
});
addEventListener('afterprint', () => { for (const el of closed) el.open = false; });
$('print').addEventListener('click', () => print());

// The questions to ask, in one list for each recipient. The ticks are kept on this device, because
// getting answers takes days. They go by position, so a changed list needs a new name here.
const TICKS = 'novated-lease-asked-2';
const asks = [...$('asks').querySelectorAll('input')];
const kept = load('localStorage', TICKS).split(',');
asks.forEach((x, k) => { x.checked = kept.includes(String(k)); });
// The questions go to someone who works in English, so both pages copy an email in English, ready to send.
const email = (items) => [
  'Hi,',
  'I’m considering a novated lease and would like to confirm a few details before proceeding.',
  items.map((x, k) => `${k + 1}. ${x.dataset.en ?? x.parentElement.textContent.trim()}`).join('\n'),
  'Could you please confirm these in writing?',
  'Thanks!',
].join('\n\n');
for (const group of $('asks').querySelectorAll('.ask-group')) {
  const items = [...group.querySelectorAll('input')];
  const said = group.querySelector('[role=status]');
  const asked = () => fill(t.done, { n: items.filter((x) => x.checked).length, total: items.length });
  said.textContent = asked();
  group.addEventListener('change', () => {
    save('localStorage', TICKS, asks.flatMap((x, k) => (x.checked ? [k] : [])).join());
    said.textContent = asked();
  });
  group.querySelector('button').addEventListener('click', () => copy(email(items), said, asked));
}

// Mark the part being read in the menu, and let the other language open at the same place.
const menu = $('menu');
const bands = [...document.querySelectorAll('main > .band')];
const reading = new IntersectionObserver((entries) => {
  const now = entries.find((e) => e.isIntersecting)?.target;
  if (!now?.id) return;
  $('lang').hash = now.id;
  // A part that is not in the menu counts as belonging to the last one before it that is.
  const link = bands.slice(0, bands.indexOf(now) + 1).map((band) => menu.querySelector(`[href="#${band.id}"]`)).findLast(Boolean);
  menu.querySelector('[aria-current]')?.removeAttribute('aria-current');
  link?.setAttribute('aria-current', 'true');
  if (link) menu.scrollTo({ left: link.offsetLeft - (menu.clientWidth - link.offsetWidth) / 2 });
}, { rootMargin: '-40% 0px -60%' }); // a line, so that it is never in two parts at once
for (const band of bands) reading.observe(band);

// On a wide screen the form stays in view while the results scroll past. When it is taller than
// the window, it is the foot of the form that stays.
const bar = document.querySelector('.bar');
const pin = () => {
  const covered = bar.offsetHeight + parseFloat(getComputedStyle(bar).top); // part of the bar may scroll away
  form.style.setProperty('--top', `${Math.min(covered + 16, innerHeight - form.offsetHeight - 20)}px`);
};
new ResizeObserver(pin).observe(form);
addEventListener('resize', pin);

// Keep the detailed workings available on demand, with every section expanded for print.
for (const el of document.querySelectorAll('.fold')) el.open = false;

fillForm();
draw();
clearTimeout(talk); // nothing to announce yet
openLink();
revealHash();
