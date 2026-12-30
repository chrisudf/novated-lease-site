# Lessons

## 1. `hidden` does nothing on an element whose `display` is set

- **Symptom**: every field showed its red "Enter a number from…" line before anyone had typed.
- **Cause**: `small { display: block }` wins over the browser's own rule for `[hidden]`.
- **Fix**: `[hidden] { display: none !important; }` near the top of `style.css`.
- **Lesson**: put that rule in before the first `hidden` attribute, and look at the untouched page.
- Not covered by a test: it only shows in a browser.

## 2. The FBT percentage is a share of the car's value, not a tax rate

- **Symptom**: the text said dearer electric cars would be "taxed at 15% of their value a year".
  A reader would expect a $12,000 bill on an $80,000 car.
- **Cause**: shorthand from the bill. 15% of the value counts as a benefit, and the tax or the
  after-tax payment is worked out on that.
- **Fix**: "15% of the car's value counts as a taxable benefit each year", in both languages.
- **Lesson**: read every percentage as someone new to the subject would: a percentage of what?

## 3. A figure typed into a sentence drifts from the rule it came from

- **Symptom**: none seen live. The petrol price and the $45,000 tax step were typed into both
  languages as well as kept in `rules.mjs`.
- **Fix**: `{price}`, `{litres}`, `{bracket}` and `{cents}` are filled in from `rules.mjs`.
- **Lesson**: a sentence that depends on a rule takes its number from the rule. `fill` throws when
  a value is missing, so a mistake stops the build.
- Covered by: `nothing is missing or unfilled` in `tests/build.test.mjs`.

## 4. Know why two calculators differ before changing either

- **Symptom**: on a $200,000 salary over three years, novatedlease.guide's total was $767 lower.
- **Cause**: it splits the first and last part-years across financial years, which matters when the
  deduction crosses a tax bracket. This one repeats one full year.
- **Check**: a $170,000 salary, where nothing crosses a bracket, agrees to the dollar.
- **Lesson**: find an input that isolates the difference. It was a choice of method, so it stays,
  and the page says that the tax is "repeated every year of the lease".

## 5. Judge a limit by the number the visitor sees

- **Symptom**: a $130,000 car on a $35,000 salary showed −$9 in the bank and was not refused.
- **Cause**: the check compared the car with the salary before tax, not with what is left after it.
- **Fix**: `unaffordable` reads the same rounded payslip that the page shows, and the table of
  lease lengths uses the flag too.
- **Lesson**: base a warning on the figure it is about, and use it everywhere that figure appears.
- Covered by: `a car that costs more than the salary is flagged` and `lease lengths the pay cannot
  cover are marked in the table`.

## 6. A number that is half typed is not a mistake

- **Symptom**: typing a payment of 446 blanked all the results at "44", because no rate explains $44.
- **Cause**: an impossible quote stopped the whole calculation, as a car dearer than the pay does.
- **Fix**: the assumed rate stands until the quote makes sense, and one line says what to check.
- **Lesson**: try each field one key at a time. Whatever a half-typed number does happens to
  everyone.
- **It came back** with the five-field calculator, which hid the results at the 6 of 60,000. A refused
  number now counts after a one-second pause, or as soon as the visitor leaves the field.
- Covered by: `a payment that no rate explains gives no rate`.
  The typing itself is not covered: it only shows in a browser.

## 7. An empty `aria-current` means "no"

- **Symptom**: none on screen, where the style matched. Screen readers would not have heard which
  part of the menu is current.
- **Cause**: `toggleAttribute` writes `aria-current=""`, and an empty value counts as false.
- **Fix**: `setAttribute('aria-current', 'true')`.
- **Lesson**: `toggleAttribute` is for `hidden`, `open` and other on/off attributes. ARIA states
  need a value.
- Not covered by a test: it is set in the browser.

## 8. People fill in a form from the top, and an error should name what they skipped

- **Symptom**: a correct monthly payment was multiplied by 26/12 when the visitor went on to choose
  "Monthly". With the example price left in place, the message listed three things to check, all of
  them right, and not the price.
- **Cause**: both were written with a finished form in mind.
- **Fix**: a payment that didn't fit stays as typed when the pay period changes, and the messages
  start with the price and the lease length.
