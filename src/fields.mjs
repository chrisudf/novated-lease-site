// What each field accepts. The form is built from this, and a shared link is checked against it.
export const RANGES = {
  deposit: [0,400000],
  loanFee: [0,1000],
  extras: [0,100000],
  ctp: [0,5000],
  regoGST: [0,500],
  ctpGST: [0,500],
  insuranceGST: [0,2000],
  power: [1,80],
  homePrice: [0,300],
  publicPrice: [0,300],
  solarPrice: [0,300],
  publicShare: [0,100],
  solarShare: [0,100],
  actualEnergy: [0,50000],
  oldValue: [0,500000],
  oldEnd: [0,500000],
  oldRun: [0,100000],
  newEnd: [0,500000],
  targetRate: [0,40],
  helpBalance: [0, 1000000],
  partner: [0, 2000000],
  children: [0, 20],
  price: [5000, 400000],
  salary: [20000, 1000000],
  quotePrincipal: [100, 500000],
  brokerage: [0, 20000],
  quotePayment: [10, 50000],
  quoteCount: [6, 60],
  quoteResidual: [100, 400000],
  rate: [0.1, 40],
  setupFee: [0, 10000],
  adminFee: [0, 5000],
  onRoad: [0, 60000],
  km: [0, 100000],
  energy: [0, 100],
  rego: [0, 5000],
  insurance: [0, 20000],
  service: [0, 20000],
  loanRate: [0, 40],
  earnRate: [0, 20],
};
export const CHOICES = {
  loanPeriods: [12,26,52],
  valuation: ['today','future'],
  firstIns: [false,true],
  charging: ['budget','mix','actual'],
  keepCar: [false,true],
  rateMode: ['auto', 'manual'],
  timing: ['advance', 'arrears'],
  quoteUnit: ['rental', '52', '26', '12'],
  comparison: ['loan', 'cash'],
  vehicle: ['new', 'used'],
  firstUse: ['unknown', 'before', 'since'],
  lctHistory: ['unknown', 'yes', 'no'],
  family: [false, true],
  hasQuote: [false, true],
  carType: ['ev', 'hybrid', 'petrol'],
  years: [1, 2, 3, 4, 5],
  payPeriods: [52, 26, 12],
  signing: ['now', '2027', '2029'],
  gstPassedOn: [true, false],
  help: [true, false],
  hospitalCover: [true, false],
  superOnReduced: [true, false],
};

// A typed number, or NaN. NFKC turns the full-width digits and commas of Chinese keyboards into plain ones.
export function readNumber(text) {
  const value = text.normalize('NFKC').trim().replace(/^\$\s*/, '').replace(/%$/, '').trim();
  if (!/^(?:\d+|\d{1,3}(?:[,\s]\d{3})+)?(?:\.\d*)?$/.test(value)) return NaN;
  const plain = value.replace(/[,\s]/g, '');
  return plain === '' ? NaN : Number(plain);
}

// The value that the text of a field stands for, or undefined when the field refuses it.
export function accept(name, text) {
  if (name === 'start') {
    if (!/^20\d\d-\d\d-\d\d$/.test(text)) return undefined;
    const d = new Date(text);
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === text && text >= '2026-07-01' ? text : undefined;
  }
  if (!RANGES[name]) return CHOICES[name].find((x) => String(x) === text);
  const [min, max] = RANGES[name];
  const n = readNumber(text);
  if (['children', 'quoteCount'].includes(name) && !Number.isInteger(n)) return undefined;
  return n >= min && n <= max ? n : undefined;
}

// Read "price=60000&years=3". Anyone can write a link, so only known fields with values that the
// form would take get through.
export function fromQuery(query) {
  const given = new URLSearchParams(query);
  const values = ['start', ...Object.keys(RANGES), ...Object.keys(CHOICES)].filter((name) => given.has(name))
    .map((name) => [name, accept(name, given.get(name))]);
  return Object.fromEntries(values.filter(([, value]) => value !== undefined));
}

// The numbers in a shared link, "#calculator?price=71000". Any other address gives nothing, and so
// does a link with no number that the form would take, so neither can clear what a visitor entered.
export function fromLink(hash) {
  const [place, query] = hash.split('?');
  if (place !== '#calculator' || query === undefined) return undefined;
  const values = fromQuery(query);
  return Object.keys(values).length ? values : undefined;
}
