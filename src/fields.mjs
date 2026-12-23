// What each field accepts. The form is built from this, and a shared link is checked against it.
export const RANGES = {
  price: [5000, 400000],
  salary: [20000, 1000000],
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
  const plain = text.normalize('NFKC').replace(/[,$%\s]/g, '');
  return plain === '' ? NaN : Number(plain);
}

// The value that the text of a field stands for, or undefined when the field refuses it.
export function accept(name, text) {
  if (!RANGES[name]) return CHOICES[name].find((x) => String(x) === text);
  const [min, max] = RANGES[name];
  const n = readNumber(text);
  if (name === 'quoteCount' && !Number.isInteger(n)) return undefined;
  return n >= min && n <= max ? n : undefined;
}

// Read "price=60000&years=3". Anyone can write a link, so only known fields with values that the
// form would take get through.
export function fromQuery(query) {
  const given = new URLSearchParams(query);
  const values = [...Object.keys(RANGES), ...Object.keys(CHOICES)].filter((name) => given.has(name))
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
