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
  assert.equal(list.length, 5);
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

test("payback is shown three ways, with the simple one labelled as ignoring margin", () => {
  const rows = Report.paybackRows(run(), F);
  assert.deepEqual(rows.map((row) => [row.label, row.text]), [
    ["Gross margin payback", "12 months"],
    ["Simple revenue payback", "6 months"],
    ["Break-even month on the curve", "Month 18"],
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
  assert.deepEqual(Report.paybackRows(run({ cap: "5" }), F).map((row) => row.text), ["Not within 5 months", "Not within 5 months", "Not reached"]);
  assert.deepEqual(Report.paybackRows(run({ margin: "0" }), F).map((row) => row.text), ["Never", "6 months", "Never"]);
  assert.deepEqual(Report.paybackRows(run({ customers: "0" }), F).map((row) => row.text), ["Needs more numbers", "Needs more numbers", "Needs more numbers"]);
  assert.deepEqual(Report.paybackRows(run({ lines: [{ amount: "0" }] }), F).map((row) => row.text), ["0 months", "0 months", "At once"]);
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
    "Monthly expansion = (1 + 5%)^(1/12) - 1 = 0.41%",
    "Monthly discount rate = (1 + 10%)^(1/12) - 1 = 0.8%",
    "LTV, not capped = $400 / (1 - (1 - 2.26%) x (1 + 0.41%)) = $21,473",
    "LTV, capped = the first 60 months of expected margin added up = $14,524",
    "LTV, discounted = the same months, each divided by its discount factor, added up = $12,111",
    "LTV to CAC = $12,111 / $4,500 = 2.7x",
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
    "LTV, not capped = $50 / 5% = $1,000",
    "LTV to CAC = $1,000 / $600 = 1.7x",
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
    "## Payback, three ways",
    "## Lifetime value, each way",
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
