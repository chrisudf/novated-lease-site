// Every figure the calculator takes from the law or a published source.
// Each block names its source, so a new financial year means checking this file only.

// The day every figure here was last checked against its source. The page shows it.
export const CHECKED = '2026-12-23';
// The next day something here is due to change: the Senate committee reports on the electric car
// bill. A test fails from that day on, so the weekly run on GitHub says the page needs reading again.
export const REVIEW_BY = '2027-03-18';
export const TAX_YEAR = '2026\u2060–\u206027'; // with word joiners, so it never splits across two lines

// ATO, "Tax rates – Australian resident", updated 13 August 2026.
// ATO, resident tax rates from 1 July 2027. Later thresholds are held constant.
export const FIRST_BAND_CUT = { from: 2028, rate: 0.01 };
export const TAX_BRACKETS = [
  { over: 190000, base: 51370, rate: 0.45 },
  { over: 135000, base: 31020, rate: 0.37 },
  { over: 45000, base: 4020, rate: 0.3 },
  { over: 18200, base: 0, rate: 0.15 },
];

// ATO, "Low income tax offset", updated 1 December 2026.
export const LITO = { full: 700, first: 37500, firstTaper: 0.05, second: 45000, secondBase: 325, secondTaper: 0.015 };

// ATO, "Medicare levy reduction for low-income earners" (single). The 2026–27 threshold is
// not published yet, so this is the 2025–26 one.
export const MEDICARE = { rate: 0.02, lowIncome: 28011, phaseIn: 0.1 };

// ATO, "Study and training loan repayment thresholds and rates", updated 30 June 2026.
export const HELP = [
  { over: 186050, flat: 0.1 },
  { over: 129717, base: 9028, rate: 0.17 },
  { over: 69528, base: 0, rate: 0.15 },
];

// ATO, "Medicare levy surcharge income, thresholds and rates", updated 22 June 2026 (single).
export const CHILD_INCREMENT = 1500; // ATO MLS, per dependent child after the first
export const SURCHARGE = [
  { over: 164000, rate: 0.015 },
  { over: 123000, rate: 0.0125 },
  { over: 105000, rate: 0.01 },
];

// ATO, "Car thresholds from 1 July", published 9 June 2026.
export const CAR_LIMIT = 69883;
export const LCT_FUEL_EFFICIENT = 91661;

// ATO ID 2002/1004: lowest residual as a share of cost, by years of lease.
export const RESIDUAL = { 1: 0.6563, 2: 0.5625, 3: 0.4688, 4: 0.375, 5: 0.2813 };

// ATO, "Fringe benefits tax – rates and thresholds", updated 20 May 2026.
export const FBT = { statutory: 0.2, rate: 0.47, grossUpType1: 2.0802, grossUpType2: 1.8868, reportableOver: 2000 };

// Treasury Laws Amendment (Tax Reform No. 4) Bill 2026, explanatory memorandum, table 5.1 and
// paragraphs 5.43–5.45. Passed the House on 29 October 2026, still before the Senate: not law.
export const EV_BILL = { priceCap: 75000, discounted: 0.15 };

// ATO, "Division 293 tax on concessional contributions by high-income earners", updated
// 24 August 2026: once income and before-tax super contributions together pass $250,000, the
// contributions above that line are taxed another 15%. Income here includes the reportable amount.
export const DIV293 = { over: 250000, rate: 0.15 };

// Services Australia, "Meeting the income test for Parental Leave Pay", updated 1 July 2026: the
// most a person, or else their family, can have had in adjusted taxable income in 2025–26, the year
// tested for a birth or claim in 2026–27. Reportable fringe benefits count in full.
export const PARENTAL_PAY = { single: 186487, family: 386525 };

// ATO, "What payments are qualifying earnings": salary given up for a car does not have to
// count for super. The rate has been 12% since 1 July 2025.
export const SUPER_RATE = 0.12;

// ATO, "Maximum contributions base", 2026–27: an employer owes no super on earnings above this.
export const SUPER_BASE = 270830;

// Services Australia, "Your income can affect Child Care Subsidy": 1 point for every $5,000.
export const CCS_STEP = 5000;

export const GST = 0.1;

// The rate for companies that are not small, as in SG Fleet's luxury vehicle adjustment example.
export const COMPANY_TAX = 0.3;

// Most quotes start payments two months in and take them at the start of the month.
// Same definition as the rate survey behind the default rate below.
export const DEFERRED_MONTHS = 2;
// The longest gap before the first payment that a quote with a number of payments may leave.
export const MOST_DEFERRED = 6;
// A quote below this is checked before it is called cheap: one of the 833 in the survey is.
export const LOW_RATE = 6;

