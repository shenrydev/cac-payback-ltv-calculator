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

test("a large number is written out in digits up to the limit", () => {
  assert.equal(F.money(1e12, "USD"), "$1,000,000,000,000");
  assert.equal(F.money(1e15, "USD"), "$1,000,000,000,000,000");
  assert.equal(F.money(1e20, "USD"), "$100,000,000,000,000,000,000");
  assert.equal(F.count(123456789012345680000), "123,456,789,012,345,680,000");
});

test("a number past the limit is never written in exponent form", () => {
  const top = "999,999,999,999,999,999,999";
  assert.equal(F.money(1e21, "USD"), "more than $" + top);
  assert.equal(F.money(2.1229101183421575e55, "USD"), "more than $" + top);
  assert.equal(F.money(1e64, "CAD"), "more than CA$" + top);
  assert.equal(F.money(-1e30, "GBP"), "less than -\u00a3" + top);
  assert.equal(F.ratio(1e30), "more than " + top + "x");
  assert.equal(F.ratio(-1e30), "less than -" + top + "x");
  assert.equal(F.months(1e32), "more than " + top + " months");
  assert.equal(F.count(5e21), "more than " + top);
  assert.equal(F.number(1e25, 4), "more than " + top);
  assert.equal(F.percent(1e22), "more than " + top + "%");
  assert.equal(F.plural(1e22, "line", "lines"), "more than " + top + " lines");
  for (const value of [1e21, 1.5e21, 7e33, 1e64, 1.7e308, -1e21, -3e99]) {
    for (const text of [F.money(value, "USD"), F.count(value), F.number(value, 2), F.percent(value), F.months(value), F.ratio(value)]) {
      assert.doesNotMatch(text, /e[+-]?\d/i, text);
    }
  }
});

test("just under the limit nothing changes", () => {
  assert.equal(F.count(999999999999999900000), "999,999,999,999,999,900,000");
  assert.doesNotMatch(F.money(9.9e20, "USD"), /more than|e\+/);
});
