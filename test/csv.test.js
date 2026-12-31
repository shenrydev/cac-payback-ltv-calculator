// Tests for the CSV writer in csv.js and the rows built for the download.
const test = require("node:test");
const assert = require("node:assert/strict");

const Csv = require("../csv.js");
const Report = require("../report.js");
const C = require("../ltv.js");
const F = require("../format.js");
const Sample = require("../sample.js");

const rowsFor = (state) => Report.buildCsvRows(C.compute(state), F);
const exampleRows = () => rowsFor(Sample.EXAMPLE);
const find = (rows, section, item) => rows.find((row) => row[0] === section && row[1] === item);

for (const start of ["=", "+", "-", "@", "\t", "\r"]) {
  test(`a text cell that starts with ${JSON.stringify(start)} gets a leading apostrophe`, () => {
    assert.equal(Csv.safeCell(start + "SUM(A1:A9)"), "'" + start + "SUM(A1:A9)");
  });
}

test("well known formula attacks are written as text", () => {
  ['=HYPERLINK("http://bad.example","Click")', "=cmd|' /C calc'!A0", "+1+1", "-2+3", "@SUM(1,1)"].forEach((attack) => {
    assert.equal(Csv.safeCell(attack).charAt(0), "'");
  });
});

test("ordinary text is left alone", () => {
  ["Paid media", "A-1", "3 = 3", "a+b", "", "100%"].forEach((text) => assert.equal(Csv.safeCell(text), text));
});

test("a real number is written as a number, a negative one included", () => {
  assert.equal(Csv.safeCell(4500), "4500");
  assert.equal(Csv.safeCell(0), "0");
  assert.equal(Csv.safeCell(-400), "-400");
  assert.equal(Csv.safeCell(11.25), "11.25");
});

test("a very large number is written out in digits, never in exponent form", () => {
  assert.equal(Csv.safeCell(1e21), "1000000000000000000000");
  assert.equal(Csv.safeCell(-1e21), "-1000000000000000000000");
  assert.match(Csv.safeCell(2.1229101183421575e55), /^21229101183421575\d{39}$/);
  assert.equal(Number(Csv.safeCell(5.304121168415626e64)), 5.304121168415626e64);
  assert.equal(Csv.safeCell(999999999999999900000), "999999999999999900000");
  assert.equal(Csv.safeCell(1.7e308).length, 309);
});

test("a number typed as text is still made safe", () => {
  assert.equal(Csv.safeCell("-2"), "'-2");
  assert.equal(Csv.safeCell("+15550100"), "'+15550100");
});

test("nothing, and numbers that are not finite, become plain text", () => {
  assert.equal(Csv.safeCell(null), "");
  assert.equal(Csv.safeCell(undefined), "");
  assert.equal(Csv.safeCell(NaN), "NaN");
  assert.equal(Csv.safeCell(-Infinity), "'-Infinity");
});

test("cells with commas, quotes or line breaks are quoted, and quotes are doubled", () => {
  assert.equal(Csv.serialize([["a,b", 'say "hi"', "two\nlines", "plain"]]), '"a,b","say ""hi""","two\nlines",plain');
});

test("a formula cell with a comma is made safe first and quoted second", () => {
  assert.equal(Csv.serialize([["=SUM(1,2)"]]), '"\'=SUM(1,2)"');
});

test("rows are joined with CRLF, which every spreadsheet reads", () => {
  assert.equal(Csv.serialize([["a", "b"], [1, 2]]), "a,b\r\n1,2");
});

test("the download starts with the title, the disclaimer and the column names", () => {
  const rows = exampleRows();
  assert.equal(rows[0][0], "CAC Payback and LTV Calculator");
  assert.equal(rows[1][0], Report.DISCLAIMER);
  assert.deepEqual(rows[3].slice(0, 5), ["Section", "Item", "Value", "Unit", "Note"]);
});

test("every row of the download is the same width", () => {
  const rows = exampleRows();
  rows.forEach((row) => assert.equal(row.length, 11));
});

test("the example's figures are in the download as plain numbers", () => {
  const rows = exampleRows();
  assert.deepEqual(find(rows, "Spend", "Paid media").slice(2, 5), [180000, "USD", "Counted in CAC"]);
  assert.deepEqual(find(rows, "Spend", "Brand and events").slice(2, 5), [60000, "USD", "Left out of CAC"]);
  assert.equal(find(rows, "Spend", "Total counted in CAC")[2], 540000);
  assert.equal(find(rows, "Result", "CAC")[2], 4500);
  assert.equal(find(rows, "Result", "Gross margin payback")[2], 11.25);
  assert.equal(find(rows, "Result", "Simple revenue payback")[2], 9);
  assert.equal(find(rows, "Result", "Break-even month on the curve")[2], 13);
  assert.equal(find(rows, "Result", "From the spend to payback")[2], 13.25);
  assert.equal(find(rows, "Result", "Monthly churn")[2], 2.261);
  assert.equal(find(rows, "Result", "Yearly churn")[2], 24);
  assert.equal(find(rows, "Result", "LTV, headline")[4], "capped at 60 months and discounted at 10% a year");
  assert.equal(find(rows, "Input", "Logo churn")[3], "percent a year");
});

