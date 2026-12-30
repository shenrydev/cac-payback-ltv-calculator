// Tests for the number formats in format.js.
const test = require("node:test");
const assert = require("node:assert/strict");

const F = require("../format.js");

test("counts get commas between the thousands", () => {
  assert.equal(F.count(0), "0");
  assert.equal(F.count(999), "999");
  assert.equal(F.count(1000), "1,000");
  assert.equal(F.count(1234567.4), "1,234,567");
  assert.equal(F.count(-4500), "-4,500");
  assert.equal(F.count(-0.2), "0");
});

test("money is whole from 1,000 up and shows cents below that when there are any", () => {
  assert.equal(F.money(4500, "USD"), "$4,500");
  assert.equal(F.money(12110.79, "USD"), "$12,111");
  assert.equal(F.money(400, "USD"), "$400");
  assert.equal(F.money(41.6666, "USD"), "$41.67");
  assert.equal(F.money(792.5, "USD"), "$792.50");
  assert.equal(F.money(0, "USD"), "$0");
  assert.equal(F.money(-162.49, "USD"), "-$162.49");
  assert.equal(F.money(-400, "GBP"), "-\u00a3400");
  assert.equal(F.money(0.004, "USD"), "$0");
});

test("each currency has its own sign, and an unknown code falls back to the dollar", () => {
  assert.equal(F.money(10, "EUR"), "\u20ac10");
  assert.equal(F.money(10, "GBP"), "\u00a310");
  assert.equal(F.money(10, "CAD"), "CA$10");
  assert.equal(F.money(10, "AUD"), "A$10");
  assert.equal(F.money(10, "XYZ"), "$10");
  assert.equal(F.money(10, "__proto__"), "$10");
  assert.equal(F.money(10, "constructor"), "$10");
});

test("a percent has at most two decimal places and no trailing zeros", () => {
  assert.equal(F.percent(24), "24%");
  assert.equal(F.percent(2.261020693), "2.26%");
  assert.equal(F.percent(0.8), "0.8%");
  assert.equal(F.percent(0), "0%");
  assert.equal(F.percent(-20), "-20%");
  assert.equal(F.percent(100), "100%");
});

test("months have one decimal place at most, and one month is singular", () => {
  assert.equal(F.months(11.25), "11.3 months");
  assert.equal(F.months(9), "9 months");
  assert.equal(F.months(1), "1 month");
  assert.equal(F.months(0), "0 months");
  assert.equal(F.months(33.0137), "33 months");
  assert.equal(F.months(10000), "10,000 months");
});

test("a ratio always has one decimal place", () => {
  assert.equal(F.ratio(2.6913), "2.7x");
  assert.equal(F.ratio(3), "3.0x");
  assert.equal(F.ratio(0), "0.0x");
  assert.equal(F.ratio(-0.67), "-0.7x");
});

test("a number keeps the places asked for and drops trailing zeros", () => {
  assert.equal(F.number(0.24, 4), "0.24");
  assert.equal(F.number(0.5, 0), "1");
  assert.equal(F.number(12.3456, 2), "12.35");
  assert.equal(F.number(1200, 4), "1,200");
  assert.equal(F.number(100, 2), "100");
});

test("a count comes with the right noun", () => {
  assert.equal(F.plural(1, "line", "lines"), "1 line");
  assert.equal(F.plural(5, "line", "lines"), "5 lines");
  assert.equal(F.plural(0, "line", "lines"), "0 lines");
});

test("what is not a finite number is shown as nothing", () => {
  for (const value of [null, undefined, NaN, Infinity, -Infinity, "12", {}]) {
    assert.equal(F.count(value), "");
    assert.equal(F.money(value, "USD"), "");
    assert.equal(F.percent(value), "");
    assert.equal(F.months(value), "");
    assert.equal(F.ratio(value), "");
  }
});

test("a number too large to write in digits is left as it is, with no error", () => {
  assert.equal(F.money(1e12, "USD"), "$1,000,000,000,000");
  assert.equal(F.money(1e15, "USD"), "$1,000,000,000,000,000");
  assert.match(F.money(1e64, "USD"), /^\$1e\+64$/);
  assert.match(F.ratio(1e30), /x$/);
});
