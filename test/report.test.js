// Tests for the words in report.js: the short answer, the definitions, the
// reasons, the tables, the chart's text and the Markdown summary.
const test = require("node:test");
const assert = require("node:assert/strict");

const C = require("../ltv.js");
const F = require("../format.js");
const Report = require("../report.js");
const Sample = require("../sample.js");

const simple = (changes) =>
  Object.assign(
    { lines: [{ name: "All", amount: "600", included: true }], customers: "1", arpa: "100", margin: "50", churn: "5", cap: "" },
    changes || {}
  );
const run = (changes) => C.compute(simple(changes));
const example = C.compute(Sample.EXAMPLE);
const cardTexts = (result) => Report.cards(result, F).map((card) => card.text);

// The short answer.

test("with nothing typed the short answer lists what to type", () => {
  assert.equal(
    Report.verdict(C.compute({}), F),
    "Type the sales and marketing spend for the period. Type the new customers won in the period. Type the average revenue per account. Type the gross margin. Type the churn."
  );
});

test("the short answer for the simple case", () => {
  assert.equal(Report.verdict(run(), F), "CAC $600. Paid back in 12 months on gross margin. Lifetime value $1,000, 1.7x CAC.");
});

test("with only spend and customers the short answer gives CAC and says what is missing", () => {
  assert.equal(
    Report.verdict(C.compute({ lines: [{ amount: "600" }], customers: "4" }), F),
    "CAC $150. Type the average revenue per account. Type the gross margin. Type the churn."
  );
});

test("zero customers: the short answer says there is no CAC and why", () => {
  assert.equal(
    Report.verdict(run({ customers: "0" }), F),
    "No CAC. No customers were won, so there is nothing to divide the spend by. Lifetime value $1,000."
  );
});

test("payback past the cap: the short answer prints no month", () => {
  const text = Report.verdict(run({ cap: "6" }), F);
  assert.equal(text, "CAC $600. Not paid back on gross margin within the cap of 6 months. Lifetime value $264.91, 0.4x CAC.");
  assert.doesNotMatch(text, /12 months/);
});

test("a margin of zero: the short answer says never", () => {
  assert.equal(
    Report.verdict(run({ margin: "0" }), F),
    "CAC $600. Never paid back: margin per account is zero or below, so the cost is never earned back. Lifetime value $0, 0.0x CAC."
  );
});

test("expansion past churn with no cap: the short answer says a cap is needed", () => {
  assert.equal(
    Report.verdict(run({ churn: "1", churnUnit: "year", expansion: "20" }), F),
    "CAC $600. Paid back in 12 months on gross margin. No finite lifetime value. Expansion is as large as churn or larger, so lifetime value grows without bound. Set a cap on lifetime to get a figure."
  );
});

// The five figures.

test("the five figures of the example", () => {
  assert.deepEqual(Report.cards(example, F), [
    { label: "CAC", text: "$4,500" },
    { label: "Gross margin payback", text: "11.3 months" },
    { label: "Expected lifetime, capped", text: "33 months" },
    { label: "Lifetime value (LTV)", text: "$12,111" },
    { label: "LTV to CAC", text: "2.7x" },
  ]);
});

test("the five figures say what is missing or why there is no figure", () => {
  assert.deepEqual(cardTexts(C.compute({})), ["Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers"]);
  assert.deepEqual(cardTexts(run({ customers: "0" })), ["No figure", "Needs more numbers", "20 months", "$1,000", "No ratio"]);
  assert.deepEqual(cardTexts(run({ churn: "0" })), ["$600", "12 months", "No end", "No finite figure", "No ratio"]);
  assert.deepEqual(cardTexts(run({ margin: "-10" })), ["$600", "Never", "20 months", "-$200", "-0.3x"]);
  assert.deepEqual(cardTexts(run({ cap: "6" })), ["$600", "Not within 6 months", "5.3 months", "$264.91", "0.4x"]);
  assert.deepEqual(cardTexts(run({ lines: [{ amount: "0" }] })), ["$0", "0 months", "20 months", "$1,000", "No ratio"]);
});

test("the lifetime figure is labelled as capped only when there is a cap", () => {
  assert.equal(Report.cards(run(), F)[2].label, "Expected lifetime");
  assert.equal(Report.cards(run({ cap: "12" }), F)[2].label, "Expected lifetime, capped");
});

// The reasons.

test("the notes give each reason once", () => {
  assert.deepEqual(Report.notes(run(), F), []);
  assert.deepEqual(Report.notes(run({ customers: "0" }), F), ["No customers were won, so there is nothing to divide the spend by."]);
  assert.deepEqual(Report.notes(run({ margin: "0" }), F), ["Margin per account is zero or below, so the cost is never earned back."]);
  assert.deepEqual(Report.notes(run({ churn: "0" }), F), ["Churn is zero, so the lifetime has no end. Set a cap on lifetime to get a figure."]);
});

test("the notes explain a payback past the cap with the arithmetic, not as the answer", () => {
  assert.deepEqual(Report.notes(run({ cap: "6" }), F), [
    "CAC / margin per month comes to 12 months, which is past the cap of 6 months. So it is not paid back inside the lifetime counted.",
    "Break-even on the curve: Not reached within the cap of 6 months. With churn counted, one customer's margin does not add up to CAC in that time.",
  ]);
});

test("the notes explain expansion past churn, with and without a cap", () => {
  const open = Report.notes(run({ churn: "1", churnUnit: "year", expansion: "20" }), F);
  assert.deepEqual(open, ["Expansion is as large as churn or larger, so lifetime value grows without bound. Set a cap on lifetime to get a figure."]);
  const capped = Report.notes(run({ churn: "1", churnUnit: "year", expansion: "20", cap: "60" }), F);
  assert.equal(capped.length, 2);
  assert.equal(capped[1], "The figures above use the cap of 60 months, so they are finite. They depend on the cap far more than usual. Change it and watch them move.");
});

test("the notes say a discount rate of zero changes nothing, and a margin below zero loses money", () => {
  assert.ok(Report.notes(run({ discount: "0" }), F).includes("A discount rate of 0% changes nothing: the discounted figure is the same as the one without it."));
  assert.ok(Report.notes(run({ margin: "-5" }), F).includes("Gross margin is below zero, so each month of a customer loses money and lifetime value is below zero."));
});

// The definitions.

test("the example's definitions name the lines left out and the other CAC", () => {
  const list = Report.definitions(example, F);
  assert.equal(list.length, 7);
  assert.equal(
    list[6],
    "Billing is annual upfront. Each payment is 12 months of revenue, paid at the start of those months. Cash payback counts cash in the month it arrives. Lifetime value is counted as revenue is earned, so billing timing does not change it."
  );
  assert.equal(
    list[5],
    "Net revenue retention is (1 - yearly logo churn) x (1 + yearly expansion): 79.8% a year here. The only loss it counts is customers who leave. Definitions vary, so check which one a figure from elsewhere uses."
  );
  assert.equal(list[0], "CAC counts 4 of 5 spend lines: $540,000 of $600,000. Left out: Brand and events ($60,000). With every line counted, CAC would be $5,000.");
  assert.equal(
    list[1],
    "Lag: 2 months. The 120 customers should be the ones won in the period that starts 2 months after the spend period starts, because spend takes that long to turn into wins."
  );
  assert.equal(
    list[3],
    "Churn is logo churn, the share of customers who leave. 24% a year is 2.26% a month, converted by compounding: 1 - (1 - 0.24)^(1/12). Dividing by 12 would give 2%, which is not the same thing."
  );
  assert.equal(list[4], "Lifetime value is margin based: revenue x gross margin, added up over the expected lifetime. The headline figure is capped at 60 months and discounted at 10% a year.");
});

test("the definitions say when every line is counted, when there is no lag, and what a monthly churn compounds to", () => {
  const list = Report.definitions(run(), F);
  assert.equal(list[0], "CAC counts every spend line typed in: 1 line, $600 in all.");
  assert.equal(list[1], "No lag: the spend and the 1 customers are taken from the same period.");
  assert.equal(list[3], "Churn is logo churn, the share of customers who leave. 5% a month compounds to 45.96% a year: 1 - (1 - 0.05)^12.");
  assert.equal(list[4], "Lifetime value is margin based: revenue x gross margin, added up over the expected lifetime. The headline figure is not capped and not discounted.");
});

