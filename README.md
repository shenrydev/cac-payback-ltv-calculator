# CAC Payback and LTV Calculator

[![Tests](https://github.com/shenrydev/cac-payback-ltv-calculator/actions/workflows/test.yml/badge.svg)](https://github.com/shenrydev/cac-payback-ltv-calculator/actions/workflows/test.yml)

What does a customer cost to win, how long does it take to earn that back, and what is a customer worth?

Customer acquisition cost, payback period and lifetime value are each worked out several ways, and two people quoting the same term often mean different sums. Type your own numbers and this page works out all three, and shows exactly which definition it is using.

It runs entirely in your browser. No signup, no API keys, no tracking.

**[Try the live demo](https://shenrydev.github.io/cac-payback-ltv-calculator/)**

There is a short page about it at [seankhenry.com/tools/cac-payback-ltv-calculator](https://seankhenry.com/tools/cac-payback-ltv-calculator).

## Screenshot

[![The results for the made-up example: the line "CAC $4,500. Paid back in 11.3 months on gross margin. Lifetime value $12,111, 2.7x CAC.", five figures, the four output buttons, the definitions in use, payback counted three ways, lifetime value counted three ways with the headline variant marked, and a line chart of the margin from one customer against CAC with the break-even month marked](screenshot.png)](https://shenrydev.github.io/cac-payback-ltv-calculator/)

The built-in example, with made-up numbers, at 1280 pixels wide.

## What it does

- **CAC with the definition spelled out:** type the sales and marketing spend for a period as one line, or split it into up to 8 spend lines that you name. Tick the lines your CAC counts. The results say which lines are in, which are left out, and what CAC would be with every line counted. That is how "fully loaded" and "paid only" stop being a guess.
- **New customers, with an optional lag:** spend rarely turns into customers in the same period. Type a lag in months and the page states it in the definition and adds it to the time from spend to payback.
- **Payback, three ways, each labelled:** gross margin payback, the simple revenue payback beside it, and the break-even month on a curve that counts churn and expansion.
- **Churn typed per month or per year:** a yearly figure is converted to a monthly one by compounding, and the page shows the conversion and says why it is not the yearly figure divided by 12.
- **Expected lifetime with a cap you can see and change:** lifetime is 1 divided by monthly churn, so a tiny churn gives a lifetime of decades. The cap starts at 60 months as a round number to change, not as advice. Empty it for no cap.
- **Lifetime value, margin based, with the formula shown:** not capped, capped, and discounted when you type a discount rate. The table marks which variant the headline uses.
- **LTV to CAC:** the headline lifetime value divided by CAC.
- **Optional expansion:** revenue growth per year for customers who stay. When expansion is as large as churn, lifetime value has no end, so the page says so and needs the cap, unless a discount rate outweighs the difference.
- **A month by month curve:** the margin one customer has brought in by each month, against CAC, with the break-even month marked. The chart has a text description and a table with the same figures.
- **A sensitivity table:** every figure again with churn and gross margin moved down and up by steps you set.
- **Segments side by side:** up to 6 segments, such as a channel or a plan, each with its own spend, customers, revenue per account and churn.
- **The arithmetic, with your numbers:** every step written out, so anyone can check it.
- **No benchmarks and no targets:** the page never says whether a figure is good. Every number is your own.
- **Copy summary as Markdown, Download results as CSV, Print:** for a doc, a sheet or a meeting. The example prints on three pages.
- **Copy link to these inputs:** a link that opens the page with the same inputs. It is only made when you press the button.
- **Load an example and Clear:** try it with made-up numbers, then start again.
- **Keyboard and screen reader friendly:** every field has a label, messages are announced, and wide tables scroll inside their own box. It works on a screen 360 pixels wide.

## Use it

Open the [live demo](https://shenrydev.github.io/cac-payback-ltv-calculator/), or download this repository and open `index.html`. There is nothing to install and nothing to build.

1. Type the sales and marketing spend for a period. Optional: add spend lines, name them, and untick the ones your CAC leaves out.
2. Type the new customers won, and a lag in months if your spend takes time to turn into wins.
3. Type the average revenue per account, per month or per year, and the gross margin.
4. Type logo churn, per month or per year.
5. Optional: expansion per year, a discount rate per year, and a different cap on lifetime.
6. Optional: steps for the sensitivity table, and segments.
7. Read the short answer and the definitions in use, then copy, download, print or share it.

Numbers can be typed as `1200000`, `1,200,000`, `$1,200,000` or `24%`. A name can be up to 40 characters.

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
| Break-even month | the first month where the added up expected margin from one customer reaches CAC |

- **CAC** counts only the lines you tick. "Fully loaded" usually means every line, pay and tools included. "Paid only" usually means media spend alone. The page does not pick for you. It shows which lines are in and what CAC would be with all of them.
- **The lag** does not move any data. It tells the reader which customers belong with which spend: with a lag of 2, the customers won in the period that starts 2 months after the spend period starts. It is added to the payback to give the time from the spend itself.
- **Gross margin payback** ignores churn. It is the usual formula, and it is short on purpose. The **break-even month** is the same question asked of the curve, where some customers have left before they pay back and the rest may have grown. With no expansion it is never earlier than the gross margin payback. With expansion above churn it can be earlier, and when the gross margin payback is past the cap but the curve breaks even inside it, the page says both.
- **Simple revenue payback** ignores margin, so it is always the shorter of the two. It is shown beside the margin figure and labelled, because it is often quoted as "payback" with no label.
- **Churn is logo churn:** the share of customers who leave. A yearly figure is converted by compounding. 24% a year is 2.26% a month, not 2%.
- **The month by month model:** month 1 is paid in full. After each month, churn takes its share of customers and expansion grows what the rest pay.
- **The headline LTV** uses every input you gave: the cap when there is one, and the discount rate when there is one. Month 1 is not discounted. The table lists each variant with its own LTV to CAC.
- **The curve is not discounted**, so the break-even month is the same with or without a discount rate.
- **When expansion is as large as churn**, each month is worth as much as the one before or more, and the sum has no end. The page shows no uncapped figure then and needs the cap. With the cap, it says the figure depends on the cap far more than usual. The discounted figure is the one exception: with no cap it still has an end when (1 - monthly churn) x (1 + monthly expansion) is below 1 + monthly discount rate, so the page shows it and says the figure without the discount has no end. At zero churn the same holds for any discount rate above zero.
- **Sensitivity** moves churn in the unit you typed it in. A step that takes churn below 0 or above 100, or margin outside -100 to 100, leaves that row out and says so.
- **Segments** use the same formulas on each row's own spend, customers, revenue and churn. A segment with no revenue or churn of its own uses the overall figure and is marked. Margin, expansion, discount rate and cap are the overall ones. A row left wholly empty is skipped.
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

The sensitivity steps are 4 points of yearly churn and 5 points of gross margin.

### The definitions in use

- CAC counts 4 of 5 spend lines: $540,000 of $600,000. Left out: Brand and events ($60,000). With every line counted, CAC would be $5,000.
- Lag: 2 months. The 120 customers should be the ones won in the period that starts 2 months after the spend period starts, because spend takes that long to turn into wins.
- Payback is on gross margin: CAC / (revenue per account each month x gross margin). It ignores churn. The break-even month on the curve counts churn and expansion.
- Churn is logo churn, the share of customers who leave. 24% a year is 2.26% a month, converted by compounding: 1 - (1 - 0.24)^(1/12). Dividing by 12 would give 2%, which is not the same thing.
- Lifetime value is margin based: revenue x gross margin, added up over the expected lifetime. The headline figure is capped at 60 months and discounted at 10% a year.

### Payback, three ways

| Measure | How it is counted | Value |
|---|---|---|
| Gross margin payback | CAC / (revenue per account each month x gross margin) | 11.3 months |
| Simple revenue payback | CAC / revenue per account each month. Ignores margin, so it is always the shorter one | 9 months |
| Break-even month on the curve | The first month where one customer's added up margin reaches CAC, with churn and expansion counted | Month 13 |
| From the spend to payback | Lag + gross margin payback | 13.3 months |

### Lifetime value, each way

| Variant | LTV | LTV to CAC | Headline |
|---|---|---|---|
| Not capped, not discounted | $21,473 | 4.8x |  |
| Capped at 60 months | $14,524 | 3.2x |  |
| Capped at 60 months and discounted at 10% a year | $12,111 | 2.7x | Yes |

### The arithmetic

- CAC = $540,000 / 120 customers = $4,500
- Margin per account each month = $500 x 80% = $400
- Gross margin payback = $4,500 / $400 = 11.3 months
- Simple revenue payback = $4,500 / $500 = 9 months
- From the spend to payback = 2 months of lag + 11.3 months = 13.3 months
- Monthly churn = 1 - (1 - 24%)^(1/12) = 2.26%
- Expected lifetime with no cap = 1 / 2.26% = 44.2 months
- Expected lifetime inside the cap = (1 - (1 - 2.26%)^60) / 2.26% = 33 months
- Monthly expansion = (1 + 5%)^(1/12) - 1 = 0.41%
- Monthly discount rate = (1 + 10%)^(1/12) - 1 = 0.8%
- LTV, not capped = $400 / (1 - (1 - 2.26%) x (1 + 0.41%)) = $21,473
- LTV, capped = the first 60 months of expected margin added up = $14,524
- LTV, discounted = the same months, each divided by its discount factor, added up = $12,111
- LTV to CAC = $12,111 / $4,500 = 2.7x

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

## Privacy

Nothing you type is sent anywhere, and the browser enforces that.

- There is no server, no login, no cookies, no storage and no analytics.
- The address bar does not change while you type. A link with your numbers is only built when you press "Copy link to these inputs".
- The inputs in a link sit after the `#`, the part of an address a browser never sends to a server. When someone opens the link, the page reads the inputs and removes them from the address.
- A link holds every input on the page, with the names of your spend lines and segments. Anyone you send it to can read them.

Details and how to check it yourself are in [SECURITY.md](SECURITY.md).

## Limits

- It is arithmetic on your own numbers. It assumes churn, margin and revenue per account stay as they are, which is the part most likely to be wrong. It is not a forecast.
- There are no benchmarks and no targets in it. The page never says whether a figure is good, and the example's numbers are made up.
- One churn rate stands in for every month of a customer's life. Real churn is often higher early and lower later, which this model cannot show.
- Churn here is logo churn. It is not revenue churn. Expansion is typed apart from it and applies to every customer who stays.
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

There are 416 tests. They run on Linux and Windows on every push.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `ltv.js` | The math: CAC, payback, churn conversion, lifetime, lifetime value, the curve, sensitivity and segments. No DOM |
| `format.js` | Writes money, percents, months and ratios |
| `share.js` | Packs the inputs into a link and reads them back, refusing anything malformed |
| `csv.js` | Writes CSV text with formula cells made safe |
| `report.js` | Builds the short answer, the definitions in use, the worked arithmetic, the Markdown summary and the CSV rows, and escapes every typed name |
| `chart.js` | Draws the curve as plain SVG |
| `sample.js` | The example's made-up numbers |
| `app.js` | Connects the fields to the math and writes the results |
| `guard.js` | Keeps the page hidden if another site tries to embed it |
| `style.css` | Styles, light and dark, and the print layout |
| `test/ltv.test.js` | Tests for the math, with cases worked by hand and edge cases |
| `test/format.test.js` | Tests for money, percents, months and ratios |
| `test/share.test.js` | Tests for the link, with hostile input |
| `test/csv.test.js` | Tests for the CSV writer and the rows of the download |
| `test/report.test.js` | Tests for the short answer, the definitions, the tables and the Markdown summary |
| `test/sample.test.js` | Tests that the example gives the figures in this file |
| `test/security.test.js` | Tests that the security promises still hold, including a run of the page's scripts against hostile links and hostile names |

## More free GTM tools

This is one of a series of open source tools. Each one is free, has no signup, and keeps your data on your machine.

| Tool | What it does | Code |
|---|---|---|
| [Speed-to-Lead Calculator](https://seankhenry.com/tools/speed-to-lead-calculator) | How fast your team answers new leads, and what the delay costs. Runs in the browser. | [Source](https://github.com/shenrydev/speed-to-lead-calculator) |
| [CRM Dedupe Auditor](https://seankhenry.com/tools/crm-dedupe-auditor) | Finds likely duplicate records in a CRM export and says why each pair matched. Runs in the browser. | [Source](https://github.com/shenrydev/crm-dedupe-auditor) |
| [Rev Share and Payout Calculator](https://seankhenry.com/tools/rev-share-payout-calculator) | Partner payouts, tiers, holds and statements from one file. Runs in the browser. | [Source](https://github.com/shenrydev/rev-share-payout-calculator) |
| [Dedupe CLI](https://seankhenry.com/tools/dedupe-cli) | Finds duplicate records in a CRM export from the command line, and writes a cleaned copy. | [Source](https://github.com/shenrydev/Dedupe-CLI) |
| [GTM Agent Skills](https://seankhenry.com/tools/gtm-agent-skills) | Twelve skills that teach a coding agent common RevOps jobs. | [Source](https://github.com/shenrydev/gtm-agent-skills) |
| [GTM MCP Server](https://seankhenry.com/tools/gtm-mcp-server) | A read-only local MCP server with thirteen tools for CRM exports. | [Source](https://github.com/shenrydev/GTMMCPserver) |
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

## Contributing

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). Fixes to the math, with a case worked by hand, are welcome.

## License

[MIT](LICENSE). Built by [Sean Henry](https://seankhenry.com).
