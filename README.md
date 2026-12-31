# Novated lease, explained

A site about novated leases in Australia: what one is, when it saves money, what can go wrong and
how to get one. The calculator shows the effect on your own pay, and works out the real interest
rate in a quote. English at `/`, Chinese at `/zh/`.

```
node build.mjs                              # writes the site to dist/
node --test
node check-links.mjs                        # asks each source whether it is still there
python -m http.server 8331 --directory dist
```

Needs Node 24.2 or later. There is nothing to install.

## Where things are

| File | What it holds |
|---|---|
| `src/rules.mjs` | Every tax rate, limit, starting value and source link |
| `src/fields.mjs` | What each field of the form accepts. A shared link has to pass the same check |
| `src/calc.mjs` | The sums |
| `src/view.mjs` | Turns a result into HTML, at build time for the example and in the browser for the visitor |
| `src/text/en.mjs`, `zh.mjs` | All the words |
| `src/page.mjs`, `style.css`, `app.mjs` | The page, its look (on paper too), and what moves in the browser |
| `src/fonts/` | The font and its licence |

The dollar examples in the text are filled in from the calculator when the site is built, so a
change in `rules.mjs` reaches the text as well.

The style sheet, the icon and the scripts are written to a folder named after their contents, such
as `dist/a-1f3c9a2e/`. Any change to one of them gives all of them a new address, so a browser
never mixes old and new files, and the folder can be cached for as long as the host allows.

## Lite home page

The initial comparison is cash. Selecting Loan changes the headline, the estimated
break-even lease rate and the detailed comparison together. Old saved plans and shared
links with no comparison field keep the original loan comparison. Only that switch changes
what the lease is compared with. With Loan selected, the car loan
rate moves from the assumptions to just under the switch. It is the same field, so it keeps its value.

The five primary inputs are vehicle type, drive-away price, salary, term and lease rate.
By term uses the term-wide median. The card names that median and, under it, the one for
similar car prices, which links to a separate benchmark. The assumptions and calculation
details use native disclosure panels. Closing them preserves edits. Reset returns to the
initial estimate without deleting saved scenarios. Resetting and loading a scenario can both be
undone until the next change. Printing expands the calculator details
temporarily.

## How the calculator compares

The headline is the net saving over the chosen term against a loan or cash, with an annual average.
It counts fees, interest and the residual with GST, and all three ways end with the
car paid off. "Tax saved" is only one line of the breakdown, because on its own it overstates the
gain. What is left out is listed on the page, under the results.

The totals are plain sums unless the visitor enters what their money earns elsewhere (0 as shipped).
With a rate, the default total is what would have to be set aside today to meet its payments: cash pays for
the car on day one, the loan and the lease month by month, and the residual on the last day. At 6%
the example saves $3,987 a year against cash instead of $2,230, and a petrol car goes from losing
to cash to beating it.

Three things that are not in the headline are said above the results when they apply: a bill at
tax time for a study loan or the surcharge, a lower private health rebate when the reportable
amount lifts income past a step, and an electric car whose price is within $3,000 of the luxury car
tax threshold while its on-road costs are still the 5% guess.

Checked against:

- the worked examples the ATO publishes for each rate;
- two published quotes, for the lease payment;
- the calculator at novatedlease.guide on 23 December 2026: four cases agree to the dollar;
- SG Fleet's example, for the luxury vehicle adjustment.

## Rate selection and employer policies