// novatedlease.guide, "What are novated leases really charging?", 16 December 2026: the middle
// rate of the quotes people posted, and the two rates that half of them sit between.
export const QUOTES = { count: 833, low: 8.4, middle: 9.7, high: 11.5 };
// Same survey, “By lease term”. Observed quartiles, not a fitted rate curve.
export const TERM_QUOTES = {
  1: { count: 29, low: 8.5, middle: 10.2, high: 11.2 },
  2: { count: 61, low: 8.3, middle: 9.6, high: 12.9 },
  3: { count: 183, low: 8.5, middle: 10.1, high: 12.2 },
  4: { count: 84, low: 8.3, middle: 9.5, high: 10.6 },
  5: { count: 476, low: 8.4, middle: 9.6, high: 11.2 },
};
// Outside these two rates, a payment is more likely to be for another pay period than a real quote.
export const LIKELY_RATES = [5, 25];

// Starting values. All of them can be changed on the page.
export const DEFAULTS = {
  insuranceGST: undefined,
  oldEnd: undefined,
  newEnd: undefined,
  targetRate: undefined,
  deposit: 0,
  loanFee: 0,
  extras: 0,
  ctp: 0,
  regoGST: 0,
  ctpGST: 0,
  power: 17,
  homePrice: 30,
  publicPrice: 60,
  solarPrice: 8,
  publicShare: 20,
  solarShare: 0,
  actualEnergy: 820.5,
  oldValue: 25000,
  oldRun: 5500,
  loanPeriods: 12,
  valuation: 'today',
  firstIns: false,
  charging: 'budget',
  keepCar: false,
  comparison: 'cash',
  vehicle: 'new',
  firstUse: 'unknown',
  lctHistory: 'unknown',
  family: false,
  partner: 0,
  children: 0,
  helpBalance: undefined,
  start: '',
  hasQuote: false,
  quotePrincipal: undefined,
  brokerage: undefined, // blank means not known. 0 means the visitor asked and there is none
  timing: 'advance',
  quotePayment: undefined, // no guess here: it has to come from the visitor's own quote
  quoteCount: undefined, // blank means not known, and is read as a payment in every month
  carType: 'ev',
  price: 60000,
  onRoadShare: 0.05,
  salary: 100000,
  years: 5,
  payPeriods: 26,
  signing: 'now',
  rateMode: 'auto',
  setupFee: 500,
  adminFee: 300, // the same survey: about the middle of the providers' yearly fees
  km: 15000, // the distance RAC uses in its Car Running Costs guide
  loanRate: 7.59, // Finder: average fixed car loan rate, December 2026
  earnRate: 0, // what the visitor's money earns elsewhere, a year. Not counted until they give a rate
  help: false,
  hospitalCover: true,
  rego: 900, // registration and CTP, the same for every kind of car
  superOnReduced: false,
  gstPassedOn: true,
};

// Petrol in cents a litre: AIP, week to 13 December 2026. Litres per 100 km: the use implied by
// RAC's 2026 figures for petrol medium SUVs and the RAV4 hybrid.
export const FUEL = { price: 195.2, hybrid: 4.8, petrol: 7.6 };
const centsPerKm = (litres) => Math.round((FUEL.price * litres) / 10) / 10;

// Yearly costs that depend on the kind of car, GST included.
// energy: cents per km. The electric one is the ATO home charging rate from 1 April 2026.
// insurance: CHOICE, January 2026, average for a new car.
// service: RAC's 2026 servicing figures plus a set of tyres over about four years.
export const RUNNING = {
  ev: { energy: 5.47, insurance: 2440, service: 700 },
  hybrid: { energy: centsPerKm(FUEL.hybrid), insurance: 2005, service: 800 },
  petrol: { energy: centsPerKm(FUEL.petrol), insurance: 1865, service: 800 },
};