test("the definitions always say how payback is counted", () => {
  for (const result of [C.compute({}), run(), example]) {
    assert.ok(
      Report.definitions(result, F).includes(
        "Payback is on gross margin: CAC / (revenue per account each month x gross margin). It ignores churn. The break-even month on the curve counts churn and expansion."
      )
    );
  }
});

// Payback and lifetime value, each way.

test("payback is shown each way, with the simple one labelled as ignoring margin", () => {
  const rows = Report.paybackRows(run(), F);
  assert.deepEqual(rows.map((row) => [row.label, row.text]), [
    ["Gross margin payback", "12 months"],
    ["Simple revenue payback", "6 months"],
    ["Break-even month on the curve", "Month 18"],
    ["Cash payback, monthly billing", "Month 7"],
    ["Cash payback on gross margin, monthly billing", "Month 18"],
  ]);
  assert.match(rows[1].formula, /Ignores margin/);
  assert.match(rows[2].formula, /churn and expansion counted/);
});

test("a lag adds a fourth payback row, from the spend", () => {
  const rows = Report.paybackRows(run({ lag: "3" }), F);
  assert.deepEqual([rows[3].label, rows[3].formula, rows[3].text], ["From the spend to payback", "Lag + gross margin payback", "15 months"]);
  assert.equal(Report.paybackRows(run({ lag: "3", cap: "6" }), F)[3].text, "No figure");
});

test("payback never prints a month it does not have", () => {
  assert.deepEqual(Report.paybackRows(run({ cap: "5" }), F).map((row) => row.text), ["Not within 5 months", "Not within 5 months", "Not reached", "Not reached", "Not reached"]);
  assert.deepEqual(Report.paybackRows(run({ margin: "0" }), F).map((row) => row.text), ["Never", "6 months", "Never", "Month 7", "Never"]);
  assert.deepEqual(Report.paybackRows(run({ customers: "0" }), F).map((row) => row.text), ["Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers"]);
  assert.deepEqual(Report.paybackRows(run({ lines: [{ amount: "0" }] }), F).map((row) => row.text), ["0 months", "0 months", "At once", "At once", "At once"]);
});

test("the lifetime value table lists each variant given and marks the headline", () => {
  assert.deepEqual(Report.ltvRows(run(), F).map((row) => [row.label, row.text, row.ratio, row.used]), [["Not capped, not discounted", "$1,000", "1.7x", true]]);
  assert.deepEqual(Report.ltvRows(run({ cap: "12" }), F).map((row) => [row.label, row.text, row.used]), [
    ["Not capped, not discounted", "$1,000", false],
    ["Capped at 12 months", "$459.64", true],
  ]);
  assert.deepEqual(Report.ltvRows(example, F).map((row) => [row.label, row.text, row.ratio, row.used]), [
    ["Not capped, not discounted", "$21,473", "4.8x", false],
    ["Capped at 60 months", "$14,524", "3.2x", false],
    ["Capped at 60 months and discounted at 10% a year", "$12,111", "2.7x", true],
  ]);
  assert.deepEqual(Report.ltvRows(run({ discount: "12" }), F).map((row) => row.label), ["Not capped, not discounted", "Discounted at 12% a year"]);
});

test("the lifetime value table shows the right formula with and without expansion", () => {
  assert.equal(Report.ltvRows(run(), F)[0].formula, "margin per month / monthly churn");
  assert.equal(Report.ltvRows(run({ expansion: "5" }), F)[0].formula, "margin per month / (1 - (1 - monthly churn) x (1 + monthly expansion))");
});

test("the lifetime value table says when a variant has no finite figure", () => {
  const rows = Report.ltvRows(run({ churn: "0", cap: "24" }), F);
  assert.deepEqual(rows.map((row) => row.text), ["No finite figure", "$1,200"]);
  assert.equal(rows[0].ratio, "");
});

// The arithmetic.

test("the worked arithmetic of the example, line by line", () => {
  assert.deepEqual(Report.worked(example, F), [
    "CAC = $540,000 / 120 customers = $4,500",
    "Margin per account each month = $500 x 80% = $400",
    "Gross margin payback = $4,500 / $400 = 11.3 months",
    "Simple revenue payback = $4,500 / $500 = 9 months",
    "From the spend to payback = 2 months of lag + 11.3 months = 13.3 months",
    "Monthly churn = 1 - (1 - 24%)^(1/12) = 2.26%",
    "Expected lifetime with no cap = 1 / 2.26% = 44.2 months",
    "Expected lifetime inside the cap = (1 - (1 - 2.26%)^60) / 2.26% = 33 months",
    "Net revenue retention for a year = (1 - 24%) x (1 + 5%) = 79.8%",
    "Monthly expansion = (1 + 5%)^(1/12) - 1 = 0.41%",
    "Monthly discount rate = (1 + 10%)^(1/12) - 1 = 0.8%",
    "LTV, not capped = $400 / (1 - (1 - 2.26%) x (1 + 0.41%)) = $21,473",
    "LTV, capped = the first 60 months of expected margin added up = $14,524",
    "LTV, discounted = the same months, each divided by its discount factor, added up = $12,111",
    "LTV to CAC = $12,111 / $4,500 = 2.7x",
    "Cash payback, annual upfront billing = month 1, the first month where the cash collected from one customer reaches $4,500",
    "Cash payback on gross margin, annual upfront billing = month 13, the first month where the cash collected x 80% reaches $4,500",
  ]);
});

test("the worked arithmetic of the simple case", () => {
  assert.deepEqual(Report.worked(run({ arpa: "1200", arpaUnit: "year" }), F), [
    "CAC = $600 / 1 customers = $600",
    "Revenue per account each month = $1,200 / 12 = $100",
    "Margin per account each month = $100 x 50% = $50",
    "Gross margin payback = $600 / $50 = 12 months",
    "Simple revenue payback = $600 / $100 = 6 months",
    "Yearly churn = 1 - (1 - 5%)^12 = 45.96%",
    "Expected lifetime with no cap = 1 / 5% = 20 months",
    "Net revenue retention for a year = 1 - 45.96% = 54.04%, with no expansion typed",
    "LTV, not capped = $50 / 5% = $1,000",
    "LTV to CAC = $1,000 / $600 = 1.7x",
    "Cash payback, monthly billing = month 7, the first month where the cash collected from one customer reaches $600",
    "Cash payback on gross margin, monthly billing = month 18, the first month where the cash collected x 50% reaches $600",
  ]);
});

test("the worked arithmetic says when the payback it works out is past the cap", () => {
  assert.ok(Report.worked(run({ cap: "6" }), F).includes("Gross margin payback = $600 / $50 = 12 months, which is past the cap of 6 months"));
});

test("with nothing typed there is no arithmetic to show", () => {
  assert.deepEqual(Report.worked(C.compute({}), F), []);
});

// The chart and its table.

test("the chart's words for the example", () => {
  const chart = Report.chartData(example, F);
  assert.equal(chart.months, 60);
  assert.equal(chart.values.length, 61);
  assert.equal(chart.cac, 4500);
  assert.equal(chart.breakEven, 13);
  assert.deepEqual(chart.legend, ["Added up margin from one customer: $14,524 by month 60", "CAC: $4,500", "Break-even: month 13"]);
  assert.equal(
    chart.label,
    "Line chart of the margin one customer has brought in by each month, from month 0 to month 60. Added up margin from one customer: $14,524 by month 60. CAC: $4,500. Break-even: month 13. The table below has the same figures."
  );
});

test("the chart says when break-even is not reached, and never names a month then", () => {
  const chart = Report.chartData(run({ cap: "6" }), F);
  assert.equal(chart.breakEven, null);
  assert.equal(chart.legend[2], "Break-even: not reached by month 6");
});

test("with no cap the chart runs to twice the break-even month, or 120 months when there is none", () => {
  assert.equal(Report.chartData(run(), F).months, 36);
  assert.equal(Report.chartData(run({ lines: [{ amount: "100" }] }), F).months, 24);
  assert.equal(Report.chartData(run({ lines: [{ amount: "5000" }] }), F).months, 120);
});

test("there is no chart until revenue, margin and churn are typed", () => {
  assert.equal(Report.chartData(C.compute({ lines: [{ amount: "5" }], customers: "1" }), F), null);
  assert.deepEqual(Report.curveRows(C.compute({}), F), []);
});

test("the chart still has words when there is no CAC", () => {
  const chart = Report.chartData(run({ customers: "0" }), F);
  assert.equal(chart.cac, null);
  assert.equal(chart.legend.length, 1);
});