- **Lesson**: test a form in the order it is laid out, with every later field still at its default.
- Covered by: `a payment follows a change in how often the visitor is paid`.

## 9. A figure for the best case has to say so

- **Symptom**: the page said that ending the example lease after two years takes $47,226. By the sum
  the providers publish it is $56,580.
- **Cause**: the bill was worked out like a loan, with no interest after the last day. The page linked
  as the source says that a lease has no principal, and that everything left is owed.
- **Fix**: both figures are shown, the full one first, with what makes the difference.
- **Lesson**: a source is there for its method as well as its numbers. Read how it gets the figure
  before linking to it.
- Covered by: `ending a lease early is shown at its full price, and at the least it can come to`.

## 10. A figure shown in two places is rounded in one

- **Symptom**: the interest on the same car loan was $12,290 in the breakdown and $12,291 in the text
  below it.
- **Cause**: the breakdown takes the gap between two rounded totals, so that its parts add up. The
  text rounded the interest by itself.
- **Fix**: `loanExtra` in `src/view.mjs` gives the figure to both.
- **Found on the way**: on a 0% loan the instalments add up to a hair less than the price. When the
  cash total ended in 50 cents, as three in ten ordinary ones do, that could show as −$1 of interest.
  `tidy` in `src/calc.mjs` clears it.
- **Lesson**: when a total gets a breakdown, look for the other places that print one of its parts,
  and have them read the same number.
- Covered by: `the interest on the car loan is one figure wherever it is shown`.

## 11. A font can hold a sign that has no width

- **Symptom**: the dot in "Novated lease · Lowest" touched the word after it, in both languages.
- **Cause**: the middle dot in the Overpass file is drawn but takes up no room. The browser finds it
  there, so it doesn't look in another font.
- **Fix**: `unicode-range` leaves that sign out, and a second face takes it from the device.
- **Lesson**: after adding or changing a font file, measure every sign the pages use, not only
  letters and digits. `measureText` on a canvas does it.
- Covered by: `the middle dot does not come from the font, where it has no width`. The test reads the
  style sheet; the width itself only shows in a browser.

## 12. A shortcut changed a second setting

- **Symptom**: with the car loan selected, typing a 6% offset rate said the lease cost $3,767 more.
  Pressing the 6% button beside it said it saved $2,914. The totals had not moved.
- **Cause**: the button also switched the comparison from the loan to cash. The offset rate once only
  mattered against cash, and the button was not looked at again when it came to matter for both.
- **Fix**: the button sets the rate and nothing else.
- **Lesson**: a shortcut does what typing the same value does. If it has to change a second setting,
  the visitor has to be told.
- Covered by: `only the switch changes what the lease is compared with`.

## 13. A new class name was already in use

- **Symptom**: the table under "When does it really save?" lost most of its text: white on white.
- **Cause**: the result card got a white `.even` for a result close to break-even. `.split.even` was
  already the name of the two-column layout, so its text turned white too.
- **Fix**: the rule is now `.headline .even`.
- **Found by**: the owner, on the preview. The checks looked only at the parts that were changed.
- **Lesson**: search the style sheet and the page for a class name before using it, and scope a new
  rule to its part. After a style change look at the whole page with everything open.
- Covered by: `the colour of a result close to break-even stays on the result card`.

## 14. A blank box was filled with the guess that flattered the quote

- **Symptom**: a two-year quote with a payment every month showed 6.9%, "cheaper than three quotes in
  four". Its rate was 10.6%, and the saving was overstated by about $2,000.
- **Cause**: with no number of payments, two were taken off, because the survey does that. The note
  under the result said so, but the verdict above it did not wait for the answer.
- **Fix**: blank means every month, the other reading is given beside it, and a rate lower than quotes
  go is sent back to be checked.
- **Lesson**: when a missing figure can move the answer either way, take the reading that does not
  favour the deal, say what the other one gives, and hold the praise until it is known.
- Covered by: `a quote with no number of payments is read as one every month` and `a rate that quotes
  do not reach is to be checked, not called cheap` in `tests/quote.test.mjs`.
