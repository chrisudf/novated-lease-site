// The calculator in the browser: reads the form, works out the result, redraws it.
import { compute, withDefaults } from './calc.mjs';
import { RUNNING } from './rules.mjs';
import { results } from './view.mjs';

const KEY = 'novated-lease-inputs';
const $ = (id) => document.getElementById(id);
const t = JSON.parse($('text').textContent);
const form = $('form');
const show = (n) => n.toLocaleString('en-AU', { maximumFractionDigits: 2 });

// Only what the visitor changed. Everything else comes from rules.mjs. It lasts for this tab,
// so that switching language or reloading keeps it, and closing the tab clears it.
let changed = {};
try { changed = JSON.parse(sessionStorage.getItem(KEY)) ?? {}; } catch { /* storage is off */ }

function remember() {
  try { sessionStorage.setItem(KEY, JSON.stringify(changed)); } catch { /* storage is off */ }
}

// Put the current values into every field except the one being typed in.
function fillForm(typing) {
  const i = withDefaults(changed);
  for (const el of form.elements) {
    const name = el.dataset?.for ?? el.name;
    if (el === typing || !(name in i)) continue;
    if (el.type === 'radio') el.checked = el.value === String(i[name]);
    else if (el.type === 'checkbox') el.checked = i[name];
    else if (el.type === 'text') { el.value = show(i[name]); flag(el, false); }
    else el.value = i[name];
    if (el.type === 'range') el.style.setProperty('--at', `${Math.min(100, Math.max(0, ((i[name] - el.min) / (el.max - el.min)) * 100))}%`);
  }
  $('energy-hint').textContent = t.energyHint[i.carType];
  $('signing-row').hidden = i.carType !== 'ev';
}

function flag(el, wrong) {
  el.setAttribute('aria-invalid', wrong);
  $(`${el.name}-error`).hidden = !wrong;
}

let talk;
function draw() {
  const r = compute(changed);
  const out = results(r, t);
  for (const el of document.querySelectorAll('[id^="r-"]')) el.innerHTML = out[el.id.slice(2)] ?? '';
  $('results').classList.toggle('blocked', r.flags.unaffordable);
  clearTimeout(talk);
  talk = setTimeout(() => { $('live').textContent = $('r-mini').textContent; }, 700);
}

form.addEventListener('input', ({ target: el }) => {
  const name = el.dataset.for ?? el.name;
  if (el.type === 'text') {
    const text = el.value.replace(/[,$%\s]/g, '');
    const n = Number(text);
    const wrong = text === '' || Number.isNaN(n) || n < Number(el.dataset.min) || n > Number(el.dataset.max);
    flag(el, wrong);
    if (wrong) return;
    changed[name] = n;
  } else if (el.type === 'checkbox') changed[name] = el.checked;
  else changed[name] = el.name === 'carType' || el.name === 'signing' ? el.value : Number(el.value);

  // Insurance, charging and servicing belong to the kind of car, so they start again with it.
  if (name === 'carType') for (const k of Object.keys(RUNNING.ev)) delete changed[k];
  remember();
  fillForm(el);
  draw();
});

// Leaving a field tidies it: 60000 becomes 60,000, and a number that was refused goes back.
form.addEventListener('focusout', ({ target: el }) => {
  if (el.type === 'text') { el.value = show(withDefaults(changed)[el.name]); flag(el, false); }
});

form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', (e) => {
  e.preventDefault();
  changed = {};
  remember();
  fillForm();
  draw();
});

// On a wide screen the form stays in view while the results scroll past. When it is taller than
// the window, it is the foot of the form that stays.
const pin = () => form.style.setProperty('--top', `${Math.min(20, innerHeight - form.offsetHeight - 20)}px`);
new ResizeObserver(pin).observe(form);
addEventListener('resize', pin);

fillForm();
draw();
clearTimeout(talk);