test("the table under the chart lists fixed months, the break-even month and the last one", () => {
  const rows = Report.curveRows(example, F);
  assert.deepEqual(rows.map((row) => row.cells[0]), ["1", "2", "3", "6", "9", "12", "13", "18", "24", "36", "48", "60"]);
  assert.deepEqual(rows[0].cells, ["1", "$400", "$4,100 short"]);
  assert.deepEqual(rows[6].cells, ["13", "$4,657", "$156.71 ahead, break-even"]);
  assert.deepEqual(rows.map((row) => row.breakEven), [false, false, false, false, false, false, true, false, false, false, false, false]);
  assert.deepEqual(rows[11].cells, ["60", "$14,524", "$10,024 ahead"]);
});

test("the table under the chart includes a last month that is not on the fixed list", () => {
  const rows = Report.curveRows(run({ cap: "7" }), F);
  assert.deepEqual(rows.map((row) => row.cells[0]), ["1", "2", "3", "6", "7"]);
  assert.ok(rows.every((row) => !row.breakEven));
});

// Sensitivity and segments.

test("the sensitivity rows of the example, with the inputs as typed marked", () => {
  const rows = Report.sensitivityRows(example, F);
  assert.equal(rows.length, 9);
  assert.deepEqual(rows[0].cells, ["20% a year", "75%", "12 months", "Month 14", "$12,493", "2.8x"]);
  assert.deepEqual(rows[4].cells, ["24% a year (as typed)", "80%", "11.3 months", "Month 13", "$12,111", "2.7x"]);
  assert.deepEqual(rows[8].cells, ["28% a year", "85%", "10.6 months", "Month 12", "$11,695", "2.6x"]);
  assert.deepEqual(rows.map((row) => row.base), [false, false, false, false, true, false, false, false, false]);
});

test("the sensitivity note names the steps and says they are the user's own", () => {
  assert.equal(Report.sensitivityNote(example, F), "The same inputs with churn moved by 4 points a year and gross margin moved by 5 points, down and up. The steps are your own.");
  assert.equal(Report.sensitivityNote(run({ churnStep: "0.5" }), F), "The same inputs with churn moved by 0.5 points a month, down and up. The steps are your own.");
  assert.equal(
    Report.sensitivityNote(run({ churn: "2", churnStep: "5" }), F),
    "The same inputs with churn moved by 5 points a month, down and up. The steps are your own. 1 row is left out because the step takes churn or margin outside its range."
  );
  assert.equal(Report.sensitivityNote(run(), F), "");
});

test("a segment that uses the overall revenue or churn says so", () => {
  const rows = Report.segmentRows(run({ segments: [{ name: "Only spend", spend: "1200", customers: "2", arpa: "", churn: "" }] }), F);
  assert.deepEqual(rows, [["Only spend", "$1,200", "2", "$600", "$100 (overall)", "5% a month (overall)", "12 months", "Month 18", "20 months", "$1,000", "1.7x"]]);
});

test("a segment with gaps shows what it can and leaves the rest plainly unfilled", () => {
  const rows = Report.segmentRows(C.compute({ segments: [{ name: "Thin", spend: "100", customers: "", arpa: "", churn: "" }, { name: "None won", spend: "100", customers: "0", arpa: "", churn: "" }] }), F);
  assert.deepEqual(rows[0], ["Thin", "$100", "", "Needs more numbers", "", "", "Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers"]);
  assert.equal(rows[1][3], "No figure");
});

// Escaping.

test("Markdown characters in a name are escaped, backslash first", () => {
  assert.equal(Report.escapeMarkdown("a|b"), "a\\|b");
  assert.equal(Report.escapeMarkdown("*bold* _it_ `code` ~x~ #h [l]"), "\\*bold\\* \\_it\\_ \\`code\\` \\~x\\~ \\#h \\[l\\]");
  assert.equal(Report.escapeMarkdown("back\\slash|"), "back\\\\slash\\|");
});