test("the download holds the curve month by month, with the break-even month marked", () => {
  const rows = exampleRows();
  const start = rows.findIndex((row) => row[0] === "Month");
  const curve = rows.slice(start + 1);
  assert.equal(curve.length, 61);
  assert.deepEqual(curve[0].slice(0, 4), [0, 0, 4500, ""]);
  assert.deepEqual(curve[1].slice(0, 4), [1, 400, 4500, ""]);
  assert.equal(curve[13][3], "Break-even");
  assert.equal(curve.filter((row) => row[3] === "Break-even").length, 1);
  assert.equal(curve[60][0], 60);
});

test("the download holds the nine sensitivity rows and the three segments", () => {
  const rows = exampleRows();
  const start = rows.findIndex((row) => row[0] === "Sensitivity");
  assert.equal(rows[start][1], "Churn percent a year");
  assert.deepEqual(rows.slice(start + 1, start + 10).map((row) => row[0]), ["Moved", "Moved", "Moved", "Moved", "As typed", "Moved", "Moved", "Moved", "Moved"]);
  const segments = rows.findIndex((row) => row[0] === "Segment");
  assert.deepEqual(rows.slice(segments + 1, segments + 4).map((row) => [row[0], row[3]]), [["Self serve", 1500], ["Sales led", 7333.33], ["Partner", 8000]]);
});

test("a figure that cannot be worked out is an empty cell with the reason beside it", () => {
  const rows = rowsFor({ lines: [{ amount: "100" }], customers: "0", arpa: "10", margin: "50", churn: "0", cap: "" });
  assert.deepEqual(find(rows, "Result", "CAC").slice(2, 5), ["", "USD", "No customers were won, so there is nothing to divide the spend by."]);
  assert.equal(find(rows, "Result", "LTV, headline")[2], "");
  assert.equal(find(rows, "Input", "Cap on lifetime")[4], "No cap");
  assert.match(find(rows, "Result", "LTV, not capped and not discounted")[4], /^Churn is zero/);
});

