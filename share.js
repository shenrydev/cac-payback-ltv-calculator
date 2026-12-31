// Packs the inputs into the part of a link after the "#", and reads them
// back. Browsers never send that part of an address to a server.
// Pure text in, pure data out: no DOM and no network.
//
// The format is "v=1" followed by "&key=value" pairs from a fixed list:
//   sp=Name:amount:1,...   spend lines, each name:amount:counted (required)
//   cur=USD                currency code
//   n=120                  new customers won
//   lag=2                  months between spend and wins
//   ar=500    au=m         revenue per account, per month (m) or year (y)
//   gm=80                  gross margin percent, which may be below zero
//   ch=24     cu=y         logo churn percent, per month (m) or year (y)
//   ex=5                   expansion percent per year
//   nr=110                 net revenue retention percent per year
//   dr=10                  discount rate percent per year
//   cap=60                 cap on lifetime in months. Left out means no cap.
//   cs=4      ms=5         steps for the sensitivity table
//   sg=Name:spend:customers:revenue:churn,...   segments (optional)
//   co=2026-01:40:31,...   cohort rows, each month:at start:still active (optional)
//   ao=2026-06             the month the cohort counts are as of (optional)
//   ec=6      em=3         early churn percent, in the unit of cu, and the
//                          months it holds for (optional)
//   ct=0.5                 contraction percent per month (optional)
//   bi=q                   billing: quarterly (q) or annual upfront (y). Left
//                          out means monthly, so a link from before is the same.
// The cohort rows are left out when the link would be longer than the page
// accepts, so a link is never made that the page would refuse.
// A number is plain digits with an optional decimal part, inside a fixed
// range. A name is percent encoded. Anything that is not exactly this is
// ignored whole.
(function (root) {
  "use strict";

  var VERSION = "v=1";
  // A fragment longer than this is not even looked at.
  var MAX_LENGTH = 8000;
  var MAX_LINES = 8;
  var MAX_SEGMENTS = 6;
  var MAX_COHORTS = 120;
  var MAX_NAME = 40;
  var CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"];
  var NUMBER = /^(\d{1,13}(\.\d{1,6})?)?$/;
  var SIGNED = /^(-?\d{1,13}(\.\d{1,6})?)?$/;
  var NAME = /^[A-Za-z0-9\-_.!~*'()%]{0,480}$/;
  var UNIT = /^[my]$/;
  var MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
  var WHOLE = /^\d{1,10}$/;
  var MONEY = 1e12;
  // The key in the link, the name of the value, the least and the most it may be.
  var NUMBERS = [
    ["n", "customers", 0, 1e9],
    ["lag", "lag", 0, 120],
    ["ar", "arpa", 0, MONEY],
    ["gm", "margin", -100, 100],
    ["ch", "churn", 0, 100],
    ["ex", "expansion", 0, 1000],
    ["nr", "nrr", 0, 1100],
    ["dr", "discount", 0, 1000],
    ["cap", "cap", 1, 600],
    ["cs", "churnStep", 0, 100],
    ["ms", "marginStep", 0, 100],
  ];
  // Numbers added later. They are written after the segments, so a link
  // with none of them is the same text as it always was.
  var LATER = [
    ["ec", "earlyChurn", 0, 100],
    ["em", "earlyMonths", 1, 600],
    ["ct", "contraction", 0, 100],
  ];
  // Billing as it is written in the link. Monthly is never written.
  var BILLING = { q: "quarter", y: "year" };
  var UNITS = [
    ["au", "arpaUnit"],
    ["cu", "churnUnit"],
  ];

  // The same reading of a typed number as the math uses, kept here so this
  // file stands on its own.
  function parse(value) {
    if (typeof value === "number") return isFinite(value) ? value : NaN;
    if (typeof value !== "string") return null;
    var text = value.trim();
    if (text === "") return null;
    if (text.length > 40) return NaN;
    var sign = "";
    if (text.charAt(0) === "-") {
      sign = "-";
      text = text.slice(1).trim();
    }
    text = text.replace(/^(CA\$|A\$|\$|\u20ac|\u00a3)\s?/, "").replace(/\s?%$/, "");
    if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text)) text = text.replace(/,/g, "");
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return NaN;
    return Number(sign + text);
  }

  // A typed number as it goes into the link, or "" when it is blank, not a
  // number or outside its range. Text is never copied into the link as it is.
  function number(value, min, max) {
    var parsed = parse(value);
    if (parsed === null || isNaN(parsed) || parsed < min || parsed > max) return "";
    var text = String(Math.round(parsed * 1e6) / 1e6);
    return SIGNED.test(text) ? text : "";
  }

  function cleanName(value) {
    var text = typeof value === "string" ? value : "";
    text = text.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
    if (text.length > MAX_NAME) {
      text = text.slice(0, MAX_NAME);
      var last = text.charCodeAt(text.length - 1);
      if (last >= 0xd800 && last <= 0xdbff) text = text.slice(0, -1);
      text = text.trim();
    }
    return text;
  }

  function name(value) {
    try {
      return encodeURIComponent(cleanName(value));
    } catch (error) {
      // A name with half of a character pair cannot be encoded. It is left out.
      return "";
    }
  }

  // The rows of the pasted cohort table that are well formed, as
  // "month:at start:still active". The same reading as the math uses: a
  // heading line is skipped, a line that is not exactly a month and two whole
  // numbers is left out, and so is one with more still active than at start.
  function cohortRows(text) {
    var rows = [];
    var seen = 0;
    if (typeof text !== "string") return rows;
    text.split(/\r\n?|\n/).forEach(function (line) {
      var trimmed = line.trim();
      if (trimmed === "") return;
      var cells = trimmed.split(/\s*[,;\t]\s*|\s+/);
      if (seen === 0 && !/\d/.test(cells[0])) {
        seen = -1;
        return;
      }
      if (seen === -1) seen = 0;
      seen++;
      if (seen > MAX_COHORTS || cells.length !== 3) return;
      var month = cells[0].length === 10 && /^-\d{2}$/.test(cells[0].slice(7)) ? cells[0].slice(0, 7) : cells[0];
      if (!MONTH.test(month) || !WHOLE.test(cells[1]) || !WHOLE.test(cells[2])) return;
      var atStart = Number(cells[1]);
      var active = Number(cells[2]);
      if (atStart < 1 || atStart > 1e9 || active > atStart) return;
      rows.push(month + ":" + atStart + ":" + active);
    });
    return rows;
  }

  function asOfMonth(value) {
    var text = typeof value === "string" ? value.trim() : "";
    if (text.length === 10 && /^-\d{2}$/.test(text.slice(7))) text = text.slice(0, 7);
    return MONTH.test(text) ? text : "";
  }

  // The link in two forms: without the cohort table, and with it.
  function build(state) {
    var source = state && typeof state === "object" ? state : {};
    var lines = Array.isArray(source.lines) && source.lines.length > 0 ? source.lines.slice(0, MAX_LINES) : [{}];
    var parts = [
      VERSION,
      "sp=" + lines.map(function (line) {
        var item = line && typeof line === "object" ? line : {};
        return name(item.name) + ":" + number(item.amount, 0, MONEY) + ":" + (item.included === false ? "0" : "1");
      }).join(","),
    ];
    if (CURRENCIES.indexOf(source.currency) !== -1) parts.push("cur=" + source.currency);
    NUMBERS.forEach(function (entry) {
      var text = number(source[entry[1]], entry[2], entry[3]);
      if (text !== "") parts.push(entry[0] + "=" + text);
    });
    UNITS.forEach(function (entry) {
      parts.push(entry[0] + "=" + (source[entry[1]] === "year" ? "y" : "m"));
    });
    var segments = Array.isArray(source.segments) ? source.segments.slice(0, MAX_SEGMENTS) : [];
    if (segments.length > 0) {
      parts.push("sg=" + segments.map(function (segment) {
        var item = segment && typeof segment === "object" ? segment : {};
        return [name(item.name), number(item.spend, 0, MONEY), number(item.customers, 0, 1e9), number(item.arpa, 0, MONEY), number(item.churn, 0, 100)].join(":");
      }).join(","));
    }
    LATER.forEach(function (entry) {
      var text = number(source[entry[1]], entry[2], entry[3]);
      if (text !== "") parts.push(entry[0] + "=" + text);
    });
    if (source.billing === "quarter") parts.push("bi=q");
    else if (source.billing === "year") parts.push("bi=y");
    var short = parts.join("&");
    var rows = cohortRows(source.cohorts);
    var asOf = asOfMonth(source.asOf);
    if (rows.length > 0) parts.push("co=" + rows.join(","));
    if (asOf !== "") parts.push("ao=" + asOf);
    var full = parts.join("&");
    // One more character for the "#" the page reads with it.
    return { short: short, full: full, fits: full.length + 1 <= MAX_LENGTH, cohorts: rows.length };
  }

  // `state` is the set of inputs in the shape ltv.js normalize() returns.
  // The cohort table travels only when the whole link still fits.
  function encode(state) {
    var link = build(state);
    return link.fits ? link.full : link.short;
  }

  // True when the inputs hold cohort rows that encode() leaves out.
  function leavesOutCohorts(state) {
    var link = build(state);
    return link.cohorts > 0 && !link.fits;
  }

  function readName(text) {
    if (!NAME.test(text)) return null;
    try {
      return cleanName(decodeURIComponent(text));
    } catch (error) {
      return null;
    }
  }

  // A number from the link: "" for blank, the digits when they are a plain
  // number inside the range, and null for anything else.
  function readNumber(text, min, max, pattern) {
    if (!pattern.test(text)) return null;
    if (text === "") return "";
    var value = Number(text);
    return isFinite(value) && value >= min && value <= max ? text : null;
  }

  // Returns the inputs, or null when the text is not a well formed link. A
  // leading "#" is allowed. Every number is checked against a fixed pattern
  // and range, every choice against a fixed list, and every name is cleaned
  // and cut to a fixed length.
  function decode(fragment) {
    if (typeof fragment !== "string" || fragment.length > MAX_LENGTH) return null;
    var text = fragment.charAt(0) === "#" ? fragment.slice(1) : fragment;
    var pairs = text.split("&");
    if (pairs[0] !== VERSION || pairs.length < 2 || pairs.length > 24) return null;
    var found = Object.create(null);
    for (var i = 1; i < pairs.length; i++) {
      var cut = pairs[i].indexOf("=");
      if (cut < 1) return null;
      var key = pairs[i].slice(0, cut);
      if (!/^[a-z]{1,3}$/.test(key) || key in found) return null;
      found[key] = pairs[i].slice(cut + 1);
    }
    if (!("sp" in found)) return null;

    var state = {
      currency: "USD",
      lines: [],
      customers: "",
      lag: "",
      arpa: "",
      arpaUnit: "month",
      margin: "",
      churn: "",
      churnUnit: "month",
      expansion: "",
      nrr: "",
      discount: "",
      cap: "",
      churnStep: "",
      marginStep: "",
      segments: [],
      cohorts: "",
      asOf: "",
      earlyChurn: "",
      earlyMonths: "",
      contraction: "",
      billing: "month",
    };
    var known = ["sp", "cur", "sg", "co", "ao", "bi"];

    var items = found.sp.split(",");
    if (items.length < 1 || items.length > MAX_LINES) return null;
    for (var s = 0; s < items.length; s++) {
      var fields = items[s].split(":");
      if (fields.length !== 3) return null;
      var lineName = readName(fields[0]);
      var amount = readNumber(fields[1], 0, MONEY, NUMBER);
      if (lineName === null || amount === null || !/^[01]$/.test(fields[2])) return null;
      state.lines.push({ name: lineName, amount: amount, included: fields[2] === "1" });
    }

    if ("cur" in found) {
      if (CURRENCIES.indexOf(found.cur) === -1) return null;
      state.currency = found.cur;
    }
    var numbers = NUMBERS.concat(LATER);
    for (var n = 0; n < numbers.length; n++) {
      var entry = numbers[n];
      known.push(entry[0]);
      if (!(entry[0] in found)) continue;
      var value = readNumber(found[entry[0]], entry[2], entry[3], entry[0] === "gm" ? SIGNED : NUMBER);
      if (value === null || value === "") return null;
      state[entry[1]] = value;
    }
    for (var u = 0; u < UNITS.length; u++) {
      known.push(UNITS[u][0]);
      if (!(UNITS[u][0] in found)) continue;
      if (!UNIT.test(found[UNITS[u][0]])) return null;
      state[UNITS[u][1]] = found[UNITS[u][0]] === "y" ? "year" : "month";
    }

    if ("bi" in found) {
      if (!Object.prototype.hasOwnProperty.call(BILLING, found.bi)) return null;
      state.billing = BILLING[found.bi];
    }

    if ("sg" in found) {
      var list = found.sg.split(",");
      if (list.length < 1 || list.length > MAX_SEGMENTS) return null;
      for (var g = 0; g < list.length; g++) {
        var cells = list[g].split(":");
        if (cells.length !== 5) return null;
        var segment = {
          name: readName(cells[0]),
          spend: readNumber(cells[1], 0, MONEY, NUMBER),
          customers: readNumber(cells[2], 0, 1e9, NUMBER),
          arpa: readNumber(cells[3], 0, MONEY, NUMBER),
          churn: readNumber(cells[4], 0, 100, NUMBER),
        };
        if (segment.name === null || segment.spend === null || segment.customers === null || segment.arpa === null || segment.churn === null) return null;
        state.segments.push(segment);
      }
    }

    if ("co" in found) {
      var cohorts = found.co.split(",");
      if (cohorts.length < 1 || cohorts.length > MAX_COHORTS) return null;
      var lines = [];
      for (var c = 0; c < cohorts.length; c++) {
        var cohort = cohorts[c].split(":");
        if (cohort.length !== 3 || !MONTH.test(cohort[0]) || !WHOLE.test(cohort[1]) || !WHOLE.test(cohort[2])) return null;
        var atStart = Number(cohort[1]);
        var active = Number(cohort[2]);
        if (atStart < 1 || atStart > 1e9 || active > atStart) return null;
        // Written back from the numbers, never copied from the link.
        lines.push(cohort[0] + ", " + atStart + ", " + active);
      }
      state.cohorts = lines.join("\n");
    }
    if ("ao" in found) {
      if (!MONTH.test(found.ao)) return null;
      state.asOf = found.ao;
    }

    // A key that is not on the list makes the whole link void.
    for (var k in found) if (known.indexOf(k) === -1) return null;
    return state;
  }

  var api = { VERSION: VERSION, MAX_LENGTH: MAX_LENGTH, MAX_COHORTS: MAX_COHORTS, CURRENCIES: CURRENCIES, encode: encode, decode: decode, leavesOutCohorts: leavesOutCohorts };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CacLtvShare = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