test("markup in a name becomes entities", () => {
  assert.equal(Report.escapeMarkdown('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror="alert(1)"&gt;');
  assert.equal(Report.escapeMarkdown("a & b"), "a &amp; b");
});

test("a web address in a name is broken so it does not become a link", () => {
  assert.equal(Report.escapeMarkdown("see https://bad.example now"), "see https\\://bad.example now");
  assert.equal(Report.escapeMarkdown("HTTP://x.example"), "HTTP\\://x.example");
  assert.equal(Report.escapeMarkdown("mailto:a@b.example"), "mailto\\:a@<!-- -->b.example");
  assert.equal(Report.escapeMarkdown("www.bad.example"), "www\\.bad.example");
});

test("line breaks in a name become spaces, so it cannot start a row or a heading", () => {
  assert.equal(Report.escapeMarkdown("one\ntwo\r\n# three\u2028four"), "one two \\# three four");
});

test("a very long value is cut, without splitting a character", () => {
  assert.equal(Report.escapeMarkdown("x".repeat(700)).length, 603);
  assert.equal(Report.escapeMarkdown("ab\ud83d\ude00", 3), "ab...");
  assert.equal(Report.escapeMarkdown(null), "");
  assert.equal(Report.escapeMarkdown(undefined), "");
  assert.equal(Report.escapeMarkdown(12), "12");
});

// The summary.

test("the summary of the example has every section, in order", () => {
  const text = Report.buildSummary(example, F);
  const headings = text.split("\n").filter((line) => line.startsWith("#"));
  assert.deepEqual(headings, [
    "# CAC Payback and LTV Calculator",
    "## Results",
    "## The definitions in use",
    "## Inputs",
    "## Payback, each way",
    "## Lifetime value, each way",
    "## Logo churn and net revenue retention",
    "## Observed churn from the cohort table",
    "## The arithmetic",
    "## Margin from one customer, month by month",
    "## Sensitivity",
    "## By segment",
  ]);
});

test("the summary of the example carries the short answer, the disclaimer and the key rows", () => {
  const text = Report.buildSummary(example, F);
  assert.ok(text.includes("**CAC $4,500. Paid back in 11.3 months on gross margin. Lifetime value $12,111, 2.7x CAC.**"));
  assert.ok(text.includes(Report.DISCLAIMER));
  assert.ok(text.includes("| Spend: Brand and events | $60,000, left out of CAC |"));
  assert.ok(text.includes("| Gross margin payback | CAC / (revenue per account each month x gross margin) | 11.3 months |"));
  assert.ok(text.includes("| Capped at 60 months and discounted at 10% a year | the same sum, with month t divided by (1 + monthly discount rate)^(t - 1) | $12,111 | 2.7x | Yes |"));
  assert.ok(text.includes("| 13 | $4,657 | $156.71 ahead, break-even |"));
  assert.ok(text.includes("| 24% a year (as typed) | 80% | 11.3 months | Month 13 | $12,111 | 2.7x |"));
  assert.ok(text.includes("| Sales led | $330,000 | 45 | $7,333 | $900 | 15% a year | 10.2 months | Month 11 | 41.4 months | $27,033 | 3.7x |"));
  assert.ok(text.includes("- Monthly churn = 1 - (1 - 24%)^(1/12) = 2.26%"));
});

test("every table row in the summary has as many cells as its header", () => {
  const lines = Report.buildSummary(example, F).split("\n");
  let width = 0;
  lines.forEach((line) => {
    if (!line.startsWith("|")) {
      width = 0;
      return;
    }
    const cells = line.replace(/\\\|/g, "").split("|").length;
    if (width === 0) width = cells;
    assert.equal(cells, width, line);
  });
});

test("the summary with nothing typed still reads, with no odd words", () => {
  const text = Report.buildSummary(C.compute({}), F);
  assert.ok(text.includes("| CAC | Needs more numbers |"));
  assert.ok(text.includes("| Cap on lifetime | 60 months |"));
  assert.doesNotMatch(text, /## The arithmetic|## Sensitivity|## By segment|## Margin from one customer/);
  assert.doesNotMatch(text, /NaN|undefined|null|Infinity|\[object/);
});

test("hostile names are escaped everywhere in the summary", () => {
  const markup = "<b>x</b> | [x](https://bad.example)";
  const marks = "`c` **b**\n# h www.bad.example";
  const result = run({
    lines: [{ name: markup, amount: "600", included: true }, { name: marks, amount: "5", included: false }],
    segments: [{ name: markup, spend: "1", customers: "1", arpa: "", churn: "" }, { name: marks, spend: "1", customers: "1", arpa: "", churn: "" }],
  });
  const text = Report.buildSummary(result, F);
  assert.doesNotMatch(text, /<b>|<\/b>/);
  assert.doesNotMatch(text, /[^\\]\[x\]\(/);
  assert.doesNotMatch(text, /https:\/\/|www\.bad/);
  assert.doesNotMatch(text, /[^\\]`c/);
  assert.doesNotMatch(text, /[^\\]\*\*b/);
  // The only headings are the summary's own.
  assert.equal(text.split("\n").filter((line) => /^\s*#/.test(line) && !/^#{1,2} [A-Z]/.test(line)).length, 0);
  const escapedMarkup = "&lt;b&gt;x&lt;/b&gt; \\| \\[x\\](https\\://bad.example)";
  const escapedMarks = "\\`c\\` \\*\\*b\\*\\* \\# h www\\.bad.example";
  assert.ok(text.includes("| Spend: " + escapedMarkup + " | $600, counted in CAC |"));
  assert.ok(text.includes("Left out: " + escapedMarks + " ($5)."));
  assert.ok(text.includes("| " + escapedMarkup + " | $1 | 1 | $1 |"));
  assert.ok(text.includes("| " + escapedMarks + " | $1 | 1 | $1 |"));
});

const ODD = [
  ["nothing", {}],
  ["zero customers", simple({ customers: "0" })],
  ["zero churn, no cap", simple({ churn: "0" })],
  ["zero churn, capped", simple({ churn: "0", cap: "24" })],
  ["full churn", simple({ churn: "100" })],
  ["zero margin", simple({ margin: "0" })],
  ["negative margin", simple({ margin: "-100" })],
  ["zero revenue", simple({ arpa: "0" })],
  ["zero spend", simple({ lines: [{ amount: "0" }] })],
  ["expansion past churn, no cap", simple({ expansion: "900" })],
  ["expansion past churn, capped", simple({ expansion: "900", cap: "600" })],
  ["discount of zero", simple({ discount: "0" })],
  ["a huge discount rate", simple({ discount: "1000" })],
  ["the largest numbers", { lines: [{ amount: "1e12" }, { amount: "1000000000000" }], customers: "1", arpa: "1000000000000", margin: "100", churn: "0.0001", expansion: "1000", cap: "600", churnStep: "100", marginStep: "100" }],
  ["text in every field", { lines: [{ name: "x", amount: "x" }], customers: "x", lag: "x", arpa: "x", margin: "x", churn: "x", expansion: "x", discount: "x", cap: "x", churnStep: "x", marginStep: "x", segments: [{ name: "x", spend: "x", customers: "x", arpa: "x", churn: "x" }] }],
  ["blank segment rows", simple({ segments: [{}, {}, { name: "A" }, {}] })],
  ["steps past the range", simple({ churnStep: "100", marginStep: "100" })],
];
for (const [what, input] of ODD) {
  test(`${what}: no words on the page or in the summary are NaN, undefined or Infinity`, () => {
    const result = C.compute(input);
    const all = [
      Report.verdict(result, F),
      Report.buildSummary(result, F),
      JSON.stringify(Report.cards(result, F)),
      JSON.stringify(Report.paybackRows(result, F)),
      JSON.stringify(Report.ltvRows(result, F)),
      JSON.stringify(Report.curveRows(result, F)),
      JSON.stringify(Report.sensitivityRows(result, F)),
      JSON.stringify(Report.segmentRows(result, F)),
      Report.notes(result, F).join(" "),
      Report.definitions(result, F).join(" "),
      Report.worked(result, F).join(" "),
      (Report.chartData(result, F) || { label: "" }).label,
    ].join("\n");
    assert.doesNotMatch(all, /NaN|undefined|Infinity|\[object|null/);
  });
}

// Break-even against gross margin payback when expansion is above churn.

test("with expansion above churn the curve breaks even before the gross margin payback, and the words say so", () => {
  // 24,000 on 1 customer, 1,000 a month at 100%, no churn, revenue doubling each year.
  // Payback is 24,000 / 1,000 = 24 months. Month t brings 1,000 x 2^((t - 1) / 12), and
  // the first 16 of those add up to 1,000 x (2^(16/12) - 1) / (2^(1/12) - 1) = 25,563.
  const inside = C.compute({ lines: [{ amount: "24000" }], customers: "1", arpa: "1000", margin: "100", churn: "0", expansion: "100", cap: "60" });
  assert.equal(inside.main.paybackMargin, 24);
  assert.equal(inside.main.breakEven, 16);
  assert.equal(Report.verdict(inside, F).indexOf("CAC $24,000. Paid back in 24 months on gross margin."), 0);
});

test("payback past the cap with a curve that breaks even inside it: the short answer and the note say both", () => {
  // 30,000 / 1,000 = 30 months, past a cap of 24. The curve reaches 30,000 in month 18:
  // 1,000 x (2^(18/12) - 1) / (2^(1/12) - 1) = 30,748, and 28,917 the month before.
  const result = C.compute({ lines: [{ amount: "30000" }], customers: "1", arpa: "1000", margin: "100", churn: "0", expansion: "100", cap: "24" });
  assert.equal(result.main.paybackMarginPastCap, true);
  assert.equal(result.main.breakEven, 18);
  const text = Report.verdict(result, F);
  assert.ok(text.startsWith("CAC $30,000. Not paid back on gross margin within the cap of 24 months, but the curve, which counts churn and expansion, breaks even in month 18. "), text);
  const notes = Report.notes(result, F);
  assert.ok(
    notes.includes(
      "CAC / margin per month comes to 30 months, which is past the cap of 24 months. That formula ignores churn and expansion. The curve counts both, and with expansion above churn it breaks even sooner: month 18, inside the cap."
    ),
    notes.join(" | ")
  );
  assert.ok(notes.every((note) => !/not paid back inside the lifetime counted/.test(note)));
});

test("payback past the cap with no break-even inside it keeps the plain wording", () => {
  const result = run({ cap: "6" });
  assert.equal(result.main.breakEven, null);
  assert.equal(Report.verdict(result, F), "CAC $600. Not paid back on gross margin within the cap of 6 months. Lifetime value $264.91, 0.4x CAC.");
  assert.ok(Report.notes(result, F)[0].endsWith("So it is not paid back inside the lifetime counted."));
});

test("the README does not claim the break-even month is never earlier than payback", () => {
  const readme = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "README.md"), "utf8");
  assert.doesNotMatch(readme, /so it is never earlier\./);
  assert.match(readme, /With no expansion it is never earlier than the gross margin payback\. With expansion above churn it can be earlier/);
});

// Discounted lifetime value with no cap.

test("zero churn, a discount rate and no cap: the page shows the discounted figure and says the plain one has no end", () => {
  const result = run({ churn: "0", discount: "10" });
  assert.equal(Report.verdict(result, F), "CAC $600. Paid back in 12 months on gross margin. Lifetime value $6,320, 10.5x CAC.");
  assert.deepEqual(cardTexts(result), ["$600", "12 months", "No end", "$6,320", "10.5x"]);
  assert.deepEqual(Report.ltvRows(result, F).map((row) => [row.label, row.text, row.used]), [
    ["Not capped, not discounted", "No finite figure", false],
    ["Discounted at 10% a year", "$6,320", true],
  ]);
  assert.deepEqual(Report.notes(result, F), [
    "Churn is zero, so the lifetime has no end. Set a cap on lifetime to get a figure.",
    "Lifetime value with no discount has no end here. Discounted at 10% a year, each month counts for less than the one before, so the discounted figure is finite with no cap.",
  ]);
});

test("expansion above churn with a larger discount rate and no cap does not say the headline grows without bound", () => {
  const result = run({ churn: "12", churnUnit: "year", expansion: "15", discount: "30" });
  const text = Report.verdict(result, F);
  assert.doesNotMatch(text, /No finite|without bound/);
  assert.match(text, /Lifetime value \$[\d,]+, [\d.]+x CAC\.$/);
  assert.match(Report.notes(result, F).join(" "), /Discounted at 30% a year, each month counts for less than the one before/);
});

test("expansion above churn and the discount rate together: the words name the discount rate", () => {
  const result = run({ churn: "12", churnUnit: "year", expansion: "50", discount: "30" });
  assert.match(Report.verdict(result, F), /No finite lifetime value\. Expansion is as large as churn and the discount rate together, or larger/);
  assert.equal(cardTexts(result)[3], "No finite figure");
});

// One spend line, typed and unticked.

test("a typed spend line that is unticked gives its reason once in the short answer", () => {
  const result = C.compute({ lines: [{ name: "Ads", amount: "600", included: false }], customers: "1", arpa: "100", margin: "50", churn: "5", cap: "" });
  const text = Report.verdict(result, F);
  assert.equal(text, "No CAC. No spend line is counted in CAC. Tick at least one. Lifetime value $1,000.");
  assert.equal(text.split("No spend line is counted in CAC.").length - 1, 1);
  // With more still missing, the other problems are kept and the reason still shows once.
  const partial = C.compute({ lines: [{ name: "Ads", amount: "600", included: false }], customers: "1" });
  assert.equal(
    Report.verdict(partial, F),
    "No CAC. No spend line is counted in CAC. Tick at least one. Type the average revenue per account. Type the gross margin. Type the churn."
  );
});

// The largest numbers.

test("the largest inputs never print a figure in exponent form, on the page or in the summary", () => {
  const result = C.compute({
    lines: [{ amount: "1000000000000" }],
    customers: "1",
    arpa: "1000000000000",
    margin: "100",
    churn: "0.0001",
    expansion: "1000",
    cap: "600",
    churnStep: "0.00005",
    marginStep: "10",
    segments: [{ name: "Big", spend: "1", customers: "1", arpa: "1000000000000", churn: "0" }],
  });
  assert.equal(
    Report.verdict(result, F),
    "CAC $1,000,000,000,000. Paid back in 1 month on gross margin. Lifetime value more than $999,999,999,999,999,999,999, more than 999,999,999,999,999,999,999x CAC."
  );
  const words = [
    Report.verdict(result, F),
    Report.buildSummary(result, F),
    Report.cards(result, F).map((card) => card.text).join(" "),
    Report.chartData(result, F).label,
    Report.curveRows(result, F).map((row) => row.cells.join(" ")).join(" "),
    Report.worked(result, F).join(" "),
    Report.segmentRows(result, F).join(" "),
    Report.sensitivityRows(result, F).map((row) => row.cells.join(" ")).join(" "),
  ].join("\n");
  assert.doesNotMatch(words, /\de[+-]?\d/i);
  assert.doesNotMatch(words, /NaN|Infinity|undefined|null/);
  assert.match(words, /more than \$999,999,999,999,999,999,999/);
});

test("a churn so small that the lifetime is astronomical prints no exponent either", () => {
  const result = run({ churn: "0.000000000000000000000000000001" });
  const words = [Report.verdict(result, F), Report.buildSummary(result, F)].join("\n");
  assert.doesNotMatch(words, /\de[+-]?\d/i);
});

// Mentions and email addresses.

test("an at sign before a name is split from it, so it cannot become a mention or a mail link when the summary is pasted", () => {
  // A backslash or an entity does not stop it: renderers join the text again
  // before they look for an address. An empty HTML comment shows nothing and does.
  assert.equal(Report.escapeMarkdown("@someone"), "@<!-- -->someone");
  assert.equal(Report.escapeMarkdown("cc @org/team now"), "cc @<!-- -->org/team now");
  assert.equal(Report.escapeMarkdown("bob@evil.example"), "bob@<!-- -->evil.example");
  assert.equal(Report.escapeMarkdown("a@b@c.example"), "a@<!-- -->b@<!-- -->c.example");
  assert.equal(Report.escapeMarkdown("@@x"), "@@<!-- -->x");
  assert.equal(Report.escapeMarkdown("5 @ 10"), "5 @ 10");
  assert.equal(Report.escapeMarkdown("@_x_"), "@\\_x\\_");
  for (const text of ["@someone", "x @a @b", "@1", "(@who)", "@@@a", "\\@a", "a@b.example"]) {
    assert.doesNotMatch(Report.escapeMarkdown(text), /@[A-Za-z0-9]/, text);
    assert.doesNotMatch(Report.escapeMarkdown(text), /&#64;|\u200b/, text);
  }
  // The comment is the only markup the escape ever writes, and typed markup is still escaped.
  assert.equal(Report.escapeMarkdown("<!-- x --> @a <b>"), "&lt;!-- x --&gt; @<!-- -->a &lt;b&gt;");
});

test("a spend line or a segment named like a mention is split everywhere in the summary", () => {
  const result = C.compute({
    lines: [
      { name: "@someone", amount: "600", included: true },
      { name: "pay@evil.example", amount: "50", included: false },
    ],
    customers: "1",
    arpa: "100",
    margin: "50",
    churn: "5",
    cap: "",
    segments: [{ name: "@here", spend: "10", customers: "1", arpa: "", churn: "" }],
  });
  const summary = Report.buildSummary(result, F);
  assert.ok(summary.includes("| Spend: @<!-- -->someone | $600, counted in CAC |"));
  assert.ok(summary.includes("Left out: pay@<!-- -->evil.example ($50)."));
  assert.ok(summary.includes("| @<!-- -->here | $10 |"));
  assert.doesNotMatch(summary, /@[A-Za-z0-9]/);
  // Nothing else in the summary is markup.
  assert.doesNotMatch(summary.split("<!-- -->").join(""), /<|>/);
});

// Logo churn beside net revenue retention.

const yearly = (changes) => run(Object.assign({ churn: "20", churnUnit: "year" }, changes || {}));
const retention = (result) => Report.retentionRows(result, F).map((row) => [row.label, row.formula, row.text]);

test("the retention table of the example sets logo churn beside net revenue retention, with the formula", () => {
  assert.deepEqual(retention(example), [
    ["Logo churn for a year", "As typed", "24%"],
    ["Logo retention for a year", "1 - yearly logo churn", "76%"],
    ["Expansion for a year", "As typed", "5%"],
    ["Net revenue retention for a year", "(1 - yearly logo churn) x (1 + yearly expansion)", "79.8%"],
  ]);
  assert.equal(
    Report.retentionNote(example, F),
    "Expansion of 5% a year with logo churn of 24% a year is net revenue retention of 79.8%: (1 - 24%) x (1 + 5%). Back the other way: 79.8% / (1 - 24%) - 1 = 5%."
  );
});

test("a monthly churn is compounded to a year first, and no expansion means retention is logo retention", () => {
  assert.deepEqual(retention(run()), [
    ["Logo churn for a year", "1 - (1 - monthly churn)^12", "45.96%"],
    ["Logo retention for a year", "1 - yearly logo churn", "54.04%"],
    ["Expansion for a year", "None typed", "0%"],
    ["Net revenue retention for a year", "(1 - yearly logo churn) x (1 + yearly expansion)", "54.04%"],
  ]);
  assert.equal(Report.retentionNote(run(), F), "No expansion is typed, so net revenue retention is the same as logo retention: 54.04% a year.");
});

test("a typed net revenue retention shows the expansion it stands for, and the sum both ways", () => {
  const result = yearly({ nrr: "110" });
  assert.deepEqual(retention(result), [
    ["Logo churn for a year", "As typed", "20%"],
    ["Logo retention for a year", "1 - yearly logo churn", "80%"],
    ["Expansion for a year", "net revenue retention / (1 - yearly logo churn) - 1", "37.5%"],
    ["Net revenue retention for a year", "As typed", "110%"],
  ]);
  assert.equal(
    Report.retentionNote(result, F),
    "Net revenue retention of 110% a year with logo churn of 20% a year is expansion of 37.5% a year for the customers who stay: 110% / (1 - 20%) - 1. Back the other way: (1 - 20%) x (1 + 37.5%) = 110%."
  );
  assert.ok(Report.worked(result, F).includes("Expansion for a year = 110% / (1 - 20%) - 1 = 37.5%"));
  assert.ok(Report.worked(result, F).includes("Monthly expansion = (1 + 37.5%)^(1/12) - 1 = 2.69%"));
  assert.ok(Report.inputRows(result, F).some((cells) => cells[0] === "Net revenue retention" && cells[1] === "110% a year"));
  assert.ok(Report.inputRows(result, F).every((cells) => cells[0] !== "Expansion"));
  assert.match(Report.definitions(result, F)[5], /^Net revenue retention is \(1 - yearly logo churn\) x \(1 \+ yearly expansion\): 110% a year here, as typed\./);
});

test("a net revenue retention below logo retention is said to be expansion below zero, in plain words", () => {
  const result = yearly({ nrr: "72", churnStep: "5" });
  assert.equal(retention(result)[2][2], "-10%");
  const note = Report.retentionNote(result, F);
  assert.match(note, /is expansion of -10% a year for the customers who stay: 72% \/ \(1 - 20%\) - 1\./);
  assert.match(note, /That expansion is below zero: the customers who stay pay less as time goes on\./);
  assert.match(note, /The sensitivity rows and the segments keep that expansion and change only churn, so their own net revenue retention is not the typed one\.$/);
  assert.ok(Report.worked(result, F).includes("Monthly expansion = (1 + -10%)^(1/12) - 1 = -0.87%"));
});

test("both typed: the short answer, the cards, the tables and the notes all say it is one or the other", () => {
  const result = yearly({ expansion: "10", nrr: "88", cap: "60", lag: "1" });
  const reason =
    "Expansion and net revenue retention are both typed. They are two ways to give the same number, so the page takes one or the other. Clear one of them to get lifetime value and the curve.";
  assert.equal(Report.verdict(result, F), "CAC $600. Paid back in 12 months on gross margin. No lifetime value. " + reason);
  // Lifetime does not need expansion: (1 - 0.8^5) / (1 - 0.8^(1/12)) = 0.67232 / 0.018423 = 36.5 months.
  assert.deepEqual(cardTexts(result), ["$600", "12 months", "36.5 months", "No figure", "No ratio"]);
  assert.deepEqual(Report.notes(result, F), [reason]);
  assert.deepEqual(Report.ltvRows(result, F).map((row) => row.text), ["No figure", "No figure"]);
  assert.equal(Report.paybackRows(result, F)[2].text, "No figure");
  assert.equal(Report.chartData(result, F), null);
  assert.deepEqual(Report.curveRows(result, F), []);
  assert.deepEqual(retention(result).slice(2), [
    ["Expansion for a year", "Typed along with net revenue retention, so neither is used", "No figure"],
    ["Net revenue retention for a year", "(1 - yearly logo churn) x (1 + yearly expansion)", "No figure"],
  ]);
  assert.equal(Report.retentionNote(result, F), "Expansion and net revenue retention are both typed. The page takes one or the other, so neither is used until one is cleared.");
  assert.equal(Report.definitions(result, F).length, 6, "no retention definition while it is refused");
  assert.deepEqual(Report.paybackRows(result, F).slice(-2).map((row) => row.text), ["No figure", "No figure"]);
  const summary = Report.buildSummary(result, F);
  assert.ok(summary.includes("| Lifetime value (LTV) | No figure |"));
  assert.doesNotMatch(summary, /No finite/);
});

test("a net revenue retention that cannot be used leaves the page on no expansion and says so", () => {
  const result = run({ churn: "100", nrr: "50" });
  assert.deepEqual(retention(result).slice(2), [
    ["Expansion for a year", "net revenue retention / (1 - yearly logo churn) - 1", "No figure"],
    ["Net revenue retention for a year", "As typed", "No figure"],
  ]);
  assert.equal(Report.retentionNote(result, F), "The typed net revenue retention cannot be turned into expansion with this churn, so it is not used. The message under its field says why.");
  assert.equal(cardTexts(result)[3], "$50");
});

test("before the churn is typed there is no retention table", () => {
  assert.deepEqual(Report.retentionRows(C.compute({ nrr: "110" }), F), []);
  assert.equal(Report.retentionNote(C.compute({ nrr: "110" }), F), "");
  assert.doesNotMatch(Report.buildSummary(C.compute({ nrr: "110" }), F), /## Logo churn and net revenue retention/);
});

// The cohort table.

test("the cohort table of the example, row by row, with the row for all cohorts last", () => {
  assert.deepEqual(Report.cohortRows(example, F).map((row) => row.cells), [
    ["2025-07", "11", "40", "30", "10", "2.58%", "26.94%"],
    ["2025-09", "9", "36", "29", "7", "2.37%", "25.05%"],
    ["2025-11", "7", "44", "38", "6", "2.07%", "22.22%"],
    ["2026-01", "5", "50", "45", "5", "2.09%", "22.34%"],
    ["2026-03", "3", "15", "14", "1", "2.27%", "24.12%"],
    ["2026-05", "1", "48", "47", "1", "2.08%", "22.33%"],
    ["All cohorts", "", "233", "203", "30", "2.3%", "24.32%"],
  ]);
  assert.deepEqual(Report.cohortRows(example, F).map((row) => row.total), [false, false, false, false, false, false, true]);
  assert.equal(Report.COHORT_HEADERS.length, 7);
});

test("the first cohort of the example, by hand", () => {
  // 40 down to 30 in 11 months: 1 - 0.75^(1/11) = 0.02581, and 1 - 0.75^(12/11) = 0.2694.
  const row = example.cohorts.rows[0];
  assert.ok(Math.abs(row.churn - 0.02581) < 0.00001);
  assert.ok(Math.abs(row.annual - 0.2694) < 0.0001);
});

test("the cohort notes give the method, the month, the comparison and the counts of the small cohort", () => {
  assert.deepEqual(Report.cohortNotes(example, F), [
    "Each cohort's rate is 1 - (still active / customers at start)^(1 / months elapsed). Months are counted from the cohort's start month to 2026-06, the month you set. The page never reads today's date.",
    "All cohorts together: the one monthly rate that, applied to each cohort for its own months, leaves the same 203 of 233 customers still active. That is 2.3% a month, which compounds to 24.32% a year. It treats churn as one steady rate, as the rest of this page does.",
    "Typed logo churn: 2.26% a month (24% a year). Observed in the cohort table: 2.3% a month (24.32% a year). The figures on this page use the typed one.",
    "Cohort 2026-03 is small: 15 customers at start, 14 still active after 3 months. One more or one fewer still active would make its rate 0% or 4.66% a month.",
  ]);
});

test("the cohort notes make no claim about what the counts prove, and grade nothing", () => {
  const tables = [require("../sample.js").EXAMPLE.cohorts, "2026-05, 3, 1\n2026-04, 2, 2\n2026-01, 1, 0", "2026-01, 5000, 4000"];
  tables.forEach((text) => {
    const words = Report.cohortNotes(run({ cohorts: text, asOf: "2026-06" }), F).join(" ");
    assert.doesNotMatch(words, /significan|confiden|reliab|statistic|sample size|margin of error|p-value|likely|unlikely|noise|trust|too (few|small|high|low)|good|bad|healthy|worse|better|warning|should/i);
  });
});

test("with no churn typed the comparison says so, and with one cohort of one customer the words still read", () => {
  const result = C.compute({ cohorts: "2026-05, 1, 1", asOf: "2026-06" });
  const notes = Report.cohortNotes(result, F);
  assert.equal(notes[2], "No logo churn is typed yet. Observed in the cohort table: 0% a month (0% a year).");
  assert.equal(notes[3], "Cohort 2026-05 is small: 1 customer at start, 1 still active after 1 month. One more or one fewer still active would make its rate 0% or 100% a month.");
});

test("many small cohorts get eight notes and one line for the rest, and rows left out are listed", () => {
  const text = Array.from({ length: 11 }, (_, index) => "2025-" + String(101 + index).slice(1) + ", 5, 4").join("\n") + "\n2026-01, 9, 10";
  const notes = Report.cohortNotes(run({ cohorts: text, asOf: "2026-06" }), F);
  assert.equal(notes.filter((note) => /^Cohort \d{4}-\d{2} is small/.test(note)).length, 8);
  assert.ok(notes.includes("3 more cohorts started with fewer than 20 customers."));
  assert.equal(notes[notes.length - 1], "Left out. Line 12: more customers are still active than there were at the start.");
});

test("with no usable cohort there is no table and there are no notes", () => {
  for (const changes of [{}, { cohorts: "2026-01, 50, 45" }, { cohorts: "nonsense", asOf: "2026-06" }, { asOf: "2026-06" }]) {
    const result = run(changes);
    assert.deepEqual(Report.cohortRows(result, F), []);
    assert.deepEqual(Report.cohortNotes(result, F), []);
    assert.doesNotMatch(Report.buildSummary(result, F), /Observed churn from the cohort table/);
  }
});

test("the summary of the example holds both new sections, and names the table among the inputs", () => {
  const text = Report.buildSummary(example, F);
  assert.ok(text.includes("| Net revenue retention for a year | (1 - yearly logo churn) x (1 + yearly expansion) | 79.8% |"));
  assert.ok(text.includes("| 2026-03 | 3 | 15 | 14 | 1 | 2.27% | 24.12% |"));
  assert.ok(text.includes("| All cohorts |  | 233 | 203 | 30 | 2.3% | 24.32% |"));
  assert.ok(text.includes("| Cohort table | 6 cohorts, counted as of 2026-06 |"));
  assert.ok(text.includes("- Cohort 2026-03 is small: 15 customers at start, 14 still active after 3 months."));
  assert.ok(text.includes("- Each cohort's rate is 1 - (still active / customers at start)^(1 / months elapsed)."));
});

test("hostile text pasted as a cohort table reaches no words the page builds", () => {
  const hostile = "<img src=x onerror=alert(1)>, 1, 1\n[click](http://bad.example), 2, 2\n@someone, 3, 3\n2026-01, 10, 9";
  const result = run({ cohorts: hostile, asOf: "2026-06" });
  const words = [Report.buildSummary(result, F), Report.cohortNotes(result, F).join(" "), Report.verdict(result, F), result.errors.cohorts].join("\n");
  assert.doesNotMatch(words, /img|onerror|alert|click|bad\.example|someone/);
  // The first line has no digit in its first cell, so it is taken for a heading and skipped.
  assert.ok(Report.cohortNotes(result, F).includes("Left out. Line 2: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them."));
  assert.equal(Report.cohortRows(result, F).length, 2);
});

// Early churn, contraction and billing in the words.

const rowsOf = (list) => list.map((row) => [row.label, row.formula, row.text]);

test("cash payback is shown beside the other paybacks, labelled with the billing choice", () => {
  const rows = Report.paybackRows(example, F);
  assert.deepEqual(rowsOf(rows.slice(-2)), [
    [
      "Cash payback, annual upfront billing",
      "The first month where the cash collected from one customer reaches CAC, with churn and expansion counted. Each payment is 12 months of revenue, paid at the start of those months. Ignores margin",
      "Month 1",
    ],
    ["Cash payback on gross margin, annual upfront billing", "The same, with each payment x gross margin", "Month 13"],
  ]);
  const quarterly = Report.paybackRows(run({ billing: "quarter" }), F).slice(-2);
  assert.deepEqual(quarterly.map((row) => [row.label, row.text]), [
    ["Cash payback, quarterly billing", "Month 7"],
    ["Cash payback on gross margin, quarterly billing", "Month 16"],
  ]);
  assert.match(quarterly[0].formula, /Each payment is 3 months of revenue, paid at the start of those months\./);
  const monthly = Report.paybackRows(run(), F).slice(-2);
  assert.match(monthly[0].formula, /Each month is paid at its start\. Ignores margin$/);
  assert.equal(monthly[1].formula, "The same, with each payment x gross margin. With monthly billing it is the break-even month on the curve");
});

test("the page says in plain words that billing timing does not change lifetime value", () => {
  assert.equal(
    Report.BILLING_NOTE,
    "Billing timing moves when the cash arrives, not how much is earned. Lifetime value, the curve and the break-even month are counted month by month as revenue is earned, so they are the same for monthly, quarterly and annual upfront billing."
  );
  for (const billing of ["month", "quarter", "year"]) {
    const result = run({ billing });
    assert.ok(Report.buildSummary(result, F).includes("\n" + Report.BILLING_NOTE + "\n"));
    const last = Report.definitions(result, F).slice(-1)[0];
    assert.match(last, /^Billing is (monthly|quarterly|annual upfront)\. /);
    assert.match(last, /Lifetime value is counted as revenue is earned, so billing timing does not change it\.$/);
    assert.deepEqual(cardTexts(result), cardTexts(run()));
    assert.equal(Report.verdict(result, F), Report.verdict(run(), F));
    assert.deepEqual(Report.ltvRows(result, F), Report.ltvRows(run(), F));
  }
  assert.ok(Report.inputRows(run({ billing: "year" }), F).some((cells) => cells[0] === "Billing" && cells[1] === "Annual upfront"));
  assert.ok(Report.inputRows(run(), F).some((cells) => cells[0] === "Billing" && cells[1] === "Monthly"));
});

test("early churn: the definition, the inputs, the arithmetic and the formula all name both rates", () => {
  const result = run({ earlyChurn: "50", earlyMonths: "1" });
  assert.ok(
    Report.definitions(result, F).includes(
      "Early churn: 50% a month for the first 1 month, then the churn above. That share of customers leaves after each of the first 1 month. Lifetime, lifetime value, the curve and the break-even month all use both rates."
    )
  );
  assert.ok(Report.inputRows(result, F).some((cells) => cells[0] === "Early logo churn" && cells[1] === "50% a month for the first 1 month"));
  const worked = Report.worked(result, F);
  assert.ok(worked.includes("Still a customer after the first 1 month = (1 - 50%)^1 = 50%"));
  assert.ok(worked.includes("Expected lifetime with no cap = the first 1 month at 50% churn, then the rest at 5% = 11 months"));
  assert.ok(worked.includes("LTV, not capped = the expected margin of every month added up, the first 1 month at 50% churn and the rest at 5% = $550"));
  assert.ok(!worked.some((line) => /^Expected lifetime with no cap = 1 \//.test(line)));
  assert.equal(Report.ltvRows(result, F)[0].formula, "margin per month, added up over every month: the first 1 month at the early churn, the rest at the later churn");
  assert.deepEqual(cardTexts(result), ["$600", "12 months", "11 months", "$550", "0.9x"]);
  assert.match(Report.retentionNote(result, F), / With two churn rates, the logo churn here is the later one, so this describes customers past their first 1 month\.$/);
  // Typed per year, the monthly figure is shown beside it.
  const yearlyUnit = C.compute(simple({ churn: "24", churnUnit: "year", earlyChurn: "60", earlyMonths: "3", cap: "60" }));
  assert.ok(Report.definitions(yearlyUnit, F).some((line) => line.startsWith("Early churn: 60% a year (7.35% a month) for the first 3 months, then the churn above.")));
  assert.ok(Report.worked(yearlyUnit, F).includes("Early monthly churn = 1 - (1 - 60%)^(1/12) = 7.35%"));
  assert.ok(Report.worked(yearlyUnit, F).some((line) => line.startsWith("Expected lifetime inside the cap = the same, counted to month 60 = ")));
});

test("an early churn that is not used says so in the inputs, and nothing else changes", () => {
  const result = run({ earlyChurn: "50" });
  assert.ok(Report.inputRows(result, F).some((cells) => cells[0] === "Early logo churn" && cells[1] === "50% a month, not used because its months are not typed"));
  assert.deepEqual(Report.worked(result, F), Report.worked(run(), F));
  assert.deepEqual(Report.definitions(result, F), Report.definitions(run(), F));
  assert.deepEqual(cardTexts(result), cardTexts(run()));
});

test("the sensitivity note says the step moves the later churn", () => {
  const note = Report.sensitivityNote(run({ earlyChurn: "50", earlyMonths: "1", churnStep: "1" }), F);
  assert.match(note, / The step moves the later churn\. The early churn stays as typed in every row\.$/);
  assert.doesNotMatch(Report.sensitivityNote(run({ churnStep: "1" }), F), /early/);
  assert.doesNotMatch(Report.sensitivityNote(run({ earlyChurn: "50", earlyMonths: "1", marginStep: "5" }), F), /later churn/);
});

test("contraction is shown in the net revenue retention view, with the formula", () => {
  const result = C.compute(simple({ churn: "20", churnUnit: "year", expansion: "10", contraction: "1" }));
  assert.deepEqual(rowsOf(Report.retentionRows(result, F)), [
    ["Logo churn for a year", "As typed", "20%"],
    ["Logo retention for a year", "1 - yearly logo churn", "80%"],
    ["Expansion for a year", "As typed", "10%"],
    ["Contraction for a year", "1 - (1 - monthly contraction)^12", "11.36%"],
    ["Expansion for a year, net of contraction", "(1 + yearly expansion) x (1 - yearly contraction) - 1", "-2.5%"],
    ["Net revenue retention for a year", "(1 - yearly logo churn) x (1 + yearly expansion) x (1 - yearly contraction)", "78%"],
  ]);
  assert.equal(
    Report.retentionNote(result, F),
    "Expansion of 10% a year, contraction of 1% a month (11.36% a year) and logo churn of 20% a year is net revenue retention of 78%: (1 - 20%) x (1 + 10%) x (1 - 11.36%). Expansion net of contraction is -2.5% a year."
  );
  const defs = Report.definitions(result, F);
  assert.ok(defs.includes("Contraction is revenue lost to downgrades by customers who stay: 1% a month, which compounds to 11.36% a year. It is counted apart from logo churn and netted against expansion."));
  assert.ok(defs.some((line) => line.startsWith("Net revenue retention is (1 - yearly logo churn) x (1 + yearly expansion) x (1 - yearly contraction): 78% a year here. It counts customers who leave and downgrades by the ones who stay.")));
  const worked = Report.worked(result, F);
  assert.ok(worked.includes("Contraction for a year = 1 - (1 - 1%)^12 = 11.36%"));
  assert.ok(worked.includes("Net revenue retention for a year = (1 - 20%) x (1 + 10%) x (1 - 11.36%) = 78%"));
  assert.ok(worked.includes("Monthly change in what a customer who stays pays = (1 + 0.8%) x (1 - 1%) - 1 = -0.21%"));
  assert.ok(worked.some((line) => /^LTV, not capped = \$50 \/ \(1 - \(1 - 1\.84%\) x \(1 \+ 0\.8%\) x \(1 - 1%\)\) = \$/.test(line)));
  assert.equal(Report.ltvRows(result, F)[0].formula, "margin per month / (1 - (1 - monthly churn) x (1 + monthly expansion) x (1 - monthly contraction))");
  assert.ok(Report.inputRows(result, F).some((cells) => cells[0] === "Contraction" && cells[1] === "1% a month"));
});

test("contraction with no expansion, and with a typed net revenue retention", () => {
  const none = C.compute(simple({ churn: "20", churnUnit: "year", contraction: "1" }));
  assert.equal(
    Report.retentionNote(none, F),
    "No expansion is typed, so net revenue retention is logo retention less contraction: (1 - 20%) x (1 - 11.36%) = 70.91% a year, with contraction of 1% a month (11.36% a year)."
  );
  assert.deepEqual(rowsOf(Report.retentionRows(none, F)).slice(2, 5), [
    ["Expansion for a year", "None typed", "0%"],
    ["Contraction for a year", "1 - (1 - monthly contraction)^12", "11.36%"],
    ["Expansion for a year, net of contraction", "(1 + yearly expansion) x (1 - yearly contraction) - 1", "-11.36%"],
  ]);
  const typed = C.compute(simple({ churn: "20", churnUnit: "year", nrr: "70", contraction: "1" }));
  assert.deepEqual(rowsOf(Report.retentionRows(typed, F)).slice(2), [
    ["Expansion for a year", "net revenue retention / (1 - yearly logo churn) / (1 - yearly contraction) - 1", "-1.28%"],
    ["Contraction for a year", "1 - (1 - monthly contraction)^12", "11.36%"],
    ["Expansion for a year, net of contraction", "(1 + yearly expansion) x (1 - yearly contraction) - 1", "-12.5%"],
    ["Net revenue retention for a year", "As typed", "70%"],
  ]);
  assert.equal(
    Report.retentionNote(typed, F),
    "Net revenue retention of 70% a year with logo churn of 20% a year and contraction of 1% a month (11.36% a year) is expansion of -1.28% a year before contraction: 70% / (1 - 20%) / (1 - 11.36%) - 1. A typed net revenue retention already counts downgrades, so the contraction changes the split shown here and leaves lifetime value as it was."
  );
  assert.ok(Report.worked(typed, F).includes("Expansion for a year = 70% / (1 - 20%) / (1 - 11.36%) - 1 = -1.28%"));
  assert.deepEqual(cardTexts(typed), cardTexts(C.compute(simple({ churn: "20", churnUnit: "year", nrr: "70" }))));
  // Refused or unusable: the contraction rows still show, with no figure made up.
  const both = C.compute(simple({ churn: "20", churnUnit: "year", nrr: "70", expansion: "5", contraction: "1" }));
  assert.deepEqual(Report.retentionRows(both, F).slice(3).map((row) => row.text), ["11.36%", "No figure", "No figure"]);
  assert.match(Report.retentionNote(both, F), /^Expansion and net revenue retention are both typed\./);
});

test("the cohort notes give the two observed rates, or say why there are not two", () => {
  const table = { cohorts: "2026-04, 100, 81\n2026-03, 1000, 405", asOf: "2026-06" };
  const two = Report.cohortNotes(run(Object.assign({ earlyMonths: "2" }, table)), F);
  assert.ok(
    two.includes(
      "Early and later: the 1 cohort that is 2 months old or younger gives an early rate of 10% a month. After 2 months at that rate, the 1 older cohort needs 50% a month to leave the customers still active. Nothing on this page uses the two rates until you press the button that types them in."
    )
  );
  const example3 = Report.cohortNotes(C.compute(Object.assign({}, Sample.EXAMPLE, { earlyMonths: "3" })), F);
  assert.ok(example3.some((line) => line.startsWith("Early and later: the 2 cohorts that are 3 months old or younger give an early rate of 2.17% a month. After 3 months at that rate, the 4 older cohorts need 2.39% a month")));
  const not = Report.cohortNotes(run(Object.assign({ earlyMonths: "3" }, table)), F);
  assert.ok(not.includes("Early and later: no two rates. No cohort is older than 3 months, so the table cannot show a later rate. It needs a cohort that is older than that."));
  // With no months typed the notes are what they were.
  assert.ok(!Report.cohortNotes(run(table), F).some((line) => /Early and later/.test(line)));
  assert.ok(!Report.cohortNotes(example, F).some((line) => /Early and later/.test(line)));
});

test("the new words never grade a figure, and never print a broken number", () => {
  const inputs = [
    { earlyChurn: "50", earlyMonths: "1" },
    { earlyChurn: "100", earlyMonths: "600", churn: "0" },
    { earlyChurn: "0", earlyMonths: "3", churn: "0" },
    { contraction: "100" },
    { contraction: "100", nrr: "50" },
    { contraction: "3", expansion: "1000", billing: "year" },
    { billing: "quarter", margin: "-100" },
    { billing: "year", arpa: "0" },
    { billing: "year", lines: [{ amount: "1000000000000" }], arpa: "1000000000000", cap: "600" },
    { earlyMonths: "2", cohorts: "2026-04, 100, 0\n2026-03, 1000, 0", asOf: "2026-06" },
  ];
  inputs.forEach((changes) => {
    const text = Report.buildSummary(run(changes), F);
    assert.doesNotMatch(text, /NaN|Infinity|undefined|null|e\+\d|\bgood\b|\bbad\b|healthy|poor|strong|weak|should be|benchmark[^s]/i, JSON.stringify(changes));
  });
});

test("the summary carries the new inputs and rows for a set of inputs that uses all three", () => {
  const text = Report.buildSummary(C.compute(Object.assign({}, Sample.EXAMPLE, { earlyChurn: "60", earlyMonths: "3", contraction: "0.5" })), F);
  assert.ok(text.includes("| Early logo churn | 60% a year (7.35% a month) for the first 3 months |"));
  assert.ok(text.includes("| Contraction | 0.5% a month |"));
  assert.ok(text.includes("| Billing | Annual upfront |"));
  assert.ok(text.includes("| Cash payback, annual upfront billing |"));
  assert.ok(text.includes("| Contraction for a year | 1 - (1 - monthly contraction)^12 | 5.84% |"));
  assert.ok(text.includes("## Payback, each way"));
});

test("an @ before a letter or a digit of any script, not only an unaccented one, cannot become a mention in the Markdown", () => {
  assert.equal(Report.escapeMarkdown("ask @\u00e9mile about it"), "ask @<!-- -->\u00e9mile about it");
  assert.equal(Report.escapeMarkdown("@\u03a9mega and odette@\u00e9cole.example"), "@<!-- -->\u03a9mega and odette@<!-- -->\u00e9cole.example");
  assert.equal(Report.escapeMarkdown("cc @\u043e\u043b\u044c\u0433\u0430 and @\u0663abc"), "cc @<!-- -->\u043e\u043b\u044c\u0433\u0430 and @<!-- -->\u0663abc");
  // An @ before a space or a mark is still left as it is.
  assert.equal(Report.escapeMarkdown("5 @ 10, @"), "5 @ 10, @");
});
