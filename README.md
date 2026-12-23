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

## How the calculator compares

The headline is the net saving a year against owning the same car with a car loan, and against
paying cash. It counts fees, interest and the residual with GST, and all three ways end with the
car paid off. "Tax saved" is only one line of the breakdown, because on its own it overstates the
gain. What is left out is listed on the page, under the results.

The totals are plain sums unless the visitor enters what their money earns elsewhere (0 as shipped).
With a rate, each total is what would have to be set aside today to meet its payments: cash pays for
the car on day one, the loan and the lease month by month, and the residual on the last day. At 6%
the example saves $3,964 a year against cash instead of $2,204, and a petrol car goes from losing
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

## The rate in a quote

Quotes state the rate in different ways or leave it out, so the calculator finds it from the
payment and the residual. It uses the survey's definition: nothing to pay for two months, then
payments at the start of each month. The amount financed is the visitor's price less GST, plus the
set-up fee, so extras in the finance show up as a higher rate. If a lease has no such break, the
real rate is a little higher than shown: 9.97% instead of 9.7% on the example.

Some quotes list monthly payments and how many there are, such as 35 over three years. With that
number filled in, the payment is read as a monthly one and the months without a payment come first.
Up to six such months are accepted (`MOST_DEFERRED`).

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
- The ticks on the list of questions: `localStorage`.
- "Copy a link" puts the changed numbers after the `#`, which browsers don't send to the server.

Nothing is loaded from another site. The font, Overpass, is in `src/fonts/` under the SIL Open Font
License, which is the file next to it. It is the Latin part only, in one file for every weight; a
test fails if the pages start to fetch anything from elsewhere.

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
- Say who runs the site, and any interest they have in the leases it describes.
- Have a registered tax agent read both languages.
- There is no enquiry form and no business name yet. Taking contact details needs both, plus a
  privacy notice.