// Links shown on the page, in order.
export const SOURCES = {
  tax: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents',
  lito: 'https://www.ato.gov.au/individuals-and-families/income-deductions-offsets-and-records/tax-offsets/tax-offsets-a-m/low-income-tax-offset',
  medicare: 'https://www.ato.gov.au/individuals-and-families/medicare-and-private-health-insurance/medicare-levy/medicare-levy-reduction/medicare-levy-reduction-for-low-income-earners',
  help: 'https://www.ato.gov.au/tax-rates-and-codes/study-and-training-support-loans-rates-and-repayment-thresholds',
  mls: 'https://www.ato.gov.au/individuals-and-families/medicare-and-private-health-insurance/medicare-levy-surcharge/medicare-levy-surcharge-income-thresholds-and-rates',
  fbt: 'https://www.ato.gov.au/tax-rates-and-codes/fringe-benefits-tax-rates-and-thresholds',
  statutory: 'https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/fringe-benefits-tax/types-of-fringe-benefits/fbt-on-cars-other-vehicles-parking-and-tolls/cars-and-fbt/taxable-value-of-a-car-fringe-benefit',
  ev: 'https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/fringe-benefits-tax/types-of-fringe-benefits/fbt-on-cars-other-vehicles-parking-and-tolls/electric-cars-exemption',
  bill: 'https://www.ato.gov.au/about-ato/new-legislation/in-detail/businesses/electric-car-discount-more-sustainable-fbt-treatment-of-electric-cars',
  rfba: 'https://www.ato.gov.au/individuals-and-families/jobs-and-employment-types/working-as-an-employee/reportable-fringe-benefits-for-employees/consequences-of-having-a-reportable-fringe-benefits-amount',
  residual: 'https://www.ato.gov.au/law/view/document?docid=AID/AID20021004/00001',
  lease: 'https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/fringe-benefits-tax/types-of-fringe-benefits/fbt-on-cars-other-vehicles-parking-and-tolls/cars-and-fbt/car-leasing-and-fbt',
  gst: 'https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/in-detail/your-industry/motor-vehicle-and-transport/gst-and-vehicles-purchased-under-novated-leases',
  limit: 'https://www.ato.gov.au/businesses-and-organisations/small-business-newsroom/car-thresholds-from-1-july',
  adjustment: 'https://www.sgfleet.com/docs/australialibraries/novated/novated-support/luxury-vehicle-adjustment-aug25',
  super: 'https://www.ato.gov.au/businesses-and-organisations/super-for-employers/paying-super-on-payday/what-payments-are-qualifying-earnings',
  ccs: 'https://www.servicesaustralia.gov.au/your-income-can-affect-child-care-subsidy?context=41186',
  ati: 'https://www.servicesaustralia.gov.au/what-adjusted-taxable-income',
  div293: 'https://www.ato.gov.au/individuals-and-families/super-for-individuals-and-families/super/growing-and-keeping-track-of-your-super/caps-limits-and-tax-on-super-contributions/division-293-tax-on-concessional-contributions-by-high-income-earners',
  plp: 'https://www.servicesaustralia.gov.au/meeting-income-test-for-parental-leave-pay-for-child-born-or-adopted-from-1-july-2023',
  plpPay: 'https://www.servicesaustralia.gov.au/getting-your-parental-leave-pay-for-child-born-or-adopted-from-1-july-2023',
  leave: 'https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/fringe-benefits-tax/types-of-fringe-benefits/fbt-on-cars-other-vehicles-parking-and-tolls/fbt-on-plug-in-hybrid-electric-vehicles',
  trueUp: 'https://www.ato.gov.au/law/view/pdf/pbr/cr2020-030.pdf',
  gap: 'https://moneysmart.gov.au/car-insurance/add-on-car-insurance',
  addOn: 'https://download.asic.gov.au/media/4005626/rep-492-published-12-september-2016.pdf',
  code: 'https://www.legislation.gov.au/C2009A00134/latest/text',
  rates: 'https://novatedlease.guide/costs-and-savings/novated-lease-interest-rates-reddit-quotes/',
  fixed: 'https://www.maxxia.com.au/news/novated-leasing/understanding-common-questions-about-the-benefits-of-novated-leasing',
  payout: 'https://support.easifleet.com.au/early-lease-payout-information',
  terms: 'https://novatedonline.com.au/Shared/novated/Pages/Terms%20&%20Conditions.pdf',
  borrow: 'https://novatedlease.guide/special-and-policy/borrowing-capacity/',
  early: 'https://novatedlease.guide/risks/early-termination/',
  loan: 'https://www.finder.com.au/car-loans',
  insurance: 'https://www.choice.com.au/money/insurance/car/articles/the-cost-of-insuring-electric-vehicles',
  carloan: 'https://moneysmart.gov.au/loans/car-loans',
  steps: 'https://www.maxxia.com.au/news/novated-leasing/how-to-get-a-novated-lease',
  who: 'https://www.smart.com.au/news-and-reviews/novated-lease-eligibility/',
  visa: 'https://www.angleauto.com.au/novated-lease/',
  away: 'https://www.easifleet.com.au/blog/maternity-leave/',
  answers: 'https://www.fleetpartners.com.au/resources/faqs/faqs-personal-benefits',
  budget: 'https://www.smart.com.au/news-and-reviews/running-costs-novated-lease/',
  quote: 'https://novatedlease.guide/start-here/how-to-read-a-novated-lease-quote/',
  saved: 'https://novatedlease.guide/costs-and-savings/why-tax-saved-is-wrong/',
  reserve: 'https://novatedlease.guide/special-and-policy/smart-leasing-millarx-payment-structure/',
  running: 'https://rac.com.au/horizons/drive/car-running-costs-2026',
  fuel: 'https://convenienceworldmagazine.com.au/weekly-petrol-prices-13-12-26/',
};
