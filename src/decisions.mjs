import { compute } from './calc.mjs';
import { observations } from './market.mjs';
import { TERM_QUOTES } from './rules.mjs';

// Use only a sizeable local cohort. Fall back to the term-wide observations
// instead of presenting the rank of one or two cars as a price benchmark.
export function market(r) {
  const { years, rate } = r.input;
  const source = observations[years];
  const rates = [];
  let width;
  for (width of [10, 20, 0]) {
    rates.length = 0;
    for (let n = 0; n < source.length; n += 2) {
      if (!width || Math.abs(source[n] - r.baseValue) * 100 <= r.baseValue * width) rates.push(source[n + 1]);
    }
    if (rates.length >= 8) break;
  }
  rates.sort((a, b) => a - b);
  const quantile = q => {
    const pos = (rates.length - 1) * q, floor = Math.floor(pos);
    return +((rates[floor] + (rates[Math.ceil(pos)] - rates[floor]) * (pos - floor)) / 100).toFixed(1);
  };
  const below = rates.filter(v => v < Math.round(rate * 100)).length;
  return { width, count: rates.length, below, rank: +(100 * below / rates.length).toFixed(1),
    low: quantile(.25), middle: width ? quantile(.5) : TERM_QUOTES[years].middle, high: quantile(.75) };
}

export function atRate(r, scenarioRate) {
  return compute(r.input, { scenarioRate });
}

// Find the highest cost crossing in the model range. Scan from above
// because a surcharge threshold can create a step in the net savings.
export function ceiling(r, base, cache = new Map()) {
  const gap = rate => {
    if (!cache.has(rate)) cache.set(rate, atRate(r, rate));
    const trial = cache.get(rate);
    return trial.totals[base] - trial.totals.novated;
  };
  if (gap(40) > 0.001) return { kind: 'above' };
  let low = 40;
  const step = r.input.hospitalCover ? 40 : 0.25;
  while (low > 0 && gap(low) < 0) low -= step;
  if (gap(low) < -0.001) return { kind: 'below' };
  let high = Math.min(40, low + step);
  for (let n = 0; n < 26; n++) {
    const mid = (low + high) / 2;
    if (gap(mid) < 0) high = mid;
    else low = mid;
  }
  const trial = cache.get(low);
  return { kind: trial.flags.unaffordable ? 'payLimit' : Math.abs(gap(low)) > 1 ? 'step' : 'cross',
    rate: +low.toFixed(2) };
}

// Month-end cash flows, independent of the displayed PV/FV units. Show the
// accumulated return on the difference, before buying out the car at term.
export function offsetSeries(r) {
  const i = r.input;
  let balance = i.price, interest = 0;
  const series = [0];
  for (let month = 1; month <= i.years * 12; month++) {
    const earned = balance * i.earnRate / 1200;
    balance += earned + (r.runningRetail - r.novatedYearly) / 12;
    interest += earned;
    if (month % 12 === 0) series.push(interest);
  }
  return series;
}

export function invalidFields(i) {
  const errors = {};
  if (i.deposit > i.price) errors.deposit = 'badDeposit';
  if (i.ctp > i.rego) errors.ctp = 'badCtp';
  if (i.regoGST * 11 > i.rego - i.ctp + 0.06 && i.ctp <= i.rego) errors.regoGST = 'badGST';
  if (i.ctpGST * 11 > i.ctp + 0.06) errors.ctpGST = 'badGST';
  if (i.insuranceGST * 11 > i.insurance + 0.06) errors.insuranceGST = 'badGST';
  if (i.carType === 'ev' && i.charging === 'mix' && i.publicShare + i.solarShare > 100) errors.solarShare = 'badShares';
  return errors;
}
