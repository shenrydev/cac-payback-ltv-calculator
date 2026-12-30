// Turns numbers into the words shown on the page and in the downloads.
// Pure: no DOM, no network and no use of the device's locale, so the same
// inputs give the same text everywhere.
(function (root) {
  "use strict";

  // The currencies the page offers. The code picks the sign and nothing else.
  var CURRENCIES = { USD: "$", EUR: "\u20ac", GBP: "\u00a3", CAD: "CA$", AUD: "A$" };

  function isNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function symbol(currency) {
    return Object.prototype.hasOwnProperty.call(CURRENCIES, currency) ? CURRENCIES[currency] : CURRENCIES.USD;
  }

  // From here up a number is not written out. JavaScript would print it in
  // exponent form, such as 2.1e+55, which nobody should have to read. The
  // page says "more than" the largest figure it writes in full instead.
  var LIMIT = 1e21;
  var LIMIT_TEXT = "999,999,999,999,999,999,999";

  function beyond(value) {
    return value < 0 ? "less than -" : "more than ";
  }

  function commas(digits) {
    return /^\d+$/.test(digits) ? digits.replace(/\B(?=(\d{3})+$)/g, ",") : digits;
  }

  // A number with commas between the thousands and a fixed number of
  // decimal places.
  function fixed(value, places) {
    if (!isNumber(value)) return "";
    var size = Math.abs(value);
    if (size >= LIMIT) return beyond(value) + LIMIT_TEXT;
    var text = size >= 1e15 ? String(Math.round(size)) : size.toFixed(places);
    var cut = text.indexOf(".");
    var whole = cut === -1 ? text : text.slice(0, cut);
    var rest = cut === -1 ? "" : text.slice(cut);
    var zero = /^[0.]*$/.test(text);
    return (value < 0 && !zero ? "-" : "") + commas(whole) + rest;
  }

  // A whole number, such as "1,200".
  function count(value) {
    return fixed(value, 0);
  }

  // A number with at most `places` decimal places and no trailing zeros.
  function number(value, places) {
    var text = fixed(value, places);
    return text.indexOf(".") === -1 ? text : text.replace(/\.?0+$/, "");
  }

  // An amount of money. Whole units from 1,000 up, and two decimal places
  // below that when there is a part of a unit to show.
  function money(value, currency) {
    if (!isNumber(value)) return "";
    if (Math.abs(value) >= LIMIT) return beyond(value) + symbol(currency) + LIMIT_TEXT;
    var small = Math.abs(value) < 1000 && Math.round(value * 100) !== Math.round(value) * 100;
    var text = fixed(value, small ? 2 : 0);
    return text.charAt(0) === "-" ? "-" + symbol(currency) + text.slice(1) : symbol(currency) + text;
  }

  // A percent with at most two decimal places, such as "24%" or "2.26%".
  function percent(value) {
    return isNumber(value) ? number(value, 2) + "%" : "";
  }

  // A length of time, such as "11.3 months" or "1 month".
  function months(value) {
    if (!isNumber(value)) return "";
    var text = number(value, 1);
    return text + (text === "1" ? " month" : " months");
  }

  // A ratio, such as "3.1x".
  function ratio(value) {
    return isNumber(value) ? fixed(value, 1) + "x" : "";
  }

  // A count with its noun: "1 line", "2 lines".
  function plural(value, one, many) {
    return count(value) + " " + (value === 1 ? one : many);
  }

  var api = {
    CURRENCIES: CURRENCIES,
    symbol: symbol,
    count: count,
    number: number,
    money: money,
    percent: percent,
    months: months,
    ratio: ratio,
    plural: plural,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CacLtvFormat = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
