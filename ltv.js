// The math: customer acquisition cost, payback, expected lifetime and
// lifetime value, with every definition spelled out. Pure: text and numbers
// in, numbers and plain sentences out. No DOM, no network, no clock.
//
// The model, per customer, month by month:
//   month 1 is paid in full. After each month a share of customers leaves
//   (monthly churn c), and the revenue of those who stay grows by the monthly
//   expansion g. So the expected margin in month t is
//     m x ((1 - c) x (1 + g))^(t - 1)        with m = revenue x gross margin.
//   The discounted variant divides month t by (1 + d)^(t - 1).
// Every figure the page shows is a sum of that series, in closed form.
// Three optional inputs change the series, and each leaves it exactly as it
// was when blank:
//   early churn      a second churn rate e for the first N months. The share
//                    that leaves after each of months 1 to N is e, and after
//                    every later month it is c.
//   contraction      a monthly rate k by which the revenue of those who stay
//                    shrinks. It is netted against expansion, so the growth
//                    the series uses is (1 + g) x (1 - k) - 1.
//   billing          monthly, quarterly or annual upfront. A payment arrives
//                    at the start of the months it covers and is the expected
//                    revenue of those months, so the total is the same and
//                    only the timing moves. Lifetime value does not change.
(function (root) {
  "use strict";

  var MAX_MONEY = 1e12;
  var MAX_CUSTOMERS = 1e9;
  // The most months the curve is ever counted over, and the largest cap.
  var MAX_MONTHS = 600;
  var MAX_LAG = 120;
  var MAX_RATE = 1000;
  // Net revenue retention is logo retention x (1 + expansion), so with
  // expansion up to 1,000 percent it can be up to 1,100 percent.
  var MAX_NRR = 1100;
  // The cohort table: the most rows it takes, the most text it reads, and
  // the size under which a cohort gets a note with its counts. The last is a
  // round number picked for this page. It is not a statistical test.
  var MAX_COHORTS = 120;
  var MAX_COHORT_TEXT = 6000;
  var SMALL_COHORT = 20;
  var MIN_MARGIN = -100;
  var MAX_LINES = 8;
  var MAX_SEGMENTS = 6;
  var MAX_NAME = 40;
  var MAX_TEXT = 40;
  // The cap the page starts with. It is a starting value to change, not advice.
  var DEFAULT_CAP = "60";
  var DEFAULT_LINE = "Sales and marketing spend";
  // How customers are billed, and how many months one payment covers.
  var BILLING = { month: 1, quarter: 3, year: 12 };
  var CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"];

  function isNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  // A typed number. Returns null for a blank, NaN for text that is not a
  // plain number, and the number otherwise. A currency sign in front, a
  // percent sign behind and commas between thousands are allowed.
  function parseNumber(value) {
    if (isNumber(value)) return value;
    if (typeof value !== "string") return null;
    var text = value.trim();
    if (text === "") return null;
    if (text.length > MAX_TEXT) return NaN;
    var sign = "";
    if (text.charAt(0) === "-") {
      sign = "-";
      text = text.slice(1).trim();
    }
    text = text.replace(/^(CA\$|A\$|\$|\u20ac|\u00a3)\s?/, "").replace(/\s?%$/, "");
    if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text)) text = text.replace(/,/g, "");
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return NaN;
    var number = Number(sign + text);
    return isFinite(number) ? number : NaN;
  }

  // Checks one typed number against its range.
  // Returns { value: number or null, error: "" or a sentence }.
  function readField(text, min, max, message) {
    var value = parseNumber(text);
    if (value === null) return { value: null, error: "" };
    if (isNaN(value) || value < min || value > max) return { value: null, error: message };
    return { value: value, error: "" };
  }

  var MONEY_ERROR = "Use a number from 0 to 1,000,000,000,000.";
  var PERCENT_ERROR = "Use a percent from 0 to 100.";

  function cleanText(value, limit) {
    var text = typeof value === "string" ? value : isNumber(value) ? String(value) : "";
    return text.length > limit ? text.slice(0, limit) : text;
  }

  // A typed name, made one line and cut to a fixed length.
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

  function unit(value) {
    return value === "year" ? "year" : "month";
  }

  function emptyState() {
    return {
      currency: "USD",
      lines: [{ name: DEFAULT_LINE, amount: "", included: true }],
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
      cap: DEFAULT_CAP,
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
  }

  // Pasted text of several lines: line breaks made alike, other control
  // characters dropped, and cut to a fixed length.
  function cleanBlock(value, limit) {
    var text = typeof value === "string" ? value : "";
    text = text.replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
    return text.length > limit ? text.slice(0, limit) : text;
  }

  // Makes any object into a well formed set of inputs: every value a short
  // string, every list within its limit, every choice from its fixed list.
  function normalize(input) {
    var source = input && typeof input === "object" ? input : {};
    var state = emptyState();
    if (CURRENCIES.indexOf(source.currency) !== -1) state.currency = source.currency;
    ["customers", "lag", "arpa", "margin", "churn", "expansion", "nrr", "discount", "churnStep", "marginStep", "asOf", "earlyChurn", "earlyMonths", "contraction"].forEach(function (key) {
      state[key] = cleanText(source[key], MAX_TEXT);
    });
    if (source.billing === "quarter" || source.billing === "year") state.billing = source.billing;
    state.cap = source.cap === undefined ? DEFAULT_CAP : cleanText(source.cap, MAX_TEXT);
    state.cohorts = cleanBlock(source.cohorts, MAX_COHORT_TEXT);
    state.arpaUnit = unit(source.arpaUnit);
    state.churnUnit = unit(source.churnUnit);
    if (Array.isArray(source.lines) && source.lines.length > 0) {
      state.lines = source.lines.slice(0, MAX_LINES).map(function (line) {
        var item = line && typeof line === "object" ? line : {};
        return { name: cleanName(item.name), amount: cleanText(item.amount, MAX_TEXT), included: item.included !== false };
      });
    }
    if (Array.isArray(source.segments)) {
      state.segments = source.segments.slice(0, MAX_SEGMENTS).map(function (segment) {
        var item = segment && typeof segment === "object" ? segment : {};
        return {
          name: cleanName(item.name),
          spend: cleanText(item.spend, MAX_TEXT),
          customers: cleanText(item.customers, MAX_TEXT),
          arpa: cleanText(item.arpa, MAX_TEXT),
          churn: cleanText(item.churn, MAX_TEXT),
        };
      });
    }
    return state;
  }

  // A yearly rate as the monthly rate that compounds to it.
  // Churn: 1 - (1 - a)^(1/12). Growth and discount: (1 + a)^(1/12) - 1.
  function monthlyChurn(annual) {
    return 1 - Math.pow(1 - annual, 1 / 12);
  }

  function annualChurn(monthly) {
    return 1 - Math.pow(1 - monthly, 12);
  }

  function monthlyGrowth(annual) {
    return Math.pow(1 + annual, 1 / 12) - 1;
  }

  // 1 + q + q^2 + ... for n terms.
  function geometric(q, n) {
    if (Math.abs(q - 1) < 1e-12) return n;
    return (1 - Math.pow(q, n)) / (1 - q);
  }

  // The sum of a series that starts at 1, is multiplied by `first` after each
  // of its first `n` terms and by `later` after every term from then on,
  // over `cap` terms, or over all of them when `cap` is null. Returns null
  // when the sum has no end.
  function twoPhase(first, n, later, cap) {
    var head = geometric(first, cap === null ? n : Math.min(n, cap));
    if (cap !== null && cap <= n) return head;
    var start = Math.pow(first, n);
    if (cap !== null) return head + start * geometric(later, cap - n);
    // Nothing is left after the first terms, so the rest adds nothing.
    if (start === 0) return head;
    return later < 1 ? head + start / (1 - later) : null;
  }

  // The first month in which the cash collected so far reaches `cac`.
  // `earned` is what has been earned by the end of each month. A payment
  // arrives at the start of months 1, 1 + every, 1 + 2 x every and so on,
  // and is what is earned over the months it covers.
  function cashMonth(earned, cac, every, horizon) {
    for (var t = 1; t <= horizon; t += every) {
      if (earned[Math.min(t + every - 1, horizon)] >= cac * (1 - 1e-12)) return t;
    }
    return null;
  }

  var NO_CUSTOMERS = "No customers were won, so there is nothing to divide the spend by.";
  var NO_MARGIN = "Margin per account is zero or below, so the cost is never earned back.";
  var NO_REVENUE = "Revenue per account is zero, so the cost is never earned back.";
  var UNBOUNDED_CHURN = "Churn is zero, so the lifetime has no end. Set a cap on lifetime to get a figure.";
  var UNBOUNDED_GROWTH =
    "Expansion is as large as churn or larger, so lifetime value grows without bound. Set a cap on lifetime to get a figure.";
  var UNBOUNDED_DISCOUNT =
    "Expansion is as large as churn and the discount rate together, or larger, so lifetime value grows without bound even when discounted. Set a cap on lifetime to get a figure.";
  var EITHER =
    "Expansion and net revenue retention are both typed. They are two ways to give the same number, so the page takes one or the other. Clear one of them to get lifetime value and the curve.";
  var ZERO_CAC = "CAC is zero, so there is no ratio.";

  // Every figure for one set of numbers. Any of them may be null, which
  // means not typed yet.
  //   spend, customers           what was spent and how many were won
  //   arpa                       revenue per account per month
  //   margin                     gross margin, in percent
  //   churn, growth, discount    monthly rates as fractions (discount may be null)
  //   cap                        whole months, or null for no cap
  //   early, earlyMonths         the monthly churn of the first months as a
  //                              fraction and how many months it holds for.
  //                              Both null or left out for one churn rate.
  //   billing                    months one payment covers: 1, 3 or 12.
  //                              Left out means 1.
  //   blocked                    "" or the reason lifetime value and the curve
  //                              are not worked out at all
  // A figure that cannot be worked out is null and comes with a reason, which
  // is "" when a number is simply missing.
  function metrics(p) {
    var out = {
      cac: null,
      cacReason: "",
      marginMonthly: null,
      paybackMargin: null,
      paybackMarginReason: "",
      paybackMarginPastCap: false,
      paybackRevenue: null,
      paybackRevenueReason: "",
      paybackRevenuePastCap: false,
      lifetimeUncapped: null,
      lifetimeCapped: null,
      lifetime: null,
      lifetimeReason: "",
      ltvUncapped: null,
      ltvUncappedReason: "",
      ltvCapped: null,
      ltvDiscounted: null,
      ltvDiscountedReason: "",
      ltv: null,
      ltvKind: null,
      ltvReason: "",
      ratio: null,
      ratioReason: "",
      breakEven: null,
      breakEvenReason: "",
      horizon: p.cap === null ? MAX_MONTHS : p.cap,
      curve: null,
      blocked: false,
      // Cash payback: the first month where the cash collected from one
      // customer reaches CAC, and the same with each payment x gross margin.
      cashRevenue: null,
      cashRevenueReason: "",
      cashMargin: null,
      cashMarginReason: "",
    };
    var growth = p.growth === null ? 0 : p.growth;
    var billing = p.billing === 3 || p.billing === 12 ? p.billing : 1;
    // Two churn rates only when both the early rate and its months are given.
    var early = isNumber(p.early) && isNumber(p.earlyMonths) && p.earlyMonths >= 1 ? p.early : null;
    var earlyMonths = early === null ? 0 : p.earlyMonths;

    if (p.spend !== null && p.customers !== null) {
      if (p.customers === 0) out.cacReason = NO_CUSTOMERS;
      else out.cac = p.spend / p.customers;
    }
    if (p.arpa !== null && p.margin !== null) out.marginMonthly = (p.arpa * p.margin) / 100;

    if (out.cac !== null && out.marginMonthly !== null) {
      if (out.cac === 0) out.paybackMargin = 0;
      else if (out.marginMonthly <= 0) out.paybackMarginReason = NO_MARGIN;
      else out.paybackMargin = out.cac / out.marginMonthly;
      out.paybackMarginPastCap = out.paybackMargin !== null && p.cap !== null && out.paybackMargin > p.cap;
    }
    if (out.cac !== null && p.arpa !== null) {
      if (out.cac === 0) out.paybackRevenue = 0;
      else if (p.arpa === 0) out.paybackRevenueReason = NO_REVENUE;
      else out.paybackRevenue = out.cac / p.arpa;
      out.paybackRevenuePastCap = out.paybackRevenue !== null && p.cap !== null && out.paybackRevenue > p.cap;
    }

    if (p.churn !== null && early !== null) {
      out.lifetimeUncapped = twoPhase(1 - early, earlyMonths, 1 - p.churn, null);
      if (p.cap !== null) out.lifetimeCapped = twoPhase(1 - early, earlyMonths, 1 - p.churn, p.cap);
      out.lifetime = p.cap !== null ? out.lifetimeCapped : out.lifetimeUncapped;
      if (out.lifetime === null) out.lifetimeReason = UNBOUNDED_CHURN;
    } else if (p.churn !== null) {
      if (p.churn > 0) out.lifetimeUncapped = 1 / p.churn;
      if (p.cap !== null) out.lifetimeCapped = geometric(1 - p.churn, p.cap);
      out.lifetime = p.cap !== null ? out.lifetimeCapped : out.lifetimeUncapped;
      if (out.lifetime === null) out.lifetimeReason = UNBOUNDED_CHURN;
    }

    if (out.marginMonthly !== null && p.churn !== null && p.blocked) {
      // Expansion was given two ways at once. Nothing that needs it is shown.
      out.blocked = true;
      out.ltvKind = p.discount !== null ? "discounted" : p.cap !== null ? "capped" : "uncapped";
      out.ltvReason = p.blocked;
      out.ltvUncappedReason = p.blocked;
      if (p.discount !== null) out.ltvDiscountedReason = p.blocked;
      if (out.cac !== null) {
        out.breakEvenReason = p.blocked;
        out.cashRevenueReason = p.blocked;
        out.cashMarginReason = p.blocked;
      }
    } else if (out.marginMonthly !== null && p.churn !== null) {
      // What one month's expected margin is, as a share of the month before.
      var keep = (1 - p.churn) * (1 + growth);
      // The same for the first months, when they have a churn of their own.
      var keepEarly = early === null ? keep : (1 - early) * (1 + growth);
      var unboundedReason = p.churn === 0 && growth === 0 ? UNBOUNDED_CHURN : UNBOUNDED_GROWTH;
      if (early !== null) {
        var plain = twoPhase(keepEarly, earlyMonths, keep, null);
        if (plain !== null) out.ltvUncapped = out.marginMonthly * plain;
        else out.ltvUncappedReason = unboundedReason;
        if (p.cap !== null) out.ltvCapped = out.marginMonthly * twoPhase(keepEarly, earlyMonths, keep, p.cap);
        if (p.discount !== null) {
          var reduced = twoPhase(keepEarly / (1 + p.discount), earlyMonths, keep / (1 + p.discount), p.cap);
          if (reduced !== null) out.ltvDiscounted = out.marginMonthly * reduced;
          else out.ltvDiscountedReason = p.discount > 0 ? UNBOUNDED_DISCOUNT : unboundedReason;
        }
      } else {
        if (keep < 1) out.ltvUncapped = out.marginMonthly / (1 - keep);
        else out.ltvUncappedReason = unboundedReason;
        if (p.cap !== null) out.ltvCapped = out.marginMonthly * geometric(keep, p.cap);
        if (p.discount !== null) {
          var kept = keep / (1 + p.discount);
          if (p.cap !== null) out.ltvDiscounted = out.marginMonthly * geometric(kept, p.cap);
          // With no cap the discounted sum has an end whenever each discounted
          // month is worth less than the one before, even if the plain sum has none.
          else if (kept < 1) out.ltvDiscounted = out.marginMonthly / (1 - kept);
          else out.ltvDiscountedReason = p.discount > 0 ? UNBOUNDED_DISCOUNT : unboundedReason;
        }
      }
      // The headline uses every input that was given.
      if (p.discount !== null) {
        out.ltv = out.ltvDiscounted;
        out.ltvKind = "discounted";
        out.ltvReason = out.ltvDiscountedReason;
      } else if (p.cap !== null) {
        out.ltv = out.ltvCapped;
        out.ltvKind = "capped";
      } else {
        out.ltv = out.ltvUncapped;
        out.ltvKind = "uncapped";
        out.ltvReason = out.ltvUncappedReason;
      }

      // The curve: what one customer has brought in, in margin, by the end
      // of each month. Not discounted. `revenue` is the same before margin.
      var curve = [0];
      var revenue = [0];
      var total = 0;
      var totalRevenue = 0;
      var month = out.marginMonthly;
      var monthRevenue = p.arpa;
      for (var t = 1; t <= out.horizon; t++) {
        total += month;
        totalRevenue += monthRevenue;
        curve.push(total);
        revenue.push(totalRevenue);
        var step = t <= earlyMonths ? keepEarly : keep;
        month *= step;
        monthRevenue *= step;
      }
      out.curve = curve;
      if (out.cac !== null) {
        if (out.cac === 0) out.breakEven = 0;
        else if (out.marginMonthly <= 0) out.breakEvenReason = NO_MARGIN;
        else {
          for (var b = 1; b <= out.horizon; b++) {
            if (curve[b] >= out.cac * (1 - 1e-12)) {
              out.breakEven = b;
              break;
            }
          }
          if (out.breakEven === null)
            out.breakEvenReason =
              p.cap !== null
                ? "Not reached within the cap of " + p.cap + " months."
                : "Not reached within " + MAX_MONTHS + " months, the most this tool counts.";
        }
        // Cash payback. With monthly billing the margin figure is the
        // break-even month, because each payment is one month's margin.
        var notReached =
          p.cap !== null
            ? "Not reached within the cap of " + p.cap + " months."
            : "Not reached within " + MAX_MONTHS + " months, the most this tool counts.";
        if (out.cac === 0) {
          out.cashRevenue = 0;
          out.cashMargin = 0;
        } else {
          if (p.arpa === 0) out.cashRevenueReason = NO_REVENUE;
          else {
            out.cashRevenue = cashMonth(revenue, out.cac, billing, out.horizon);
            if (out.cashRevenue === null) out.cashRevenueReason = notReached;
          }
          if (out.marginMonthly <= 0) out.cashMarginReason = NO_MARGIN;
          else {
            out.cashMargin = cashMonth(curve, out.cac, billing, out.horizon);
            if (out.cashMargin === null) out.cashMarginReason = notReached;
          }
        }
      }
    }

    if (out.ltv !== null && out.cac !== null) {
      if (out.cac === 0) out.ratioReason = ZERO_CAC;
      else out.ratio = out.ltv / out.cac;
    }
    return out;
  }

  // The spend lines: which are counted in CAC and which are left out.
  function readSpend(lines) {
    var errors = [];
    var items = [];
    var included = 0;
    var excluded = 0;
    var typed = 0;
    var counted = 0;
    lines.forEach(function (line, index) {
      var field = readField(line.amount, 0, MAX_MONEY, MONEY_ERROR);
      errors.push(field.error);
      var name = line.name === "" ? "Line " + (index + 1) : line.name;
      items.push({ name: name, amount: field.value, included: line.included });
      if (field.value === null) return;
      typed++;
      if (line.included) {
        included += field.value;
        counted++;
      } else excluded += field.value;
    });
    var reason = "";
    if (typed > 0 && counted === 0) reason = "No spend line is counted in CAC. Tick at least one.";
    return {
      lines: items,
      errors: errors,
      typed: typed,
      counted: counted,
      included: counted > 0 ? included : null,
      excluded: excluded,
      total: included + excluded,
      reason: reason,
    };
  }

  // A month written as YYYY-MM, or as a date that starts that way. Returns
  // the month as a count of months, or null.
  var MONTH = /^(\d{4})-(0[1-9]|1[0-2])(-\d{2})?$/;
  function monthIndex(text) {
    var found = MONTH.exec(text);
    return found ? Number(found[1]) * 12 + Number(found[2]) - 1 : null;
  }

  // The monthly rate that takes `atStart` customers down to `active` in
  // `months` months: 1 - (active / atStart)^(1 / months).
  function observedChurn(atStart, active, months) {
    return 1 - Math.pow(active / atStart, 1 / months);
  }

  // The one monthly rate that, applied to every cohort for its own months,
  // leaves the same total still active. Found by halving the range 0 to 1,
  // because what is left only ever falls as the rate rises.
  function pooledChurn(rows) {
    var active = 0;
    var atStart = 0;
    rows.forEach(function (row) {
      active += row.active;
      atStart += row.atStart;
    });
    if (active >= atStart) return 0;
    if (active === 0) return 1;
    var low = 0;
    var high = 1;
    for (var i = 0; i < 200; i++) {
      var middle = (low + high) / 2;
      var left = 0;
      for (var r = 0; r < rows.length; r++) left += rows[r].atStart * Math.pow(1 - middle, rows[r].months);
      if (left > active) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  // The figure the page types into a churn field when asked: percent a month.
  function percentText(rate) {
    return String(Math.round(rate * 1e6) / 1e4);
  }

  // An early and a later monthly rate from cohorts of different ages.
  // `months` is how long the early rate holds for, and it is the user's.
  // The early rate is the one rate that fits the cohorts no older than that.
  // The later rate is then the one that, after `months` at the early rate,
  // leaves the older cohorts with the total they still have. Returns
  // { split: the two rates or null, reason: "" or why there are not two }.
  function splitChurn(rows, months) {
    if (months === null || months === undefined)
      return { split: null, reason: "Type how many months the early churn applies for, and the page will look for an early and a later rate in this table." };
    var words = months === 1 ? "1 month" : months + " months";
    var young = rows.filter(function (row) {
      return row.months <= months;
    });
    var old = rows.filter(function (row) {
      return row.months > months;
    });
    if (young.length === 0)
      return { split: null, reason: "Every cohort is older than " + words + ", so the table cannot tell the early rate from the later one. It needs a cohort that is " + words + " old or younger." };
    if (old.length === 0)
      return { split: null, reason: "No cohort is older than " + words + ", so the table cannot show a later rate. It needs a cohort that is older than that." };
    var early = pooledChurn(young);
    var kept = Math.pow(1 - early, months);
    var active = 0;
    var most = 0;
    old.forEach(function (row) {
      active += row.active;
      most += row.atStart * kept;
    });
    if (most === 0)
      return { split: null, reason: "Nobody is left in the cohorts that are " + words + " old or younger, so the table cannot show a later rate." };
    if (active > most * (1 + 1e-9))
      return {
        split: null,
        reason: "The older cohorts kept more customers than the early rate of the younger ones allows, so two steady rates do not fit this table. The single rate above still stands.",
      };
    var later;
    if (active === 0) later = 1;
    // The early rate is found by halving, so it is a hair off. Within that hair, nobody else left.
    else if (active >= most * (1 - 1e-9)) later = 0;
    else {
      var low = 0;
      var high = 1;
      for (var i = 0; i < 200; i++) {
        var middle = (low + high) / 2;
        var left = 0;
        for (var r = 0; r < old.length; r++) left += old[r].atStart * kept * Math.pow(1 - middle, old[r].months - months);
        if (left > active) low = middle;
        else high = middle;
      }
      later = (low + high) / 2;
    }
    return {
      split: {
        months: months,
        early: early,
        later: later,
        earlyAnnual: annualChurn(early),
        laterAnnual: annualChurn(later),
        young: young.length,
        old: old.length,
        percentEarly: percentText(early),
        percentLater: percentText(later),
      },
      reason: "",
    };
  }

  // The cohort table. Each line is: start month, customers at start,
  // customers still active. `asOfText` is the month the counts are as of.
  // The text is only ever read here, cell by cell, against fixed patterns.
  // No part of it is put into a message. `earlyMonths` is the whole number of
  // months the early churn holds for, or null. With it the table is also
  // asked for an early and a later rate.
  function readCohorts(text, asOfText, earlyMonths) {
    var out = { typed: false, rows: [], problems: [], extra: 0, asOf: null, asOfError: "", overall: null, split: null, splitReason: "" };
    var asOfTyped = asOfText.trim();
    var asOf = asOfTyped === "" ? null : monthIndex(asOfTyped);
    if (asOfTyped !== "" && asOf === null) out.asOfError = "Use a month written as YYYY-MM, such as 2026-06.";
    if (asOf !== null) out.asOf = asOfTyped.slice(0, 7);

    var read = [];
    var seen = 0;
    text.split("\n").forEach(function (line, index) {
      var trimmed = line.trim();
      if (trimmed === "") return;
      var cells = trimmed.split(/\s*[,;\t]\s*|\s+/);
      // A first line with no digit in its first cell is a heading.
      if (seen === 0 && !/\d/.test(cells[0])) {
        seen = -1;
        return;
      }
      if (seen === -1) seen = 0;
      seen++;
      if (seen > MAX_COHORTS) {
        out.extra++;
        return;
      }
      var at = "Line " + (index + 1) + ": ";
      var month = cells.length === 3 ? monthIndex(cells[0]) : null;
      if (month === null || !/^\d{1,10}$/.test(cells[1]) || !/^\d{1,10}$/.test(cells[2])) {
        out.problems.push(at + "cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.");
        return;
      }
      var atStart = Number(cells[1]);
      var active = Number(cells[2]);
      if (atStart < 1 || atStart > MAX_CUSTOMERS) out.problems.push(at + "customers at start must be from 1 to 1,000,000,000.");
      else if (active > atStart) out.problems.push(at + "more customers are still active than there were at the start.");
      else read.push({ line: index + 1, start: cells[0].slice(0, 7), month: month, atStart: atStart, active: active });
    });
    out.typed = read.length > 0 || out.problems.length > 0 || out.extra > 0;
    if (out.extra > 0)
      out.problems.push("Only the first " + MAX_COHORTS + " rows are used. " + out.extra + (out.extra === 1 ? " more row was" : " more rows were") + " left out.");
    if (read.length > 0 && asOf === null && out.asOfError === "")
      out.asOfError = "Type the month the counts are as of, written as YYYY-MM. The page never reads today's date.";
    if (asOf === null) return out;

    read.forEach(function (row) {
      var months = asOf - row.month;
      if (months < 0) out.problems.push("Line " + row.line + ": the cohort starts after the as of month.");
      else if (months === 0) out.problems.push("Line " + row.line + ": the cohort starts in the as of month, so no time has passed.");
      else {
        var churn = observedChurn(row.atStart, row.active, months);
        out.rows.push({
          line: row.line,
          start: row.start,
          months: months,
          atStart: row.atStart,
          active: row.active,
          left: row.atStart - row.active,
          churn: churn,
          annual: annualChurn(churn),
          small: row.atStart < SMALL_COHORT,
          // The rate with one more and with one fewer customer still active.
          churnLow: observedChurn(row.atStart, Math.min(row.atStart, row.active + 1), months),
          churnHigh: observedChurn(row.atStart, Math.max(0, row.active - 1), months),
        });
      }
    });
    if (out.rows.length > 0) {
      var pooled = pooledChurn(out.rows);
      var atStart = 0;
      var active = 0;
      out.rows.forEach(function (row) {
        atStart += row.atStart;
        active += row.active;
      });
      out.overall = {
        cohorts: out.rows.length,
        atStart: atStart,
        active: active,
        left: atStart - active,
        churn: pooled,
        annual: annualChurn(pooled),
        // The figure the page puts in the churn field when asked: percent a month.
        percent: percentText(pooled),
      };
      var two = splitChurn(out.rows, earlyMonths);
      out.split = two.split;
      out.splitReason = two.reason;
    }
    return out;
  }

  function compute(input) {
    var state = normalize(input);
    var errors = {};
    function field(key, min, max, message) {
      var read = readField(state[key], min, max, message);
      errors[key] = read.error;
      return read.value;
    }

    var spend = readSpend(state.lines);
    var customers = field("customers", 0, MAX_CUSTOMERS, "Use a number from 0 to 1,000,000,000.");
    var lag = field("lag", 0, MAX_LAG, "Use a number of months from 0 to " + MAX_LAG + ".");
    var arpaTyped = field("arpa", 0, MAX_MONEY, MONEY_ERROR);
    var margin = field("margin", MIN_MARGIN, 100, "Use a percent from -100 to 100.");
    var churnTyped = field("churn", 0, 100, PERCENT_ERROR);
    var expansion = field("expansion", 0, MAX_RATE, "Use a percent from 0 to 1,000.");
    var nrrTyped = field("nrr", 0, MAX_NRR, "Use a percent from 0 to 1,100.");
    var discountTyped = field("discount", 0, MAX_RATE, "Use a percent from 0 to 1,000.");
    var cap = field("cap", 1, MAX_MONTHS, "Use a whole number of months from 1 to " + MAX_MONTHS + ".");
    if (cap !== null && Math.floor(cap) !== cap) {
      cap = null;
      errors.cap = "Use a whole number of months from 1 to " + MAX_MONTHS + ".";
    }
    var earlyTyped = field("earlyChurn", 0, 100, PERCENT_ERROR);
    var earlyMonths = field("earlyMonths", 1, MAX_MONTHS, "Use a whole number of months from 1 to " + MAX_MONTHS + ".");
    if (earlyMonths !== null && Math.floor(earlyMonths) !== earlyMonths) {
      earlyMonths = null;
      errors.earlyMonths = "Use a whole number of months from 1 to " + MAX_MONTHS + ".";
    }
    // An early rate with no months to hold for is not used, and the page says so.
    if (earlyTyped !== null && earlyMonths === null && errors.earlyMonths === "")
      errors.earlyMonths = "Type how many months the early churn applies for. Until then the page uses the one churn rate.";
    var contractionTyped = field("contraction", 0, 100, PERCENT_ERROR);
    var churnStep = field("churnStep", 0, 100, "Use a step above 0, up to 100.");
    var marginStep = field("marginStep", 0, 100, "Use a step above 0, up to 100.");
    if (churnStep === 0) {
      churnStep = null;
      errors.churnStep = "Use a step above 0, up to 100.";
    }
    if (marginStep === 0) {
      marginStep = null;
      errors.marginStep = "Use a step above 0, up to 100.";
    }

    var yearlyArpa = state.arpaUnit === "year";
    var yearlyChurn = state.churnUnit === "year";
    function toMonthlyArpa(value) {
      return value === null ? null : yearlyArpa ? value / 12 : value;
    }
    function toMonthlyChurn(percent) {
      return percent === null ? null : yearlyChurn ? monthlyChurn(percent / 100) : percent / 100;
    }
    var arpa = toMonthlyArpa(arpaTyped);
    var churn = toMonthlyChurn(churnTyped);
    // Churn for a year: as typed, or the monthly figure compounded.
    var churnAnnual = churn === null ? null : yearlyChurn ? churnTyped / 100 : annualChurn(churn);
    // The early churn is typed in the same unit as the churn. It is used
    // only when its months are typed too.
    var earlyUsed = earlyTyped !== null && earlyMonths !== null;
    var early = earlyUsed ? toMonthlyChurn(earlyTyped) : null;
    var earlyAnnual = early === null ? null : yearlyChurn ? earlyTyped / 100 : annualChurn(early);
    // Contraction is typed per month. For a year it compounds.
    var contraction = contractionTyped === null ? null : contractionTyped / 100;
    var contractionAnnual = contraction === null ? null : 1 - Math.pow(1 - contraction, 12);
    // What is left of each unit of revenue after a year of contraction.
    var shrink = contractionAnnual === null ? 1 : 1 - contractionAnnual;

    // Expansion can be typed, or worked out from a typed net revenue
    // retention: NRR = (1 - yearly churn) x (1 + yearly expansion). It is one
    // or the other. `expansionUsed` is percent a year and may be below zero.
    // With contraction typed, NRR = (1 - yearly churn) x (1 + yearly
    // expansion) x (1 - yearly contraction), and a typed NRR is turned back
    // the same way. The churn here is the later one when there are two.
    var expansionUsed = expansion;
    var expansionFrom = expansion === null ? "none" : "typed";
    var blocked = "";
    if (expansion !== null && nrrTyped !== null) {
      expansionUsed = null;
      expansionFrom = "both";
      blocked = EITHER;
      errors.expansion = "Net revenue retention is typed too. Clear one of the two.";
      errors.nrr = "Expansion is typed too. Clear one of the two.";
    } else if (nrrTyped !== null) {
      expansionFrom = "nrr";
      if (churnAnnual !== null) {
        if (churnAnnual >= 1) {
          expansionFrom = "unusable";
          errors.nrr = "At 100% churn nobody stays, so this says nothing about expansion. It is not used.";
        } else if (shrink <= 0) {
          expansionFrom = "unusable";
          errors.nrr = "At 100% contraction nothing is left to grow, so this says nothing about expansion. It is not used.";
        } else {
          var implied = contraction === null ? (nrrTyped / 100 / (1 - churnAnnual) - 1) * 100 : (nrrTyped / 100 / (1 - churnAnnual) / shrink - 1) * 100;
          // Keeps a figure such as 110 / 0.8 from leaving a long tail of digits.
          implied = Math.max(-100, Math.round(implied * 1e9) / 1e9);
          if (implied > MAX_RATE) {
            expansionFrom = "unusable";
            errors.nrr =
              contraction === null
                ? "With this churn, that means expansion above 1,000% a year, which is more than this tool takes. It is not used."
                : "With this churn and contraction, that means expansion above 1,000% a year, which is more than this tool takes. It is not used.";
          } else expansionUsed = implied;
        }
      }
    }
    var growth = expansionUsed === null ? null : monthlyGrowth(expansionUsed / 100);
    // What the revenue of a customer who stays does each month, with
    // contraction netted against expansion: (1 + g) x (1 - k) - 1.
    var growthNet = contraction === null ? growth : (1 + (growth === null ? 0 : growth)) * (1 - contraction) - 1;
    // The same for a year, in percent: (1 + expansion) x (1 - contraction) - 1.
    var expansionNet = null;
    if (contraction !== null && expansionFrom !== "both" && expansionFrom !== "unusable" && !(expansionFrom === "nrr" && expansionUsed === null))
      expansionNet = ((1 + (expansionUsed === null ? 0 : expansionUsed) / 100) * shrink - 1) * 100;
    // Net revenue retention for a year, as a fraction.
    var nrr = null;
    if (churnAnnual !== null && expansionFrom !== "both" && expansionFrom !== "unusable") {
      if (expansionFrom === "nrr") nrr = nrrTyped / 100;
      else {
        nrr = (1 - churnAnnual) * (1 + (expansionUsed === null ? 0 : expansionUsed) / 100);
        if (contraction !== null) nrr *= shrink;
      }
    }

    var billing = BILLING[state.billing];
    var cohorts = readCohorts(state.cohorts, state.asOf, earlyMonths);
    errors.asOf = cohorts.asOfError;
    errors.cohorts = cohorts.problems.slice(0, 4).join(" ");
    if (cohorts.problems.length > 4) errors.cohorts += " And " + (cohorts.problems.length - 4) + " more.";
    var discount = discountTyped === null ? null : monthlyGrowth(discountTyped / 100);

    var main = metrics({
      spend: spend.included,
      customers: customers,
      arpa: arpa,
      margin: margin,
      churn: churn,
      growth: growthNet,
      discount: discount,
      cap: cap,
      early: early,
      earlyMonths: earlyUsed ? earlyMonths : null,
      billing: billing,
      blocked: blocked,
    });
    if (main.cacReason === "" && spend.reason !== "") main.cacReason = spend.reason;

    // What is still missing, in the order of the page.
    var problems = [];
    if (spend.typed === 0) problems.push("Type the sales and marketing spend for the period.");
    else if (spend.reason !== "") problems.push(spend.reason);
    if (customers === null) problems.push("Type the new customers won in the period.");
    if (arpa === null) problems.push("Type the average revenue per account.");
    if (margin === null) problems.push("Type the gross margin.");
    if (churn === null) problems.push("Type the churn.");

    // Sensitivity: the same numbers with churn and margin moved by the
    // steps typed in. Churn moves in the unit it was typed in.
    var sensitivity = null;
    var skipped = 0;
    if ((churnStep !== null || marginStep !== null) && churnTyped !== null && margin !== null) {
      var moves = [-1, 0, 1];
      var rows = [];
      (churnStep === null ? [0] : moves).forEach(function (dc) {
        (marginStep === null ? [0] : moves).forEach(function (dm) {
          var churnPercent = churnTyped + dc * (churnStep === null ? 0 : churnStep);
          var marginPercent = margin + dm * (marginStep === null ? 0 : marginStep);
          // Keeps a step such as 0.1 from leaving a long tail of digits.
          churnPercent = Math.round(churnPercent * 1e6) / 1e6;
          marginPercent = Math.round(marginPercent * 1e6) / 1e6;
          if (churnPercent < 0 || churnPercent > 100 || marginPercent < MIN_MARGIN || marginPercent > 100) {
            skipped++;
            return;
          }
          rows.push({
            churn: churnPercent,
            margin: marginPercent,
            base: dc === 0 && dm === 0,
            metrics: metrics({
              spend: spend.included,
              customers: customers,
              arpa: arpa,
              margin: marginPercent,
              churn: toMonthlyChurn(churnPercent),
              growth: growthNet,
              discount: discount,
              cap: cap,
              early: early,
              earlyMonths: earlyUsed ? earlyMonths : null,
              billing: billing,
              blocked: blocked,
            }),
          });
        });
      });
      sensitivity = { rows: rows, skipped: skipped, churnStep: churnStep, marginStep: marginStep };
    }

    // Segments: each row's own spend and customers, with its own revenue and
    // churn when typed and the overall figure when not. A row left wholly
    // blank is skipped.
    var segments = [];
    var segmentErrors = [];
    state.segments.forEach(function (row, index) {
      var read = {
        spend: readField(row.spend, 0, MAX_MONEY, MONEY_ERROR),
        customers: readField(row.customers, 0, MAX_CUSTOMERS, "Use a number from 0 to 1,000,000,000."),
        arpa: readField(row.arpa, 0, MAX_MONEY, MONEY_ERROR),
        churn: readField(row.churn, 0, 100, PERCENT_ERROR),
      };
      var bad = [];
      ["spend", "customers", "arpa", "churn"].forEach(function (key) {
        if (read[key].error !== "") bad.push(key);
      });
      segmentErrors.push(bad);
      var blank = row.name === "" && row.spend.trim() === "" && row.customers.trim() === "" && row.arpa.trim() === "" && row.churn.trim() === "";
      if (blank) return;
      var ownArpa = read.arpa.value !== null;
      var ownChurn = read.churn.value !== null;
      var segmentArpa = ownArpa ? toMonthlyArpa(read.arpa.value) : arpa;
      var churnPercent = ownChurn ? read.churn.value : churnTyped;
      segments.push({
        index: index,
        name: row.name === "" ? "Segment " + (index + 1) : row.name,
        spend: read.spend.value,
        customers: read.customers.value,
        arpa: segmentArpa,
        ownArpa: ownArpa,
        churnPercent: churnPercent,
        ownChurn: ownChurn,
        metrics: metrics({
          spend: read.spend.value,
          customers: read.customers.value,
          arpa: segmentArpa,
          margin: margin,
          churn: toMonthlyChurn(churnPercent),
          growth: growthNet,
          discount: discount,
          cap: cap,
          early: early,
          earlyMonths: earlyUsed ? earlyMonths : null,
          billing: billing,
          blocked: blocked,
        }),
      });
    });

    return {
      state: state,
      currency: state.currency,
      errors: errors,
      lineErrors: spend.errors,
      segmentErrors: segmentErrors,
      spend: spend,
      customers: customers,
      lag: lag,
      arpaTyped: arpaTyped,
      arpaUnit: state.arpaUnit,
      arpa: arpa,
      margin: margin,
      churnTyped: churnTyped,
      churnUnit: state.churnUnit,
      churn: churn,
      churnAnnual: churnAnnual,
      expansion: expansion,
      // Expansion as the math uses it, in percent a year, and where it came
      // from: "typed", "nrr", "none", "both" (refused) or "unusable".
      expansionUsed: expansionUsed,
      expansionFrom: expansionFrom,
      nrrTyped: nrrTyped,
      nrr: nrr,
      growth: growth,
      discountTyped: discountTyped,
      discount: discount,
      cap: cap,
      main: main,
      // Months from the spend to the month it is earned back.
      paybackFromSpend: lag !== null && lag > 0 && main.paybackMargin !== null && !main.paybackMarginPastCap ? lag + main.paybackMargin : null,
      problems: problems,
      ready: problems.length === 0,
      sensitivity: sensitivity,
      segments: segments,
      cohorts: cohorts,
      // The early churn: as typed, as a monthly fraction, for a year, and the
      // months it holds for. `earlyUsed` is false until both are typed, and
      // then the page has one churn rate.
      earlyTyped: earlyTyped,
      early: early,
      earlyAnnual: earlyAnnual,
      earlyMonths: earlyMonths,
      earlyUsed: earlyUsed,
      // Contraction: percent a month as typed, the monthly fraction, the
      // fraction for a year, the monthly growth with it netted off, and the
      // net expansion for a year in percent.
      contractionTyped: contractionTyped,
      contraction: contraction,
      contractionAnnual: contractionAnnual,
      growthNet: growthNet,
      expansionNet: expansionNet,
      // How customers are billed, and the months one payment covers.
      billing: state.billing,
      billingMonths: billing,
    };
  }

  var api = {
    MAX_MONEY: MAX_MONEY,
    MAX_CUSTOMERS: MAX_CUSTOMERS,
    MAX_MONTHS: MAX_MONTHS,
    MAX_LAG: MAX_LAG,
    MAX_RATE: MAX_RATE,
    MAX_NRR: MAX_NRR,
    MAX_COHORTS: MAX_COHORTS,
    MAX_COHORT_TEXT: MAX_COHORT_TEXT,
    SMALL_COHORT: SMALL_COHORT,
    MIN_MARGIN: MIN_MARGIN,
    MAX_LINES: MAX_LINES,
    MAX_SEGMENTS: MAX_SEGMENTS,
    MAX_NAME: MAX_NAME,
    MAX_TEXT: MAX_TEXT,
    DEFAULT_CAP: DEFAULT_CAP,
    DEFAULT_LINE: DEFAULT_LINE,
    CURRENCIES: CURRENCIES,
    parseNumber: parseNumber,
    cleanName: cleanName,
    emptyState: emptyState,
    normalize: normalize,
    monthlyChurn: monthlyChurn,
    annualChurn: annualChurn,
    monthlyGrowth: monthlyGrowth,
    geometric: geometric,
    observedChurn: observedChurn,
    pooledChurn: pooledChurn,
    readCohorts: readCohorts,
    splitChurn: splitChurn,
    twoPhase: twoPhase,
    cashMonth: cashMonth,
    BILLING: BILLING,
    metrics: metrics,
    compute: compute,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CacLtvCalc = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
