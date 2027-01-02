# CAC Payback and LTV Calculator

[![Tests](https://github.com/shenrydev/cac-payback-ltv-calculator/actions/workflows/test.yml/badge.svg)](https://github.com/shenrydev/cac-payback-ltv-calculator/actions/workflows/test.yml)

What does a customer cost to win, how long does it take to earn that back, and what is a customer worth?

Customer acquisition cost, payback period and lifetime value are each worked out several ways, and two people quoting the same term often mean different sums. Type your own numbers and this page works out all three, and shows exactly which definition it is using.

It runs entirely in your browser. No signup, no API keys, no tracking.

**[Try the live demo](https://shenrydev.github.io/cac-payback-ltv-calculator/)**

There is a short page about it at [seankhenry.com/tools/cac-payback-ltv-calculator](https://seankhenry.com/tools/cac-payback-ltv-calculator).

## Screenshot

[![The results for the made-up example: the line "CAC $4,500. Paid back in 11.3 months on gross margin. Lifetime value $12,111, 2.7x CAC.", five figures, the four output buttons, the definitions in use with annual upfront billing named, payback counted each way with cash payback in month 1 beside a gross margin payback of 11.3 months, lifetime value counted three ways with the headline variant marked, logo churn beside net revenue retention of 79.8% a year with its formula, the cohort table with an observed churn of 2.3% a month beside the typed 2.26%, and a line chart of the margin from one customer against CAC with the break-even month marked](screenshot.png)](https://shenrydev.github.io/cac-payback-ltv-calculator/)

The built-in example, with made-up numbers, at 1280 pixels wide.

## What it does

- **CAC with the definition spelled out:** type the sales and marketing spend for a period as one line, or split it into up to 8 spend lines that you name. Tick the lines your CAC counts. The results say which lines are in, which are left out, and what CAC would be with every line counted. That is how "fully loaded" and "paid only" stop being a guess.
- **New customers, with an optional lag:** spend rarely turns into customers in the same period. Type a lag in months and the page states it in the definition and adds it to the time from spend to payback.
- **Payback, each way, each labelled:** gross margin payback, the simple revenue payback beside it, the break-even month on a curve that counts churn and expansion, and cash payback for the way you bill.
- **Billing timing and cash payback:** pick monthly, quarterly or annual upfront billing. The page shows the month in which the cash collected from one customer reaches CAC, beside the gross margin payback, and the same on gross margin. It says in plain words that billing timing moves when cash arrives and does not change lifetime value.
- **Early versus later churn:** an optional second churn rate for a customer's first months. You set how many months it holds for. After that the churn you typed applies. Lifetime, every lifetime value, the curve, the break-even month, the sensitivity table and the segments all use both. Leave it blank and every figure is what it was.
- **Churn typed per month or per year:** a yearly figure is converted to a monthly one by compounding, and the page shows the conversion and says why it is not the yearly figure divided by 12.
- **Expected lifetime with a cap you can see and change:** lifetime is 1 divided by monthly churn, so a tiny churn gives a lifetime of decades. The cap starts at 60 months as a round number to change, not as advice. Empty it for no cap.
- **Lifetime value, margin based, with the formula shown:** not capped, capped, and discounted when you type a discount rate. The table marks which variant the headline uses.
- **LTV to CAC:** the headline lifetime value divided by CAC.
- **Optional expansion:** revenue growth per year for customers who stay. When expansion is as large as churn, lifetime value has no end, so the page says so and needs the cap, unless a discount rate outweighs the difference.
- **Net revenue retention beside logo churn:** the page shows the net revenue retention for a year that your churn and expansion imply, with the formula. Or type a net revenue retention instead of expansion and the page works the expansion out, and shows the sum both ways. Typing both is refused in plain words.
- **Revenue churn from downgrades:** an optional contraction rate per month for customers who stay, counted apart from logo churn and netted against expansion. The net revenue retention view shows it with the formula.
- **A cohort table to check the churn you typed:** paste one line per cohort (start month, customers at start, customers still active) and set the month the counts are as of. The page works out the monthly churn each cohort has had and the rate for all of them together, sets it beside the churn you typed, and offers a button to use the observed figure. A small cohort gets a note with its counts. When cohorts sit on both sides of the early months you typed, it also works out an early and a later rate and offers a second button to use both. When they do not, it says why.
- **A month by month curve:** the margin one customer has brought in by each month, against CAC, with the break-even month marked. The chart has a text description and a table with the same figures.
- **A sensitivity table:** every figure again with churn and gross margin moved down and up by steps you set.
- **Segments side by side:** up to 6 segments, such as a channel or a plan, each with its own spend, customers, revenue per account and churn.
- **The arithmetic, with your numbers:** every step written out, so anyone can check it.
- **No benchmarks and no targets:** the page never says whether a figure is good. Every number is your own.
- **Copy summary as Markdown, Download results as CSV, Print:** for a doc, a sheet or a meeting. The example prints on four pages, on A4 and on US Letter paper.
- **Copy link to these inputs:** a link that opens the page with the same inputs. It is only made when you press the button.
- **Load an example and Clear:** try it with made-up numbers, then start again.
- **Keyboard and screen reader friendly:** every field has a label, messages are announced, and wide tables scroll inside their own box. It works on a screen 360 pixels wide.

## Use it

Open the [live demo](https://shenrydev.github.io/cac-payback-ltv-calculator/), or download this repository and open `index.html`. There is nothing to install and nothing to build.

1. Type the sales and marketing spend for a period. Optional: add spend lines, name them, and untick the ones your CAC leaves out.
2. Type the new customers won, and a lag in months if your spend takes time to turn into wins.
3. Type the average revenue per account, per month or per year, and the gross margin.
4. Type logo churn, per month or per year. Optional: an early logo churn and the number of months it applies for.
5. Optional: expansion per year or net revenue retention per year (one or the other), contraction per month, a discount rate per year, a different cap on lifetime, and how customers are billed.
6. Optional: steps for the sensitivity table, segments, and a cohort table with its as of month.
7. Read the short answer and the definitions in use, then copy, download, print or share it.

Numbers can be typed as `1200000`, `1,200,000`, `$1,200,000` or `24%`. A name can be up to 40 characters.

### The cohort table

One cohort per line: the month it started, the customers it started with, and how many of those are still active.

```text
2025-07, 40, 30
2025-09, 36, 29
2026-03, 15, 14
```

- The month is written as `YYYY-MM`. A full date such as `2026-03-01` is read as its month.
- Commas, tabs, semicolons or spaces can sit between the three values, so a paste from a sheet works.
- Counts are whole numbers with no commas inside them. Still active cannot be more than at start.
- A first line with no digit in its first value is taken for a heading and skipped. Blank lines are skipped.
- Up to 120 rows. A row that cannot be used is left out, and the page names it by line number.
- Type the month the counts are as of in its own field, as `YYYY-MM`. The page never reads today's date, so the same table and month give the same figures on any day.
- Nothing on the page changes until you press "Use the observed churn as the churn input". That types the observed rate into the churn field, per month.
- For two rates, type the months the early churn applies for. The table needs at least one cohort that old or younger and one that is older. "Use the observed early and later churn" then types both rates in, per month. When the table cannot give two rates, the line beside the button says why.

## How this is worked out

| Term | Formula |
|---|---|
| CAC | the spend lines you ticked / new customers won |
| Revenue per account each month | what you typed, or the yearly figure / 12 |
| Margin per account each month | revenue per account each month x gross margin |
| Gross margin payback | CAC / margin per account each month, in months |
| Simple revenue payback | CAC / revenue per account each month, in months |
| From the spend to payback | lag + gross margin payback |
| Monthly churn | what you typed, or 1 - (1 - yearly churn)^(1/12) |
| Yearly churn | 1 - (1 - monthly churn)^12 |
| Monthly expansion | (1 + yearly expansion)^(1/12) - 1 |
| Monthly discount rate | (1 + yearly discount rate)^(1/12) - 1 |
| Expected margin in month t | margin per month x ((1 - monthly churn) x (1 + monthly expansion))^(t - 1) |
| Expected lifetime | 1 / monthly churn, in months |
| Expected lifetime, capped | (1 - (1 - monthly churn)^N) / monthly churn, for a cap of N months |
| LTV, not capped | margin per month / (1 - (1 - monthly churn) x (1 + monthly expansion)). With no expansion: margin per month / monthly churn |
| LTV, capped | the expected margin of months 1 to N, added up |
| LTV, discounted | the same sum, with month t divided by (1 + monthly discount rate)^(t - 1). With no cap: margin per month / (1 - (1 - monthly churn) x (1 + monthly expansion) / (1 + monthly discount rate)) |
| LTV to CAC | the headline LTV / CAC |
| Net revenue retention for a year | (1 - yearly logo churn) x (1 + yearly expansion) |
| Expansion from a typed net revenue retention | net revenue retention / (1 - yearly logo churn) - 1 |
| Observed monthly churn of a cohort | 1 - (still active / customers at start)^(1 / months elapsed) |
| Observed monthly churn, all cohorts | the one rate c where customers at start x (1 - c)^(months elapsed), added up over the cohorts, equals the total still active |
| Break-even month | the first month where the added up expected margin from one customer reaches CAC |
| Share still a customer in month t, with an early churn for N months | (1 - early churn)^(t - 1) up to month N + 1, then (1 - early churn)^N x (1 - later churn)^(t - 1 - N) |
| Expected lifetime, with an early churn | (1 - (1 - early churn)^N) / early churn + (1 - early churn)^N / later churn |
| Observed early churn | the one monthly rate that fits the cohorts no older than N months |
| Observed later churn | the one rate c where customers at start x (1 - early churn)^N x (1 - c)^(months elapsed - N), added up over the older cohorts, equals their total still active |
| Contraction for a year | 1 - (1 - monthly contraction)^12 |
| Monthly change in what a customer who stays pays | (1 + monthly expansion) x (1 - monthly contraction) - 1 |
| Net revenue retention for a year, with contraction | (1 - yearly logo churn) x (1 + yearly expansion) x (1 - yearly contraction) |
| Cash collected by month t | the expected revenue of every month covered by a payment made in month t or before. Payments fall in months 1, 1 + k, 1 + 2k and so on, with k = 1, 3 or 12 |
| Cash payback | the first month where the cash collected from one customer reaches CAC |
| Cash payback on gross margin | the first month where the cash collected x gross margin reaches CAC |

- **CAC** counts only the lines you tick. "Fully loaded" usually means every line, pay and tools included. "Paid only" usually means media spend alone. The page does not pick for you. It shows which lines are in and what CAC would be with all of them.
- **The lag** does not move any data. It tells the reader which customers belong with which spend: with a lag of 2, the customers won in the period that starts 2 months after the spend period starts. It is added to the payback to give the time from the spend itself.
- **Gross margin payback** ignores churn. It is the usual formula, and it is short on purpose. The **break-even month** is the same question asked of the curve, where some customers have left before they pay back and the rest may have grown. With no expansion it is never earlier than the gross margin payback. With expansion above churn it can be earlier, and when the gross margin payback is past the cap but the curve breaks even inside it, the page says both.
- **Simple revenue payback** ignores margin, so it is always the shorter of the two. It is shown beside the margin figure and labelled, because it is often quoted as "payback" with no label.
- **Churn is logo churn:** the share of customers who leave. A yearly figure is converted by compounding. 24% a year is 2.26% a month, not 2%.
- **The month by month model:** month 1 is paid in full. After each month, churn takes its share of customers and expansion grows what the rest pay.
- **The headline LTV** uses every input you gave: the cap when there is one, and the discount rate when there is one. Month 1 is not discounted. The table lists each variant with its own LTV to CAC.
- **The curve is not discounted**, so the break-even month is the same with or without a discount rate.
- **When expansion is as large as churn**, each month is worth as much as the one before or more, and the sum has no end. The page shows no uncapped figure then and needs the cap. With the cap, it says the figure depends on the cap far more than usual. The discounted figure is the one exception: with no cap it still has an end when (1 - monthly churn) x (1 + monthly expansion) is below 1 + monthly discount rate, so the page shows it and says the figure without the discount has no end. At zero churn the same holds for any discount rate above zero.
- **Net revenue retention (NRR)** is what a group of customers pays after a year, as a share of what the same group paid at the start, with the ones who left counted as zero. The exact formula here is (1 - yearly logo churn) x (1 + yearly expansion). The only loss it counts is customers who leave, and expansion applies to everyone who stays. Definitions vary: some count downgrades apart, some leave out customers who left, and some measure a different period. Check which one a figure from elsewhere uses before typing it.
- **Typing NRR instead of expansion** turns it back with the same formula: yearly expansion = NRR / (1 - yearly logo churn) - 1. It can come out below zero, which means the customers who stay pay less over time, and the model carries that through. It is one or the other. With both typed, the page shows no lifetime value, no curve and no break-even month until one is cleared, and says why. A typed NRR is turned into expansion once, with the churn as typed. The sensitivity rows and the segments keep that expansion and change only churn.
- **The cohort table** gives an observed churn. For one cohort it is the steady monthly rate that takes the customers at start down to the ones still active over the months elapsed. Months are counted from the cohort's start month to the as of month you set, never from the device clock. For all cohorts together it is the one monthly rate that, applied to each cohort for its own months, leaves the same total still active. The page finds it by halving the range from 0% to 100% until it settles. A cohort that started with fewer than 20 customers gets a note with its counts and what one customer more or fewer would do to its rate. That 20 is a round number picked for the note. It is not a statistical test, and the page makes no claim about what the counts prove.
- **Early and later churn:** the early rate is typed in the unit picked for churn. The early share of customers leaves after each of months 1 to N, and the churn you typed applies after every later month. Both blank, or either one blank, means one rate, and every figure is the same as before the early rate existed. An early rate with no months is not used, and the page says so under the months. Gross margin payback and simple revenue payback ignore churn, so they do not move. Net revenue retention uses the later rate, so it describes customers past their first N months.
- **Two rates from the cohort table:** the early rate is fitted to the cohorts that are N months old or younger, the same way as the single rate. The later rate is then the one that, after N months at the early rate, leaves the older cohorts with the customers they still have. It needs a cohort on each side of N. When there is none on one side, when nobody is left in the younger cohorts, or when the older cohorts kept more customers than the early rate allows, the page gives no two rates and says which of these it is. The months are yours: the page does not search for the best N.
- **Contraction** is revenue lost to downgrades by customers who stay, as a percent a month. It is not logo churn: nobody leaves. It is netted against expansion, so each month what a customer who stays pays is multiplied by (1 + monthly expansion) x (1 - monthly contraction). With it typed, net revenue retention gains a third factor, (1 - yearly contraction). A typed net revenue retention already counts downgrades, so with one typed the contraction changes the split the page shows between expansion and contraction and leaves lifetime value as it was.
- **Cash payback** asks when the cash is in, not when the revenue is earned. A payment arrives at the start of the months it covers and is the expected revenue of those months, with churn and expansion counted. With annual upfront billing the first payment is twelve months of revenue in month 1. The figure on cash collected ignores margin, like the simple revenue payback. The figure on gross margin multiplies each payment by gross margin, and with monthly billing it is the break-even month on the curve.
- **Billing timing does not change lifetime value.** It moves when the cash arrives, not how much is earned. Lifetime value, the curve and the break-even month are counted month by month as revenue is earned, so they are the same for all three billing choices.
- **Sensitivity** moves churn in the unit you typed it in. With an early churn, the step moves the later rate and the early rate stays as typed. A step that takes churn below 0 or above 100, or margin outside -100 to 100, leaves that row out and says so.
- **Segments** use the same formulas on each row's own spend, customers, revenue and churn. A segment with no revenue or churn of its own uses the overall figure and is marked. Margin, expansion, contraction, early churn, billing, discount rate and cap are the overall ones. A row left wholly empty is skipped.
- **Edge cases:** with zero customers there is no CAC, and the page says why. At zero churn there is no end to the lifetime, so it needs the cap, apart from the discounted lifetime value described above. At 100% churn the lifetime is one month. With a gross margin of zero or below, the cost is never earned back and the page says "Never" and shows no month. When payback is not reached inside the cap, the page says so and shows no month. A discount rate of 0% changes nothing, and the page says that too.

## The example

"Load an example" fills in made-up numbers. None of them is a benchmark or a typical figure.

> CAC $4,500. Paid back in 11.3 months on gross margin. Lifetime value $12,111, 2.7x CAC.

| Figure | Value |
|---|---|
| CAC | $4,500 |
| Gross margin payback | 11.3 months |
| Expected lifetime, capped | 33 months |
| Lifetime value (LTV) | $12,111 |
| LTV to CAC | 2.7x |

### The inputs

| Input | Value |
|---|---|
| Spend: Paid media | $180,000, counted in CAC |
| Spend: Sales team pay | $240,000, counted in CAC |
| Spend: Marketing team pay | $96,000, counted in CAC |
| Spend: Tools and software | $24,000, counted in CAC |
| Spend: Brand and events | $60,000, left out of CAC |
| New customers won | 120 |
| Lag between spend and wins | 2 months |
| Average revenue per account | $500 a month |
| Gross margin | 80% |
| Logo churn | 24% a year |
| Expansion | 5% a year |
| Discount rate | 10% a year |
| Cap on lifetime | 60 months |
| Billing | Annual upfront |
| Cohort table | 6 cohorts, counted as of 2026-06 |

The sensitivity steps are 4 points of yearly churn and 5 points of gross margin. The example types no early churn and no contraction. What each does to it is under "The three newer inputs, tried on the example" below.

### The definitions in use

- CAC counts 4 of 5 spend lines: $540,000 of $600,000. Left out: Brand and events ($60,000). With every line counted, CAC would be $5,000.
- Lag: 2 months. The 120 customers should be the ones won in the period that starts 2 months after the spend period starts, because spend takes that long to turn into wins.
- Payback is on gross margin: CAC / (revenue per account each month x gross margin). It ignores churn. The break-even month on the curve counts churn and expansion.
- Churn is logo churn, the share of customers who leave. 24% a year is 2.26% a month, converted by compounding: 1 - (1 - 0.24)^(1/12). Dividing by 12 would give 2%, which is not the same thing.
- Lifetime value is margin based: revenue x gross margin, added up over the expected lifetime. The headline figure is capped at 60 months and discounted at 10% a year.
- Net revenue retention is (1 - yearly logo churn) x (1 + yearly expansion): 79.8% a year here. The only loss it counts is customers who leave. Definitions vary, so check which one a figure from elsewhere uses.
- Billing is annual upfront. Each payment is 12 months of revenue, paid at the start of those months. Cash payback counts cash in the month it arrives. Lifetime value is counted as revenue is earned, so billing timing does not change it.

### Payback, each way

| Measure | How it is counted | Value |
|---|---|---|
| Gross margin payback | CAC / (revenue per account each month x gross margin) | 11.3 months |
| Simple revenue payback | CAC / revenue per account each month. Ignores margin, so it is always the shorter one | 9 months |
| Break-even month on the curve | The first month where one customer's added up margin reaches CAC, with churn and expansion counted | Month 13 |
| From the spend to payback | Lag + gross margin payback | 13.3 months |
| Cash payback, annual upfront billing | The first month where the cash collected from one customer reaches CAC, with churn and expansion counted. Each payment is 12 months of revenue, paid at the start of those months. Ignores margin | Month 1 |
| Cash payback on gross margin, annual upfront billing | The same, with each payment x gross margin | Month 13 |

Billing timing moves when the cash arrives, not how much is earned. Lifetime value, the curve and the break-even month are counted month by month as revenue is earned, so they are the same for monthly, quarterly and annual upfront billing.

### Lifetime value, each way

| Variant | LTV | LTV to CAC | Headline |
|---|---|---|---|
| Not capped, not discounted | $21,473 | 4.8x |  |
| Capped at 60 months | $14,524 | 3.2x |  |
| Capped at 60 months and discounted at 10% a year | $12,111 | 2.7x | Yes |

### Logo churn and net revenue retention

| Measure | How it is counted | Value |
|---|---|---|
| Logo churn for a year | As typed | 24% |
| Logo retention for a year | 1 - yearly logo churn | 76% |
| Expansion for a year | As typed | 5% |
| Net revenue retention for a year | (1 - yearly logo churn) x (1 + yearly expansion) | 79.8% |

Expansion of 5% a year with logo churn of 24% a year is net revenue retention of 79.8%: (1 - 24%) x (1 + 5%). Back the other way: 79.8% / (1 - 24%) - 1 = 5%.

Clear the expansion and type 110% as net revenue retention instead, and the page works out expansion of 44.74% a year for the customers who stay: 110% / (1 - 24%) - 1.

### Observed churn from the cohort table

The example's cohort table, counted as of 2026-06. Like every number in the example, it is made up.

| Cohort start | Months elapsed | At start | Still active | Left | Observed monthly churn | Same rate, yearly |
|---|---|---|---|---|---|---|
| 2025-07 | 11 | 40 | 30 | 10 | 2.58% | 26.94% |
| 2025-09 | 9 | 36 | 29 | 7 | 2.37% | 25.05% |
| 2025-11 | 7 | 44 | 38 | 6 | 2.07% | 22.22% |
| 2026-01 | 5 | 50 | 45 | 5 | 2.09% | 22.34% |
| 2026-03 | 3 | 15 | 14 | 1 | 2.27% | 24.12% |
| 2026-05 | 1 | 48 | 47 | 1 | 2.08% | 22.33% |
| All cohorts |  | 233 | 203 | 30 | 2.3% | 24.32% |

- Each cohort's rate is 1 - (still active / customers at start)^(1 / months elapsed). Months are counted from the cohort's start month to 2026-06, the month you set. The page never reads today's date.
- All cohorts together: the one monthly rate that, applied to each cohort for its own months, leaves the same 203 of 233 customers still active. That is 2.3% a month, which compounds to 24.32% a year. It treats churn as one steady rate, as the rest of this page does.
- Typed logo churn: 2.26% a month (24% a year). Observed in the cohort table: 2.3% a month (24.32% a year). The figures on this page use the typed one.
- Cohort 2026-03 is small: 15 customers at start, 14 still active after 3 months. One more or one fewer still active would make its rate 0% or 4.66% a month.

### The arithmetic

- CAC = $540,000 / 120 customers = $4,500
- Margin per account each month = $500 x 80% = $400
- Gross margin payback = $4,500 / $400 = 11.3 months
- Simple revenue payback = $4,500 / $500 = 9 months
- From the spend to payback = 2 months of lag + 11.3 months = 13.3 months
- Monthly churn = 1 - (1 - 24%)^(1/12) = 2.26%
- Expected lifetime with no cap = 1 / 2.26% = 44.2 months
- Expected lifetime inside the cap = (1 - (1 - 2.26%)^60) / 2.26% = 33 months
- Net revenue retention for a year = (1 - 24%) x (1 + 5%) = 79.8%
- Monthly expansion = (1 + 5%)^(1/12) - 1 = 0.41%
- Monthly discount rate = (1 + 10%)^(1/12) - 1 = 0.8%
- LTV, not capped = $400 / (1 - (1 - 2.26%) x (1 + 0.41%)) = $21,473
- LTV, capped = the first 60 months of expected margin added up = $14,524
- LTV, discounted = the same months, each divided by its discount factor, added up = $12,111
- LTV to CAC = $12,111 / $4,500 = 2.7x
- Cash payback, annual upfront billing = month 1, the first month where the cash collected from one customer reaches $4,500
- Cash payback on gross margin, annual upfront billing = month 13, the first month where the cash collected x 80% reaches $4,500

### Margin from one customer, month by month

Added up margin from one customer: $14,524 by month 60. CAC: $4,500. Break-even: month 13.

| Month | Added up margin from one customer | Against CAC |
|---|---|---|
| 1 | $400 | $4,100 short |
| 2 | $792.55 | $3,707 short |
| 3 | $1,178 | $3,322 short |
| 6 | $2,291 | $2,209 short |
| 9 | $3,343 | $1,157 short |
| 12 | $4,338 | $162.49 short |
| 13 | $4,657 | $156.71 ahead, break-even |
| 18 | $6,166 | $1,666 ahead |
| 24 | $7,799 | $3,299 ahead |
| 36 | $10,561 | $6,061 ahead |
| 48 | $12,765 | $8,265 ahead |
| 60 | $14,524 | $10,024 ahead |

### Sensitivity

The same inputs with churn moved by 4 points a year and gross margin moved by 5 points, down and up. The steps are your own.

| Churn | Gross margin | Gross margin payback | Break-even month | LTV | LTV to CAC |
|---|---|---|---|---|---|
| 20% a year | 75% | 12 months | Month 14 | $12,493 | 2.8x |
| 20% a year | 80% | 11.3 months | Month 13 | $13,326 | 3.0x |
| 20% a year | 85% | 10.6 months | Month 12 | $14,159 | 3.1x |
| 24% a year | 75% | 12 months | Month 14 | $11,354 | 2.5x |
| 24% a year (as typed) | 80% | 11.3 months | Month 13 | $12,111 | 2.7x |
| 24% a year | 85% | 10.6 months | Month 12 | $12,868 | 2.9x |
| 28% a year | 75% | 12 months | Month 14 | $10,319 | 2.3x |
| 28% a year | 80% | 11.3 months | Month 13 | $11,007 | 2.4x |
| 28% a year | 85% | 10.6 months | Month 12 | $11,695 | 2.6x |

### By segment

| Segment | Spend | New customers | CAC | Revenue per account each month | Churn | Gross margin payback | Break-even month | Expected lifetime | LTV | LTV to CAC |
|---|---|---|---|---|---|---|---|---|---|---|
| Self serve | $90,000 | 60 | $1,500 | $200 | 36% a year | 9.4 months | Month 12 | 24.5 months | $3,638 | 2.4x |
| Sales led | $330,000 | 45 | $7,333 | $900 | 15% a year | 10.2 months | Month 11 | 41.4 months | $27,033 | 3.7x |
| Partner | $120,000 | 15 | $8,000 | $700 | 20% a year | 14.3 months | Month 16 | 36.5 months | $18,657 | 2.3x |

### The three newer inputs, tried on the example

Each line changes the example in one way and leaves the rest as it is. Like the example, the numbers typed are made up.

| Change to the example | Cash payback | Cash payback on gross margin | Break-even month | Expected lifetime, capped | LTV | LTV to CAC |
|---|---|---|---|---|---|---|
| None: billed annually, upfront | Month 1 | Month 13 | Month 13 | 33 months | $12,111 | 2.7x |
| Billed quarterly | Month 10 | Month 13 | Month 13 | 33 months | $12,111 | 2.7x |
| Billed monthly | Month 10 | Month 13 | Month 13 | 33 months | $12,111 | 2.7x |
| Early logo churn of 60% a year for the first 3 months | Month 1 | Month 13 | Month 15 | 28.4 months | $10,430 | 2.3x |
| Contraction of 0.5% a month | Month 1 | Month 13 | Month 13 | 33 months | $10,893 | 2.4x |

- **Billing:** the three billing choices give the same $12,111. Only cash payback moves: month 1 when a year is paid upfront, month 10 when it is paid by the quarter or by the month.
- **Early churn:** 60% a year is 7.35% a month, so 79.53% of customers are still there after the first 3 months. Lifetime value with no cap and no discount goes from $21,473 to $18,405.
- **Early and later churn from the cohort table:** type 3 as the early months and the example's table gives this note: "Early and later: the 2 cohorts that are 3 months old or younger give an early rate of 2.17% a month. After 3 months at that rate, the 4 older cohorts need 2.39% a month to leave the customers still active." Type 12 instead and it says: "No cohort is older than 12 months, so the table cannot show a later rate. It needs a cohort that is older than that."
- **Contraction:** 0.5% a month compounds to 5.84% a year. Expansion of 5% a year, contraction of 0.5% a month (5.84% a year) and logo churn of 24% a year is net revenue retention of 75.14%: (1 - 24%) x (1 + 5%) x (1 - 5.84%). Expansion net of contraction is -1.13% a year.

## Privacy

Nothing you type is sent anywhere, and the browser enforces that.

- There is no server, no login, no cookies, no storage and no analytics.
- The address bar does not change while you type. A link with your numbers is only built when you press "Copy link to these inputs".
- The inputs in a link sit after the `#`, the part of an address a browser never sends to a server. When someone opens the link, the page reads the inputs and removes them from the address.
- A link holds every input on the page, with the names of your spend lines and segments. Anyone you send it to can read them.
- The cohort table travels in the link when the link stays inside the 8,000 characters the page accepts. When it would not fit, the link is made without the table, and the page says so when you copy it.

Details and how to check it yourself are in [SECURITY.md](SECURITY.md).

## Limits

- It is arithmetic on your own numbers. It assumes churn, margin and revenue per account stay as they are, which is the part most likely to be wrong. It is not a forecast.
- There are no benchmarks and no targets in it. The page never says whether a figure is good, and the example's numbers are made up.
- Churn is one steady rate, or two when you type an early one: a step from one rate to the other at a month you pick. Real churn changes more smoothly than that. The early months can be 1 to 600 and are whole months.
- Churn here is logo churn. Revenue lost to downgrades is the contraction rate, typed apart from it, from 0 to 100 percent a month. It is one steady rate on every customer who stays. Expansion is typed apart from both.
- Cash payback takes each payment as the expected revenue of the months it covers. It does not count that a customer who leaves part way through a prepaid term has already paid for the rest. It knows nothing of late payment, refunds, or a lower price for paying upfront. Three billing choices are offered, and every customer is billed the same way.
- The early and later rates from the cohort table are two counts per cohort turned into two steady rates. With few cohorts on one side of the early months, a rate rests on very little. The page does not pick the early months for you.
- Net revenue retention is defined more than one way. With no contraction typed, the one here has no downgrades apart from customers who leave, so a figure from a billing system may not match it. It can be 0 to 1,100 percent a year, and the expansion it stands for can be -100 to 1,000 percent.
- The observed churn is two counts per cohort turned into one steady rate. It cannot see when in those months customers left, and a small cohort moves a lot with one customer. The page reports the counts and makes no claim about what they prove.
- The cohort table can hold up to 120 rows and 6,000 characters. Months are whole months: a cohort that started in the as of month is left out, because no time has passed.
- The lag is a label and an addition. The page does not move spend or customers between periods. You pick the right periods.
- With a cap, every figure that uses it depends on it. The cap starts at 60 and can be 1 to 600 months. With no cap, the curve is counted over 600 months at most.
- The break-even month is a whole month. The gross margin payback is not.
- Segments are not checked against the totals. Their spend and customers do not have to add up to the figures above them.
- There can be up to 8 spend lines and up to 6 segments. A name is cut at 40 characters.
- Money is capped at 1,000,000,000,000 and customers at 1,000,000,000. Expansion and the discount rate can be 0 to 1,000 percent a year. Gross margin can be -100 to 100 percent.
- Five currencies are offered. The currency changes the sign shown and nothing else. Nothing is converted.
- Nothing is saved. Close or reload the page and the numbers are gone, unless you copied a link or downloaded a file.

## Security

Nothing you type is sent anywhere, and the browser enforces that. Shared links carry the inputs in the link itself. Details and how to verify it are in [SECURITY.md](SECURITY.md).

## Run the tests

Needs Node 20 or newer. No install step.

```bash
node --test
```

There are 609 tests. They run on Linux and Windows on every push.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `ltv.js` | The math: CAC, payback, churn conversion, early and later churn, contraction, lifetime, lifetime value, the curve, cash payback, sensitivity and segments. No DOM |
| `format.js` | Writes money, percents, months and ratios |
| `share.js` | Packs the inputs into a link and reads them back, refusing anything malformed |
| `csv.js` | Writes CSV text with formula cells made safe |
| `report.js` | Builds the short answer, the definitions in use, the worked arithmetic, the Markdown summary and the CSV rows, and escapes every typed name |
| `chart.js` | Draws the curve as plain SVG |
| `sample.js` | The example's made-up numbers |
| `app.js` | Connects the fields to the math and writes the results |
| `guard.js` | Keeps the page hidden if another site tries to embed it |
| `style.css` | Styles, light and dark, and the print layout |
| `test/ltv.test.js` | Tests for the math, with cases worked by hand and edge cases, net revenue retention, the cohort table, and a month by month count that checks early churn, contraction and cash payback against the closed forms |
| `test/format.test.js` | Tests for money, percents, months and ratios |
| `test/share.test.js` | Tests for the link, with hostile input |
| `test/csv.test.js` | Tests for the CSV writer and the rows of the download |
| `test/report.test.js` | Tests for the short answer, the definitions, the tables and the Markdown summary |
| `test/sample.test.js` | Tests that the example gives the figures in this file |
| `test/security.test.js` | Tests that the security promises still hold, including a run of the page's scripts against hostile links and hostile names |

## More free GTM tools

This is one of a series of open source tools. Each one is free, has no signup, and keeps your data on your machine. Three of them can optionally send text you pick to a model provider, with your own key, and only when you turn that on.

| Tool | What it does | Code |
|---|---|---|
| [Speed-to-Lead Calculator](https://seankhenry.com/tools/speed-to-lead-calculator) | How fast your team answers new leads, and what the delay costs. Runs in the browser. | [Source](https://github.com/shenrydev/speed-to-lead-calculator) |
| [CRM Dedupe Auditor](https://seankhenry.com/tools/crm-dedupe-auditor) | Finds likely duplicate records in a CRM export and says why each pair matched. Runs in the browser. | [Source](https://github.com/shenrydev/crm-dedupe-auditor) |
| [Rev Share and Payout Calculator](https://seankhenry.com/tools/rev-share-payout-calculator) | Partner payouts, tiers, holds and statements from one file. Runs in the browser. | [Source](https://github.com/shenrydev/rev-share-payout-calculator) |
| [Dedupe CLI](https://seankhenry.com/tools/dedupe-cli) | Finds duplicate records in a CRM export from the command line, and writes a cleaned copy. | [Source](https://github.com/shenrydev/Dedupe-CLI) |
| [GTM Agent Skills](https://seankhenry.com/tools/gtm-agent-skills) | Skills that teach a coding agent common RevOps jobs. | [Source](https://github.com/shenrydev/gtm-agent-skills) |
| [GTM MCP Server](https://seankhenry.com/tools/gtm-mcp-server) | A read-only local MCP server with tools for CRM exports. | [Source](https://github.com/shenrydev/GTMMCPserver) |
| [RevOps Plugin for Claude Code](https://seankhenry.com/tools/revops-plugin) | The skills, an analyst agent and the server in one install. | [Source](https://github.com/shenrydev/RevOpspluginforClaudeCode) |
| [Awesome GTM Engineering](https://seankhenry.com/tools/awesome-gtm-engineering) | A curated list of open source GTM tools, with the license on every entry. | [Source](https://github.com/shenrydev/awesome-gtm-engineering) |
| [Agent Guardrail Starter](https://seankhenry.com/tools/agent-guardrail-starter) | A plan, limits, approval, a receipt and an undo between an automated agent and changes to your CRM records. | [Source](https://github.com/shenrydev/agent-guardrail-starter) |
| [GTM Systems Scorecard](https://seankhenry.com/tools/gtm-systems-scorecard) | Grade your go-to-market systems in about five minutes and get a ranked list of your own gaps. Runs in the browser. | [Source](https://github.com/shenrydev/GTM-Systems-Scorecard) |
| [ICP Account Scorer](https://seankhenry.com/tools/icp-account-scorer) | Scores every account in a CSV from 0 to 100 against your ideal customer profile, with a tier and the reasons. Runs in the browser. | [Source](https://github.com/shenrydev/ICP-account-scorer) |
| [Reverse Funnel Calculator](https://seankhenry.com/tools/reverse-funnel-calculator) | Works backwards from a revenue target to the deals, meetings and leads it takes, and the latest date each must exist. Runs in the browser. | [Source](https://github.com/shenrydev/reverse-funnel-calculator) |
| [Pipeline Coverage Calculator](https://seankhenry.com/tools/pipeline-coverage-calculator) | Whether you have enough pipeline to hit the number, and how much more you need if not. Runs in the browser. | [Source](https://github.com/shenrydev/pipeline-coverage-calculator) |
| [Account Research Brief](https://seankhenry.com/tools/account-research-brief) | Paste what you already have about one account and get a one-page brief with fixed sections, every signal quoted from your own text. Runs in the browser. | [Source](https://github.com/shenrydev/account-research-brief) |
| [Call Transcript to CRM Notes](https://seankhenry.com/tools/call-transcript-to-crm-notes) | Paste one sales call transcript and get CRM-ready notes with fixed sections, every next step quoted from the transcript. Runs in the browser. | [Source](https://github.com/shenrydev/call-transcript-to-crm-notes) |
| [Sales Capacity Planner](https://seankhenry.com/tools/sales-capacity-planner) | How many reps you need, hired by when, to hit the number, from your own quota, ramp, attrition and hiring plan. Runs in the browser. | [Source](https://github.com/shenrydev/sales-capacity-planner) |
| [Sales Commission Calculator](https://seankhenry.com/tools/sales-commission-calculator) | What each rep is paid on a set of closed deals under a tiered plan, with quota, tiers, a cap and a draw, and the working shown line by line. Runs in the browser. | [Source](https://github.com/shenrydev/sales-commission-calculator) |
| [Discount Impact Calculator](https://seankhenry.com/tools/discount-impact-calculator) | What a discount does to margin per deal and how many more deals it takes to make the same total margin, with the working shown line by line. Runs in the browser. | [Source](https://github.com/shenrydev/discount-impact-calculator) |
| [Outbound Math Calculator](https://seankhenry.com/tools/outbound-math-calculator) | How many accounts, contacts, replies and touches it takes to hold the meetings you need, from your own rates, with a check against the team's time. Runs in the browser. | [Source](https://github.com/shenrydev/outbound-math-calculator) |

## Contributing

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). Fixes to the math, with a case worked by hand, are welcome.

## License

[MIT](LICENSE). Built by [Sean Henry](https://seankhenry.com).
