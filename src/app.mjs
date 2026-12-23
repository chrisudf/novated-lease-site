// Everything that moves in the browser: the calculator first, then copying, printing, the menu and
// the checklist.
import { compute, repeatPayment, withDefaults } from './calc.mjs';
import { accept, fromQuery } from './fields.mjs';
import { RUNNING } from './rules.mjs';
import { fill, results } from './view.mjs';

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
let changed = fromQuery(load('sessionStorage', INPUTS));
const query = () => new URLSearchParams(changed).toString();

// Put the current values into every field except the one being typed in.
function fillForm(typing) {
  const i = withDefaults(changed);
  for (const el of form.elements) {
    const name = el.dataset?.for ?? el.name;
    if (!(name in i)) continue;
    if (el.type === 'range') el.style.setProperty('--at', `${Math.min(100, Math.max(0, ((i[name] - el.min) / (el.max - el.min)) * 100))}%`);
    if (el === typing) continue;
    if (el.type === 'radio') el.checked = el.value === String(i[name]);
    else if (el.type === 'checkbox') el.checked = i[name];
    else if (el.type === 'text') { el.value = show(i[name]); flag(el, false); }
    else el.value = i[name];
  }
  $('energy-hint').textContent = t.energyHint[i.carType];
  $('quotePayment-hint').textContent = fill(t.paymentHint, { per: t.per[i.payPeriods] });
  $('signing-row').hidden = i.carType !== 'ev';
  $('quote-fields').hidden = !i.hasQuote;
}

function flag(el, wrong) {
  el.setAttribute('aria-invalid', wrong);
  $(`${el.name}-error`).hidden = !wrong;
}

// What a screen reader hears after a change: the two main figures, and what the quote comes to.
const said = () => [$('r-mini'), ...$('r-quote').querySelectorAll('h4, .bad')].map((el) => el.textContent).join(' ');

let talk;
function draw() {
  const r = compute(changed);
  const out = results(r, t);
  $('rate-row').hidden = r.quote !== null; // the quote decides the rate
  for (const el of document.querySelectorAll('[id^="r-"]')) el.innerHTML = out[el.id.slice(2)] ?? '';
  $('results').classList.toggle('blocked', !out.lead);
  clearTimeout(talk);
  talk = setTimeout(() => { $('live').textContent = said(); }, 700);
}

function update(typing) {
  save('sessionStorage', INPUTS, query());
  fillForm(typing);
  draw();
}

form.addEventListener('input', ({ target: el }) => {
  const name = el.dataset.for ?? el.name;
  const value = accept(name, el.type === 'checkbox' ? String(el.checked) : el.value);
  const emptied = name === 'quotePayment' && el.value.trim() === ''; // the one field that may be blank
  if (el.type === 'text') flag(el, value === undefined && !emptied);
  if (value === undefined && !emptied) return;

  // The payment on a quote is for one pay, so it changes with how often the visitor is paid.
  if (name === 'payPeriods' && changed.quotePayment) changed.quotePayment = repeatPayment(changed, value);
  // Insurance, charging and servicing belong to the kind of car, so they start again with it.
  if (name === 'carType') for (const k of Object.keys(RUNNING.ev)) delete changed[k];
  if (emptied) delete changed[name];
  else changed[name] = value;
  update(el);
});

// Leaving a field tidies it: 60000 becomes 60,000, and a number that was refused goes back.
form.addEventListener('focusout', ({ target: el }) => {
  if (el.type === 'text') { el.value = show(withDefaults(changed)[el.name]); flag(el, false); }
});

form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', (e) => {
  e.preventDefault();
  changed = {};
  update();
});

// Links elsewhere on the page that open the fields for a quote.
document.addEventListener('click', ({ target }) => {
  if (!target.closest('[data-quote]')) return;
  changed.hasQuote = true;
  update();
});

// A shared link carries the numbers after the #, the part of an address that browsers keep to
// themselves. Reading it replaces whatever was in the form.
function openLink() {
  const shared = location.hash.split('?')[1];
  if (shared === undefined) return;
  changed = fromQuery(shared);
  history.replaceState(null, '', '#calculator');
  update();
  $('calculator').scrollIntoView();
}
addEventListener('hashchange', openLink);

// Copy, say so for a few seconds, then put back what that place normally says.
async function copy(text, said, normal = () => '') {
  try { await navigator.clipboard.writeText(text); } catch { prompt(t.out.take.byHand, text); return; }
  said.textContent = t.out.take.copied;
  setTimeout(() => { said.textContent = normal(); }, 3000);
}
$('copy-link').addEventListener('click', () => copy(`${location.origin}${location.pathname}#calculator?${query()}`, $('copied')));

// A closed part would be missing on paper, so all of them open for printing and close again after.
let closed = [];
addEventListener('beforeprint', () => {
  closed = [...document.querySelectorAll('#calculator details:not([open])')];
  for (const el of closed) el.open = true;
});
addEventListener('afterprint', () => { for (const el of closed) el.open = false; });
$('print').addEventListener('click', () => print());

// The questions to ask. The ticks are kept on this device, because getting answers takes days.
const TICKS = 'novated-lease-asked';
const asks = [...$('asks').querySelectorAll('input')];
const kept = load('localStorage', TICKS).split(',');
const asked = () => fill(t.done, { n: asks.filter((x) => x.checked).length, total: asks.length });
asks.forEach((x, k) => { x.checked = kept.includes(String(k)); });
$('asked').textContent = asked();
$('asks').addEventListener('change', () => {
  save('localStorage', TICKS, asks.flatMap((x, k) => (x.checked ? [k] : [])).join());
  $('asked').textContent = asked();
});
$('copy-asks').addEventListener('click', () => copy(asks.map((x, k) => `${k + 1}. ${x.parentElement.textContent.trim()}`).join('\n'), $('asked'), asked));

// Mark the part being read in the menu, and let the other language open at the same place.
const menu = $('menu');
const bands = [...document.querySelectorAll('main > .band')];
const reading = new IntersectionObserver((entries) => {
  const now = entries.find((e) => e.isIntersecting)?.target;
  if (!now) return;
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

// On a phone the results would run to five screens. Their headings carry the main figures, so the
// parts start closed there.
if (matchMedia('(max-width: 640px)').matches) for (const el of document.querySelectorAll('.fold')) el.open = false;

fillForm();
draw();
clearTimeout(talk); // nothing to announce yet
openLink();