test("with nothing typed the download has no curve, no segments and no odd cells", () => {
  const rows = rowsFor({});
  assert.equal(rows.findIndex((row) => row[0] === "Month"), -1);
  assert.equal(rows.findIndex((row) => row[0] === "Segment"), -1);
  assert.doesNotMatch(Csv.serialize(rows), /NaN|undefined|null|Infinity|\[object/);
});

test("a spend line or segment named like a formula is neutralized in the file", () => {
  const rows = rowsFor({
    lines: [{ name: "=HYPERLINK(\"http://bad.example\")", amount: "100", included: true }, { name: "@SUM(A1)", amount: "5", included: false }],
    customers: "1",
    segments: [{ name: "+cmd|' /C calc'!A0", spend: "1", customers: "1", arpa: "", churn: "" }, { name: "-1+1", spend: "1", customers: "1", arpa: "", churn: "" }],
  });
  const text = Csv.serialize(rows);
  assert.match(text, /Spend,"'=HYPERLINK\(""http:\/\/bad\.example""\)",100/);
  assert.match(text, /Spend,'@SUM\(A1\),5/);
  assert.match(text, /\r\n'\+cmd\|' \/C calc'!A0,1,1/);
  assert.match(text, /\r\n'-1\+1,1,1/);
  text.split("\r\n").forEach((line) => assert.doesNotMatch(line, /^[=+\-@]|,[=+@]/, line));
});

test("a negative figure is written as a number, not as text", () => {
  const rows = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "-20", churn: "5", cap: "" });
  assert.equal(find(rows, "Result", "Margin per account each month")[2], -20);
  assert.match(Csv.serialize(rows), /Result,Margin per account each month,-20,USD/);
  assert.equal(find(rows, "Result", "LTV, headline")[2], -400);
});

test("the largest inputs still write a file with no odd cells", () => {
  const rows = rowsFor({ lines: [{ amount: "1000000000000" }], customers: "1", arpa: "1000000000000", margin: "100", churn: "0.0001", expansion: "1000", cap: "600" });
  assert.doesNotMatch(Csv.serialize(rows), /NaN|undefined|null|Infinity/);
  assert.equal(rows.filter((row) => typeof row[0] === "number").length, 601);
  // No cell is in exponent form, and the largest figure is still a plain number.
  Csv.serialize(rows).split("\r\n").forEach((line) => assert.doesNotMatch(line, /\de[+-]?\d/i, line.slice(0, 80)));
  assert.match(Csv.serialize(rows), /Result,"?LTV, headline"?,\d{60,},USD/);
});

// Net revenue retention and the cohort table in the download.

test("the download holds net revenue retention, the expansion used and where each came from", () => {
  const rows = rowsFor(Sample.EXAMPLE);
  assert.deepEqual(find(rows, "Input", "Net revenue retention").slice(2, 5), ["", "percent a year", ""]);
  assert.deepEqual(find(rows, "Result", "Logo retention for a year").slice(2, 4), [76, "percent a year"]);
  assert.deepEqual(find(rows, "Result", "Expansion for a year, as used").slice(2, 5), [5, "percent a year", ""]);
  assert.deepEqual(find(rows, "Result", "Net revenue retention for a year").slice(2, 5), [79.8, "percent a year", "(1 - yearly logo churn) x (1 + yearly expansion)"]);
  const typed = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "50", churn: "20", churnUnit: "year", nrr: "110", cap: "" });
  assert.deepEqual(find(typed, "Input", "Net revenue retention").slice(2, 5), [110, "percent a year", ""]);
  assert.deepEqual(find(typed, "Result", "Expansion for a year, as used").slice(2, 5), [37.5, "percent a year", "From net revenue retention / (1 - yearly logo churn) - 1"]);
  assert.deepEqual(find(typed, "Result", "Net revenue retention for a year").slice(2, 5), [110, "percent a year", "As typed"]);
  const both = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "50", churn: "20", churnUnit: "year", nrr: "110", expansion: "5", cap: "" });
  assert.deepEqual(find(both, "Input", "Net revenue retention").slice(2, 5), [110, "percent a year", "Not used"]);
  assert.equal(find(both, "Result", "Net revenue retention for a year")[2], "");
  assert.equal(find(both, "Result", "LTV, headline")[2], "");
  assert.match(find(both, "Result", "LTV, not capped and not discounted")[4], /^Expansion and net revenue retention are both typed/);
});

test("the download holds the cohort table as plain numbers, with the row for all cohorts and the as of month", () => {
  const rows = rowsFor(Sample.EXAMPLE);
  const at = rows.findIndex((row) => row[0] === "Cohort start");
  assert.ok(at > 0);
  assert.deepEqual(rows[at].slice(0, 8), ["Cohort start", "Months elapsed", "Customers at start", "Still active", "Left", "Observed monthly churn percent", "Observed yearly churn percent", "Note"]);
  assert.deepEqual(rows[at + 1].slice(0, 8), ["2025-07", 11, 40, 30, 10, 2.5814, 26.936, ""]);
  assert.deepEqual(rows[at + 5].slice(0, 8), ["2026-03", 3, 15, 14, 1, 2.2735, 24.1165, "Started with fewer than 20 customers"]);
  assert.deepEqual(rows[at + 7].slice(0, 8), ["All cohorts", "", 233, 203, 30, 2.2954, 24.3203, "Counted as of 2026-06"]);
  const text = Csv.serialize(rows);
  assert.match(text, /\r\n2026-05,1,48,47,1,2\.0833,22\.3253,,,,\r\n/);
  // With no table there is no such section.
  assert.equal(rowsFor({ lines: [{ amount: "600" }], customers: "1" }).some((row) => row[0] === "Cohort start"), false);
});

test("hostile text pasted as a cohort table never reaches the file", () => {
  const rows = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "50", churn: "5", cohorts: "=cmd|' /C calc'!A0, 1, 1\n@SUM(1), 2, 2\n+1, 3, 3\n2026-01, 10, 9", asOf: "2026-06" });
  const text = Csv.serialize(rows);
  assert.doesNotMatch(text, /cmd|SUM|calc/);
  text.split("\r\n").forEach((line) => assert.doesNotMatch(line, /^[=+@-]|,[=+@]/, line));
  assert.ok(text.includes("\r\n2026-01,5,10,9,1,"));
});

// Early churn, contraction and billing in the download.