Quick estimates use the median for each term from the [December 2026 quote survey](https://novatedlease.guide/costs-and-savings/novated-lease-interest-rates-reddit-quotes/).
The five medians are 10.2%, 9.6%, 10.1%, 9.5% and 9.6%. Each term has its own sample size and
quartiles. They count brokerage as a cost, but not the set-up or yearly fee, and the page says so
beside every median. These are historical observations. The calculator does not assume a longer lease
guarantees a lower rate. Typing a rate, using a quartile button or opening an older link with
an explicit rate keeps that rate fixed across terms. Select Auto or the median to follow terms again.
A valid quote supplies its own implied rate. Other term estimates then hold that rate fixed.

The employer policy table recalculates the selected term twice. One row changes the super salary base
and the other changes who keeps the GST savings. Each row compares the lease against both cash and
a loan with the same discount rate and personal settings. A warning highlights a reversal.

## Similar quotes, rate negotiation and break-even estimates

The anonymous sample in `src/market.mjs` comes from the December 2026
[quote lookup](https://novatedlease.guide/tools/quote-lookup/). Grouped by term, it retains
only FBT base dollars and nominal annual rates in basis points. The study
releases its quotes under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with credit to
novatedlease.guide, so keep the credit on the page and in the file. To refresh, group the
[numeric observations](https://novatedlease.guide/data/rate-study-quotes.json) by t/12,
sort by v and store pairs of v and round(r × 100). Update the term aggregates,
language dates and regression tests together. Some base values are estimates.
Matching starts at ±10% of the base, widens to ±20% below eight observations,
then uses the whole term. Rank is the percentage strictly below the displayed rate.
A historical rate is an illustration, with no guarantee a provider will offer it.

The editable target changes just the rate. The 0–40% break-even searches reuse the
same principal, term, residual and payment timing, including in quote mode. With
surcharge steps, a quarter-point scan precedes refinement. Very narrow discontinuities
may be missed. Figures near a boundary are approximate.

## Other choices and timing

- Annual registration includes CTP. Year one is already in the drive-away price.
  Enter creditable GST dollars separately for registration excluding CTP, CTP, and
  insurance. Check invoice amounts including [the treatment of stamp duty](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/in-detail/your-industry/financial-services-and-insurance/gst-and-insurance).
- If the first premium is financed, subtract it from the running budget once.
  A quoted principal includes all financed extras. The additional products field
  excludes that premium and the establishment fee.
- Actual charging can follow the claim budget, an annual bill or a mix of home,
  public and solar prices. Only the claim budget enters payroll. Use the same
  actual cost on all three paths.
- The car loan takes a day-zero deposit and equal weekly, fortnightly or monthly
  payments, plus month-end fees. Offset earnings compound monthly. Each loan
  payment is discounted at the equivalent rate for that period. End values are
  present values multiplied by the full term growth factor. The chart shows
  cumulative interest versus cash. Nominal lost employer contributions are valued
  on the same basis as other costs, with no super tax or investment returns.
- The optional fourth comparison assumes an unencumbered current vehicle. It uses
  its current sale value as the opportunity cost and deducts each car's term-end
  value. The original three totals still end with ownership, before any sale.

## The rate in a quote

Quotes state the rate in different ways or leave it out, so the calculator finds it from the
payment and the residual. The amount financed is the visitor's price less GST, plus the set-up fee,
so extras in the finance show up as a higher rate.

The number of rentals is optional. Blank means not known, and is read as one every month for the
whole term. The survey assumes two months off, and the quick estimate still does, but on a quote that
has none it takes points off the rate and makes it look cheap. With the box blank, the page also
gives the rate with two months off. Links and plans saved without a number are read the new way too.

Three rates are shown: without brokerage, with it, and with the yearly fee as well. The headline,
the median and the saving use the one with brokerage, because the survey counts it as a cost. A
printed amount financed has brokerage in it, so the brokerage is taken off first. If an amount is
given and the brokerage box is blank, the page says that the rate may leave it out, and does not
call it cheap. A rate under `LOW_RATE` (one of the 833 quotes is) gets a list of what to check instead.

Some quotes list a monthly rental and others a budget spread over all pay periods. Choose the
unit explicitly. Changing the employee's pay frequency does not change the quotation. Changing
the unit clears the amount. The rental count, when given, sets the initial deferral (0–6 months).
Old links without a unit retain their original interpretation. The optional quoted principal
includes financed fees and brokerage. Its difference, after brokerage, from the estimate appears separately in the breakdown.
Only quotes with no upfront deposit are supported. Set payment timing to advance or arrears.

## Dated projection and comparison

The main result uses steady annual costs. A start date adds a separate undiscounted estimate
by Australian financial year. It spreads package costs by lease anniversary, allocates statutory
benefits by FBT year and reports them in the year ending the following June. The statutory base
falls by a third at the first eligible 1 April. Resident tax includes the [July 2027 rate change](https://www.ato.gov.au/about-ato/new-legislation/in-detail/individuals/personal-income-tax-new-tax-cuts-for-every-Australian-taxpayer).
Other thresholds and pay are held fixed. The model assumes continuous private availability
and the same employer. Optional HELP balances run down without indexation or voluntary repayments.
Family MLS uses combined income for the tier and charges only the employee's own base.
Unknown used-EV history gives the standard calculation plus a conditional alternative.

Under the pay drop, the result card opens to show the whole budget per pay (`budget` in
`src/calc.mjs`) with its parts. A gap under 2%
of the total (`CLOSE` in `src/view.mjs`) is shown as about even. On a phone the bar at the foot of the
screen leads to the field that needs attention, or to the results. Saved plans that differ only in
the quote show what makes up the gap to the cheapest one. Others name the conditions that differ.

The offset break-even rate uses the same monthly present values as the main result. Residual and
tax-time reserves are rounded up per pay. They affect the cash budget only. Inputs and links
stay client-side. The skyline is an inline SVG assembled at build time in `src/skyline.mjs`.

## Ending a lease early

The bill is set by the lease contract, and contracts differ. Easi publishes its sum: every payment
that is left plus the residual, with GST, less "any applicable discounts", which it doesn't name.
Toyota Fleet Management's lease terms discount the payments left and the residual at 75% of the
lease's rate. SG Fleet and novatedlease.guide give no formula. So the page shows two figures: every
payment left plus the residual, and the same with all the interest for the time that is left taken
off at the lease's own rate, which is about as low as the bill could go. Fees are extra: SG Fleet's
is normally $660.

## What stays in the browser

- The numbers in the form: `sessionStorage`, until the tab closes.
- Up to three explicitly saved scenarios persist in `localStorage` including salary,
  until removed. They are excluded from print and shared URLs. Loading a scenario
  makes its inputs the active calculation. A reset clears the active calculation only.
- The ticks on the list of questions: `localStorage`.
- "Copy a link" puts the changed numbers after the `#`, which browsers don't send to the server.
- A copied link leaves out salary, family, HELP and hospital cover unless the visitor ticks the box
  beside the button (`PERSONAL` in `src/app.mjs`).

Nothing is loaded from another site. The font, Overpass, is in `src/fonts/` under the SIL Open Font
License, which is the file next to it. It is the Latin part only, in one file for every weight. Its
middle dot has no width, so the style sheet takes that one sign from the visitor's device. A test
fails if the pages start to fetch anything from elsewhere.

## When the rules change

1. Change the figures in `src/rules.mjs`. Each block names its source.
2. Set `CHECKED` there to the day you checked. The page takes its date from it.
3. Search both text files for the year. Other dates, and the names of sources in the hints, are
   typed.
4. Update the expected amounts in `tests/calc.test.mjs` from the new examples.
5. Move `REVIEW_BY` to the next date below. From that day one test fails, here and in the weekly
   run on GitHub, until the page has been read again. GitHub switches the weekly run off after 60
   days without a commit, and says so by email.

`check-links.mjs` runs every Monday on GitHub and fails when a source has gone (404, or a site
that no longer exists). A site that turns the check away, as some do with anything that is not a
browser, is listed but does not fail it. A page that is still there can still have changed, so this
does not replace reading the sources.

Next dates to watch: **18 March 2027** (Senate committee report on the electric car bill),
**1 April 2027** (the bill's first start date) and **1 July 2027** (new tax year).

## Where it is published

https://chrisudf.github.io/novated-lease-site/ (Chinese at `/zh/`), on GitHub Pages.
`.github/workflows/pages.yml` builds, tests and publishes every change to `main`.

Still to do:

- Add canonical and `hreflang` links and a sharing image, which need full URLs.
- Keep "About this site" true: it says that nomad403 has no ties to lease companies, lenders or brokers and is paid no commission. Change it before that changes.
- Have a registered tax agent read both languages.
- There is no enquiry form and no business name yet. Taking contact details needs both, plus a
  privacy notice.
