// Tests that the example gives the figures the page and the README show.
const test = require("node:test");
const assert = require("node:assert/strict");

const C = require("../ltv.js");
const F = require("../format.js");
const Report = require("../report.js");
const Sample = require("../sample.js");

const result = C.compute(Sample.EXAMPLE);
const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not close to ${expected}`);

test("the example is already well formed", () => {
  assert.deepEqual(C.normalize(Sample.EXAMPLE), Sample.EXAMPLE);
});

test("the example fills every input, so every part of the page shows", () => {
  assert.equal(result.ready, true);
  assert.deepEqual(result.problems, []);
  Object.values(result.errors).forEach((error) => assert.equal(error, ""));
  assert.equal(result.spend.lines.length, 5);
  assert.equal(result.segments.length, 3);
  assert.equal(result.sensitivity.rows.length, 9);
});

test("the example's CAC counts four of five lines", () => {
  // 180,000 + 240,000 + 96,000 + 24,000 = 540,000, and 540,000 / 120 = 4,500.
  assert.equal(result.spend.included, 540000);
  assert.equal(result.spend.excluded, 60000);
  assert.equal(result.main.cac, 4500);
});

test("the example's paybacks", () => {
  assert.equal(result.main.marginMonthly, 400); // 500 x 80%
  assert.equal(result.main.paybackMargin, 11.25); // 4,500 / 400
  assert.equal(result.main.paybackRevenue, 9); // 4,500 / 500
  assert.equal(result.paybackFromSpend, 13.25); // 2 + 11.25
  assert.equal(result.main.breakEven, 13);
});

test("the example's churn, lifetime and lifetime value", () => {
  near(result.churn, 0.0226102, 1e-7);
  near(result.main.lifetimeUncapped, 44.2278, 1e-4);
  near(result.main.lifetimeCapped, 33.0137, 1e-4);
  near(result.main.ltvUncapped, 21472.82, 0.01);
  near(result.main.ltvCapped, 14524.12, 0.01);
  near(result.main.ltvDiscounted, 12110.8, 0.01);
  assert.equal(result.main.ltvKind, "discounted");
  near(result.main.ratio, 2.6913, 1e-4);
});

test("the example's short answer", () => {
  assert.equal(Report.verdict(result, F), "CAC $4,500. Paid back in 11.3 months on gross margin. Lifetime value $12,111, 2.7x CAC.");
});

test("the example's segments add up to its totals", () => {
  const spend = result.segments.reduce((sum, row) => sum + row.spend, 0);
  const customers = result.segments.reduce((sum, row) => sum + row.customers, 0);
  assert.equal(spend, 540000);
  assert.equal(customers, 120);
});

test("the example's segment table", () => {
  assert.deepEqual(Report.segmentRows(result, F), [
    ["Self serve", "$90,000", "60", "$1,500", "$200", "36% a year", "9.4 months", "Month 12", "24.5 months", "$3,638", "2.4x"],
    ["Sales led", "$330,000", "45", "$7,333", "$900", "15% a year", "10.2 months", "Month 11", "41.4 months", "$27,033", "3.7x"],
    ["Partner", "$120,000", "15", "$8,000", "$700", "20% a year", "14.3 months", "Month 16", "36.5 months", "$18,657", "2.3x"],
  ]);
});

test("the example's names are plain made-up words, with no company in them", () => {
  const names = Sample.EXAMPLE.lines.map((line) => line.name).concat(Sample.EXAMPLE.segments.map((segment) => segment.name));
  names.forEach((name) => assert.match(name, /^[A-Z][a-z]+( [a-z]+){0,3}$/, name));
});