test("the new rows sit at the end of the inputs and at the end of the results, so no older row moves", () => {
  const rows = exampleRows();
  const items = (section) => rows.filter((row) => row[0] === section).map((row) => row[1]);
  assert.deepEqual(items("Input"), [
    "New customers won",
    "Lag between spend and wins",
    "Average revenue per account",
    "Gross margin",
    "Logo churn",
    "Expansion",
    "Net revenue retention",
    "Discount rate",
    "Cap on lifetime",
    "Early logo churn",
    "Early churn applies for",
    "Contraction",
    "Billing",
  ]);
  assert.deepEqual(items("Result").slice(0, 3), ["CAC", "Margin per account each month", "Gross margin payback"]);
  assert.deepEqual(items("Result").slice(-6), [
    "LTV to CAC",
    "Early monthly churn",
    "Contraction for a year",
    "Expansion for a year, net of contraction",
    "Cash payback, annual upfront billing",
    "Cash payback on gross margin, annual upfront billing",
  ]);
  assert.equal(items("Result").length, 23);
  // The column names and the width are what they were.
  assert.deepEqual(rows[3].slice(0, 5), ["Section", "Item", "Value", "Unit", "Note"]);
  rows.forEach((row) => assert.equal(row.length, 11));
});

test("the example's new rows: blank where nothing is typed, and the cash payback months as numbers", () => {
  const rows = exampleRows();
  assert.deepEqual(find(rows, "Input", "Early logo churn").slice(2, 5), ["", "percent a year", ""]);
  assert.deepEqual(find(rows, "Input", "Early churn applies for").slice(2, 5), ["", "months", ""]);
  assert.deepEqual(find(rows, "Input", "Contraction").slice(2, 5), ["", "percent a month", ""]);
  assert.deepEqual(find(rows, "Input", "Billing").slice(2, 5), ["annual upfront", "", "Each payment is 12 months of revenue, paid at the start of those months."]);
  assert.deepEqual(find(rows, "Result", "Cash payback, annual upfront billing").slice(2, 5), [1, "month", ""]);
  assert.deepEqual(find(rows, "Result", "Cash payback on gross margin, annual upfront billing").slice(2, 5), [13, "month", ""]);
  assert.equal(find(rows, "Result", "Early monthly churn")[2], "");
  assert.equal(find(rows, "Result", "Contraction for a year")[2], "");
});

test("the download holds the early churn, the contraction and what they come to", () => {
  const rows = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "50", churn: "20", churnUnit: "year", expansion: "10", contraction: "1", earlyChurn: "60", earlyMonths: "3", cap: "", billing: "quarter" });
  assert.deepEqual(find(rows, "Input", "Early logo churn").slice(2, 5), [60, "percent a year", ""]);
  assert.deepEqual(find(rows, "Input", "Early churn applies for").slice(2, 4), [3, "months"]);
  assert.deepEqual(find(rows, "Input", "Contraction").slice(2, 4), [1, "percent a month"]);
  assert.deepEqual(find(rows, "Result", "Early monthly churn").slice(2, 4), [7.3515, "percent a month"]);
  assert.deepEqual(find(rows, "Result", "Contraction for a year").slice(2, 4), [11.3615, "percent a year"]);
  assert.deepEqual(find(rows, "Result", "Expansion for a year, net of contraction").slice(2, 4), [-2.4977, "percent a year"]);
  assert.deepEqual(find(rows, "Result", "Net revenue retention for a year").slice(2, 5), [78.0019, "percent a year", "(1 - yearly logo churn) x (1 + yearly expansion) x (1 - yearly contraction)"]);
  assert.equal(typeof find(rows, "Result", "Cash payback, quarterly billing")[2], "number");
  const unused = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "50", churn: "5", earlyChurn: "60" });
  assert.equal(find(unused, "Input", "Early logo churn")[4], "Not used: its months are not typed");
});

test("a cash payback that is never reached is an empty cell with the reason beside it", () => {
  const rows = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "0", churn: "5", cap: "6" });
  assert.deepEqual(find(rows, "Result", "Cash payback, monthly billing").slice(2, 5), ["", "month", "Not reached within the cap of 6 months."]);
  assert.deepEqual(find(rows, "Result", "Cash payback on gross margin, monthly billing").slice(2, 5), ["", "month", "Margin per account is zero or below, so the cost is never earned back."]);
  assert.doesNotMatch(Csv.serialize(rows), /NaN|Infinity|undefined|null/);
});

test("hostile text in the new fields never reaches the file", () => {
  const rows = rowsFor({ lines: [{ amount: "600" }], customers: "1", arpa: "100", margin: "50", churn: "5", earlyChurn: "=cmd|' /C calc'!A0", earlyMonths: "@SUM(1)", contraction: "+1+1", billing: "=HYPERLINK(\"http://bad.example\")" });
  const text = Csv.serialize(rows);
  assert.doesNotMatch(text, /cmd|calc|SUM|HYPERLINK|bad\.example/);
  assert.equal(find(rows, "Input", "Billing")[2], "monthly");
});
