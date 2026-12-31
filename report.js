// Builds the words the page shows and hands out: the short answer, the
// definitions in use, the worked arithmetic, the Markdown summary and the
// rows of the CSV download. Pure data in, pure text out: no DOM and no
// network. `result` is what ltv.js compute() returned and `F` is format.js.
// Every typed name is escaped before it goes into Markdown, so a spend line
// or a segment name cannot add Markdown or HTML, break a table, or become a
// link.
(function (root) {
  "use strict";

  var TITLE = "CAC Payback and LTV Calculator";
  var NEEDS_MORE = "Needs more numbers";
  var DISCLAIMER =
    "Every number here comes from the inputs typed in. There are no benchmarks and no targets in it. It is arithmetic on those inputs, not a forecast.";
  // The months listed in the table under the chart, as far as the curve runs.
  var TABLE_MONTHS = [1, 2, 3, 6, 9, 12, 18, 24, 36, 48, 60, 84, 120, 180, 240, 360, 480, 600];

  // Cuts text to a limit without splitting a character in two.
  function cut(text, limit) {
    if (text.length <= limit) return text;
    var kept = text.slice(0, limit);
    var last = kept.charCodeAt(kept.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) kept = kept.slice(0, -1);
    return kept + "...";
  }

  // Makes one value safe to place in Markdown. Backslash goes first so the
  // escapes added after it are not escaped again.
  function escapeMarkdown(value, limit) {
    var text = String(value === undefined || value === null ? "" : value);
    text = text.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, " ").trim();
    text = cut(text, limit > 0 ? limit : 600);
    return text
      .replace(/\\/g, "\\\\")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/[|`*_\[\]~#]/g, "\\$&")
      .replace(/\b(https?|ftp|mailto):/gi, "$1\\:")
      .replace(/\bwww\./gi, function (match) {
        return match.slice(0, 3) + "\\.";
      })
      // A bare email address, or an at sign before a name, would become a
      // link or a mention. Renderers join the text around a backslash or an
      // entity again before they look for one, so neither stops it. An empty
      // HTML comment does: it shows nothing and splits the text in two.
      .replace(/@(?=[\p{L}\p{N}])/gu, "@<!-- -->");
  }

  var esc = escapeMarkdown;

  // How customers are billed, in words.
  var BILLING_WORDS = { month: "monthly", quarter: "quarterly", year: "annual upfront" };
  var BILLING_NOTE =
    "Billing timing moves when the cash arrives, not how much is earned. Lifetime value, the curve and the break-even month are counted month by month as revenue is earned, so they are the same for monthly, quarterly and annual upfront billing.";

  function billingWords(result) {
    return BILLING_WORDS[result.billing] || BILLING_WORDS.month;
  }

  // What one payment is, in a sentence.
  function billingTerms(result) {
    return result.billingMonths > 1
      ? "Each payment is " + result.billingMonths + " months of revenue, paid at the start of those months."
      : "Each month is paid at its start.";
  }

  // A cash payback month, or why there is none.
  function cashText(month, reason, m) {
    if (m.blocked) return "No figure";
    if (month === 0) return "At once";
    if (month !== null) return "Month " + month;
    if (!reason) return NEEDS_MORE;
    return /^Not reached/.test(reason) ? "Not reached" : "Never";
  }

  // The early churn as typed, with the monthly figure when it was typed per year.
  function earlyText(result, F) {
    return F.percent(result.earlyTyped) + " " + per(result.churnUnit) + (result.churnUnit === "year" ? " (" + F.percent(result.early * 100) + " a month)" : "");
  }

  function per(unit) {
    return unit === "year" ? "a year" : "a month";
  }

  // The words for each figure, or why there is none.
  function moneyText(value, reason, result, F) {
    if (value !== null) return F.money(value, result.currency);
    return reason ? "No figure" : NEEDS_MORE;
  }

  function paybackText(months, reason, pastCap, result, F) {
    if (months === null) return reason ? "Never" : NEEDS_MORE;
    if (pastCap) return "Not within " + F.months(result.cap);
    return F.months(months);
  }

  function breakEvenText(m) {
    if (m.blocked) return "No figure";
    if (m.breakEven === 0) return "At once";
    if (m.breakEven !== null) return "Month " + m.breakEven;
    return m.breakEvenReason ? (m.marginMonthly !== null && m.marginMonthly <= 0 ? "Never" : "Not reached") : NEEDS_MORE;
  }

  function lifetimeText(m, F) {
    if (m.lifetime !== null) return F.months(m.lifetime);
    return m.lifetimeReason ? "No end" : NEEDS_MORE;
  }

  function ltvText(m, result, F) {
    if (m.ltv !== null) return F.money(m.ltv, result.currency);
    if (m.blocked) return "No figure";
    return m.ltvReason ? "No finite figure" : NEEDS_MORE;
  }

  function ratioText(m, F) {
    if (m.ratio !== null) return F.ratio(m.ratio);
    return m.ratioReason || m.ltvReason || m.cacReason ? "No ratio" : NEEDS_MORE;
  }

  // What the headline lifetime value is, in a few words.
  function ltvKindText(result, F) {
    var parts = [];
    parts.push(result.cap === null ? "not capped" : "capped at " + F.months(result.cap));
    parts.push(result.discountTyped === null ? "not discounted" : "discounted at " + F.percent(result.discountTyped) + " a year");
    return parts.join(" and ");
  }

  // The one line at the top of the results.
  function verdict(result, F) {
    var m = result.main;
    if (m.cac === null && m.cacReason === "" && !result.ready) return result.problems.join(" ");
    var parts = [];
    if (m.cac === null) parts.push("No CAC. " + m.cacReason);
    else {
      parts.push("CAC " + F.money(m.cac, result.currency) + ".");
      if (m.paybackMargin !== null) {
        if (m.paybackMarginPastCap)
          parts.push(
            "Not paid back on gross margin within the cap of " + F.months(result.cap) +
              (m.breakEven !== null && m.breakEven > 0 ? ", but the curve, which counts churn and expansion, breaks even in month " + m.breakEven + "." : ".")
          );
        else parts.push("Paid back in " + F.months(m.paybackMargin) + " on gross margin.");
      } else if (m.paybackMarginReason) parts.push("Never paid back: " + m.paybackMarginReason.charAt(0).toLowerCase() + m.paybackMarginReason.slice(1));
    }
    if (m.ltv !== null) {
      parts.push("Lifetime value " + F.money(m.ltv, result.currency) + (m.ratio !== null ? ", " + F.ratio(m.ratio) + " CAC." : "."));
    } else if (m.blocked) parts.push("No lifetime value. " + m.ltvReason);
    else if (m.ltvReason) parts.push("No finite lifetime value. " + m.ltvReason);
    // A problem that was already given as the reason there is no CAC is not said twice.
    if (!result.ready)
      parts = parts.concat(
        result.problems.filter(function (problem) {
          return problem !== m.cacReason;
        })
      );
    return parts.join(" ");
  }

  // The definitions in use, one sentence or two each.
  function definitions(result, F) {
    var list = [];
    var spend = result.spend;
    var code = result.currency;
    if (spend.typed > 0) {
      if (spend.counted === spend.typed) {
        list.push("CAC counts every spend line typed in: " + F.plural(spend.typed, "line", "lines") + ", " + F.money(spend.total, code) + " in all.");
      } else {
        var left = spend.lines.filter(function (line) {
          return line.amount !== null && !line.included;
        }).map(function (line) {
          return line.name + " (" + F.money(line.amount, code) + ")";
        });
        var text =
          "CAC counts " + F.count(spend.counted) + " of " + F.plural(spend.typed, "spend line", "spend lines") + ": " +
          F.money(spend.included === null ? 0 : spend.included, code) + " of " + F.money(spend.total, code) + ". Left out: " + left.join(", ") + ".";
        if (result.customers !== null && result.customers > 0)
          text += " With every line counted, CAC would be " + F.money(spend.total / result.customers, code) + ".";
        list.push(text);
      }
    }
    if (result.customers !== null) {
      if (result.lag !== null && result.lag > 0) {
        list.push(
          "Lag: " + F.months(result.lag) + ". The " + F.count(result.customers) + " customers should be the ones won in the period that starts " +
            F.months(result.lag) + " after the spend period starts, because spend takes that long to turn into wins."
        );
      } else list.push("No lag: the spend and the " + F.count(result.customers) + " customers are taken from the same period.");
    }
    list.push(
      "Payback is on gross margin: CAC / (revenue per account each month x gross margin). It ignores churn. The break-even month on the curve counts churn and expansion."
    );
    if (result.churn !== null) {
      if (result.churnUnit === "year") {
        list.push(
          "Churn is logo churn, the share of customers who leave. " + F.percent(result.churnTyped) + " a year is " + F.percent(result.churn * 100) +
            " a month, converted by compounding: 1 - (1 - " + F.number(result.churnTyped / 100, 4) + ")^(1/12). Dividing by 12 would give " +
            F.percent(result.churnTyped / 12) + ", which is not the same thing."
        );
      } else {
        list.push(
          "Churn is logo churn, the share of customers who leave. " + F.percent(result.churnTyped) + " a month compounds to " +
            F.percent(result.churnAnnual * 100) + " a year: 1 - (1 - " + F.number(result.churn, 4) + ")^12."
        );
      }
    }
    if (result.earlyUsed)
      list.push(
        "Early churn: " + earlyText(result, F) + " for the first " + F.months(result.earlyMonths) +
          ", then the churn above. That share of customers leaves after each of the first " + F.months(result.earlyMonths) +
          ". Lifetime, lifetime value, the curve and the break-even month all use both rates."
      );
    list.push(
      "Lifetime value is margin based: revenue x gross margin, added up over the expected lifetime. The headline figure is " + ltvKindText(result, F) + "."
    );
    if (result.contraction !== null)
      list.push(
        "Contraction is revenue lost to downgrades by customers who stay: " + F.percent(result.contractionTyped) + " a month, which compounds to " +
          F.percent(result.contractionAnnual * 100) + " a year. It is counted apart from logo churn and netted against expansion."
      );
    if (result.nrr !== null && result.contraction !== null)
      list.push(
        "Net revenue retention is (1 - yearly logo churn) x (1 + yearly expansion) x (1 - yearly contraction): " + F.percent(result.nrr * 100) +
          " a year here" + (result.expansionFrom === "nrr" ? ", as typed" : "") +
          ". It counts customers who leave and downgrades by the ones who stay. Definitions vary, so check which one a figure from elsewhere uses."
      );
    else if (result.nrr !== null)
      list.push(
        "Net revenue retention is (1 - yearly logo churn) x (1 + yearly expansion): " + F.percent(result.nrr * 100) +
          " a year here" + (result.expansionFrom === "nrr" ? ", as typed" : "") +
          ". The only loss it counts is customers who leave. Definitions vary, so check which one a figure from elsewhere uses."
      );
    list.push(
      "Billing is " + billingWords(result) + ". " + billingTerms(result) +
        " Cash payback counts cash in the month it arrives. Lifetime value is counted as revenue is earned, so billing timing does not change it."
    );
    return list;
  }

  // The five figures under the short answer.
  function cards(result, F) {
    var m = result.main;
    return [
      { label: "CAC", text: moneyText(m.cac, m.cacReason, result, F) },
      { label: "Gross margin payback", text: paybackText(m.paybackMargin, m.paybackMarginReason, m.paybackMarginPastCap, result, F) },
      { label: result.cap === null ? "Expected lifetime" : "Expected lifetime, capped", text: lifetimeText(m, F) },
      { label: "Lifetime value (LTV)", text: ltvText(m, result, F) },
      { label: "LTV to CAC", text: ratioText(m, F) },
    ];
  }

  // The reasons a figure is missing, and what to know about the ones shown.
  function notes(result, F) {
    var m = result.main;
    var list = [];
    function add(text) {
      if (text && list.indexOf(text) === -1) list.push(text);
    }
    add(m.cacReason);
    if (m.blocked) add(m.ltvReason);
    add(m.paybackMarginReason);
    if (m.paybackMarginPastCap)
      add(
        "CAC / margin per month comes to " + F.months(m.paybackMargin) + ", which is past the cap of " + F.months(result.cap) + ". " +
          (m.breakEven !== null && m.breakEven > 0
            ? "That formula ignores churn and expansion. The curve counts both, and with expansion above churn it breaks even sooner: month " + m.breakEven + ", inside the cap."
            : "So it is not paid back inside the lifetime counted.")
      );
    add(m.paybackRevenueReason);
    if (m.breakEven === null && m.breakEvenReason && m.breakEvenReason !== m.paybackMarginReason && !m.blocked)
      add("Break-even on the curve: " + m.breakEvenReason + " With churn counted, one customer's margin does not add up to CAC in that time.");
    add(m.lifetimeReason);
    add(m.ltvUncappedReason);
    add(m.ltvDiscountedReason);
    if (m.ltvUncappedReason && result.cap === null && m.ltvDiscounted !== null)
      add(
        "Lifetime value with no discount has no end here. Discounted at " + F.percent(result.discountTyped) +
          " a year, each month counts for less than the one before, so the discounted figure is finite with no cap."
      );
    if (m.ltvUncappedReason && result.cap !== null && !m.blocked)
      add("The figures above use the cap of " + F.months(result.cap) + ", so they are finite. They depend on the cap far more than usual. Change it and watch them move.");
    add(m.ratioReason);
    if (m.marginMonthly !== null && m.marginMonthly < 0) add("Gross margin is below zero, so each month of a customer loses money and lifetime value is below zero.");
    if (result.discountTyped === 0) add("A discount rate of 0% changes nothing: the discounted figure is the same as the one without it.");
    return list;
  }

  // Each way payback is counted, side by side.
  function paybackRows(result, F) {
    var m = result.main;
    var rows = [
      {
        label: "Gross margin payback",
        formula: "CAC / (revenue per account each month x gross margin)",
        text: paybackText(m.paybackMargin, m.paybackMarginReason, m.paybackMarginPastCap, result, F),
      },
      {
        label: "Simple revenue payback",
        formula: "CAC / revenue per account each month. Ignores margin, so it is always the shorter one",
        text: paybackText(m.paybackRevenue, m.paybackRevenueReason, m.paybackRevenuePastCap, result, F),
      },
      {
        label: "Break-even month on the curve",
        formula: "The first month where one customer's added up margin reaches CAC, with churn and expansion counted",
        text: breakEvenText(m),
      },
    ];
    if (result.lag !== null && result.lag > 0) {
      rows.push({
        label: "From the spend to payback",
        formula: "Lag + gross margin payback",
        text: result.paybackFromSpend === null ? (m.paybackMargin === null && !m.paybackMarginReason ? NEEDS_MORE : "No figure") : F.months(result.paybackFromSpend),
      });
    }
    rows.push({
      label: "Cash payback, " + billingWords(result) + " billing",
      formula:
        "The first month where the cash collected from one customer reaches CAC, with churn and expansion counted. " + billingTerms(result) +
        " Ignores margin",
      text: cashText(m.cashRevenue, m.cashRevenueReason, m),
    });
    rows.push({
      label: "Cash payback on gross margin, " + billingWords(result) + " billing",
      formula:
        "The same, with each payment x gross margin" +
        (result.billingMonths > 1 ? "" : ". With monthly billing it is the break-even month on the curve"),
      text: cashText(m.cashMargin, m.cashMarginReason, m),
    });
    return rows;
  }

  // Every way lifetime value is counted here, and which one is the headline.
  function ltvRows(result, F) {
    var m = result.main;
    var code = result.currency;
    function row(label, formula, value, reason, kind) {
      return {
        label: label,
        formula: formula,
        text: value !== null ? F.money(value, code) : m.blocked ? "No figure" : reason ? "No finite figure" : NEEDS_MORE,
        ratio: value !== null && m.cac !== null && m.cac > 0 ? F.ratio(value / m.cac) : "",
        used: m.ltvKind === kind,
      };
    }
    var grows = result.growth !== null && result.growth !== 0;
    var rows = [
      row(
        "Not capped, not discounted",
        result.earlyUsed
          ? "margin per month, added up over every month: the first " + F.months(result.earlyMonths) + " at the early churn, the rest at the later churn"
          : result.contraction !== null
            ? "margin per month / (1 - (1 - monthly churn) x (1 + monthly expansion) x (1 - monthly contraction))"
            : grows
              ? "margin per month / (1 - (1 - monthly churn) x (1 + monthly expansion))"
              : "margin per month / monthly churn",
        m.ltvUncapped,
        m.ltvUncappedReason,
        "uncapped"
      ),
    ];
    if (result.cap !== null)
      rows.push(row("Capped at " + F.months(result.cap), "margin per month, added up over the first " + F.months(result.cap) + " only", m.ltvCapped, "", "capped"));
    if (result.discountTyped !== null)
      rows.push(
        row(
          (result.cap !== null ? "Capped at " + F.months(result.cap) + " and discounted" : "Discounted") + " at " + F.percent(result.discountTyped) + " a year",
          "the same sum, with month t divided by (1 + monthly discount rate)^(t - 1)",
          m.ltvDiscounted,
          m.ltvDiscountedReason,
          "discounted"
        )
      );
    return rows;
  }

  // The arithmetic, line by line, with the numbers typed in.
  function worked(result, F) {
    var m = result.main;
    var code = result.currency;
    var lines = [];
    function money(value) {
      return F.money(value, code);
    }
    if (m.cac !== null) lines.push("CAC = " + money(result.spend.included) + " / " + F.count(result.customers) + " customers = " + money(m.cac));
    if (result.arpa !== null && result.arpaUnit === "year")
      lines.push("Revenue per account each month = " + money(result.arpaTyped) + " / 12 = " + money(result.arpa));
    if (m.marginMonthly !== null)
      lines.push("Margin per account each month = " + money(result.arpa) + " x " + F.percent(result.margin) + " = " + money(m.marginMonthly));
    if (m.paybackMargin !== null && m.cac > 0)
      lines.push(
        "Gross margin payback = " + money(m.cac) + " / " + money(m.marginMonthly) + " = " + F.months(m.paybackMargin) +
          (m.paybackMarginPastCap ? ", which is past the cap of " + F.months(result.cap) : "")
      );
    if (m.paybackRevenue !== null && m.cac > 0)
      lines.push(
        "Simple revenue payback = " + money(m.cac) + " / " + money(result.arpa) + " = " + F.months(m.paybackRevenue) +
          (m.paybackRevenuePastCap ? ", which is past the cap of " + F.months(result.cap) : "")
      );
    if (result.paybackFromSpend !== null)
      lines.push("From the spend to payback = " + F.months(result.lag) + " of lag + " + F.months(m.paybackMargin) + " = " + F.months(result.paybackFromSpend));
    if (result.churn !== null) {
      var churnText = F.percent(result.churn * 100);
      if (result.churnUnit === "year")
        lines.push("Monthly churn = 1 - (1 - " + F.percent(result.churnTyped) + ")^(1/12) = " + churnText);
      else lines.push("Yearly churn = 1 - (1 - " + F.percent(result.churnTyped) + ")^12 = " + F.percent(result.churnAnnual * 100));
      if (result.earlyUsed) {
        var earlyRate = F.percent(result.early * 100);
        var first = F.months(result.earlyMonths);
        if (result.churnUnit === "year") lines.push("Early monthly churn = 1 - (1 - " + F.percent(result.earlyTyped) + ")^(1/12) = " + earlyRate);
        lines.push(
          "Still a customer after the first " + first + " = (1 - " + earlyRate + ")^" + result.earlyMonths + " = " +
            F.percent(Math.pow(1 - result.early, result.earlyMonths) * 100)
        );
        if (m.lifetimeUncapped !== null)
          lines.push(
            "Expected lifetime with no cap = the first " + first + " at " + earlyRate + " churn, then the rest at " + churnText + " = " + F.months(m.lifetimeUncapped)
          );
        if (m.lifetimeCapped !== null)
          lines.push("Expected lifetime inside the cap = the same, counted to month " + result.cap + " = " + F.months(m.lifetimeCapped));
      } else if (m.lifetimeUncapped !== null) lines.push("Expected lifetime with no cap = 1 / " + churnText + " = " + F.months(m.lifetimeUncapped));
      if (!result.earlyUsed && m.lifetimeCapped !== null)
        lines.push(
          result.churn === 0
            ? "Expected lifetime inside the cap = " + F.months(m.lifetimeCapped) + ", the whole cap, because nobody leaves"
            : "Expected lifetime inside the cap = (1 - (1 - " + churnText + ")^" + result.cap + ") / " + churnText + " = " + F.months(m.lifetimeCapped)
        );
    }
    var shrunk = result.contraction === null ? "" : F.percent(result.contractionAnnual * 100);
    if (result.contraction !== null)
      lines.push("Contraction for a year = 1 - (1 - " + F.percent(result.contractionTyped) + ")^12 = " + shrunk);
    if (result.nrr !== null && result.contraction !== null) {
      var yearlyChurn = F.percent(result.churnAnnual * 100);
      if (result.expansionFrom === "nrr")
        lines.push(
          "Expansion for a year = " + F.percent(result.nrrTyped) + " / (1 - " + yearlyChurn + ") / (1 - " + shrunk + ") - 1 = " + F.percent(result.expansionUsed)
        );
      else
        lines.push(
          "Net revenue retention for a year = (1 - " + yearlyChurn + ") x (1 + " + F.percent(result.expansionUsed === null ? 0 : result.expansionUsed) +
            ") x (1 - " + shrunk + ") = " + F.percent(result.nrr * 100)
        );
    } else if (result.nrr !== null) {
      var yearly = F.percent(result.churnAnnual * 100);
      if (result.expansionFrom === "nrr")
        lines.push("Expansion for a year = " + F.percent(result.nrrTyped) + " / (1 - " + yearly + ") - 1 = " + F.percent(result.expansionUsed));
      else if (result.expansionFrom === "typed")
        lines.push("Net revenue retention for a year = (1 - " + yearly + ") x (1 + " + F.percent(result.expansion) + ") = " + F.percent(result.nrr * 100));
      else lines.push("Net revenue retention for a year = 1 - " + yearly + " = " + F.percent(result.nrr * 100) + ", with no expansion typed");
    }
    if (result.growth !== null && result.expansionUsed !== 0)
      lines.push("Monthly expansion = (1 + " + F.percent(result.expansionUsed) + ")^(1/12) - 1 = " + F.percent(result.growth * 100));
    if (result.contraction !== null && result.growthNet !== null)
      lines.push(
        "Monthly change in what a customer who stays pays = (1 + " + F.percent((result.growth === null ? 0 : result.growth) * 100) + ") x (1 - " +
          F.percent(result.contractionTyped) + ") - 1 = " + F.percent(result.growthNet * 100)
      );
    if (result.discount !== null && result.discountTyped > 0)
      lines.push("Monthly discount rate = (1 + " + F.percent(result.discountTyped) + ")^(1/12) - 1 = " + F.percent(result.discount * 100));
    if (m.marginMonthly !== null && result.churn !== null) {
      var grows = result.growth !== null && result.growth !== 0;
      if (m.ltvUncapped !== null && result.earlyUsed)
        lines.push(
          "LTV, not capped = the expected margin of every month added up, the first " + F.months(result.earlyMonths) + " at " + F.percent(result.early * 100) +
            " churn and the rest at " + F.percent(result.churn * 100) + " = " + money(m.ltvUncapped)
        );
      else if (m.ltvUncapped !== null && result.contraction !== null)
        lines.push(
          "LTV, not capped = " + money(m.marginMonthly) + " / (1 - (1 - " + F.percent(result.churn * 100) + ") x (1 + " +
            F.percent((result.growth === null ? 0 : result.growth) * 100) + ") x (1 - " + F.percent(result.contractionTyped) + ")) = " + money(m.ltvUncapped)
        );
      else if (m.ltvUncapped !== null)
        lines.push(
          "LTV, not capped = " + money(m.marginMonthly) + " / " +
            (grows ? "(1 - (1 - " + F.percent(result.churn * 100) + ") x (1 + " + F.percent(result.growth * 100) + "))" : F.percent(result.churn * 100)) +
            " = " + money(m.ltvUncapped)
        );
      if (m.ltvCapped !== null) lines.push("LTV, capped = the first " + F.months(result.cap) + " of expected margin added up = " + money(m.ltvCapped));
      if (m.ltvDiscounted !== null) lines.push("LTV, discounted = the same months, each divided by its discount factor, added up = " + money(m.ltvDiscounted));
    }
    if (m.ratio !== null) lines.push("LTV to CAC = " + money(m.ltv) + " / " + money(m.cac) + " = " + F.ratio(m.ratio));
    if (m.cashRevenue !== null && m.cashRevenue > 0)
      lines.push(
        "Cash payback, " + billingWords(result) + " billing = month " + m.cashRevenue + ", the first month where the cash collected from one customer reaches " +
          money(m.cac)
      );
    if (m.cashMargin !== null && m.cashMargin > 0)
      lines.push(
        "Cash payback on gross margin, " + billingWords(result) + " billing = month " + m.cashMargin + ", the first month where the cash collected x " +
          F.percent(result.margin) + " reaches " + money(m.cac)
      );
    return lines;
  }

  // Logo churn beside net revenue retention, for a year. Nothing until the
  // churn is known.
  function retentionRows(result, F) {
    if (result.churnAnnual === null) return [];
    var none = "No figure";
    var from = result.expansionFrom;
    var expansion =
      from === "typed"
        ? { formula: "As typed", text: F.percent(result.expansion) }
        : from === "none"
          ? { formula: "None typed", text: "0%" }
          : from === "nrr"
            ? { formula: "net revenue retention / (1 - yearly logo churn) - 1", text: result.expansionUsed === null ? none : F.percent(result.expansionUsed) }
            : from === "both"
              ? { formula: "Typed along with net revenue retention, so neither is used", text: none }
              : { formula: "net revenue retention / (1 - yearly logo churn) - 1", text: none };
    var shrinks = result.contraction !== null;
    if (shrinks && (from === "nrr" || from === "unusable")) expansion.formula = "net revenue retention / (1 - yearly logo churn) / (1 - yearly contraction) - 1";
    var rows = [
      {
        label: "Logo churn for a year",
        formula: result.churnUnit === "year" ? "As typed" : "1 - (1 - monthly churn)^12",
        text: F.percent(result.churnAnnual * 100),
      },
      { label: "Logo retention for a year", formula: "1 - yearly logo churn", text: F.percent((1 - result.churnAnnual) * 100) },
      { label: "Expansion for a year", formula: expansion.formula, text: expansion.text },
    ];
    if (shrinks) {
      rows.push({ label: "Contraction for a year", formula: "1 - (1 - monthly contraction)^12", text: F.percent(result.contractionAnnual * 100) });
      rows.push({
        label: "Expansion for a year, net of contraction",
        formula: "(1 + yearly expansion) x (1 - yearly contraction) - 1",
        text: result.expansionNet === null ? none : F.percent(result.expansionNet),
      });
    }
    rows.push({
      label: "Net revenue retention for a year",
      formula:
        from === "nrr" || from === "unusable"
          ? "As typed"
          : shrinks
            ? "(1 - yearly logo churn) x (1 + yearly expansion) x (1 - yearly contraction)"
            : "(1 - yearly logo churn) x (1 + yearly expansion)",
      text: result.nrr === null ? none : F.percent(result.nrr * 100),
    });
    return rows;
  }

  // The conversion between expansion and net revenue retention, both ways,
  // with the numbers typed in.
  function retentionNote(result, F) {
    var text = retentionWords(result, F);
    if (text !== "" && result.earlyUsed)
      text += " With two churn rates, the logo churn here is the later one, so this describes customers past their first " + F.months(result.earlyMonths) + ".";
    return text;
  }

  // The same with a contraction rate typed: three things multiply.
  function contractionWords(result, F) {
    var from = result.expansionFrom;
    var yearly = F.percent(result.churnAnnual * 100);
    var shrunk = F.percent(result.contractionAnnual * 100);
    var rate = "contraction of " + F.percent(result.contractionTyped) + " a month (" + shrunk + " a year)";
    var nrr = F.percent(result.nrr * 100);
    if (from === "none")
      return (
        "No expansion is typed, so net revenue retention is logo retention less contraction: (1 - " + yearly + ") x (1 - " + shrunk + ") = " + nrr +
        " a year, with " + rate + "."
      );
    var expansion = F.percent(result.expansionUsed);
    if (from === "typed")
      return (
        "Expansion of " + expansion + " a year, " + rate + " and logo churn of " + yearly + " a year is net revenue retention of " + nrr + ": (1 - " + yearly +
        ") x (1 + " + expansion + ") x (1 - " + shrunk + "). Expansion net of contraction is " + F.percent(result.expansionNet) + " a year."
      );
    var text =
      "Net revenue retention of " + nrr + " a year with logo churn of " + yearly + " a year and " + rate + " is expansion of " + expansion +
      " a year before contraction: " + nrr + " / (1 - " + yearly + ") / (1 - " + shrunk + ") - 1. A typed net revenue retention already counts downgrades, so the contraction changes the split shown here and leaves lifetime value as it was.";
    if (result.sensitivity !== null || result.segments.length > 0)
      text += " The sensitivity rows and the segments keep that expansion and change only churn, so their own net revenue retention is not the typed one.";
    return text;
  }

  function retentionWords(result, F) {
    if (result.churnAnnual === null) return "";
    var from = result.expansionFrom;
    var yearly = F.percent(result.churnAnnual * 100);
    if (from === "both") return "Expansion and net revenue retention are both typed. The page takes one or the other, so neither is used until one is cleared.";
    if (from === "unusable") return "The typed net revenue retention cannot be turned into expansion with this churn, so it is not used. The message under its field says why.";
    if (result.contraction !== null && result.nrr !== null) return contractionWords(result, F);
    if (from === "none")
      return "No expansion is typed, so net revenue retention is the same as logo retention: " + F.percent(result.nrr * 100) + " a year.";
    var nrr = F.percent(result.nrr * 100);
    var expansion = F.percent(result.expansionUsed);
    if (from === "typed")
      return (
        "Expansion of " + expansion + " a year with logo churn of " + yearly + " a year is net revenue retention of " + nrr + ": (1 - " + yearly + ") x (1 + " +
        expansion + "). Back the other way: " + nrr + " / (1 - " + yearly + ") - 1 = " + expansion + "."
      );
    var text =
      "Net revenue retention of " + nrr + " a year with logo churn of " + yearly + " a year is expansion of " + expansion + " a year for the customers who stay: " +
      nrr + " / (1 - " + yearly + ") - 1. Back the other way: (1 - " + yearly + ") x (1 + " + expansion + ") = " + nrr + ".";
    if (result.expansionUsed < 0) text += " That expansion is below zero: the customers who stay pay less as time goes on.";
    if (result.sensitivity !== null || result.segments.length > 0)
      text += " The sensitivity rows and the segments keep that expansion and change only churn, so their own net revenue retention is not the typed one.";
    return text;
  }

  var COHORT_HEADERS = ["Cohort start", "Months elapsed", "At start", "Still active", "Left", "Observed monthly churn", "Same rate, yearly"];
  // The most small cohorts that get a note each. The rest are counted in one line.
  var SMALL_NOTES = 8;

  // The cohort table as read, one row per cohort and a last row for all of them.
  function cohortRows(result, F) {
    var cohorts = result.cohorts;
    var rows = cohorts.rows.map(function (row) {
      return {
        cells: [row.start, F.count(row.months), F.count(row.atStart), F.count(row.active), F.count(row.left), F.percent(row.churn * 100), F.percent(row.annual * 100)],
        total: false,
      };
    });
    if (cohorts.overall !== null) {
      var all = cohorts.overall;
      rows.push({
        cells: ["All cohorts", "", F.count(all.atStart), F.count(all.active), F.count(all.left), F.percent(all.churn * 100), F.percent(all.annual * 100)],
        total: true,
      });
    }
    return rows;
  }

  // How the observed churn is worked out, how it sits beside the typed
  // churn, and the counts behind any small cohort.
  function cohortNotes(result, F) {
    var cohorts = result.cohorts;
    var list = [];
    if (cohorts.overall === null) return list;
    var all = cohorts.overall;
    list.push(
      "Each cohort's rate is 1 - (still active / customers at start)^(1 / months elapsed). Months are counted from the cohort's start month to " +
        cohorts.asOf + ", the month you set. The page never reads today's date."
    );
    list.push(
      "All cohorts together: the one monthly rate that, applied to each cohort for its own months, leaves the same " + F.count(all.active) + " of " +
        F.count(all.atStart) + " customers still active. That is " + F.percent(all.churn * 100) + " a month, which compounds to " + F.percent(all.annual * 100) +
        " a year. It treats churn as one steady rate, as the rest of this page does."
    );
    if (result.churn !== null)
      list.push(
        "Typed logo churn: " + F.percent(result.churn * 100) + " a month (" + F.percent(result.churnAnnual * 100) + " a year). Observed in the cohort table: " +
          F.percent(all.churn * 100) + " a month (" + F.percent(all.annual * 100) + " a year). The figures on this page use the typed one."
      );
    else list.push("No logo churn is typed yet. Observed in the cohort table: " + F.percent(all.churn * 100) + " a month (" + F.percent(all.annual * 100) + " a year).");
    var two = cohorts.split;
    if (two !== null)
      list.push(
        "Early and later: the " + F.plural(two.young, "cohort that is", "cohorts that are") + " " + F.months(two.months) + " old or younger " +
          (two.young === 1 ? "gives" : "give") + " an early rate of " +
          F.percent(two.early * 100) + " a month. After " + F.months(two.months) + " at that rate, the " + F.plural(two.old, "older cohort needs", "older cohorts need") +
          " " + F.percent(two.later * 100) + " a month to leave the customers still active. Nothing on this page uses the two rates until you press the button that types them in."
      );
    else if (result.earlyMonths !== null && cohorts.splitReason !== "") list.push("Early and later: no two rates. " + cohorts.splitReason);
    var small = cohorts.rows.filter(function (row) {
      return row.small;
    });
    small.slice(0, SMALL_NOTES).forEach(function (row) {
      list.push(
        "Cohort " + row.start + " is small: " + F.plural(row.atStart, "customer", "customers") + " at start, " + F.count(row.active) + " still active after " +
          F.months(row.months) + ". One more or one fewer still active would make its rate " + F.percent(row.churnLow * 100) + " or " + F.percent(row.churnHigh * 100) + " a month."
      );
    });
    if (small.length > SMALL_NOTES) list.push(F.plural(small.length - SMALL_NOTES, "more cohort", "more cohorts") + " started with fewer than 20 customers.");
    cohorts.problems.forEach(function (problem) {
      list.push("Left out. " + problem);
    });
    return list;
  }

  // How far the chart and its table run: the cap when there is one, and
  // otherwise far enough to show the break-even month with room after it.
  function shownMonths(result) {
    var m = result.main;
    if (m.curve === null) return 0;
    if (result.cap !== null) return result.cap;
    if (m.breakEven !== null) return Math.min(m.horizon, Math.max(24, m.breakEven * 2));
    return Math.min(m.horizon, 120);
  }

  // What the chart draws, and the same thing in words.
  function chartData(result, F) {
    var m = result.main;
    if (m.curve === null) return null;
    var code = result.currency;
    var shown = shownMonths(result);
    var values = m.curve.slice(0, shown + 1);
    var last = values[values.length - 1];
    var breakEven = m.breakEven !== null && m.breakEven <= shown ? m.breakEven : null;
    var legend = ["Added up margin from one customer: " + F.money(last, code) + " by month " + shown];
    if (m.cac !== null) legend.push("CAC: " + F.money(m.cac, code));
    var where = "";
    if (m.cac !== null) {
      where = breakEven !== null ? (breakEven === 0 ? "Break-even: at once, because CAC is zero" : "Break-even: month " + breakEven) : "Break-even: not reached by month " + shown;
      legend.push(where);
    }
    return {
      values: values,
      cac: m.cac,
      breakEven: breakEven,
      months: shown,
      legend: legend,
      label:
        "Line chart of the margin one customer has brought in by each month, from month 0 to month " + shown + ". " + legend.join(". ") +
        ". The table below has the same figures.",
    };
  }

  // The table under the chart: a few months, the break-even month and the last one.
  function curveRows(result, F) {
    var m = result.main;
    if (m.curve === null) return [];
    var code = result.currency;
    var shown = shownMonths(result);
    var months = TABLE_MONTHS.filter(function (month) {
      return month <= shown;
    });
    if (months.indexOf(shown) === -1) months.push(shown);
    if (m.breakEven !== null && m.breakEven > 0 && m.breakEven <= shown && months.indexOf(m.breakEven) === -1) months.push(m.breakEven);
    months.sort(function (a, b) {
      return a - b;
    });
    return months.map(function (month) {
      var value = m.curve[month];
      var against = "";
      if (m.cac !== null) {
        var gap = value - m.cac;
        against = Math.abs(gap) < 0.005 ? "Even" : gap < 0 ? F.money(-gap, code) + " short" : F.money(gap, code) + " ahead";
        if (month === m.breakEven) against += ", break-even";
      }
      return { cells: [String(month), F.money(value, code), against], breakEven: month === m.breakEven };
    });
  }

  function sensitivityRows(result, F) {
    if (result.sensitivity === null) return [];
    return result.sensitivity.rows.map(function (row) {
      var m = row.metrics;
      return {
        cells: [
          F.percent(row.churn) + " " + per(result.churnUnit) + (row.base ? " (as typed)" : ""),
          F.percent(row.margin),
          paybackText(m.paybackMargin, m.paybackMarginReason, m.paybackMarginPastCap, result, F),
          breakEvenText(m),
          ltvText(m, result, F),
          ratioText(m, F),
        ],
        base: row.base,
      };
    });
  }

  function sensitivityNote(result, F) {
    var s = result.sensitivity;
    if (s === null) return "";
    var parts = [];
    if (s.churnStep !== null) parts.push("churn moved by " + F.number(s.churnStep, 4) + " points " + per(result.churnUnit));
    if (s.marginStep !== null) parts.push("gross margin moved by " + F.number(s.marginStep, 4) + " points");
    var text = "The same inputs with " + parts.join(" and ") + ", down and up. The steps are your own.";
    if (s.skipped > 0) text += " " + F.plural(s.skipped, "row is", "rows are") + " left out because the step takes churn or margin outside its range.";
    if (result.earlyUsed && s.churnStep !== null) text += " The step moves the later churn. The early churn stays as typed in every row.";
    return text;
  }

  function segmentRows(result, F) {
    var code = result.currency;
    return result.segments.map(function (segment) {
      var m = segment.metrics;
      return [
        segment.name,
        segment.spend === null ? "" : F.money(segment.spend, code),
        segment.customers === null ? "" : F.count(segment.customers),
        moneyText(m.cac, m.cacReason, result, F),
        segment.arpa === null ? "" : F.money(segment.arpa, code) + (segment.ownArpa ? "" : " (overall)"),
        segment.churnPercent === null ? "" : F.percent(segment.churnPercent) + " " + per(result.churnUnit) + (segment.ownChurn ? "" : " (overall)"),
        paybackText(m.paybackMargin, m.paybackMarginReason, m.paybackMarginPastCap, result, F),
        breakEvenText(m),
        lifetimeText(m, F),
        ltvText(m, result, F),
        ratioText(m, F),
      ];
    });
  }

  var SEGMENT_HEADERS = [
    "Segment",
    "Spend",
    "New customers",
    "CAC",
    "Revenue per account each month",
    "Churn",
    "Gross margin payback",
    "Break-even month",
    "Expected lifetime",
    "LTV",
    "LTV to CAC",
  ];
  var SENSITIVITY_HEADERS = ["Churn", "Gross margin", "Gross margin payback", "Break-even month", "LTV", "LTV to CAC"];
  var CURVE_HEADERS = ["Month", "Added up margin from one customer", "Against CAC"];

  function row(cells) {
    return "| " + cells.join(" | ") + " |";
  }

  function table(headers, rows) {
    return [row(headers), row(headers.map(function () {
      return "---";
    }))].concat(rows.map(row));
  }

  // The inputs as typed, for the summary.
  function inputRows(result, F) {
    var code = result.currency;
    var rows = [];
    result.spend.lines.forEach(function (line) {
      if (line.amount !== null) rows.push(["Spend: " + line.name, F.money(line.amount, code) + (line.included ? ", counted in CAC" : ", left out of CAC")]);
    });
    function add(label, text) {
      rows.push([label, text]);
    }
    if (result.customers !== null) add("New customers won", F.count(result.customers));
    if (result.lag !== null) add("Lag between spend and wins", F.months(result.lag));
    if (result.arpaTyped !== null) add("Average revenue per account", F.money(result.arpaTyped, code) + " " + per(result.arpaUnit));
    if (result.margin !== null) add("Gross margin", F.percent(result.margin));
    if (result.churnTyped !== null) add("Logo churn", F.percent(result.churnTyped) + " " + per(result.churnUnit));
    if (result.earlyUsed) add("Early logo churn", earlyText(result, F) + " for the first " + F.months(result.earlyMonths));
    else if (result.earlyTyped !== null) add("Early logo churn", F.percent(result.earlyTyped) + " " + per(result.churnUnit) + ", not used because its months are not typed");
    if (result.expansion !== null) add("Expansion", F.percent(result.expansion) + " a year");
    if (result.nrrTyped !== null) add("Net revenue retention", F.percent(result.nrrTyped) + " a year");
    if (result.contractionTyped !== null) add("Contraction", F.percent(result.contractionTyped) + " a month");
    if (result.discountTyped !== null) add("Discount rate", F.percent(result.discountTyped) + " a year");
    add("Cap on lifetime", result.cap === null ? "None" : F.months(result.cap));
    add("Billing", billingWords(result).charAt(0).toUpperCase() + billingWords(result).slice(1));
    if (result.cohorts.overall !== null) add("Cohort table", F.plural(result.cohorts.overall.cohorts, "cohort", "cohorts") + ", counted as of " + result.cohorts.asOf);
    return rows;
  }

  function buildSummary(result, F) {
    var lines = ["# " + TITLE, "", "**" + esc(verdict(result, F)) + "**", "", DISCLAIMER, ""];
    lines.push("## Results", "");
    lines = lines.concat(table(["Figure", "Value"], cards(result, F).map(function (card) {
      return [card.label, esc(card.text)];
    })));
    var why = notes(result, F);
    if (why.length > 0) {
      lines.push("");
      why.forEach(function (note) {
        lines.push("- " + esc(note));
      });
    }
    lines.push("", "## The definitions in use", "");
    definitions(result, F).forEach(function (definition) {
      lines.push("- " + esc(definition));
    });
    lines.push("", "## Inputs", "");
    lines = lines.concat(table(["Input", "Value"], inputRows(result, F).map(function (cells) {
      return cells.map(function (cell) {
        return esc(cell);
      });
    })));
    lines.push("", "## Payback, each way", "");
    lines = lines.concat(table(["Measure", "How it is counted", "Value"], paybackRows(result, F).map(function (item) {
      return [item.label, esc(item.formula), esc(item.text)];
    })));
    lines.push("", BILLING_NOTE);
    lines.push("", "## Lifetime value, each way", "");
    lines = lines.concat(table(["Variant", "How it is counted", "LTV", "LTV to CAC", "Headline"], ltvRows(result, F).map(function (item) {
      return [esc(item.label), esc(item.formula), esc(item.text), item.ratio, item.used ? "Yes" : ""];
    })));
    var retention = retentionRows(result, F);
    if (retention.length > 0) {
      lines.push("", "## Logo churn and net revenue retention", "");
      lines = lines.concat(table(["Measure", "How it is counted", "Value"], retention.map(function (item) {
        return [item.label, esc(item.formula), esc(item.text)];
      })));
      lines.push("", esc(retentionNote(result, F)));
    }
    var cohorts = cohortRows(result, F);
    if (cohorts.length > 0) {
      lines.push("", "## Observed churn from the cohort table", "");
      lines = lines.concat(table(COHORT_HEADERS, cohorts.map(function (item) {
        return item.cells.map(function (cell) {
          return esc(cell);
        });
      })));
      lines.push("");
      cohortNotes(result, F).forEach(function (note) {
        lines.push("- " + esc(note));
      });
    }
    var steps = worked(result, F);
    if (steps.length > 0) {
      lines.push("", "## The arithmetic", "");
      steps.forEach(function (step) {
        lines.push("- " + esc(step));
      });
    }
    var curve = curveRows(result, F);
    if (curve.length > 0) {
      lines.push("", "## Margin from one customer, month by month", "", esc(chartData(result, F).legend.join(". ") + "."), "");
      lines = lines.concat(table(CURVE_HEADERS, curve.map(function (item) {
        return item.cells.map(function (cell) {
          return esc(cell);
        });
      })));
    }
    var sensitivity = sensitivityRows(result, F);
    if (sensitivity.length > 0) {
      lines.push("", "## Sensitivity", "", esc(sensitivityNote(result, F)), "");
      lines = lines.concat(table(SENSITIVITY_HEADERS, sensitivity.map(function (item) {
        return item.cells.map(function (cell) {
          return esc(cell);
        });
      })));
    }
    var segments = segmentRows(result, F);
    if (segments.length > 0) {
      lines.push("", "## By segment", "");
      lines = lines.concat(table(SEGMENT_HEADERS, segments.map(function (cells) {
        return cells.map(function (cell) {
          return esc(cell);
        });
      })));
    }
    lines.push("");
    return lines.join("\n");
  }

  function round(value, places) {
    if (value === null || value === undefined || !isFinite(value)) return "";
    var scale = Math.pow(10, places);
    return Math.round(value * scale) / scale;
  }

  // The rows of the download. Figures are plain numbers so a spreadsheet can
  // add them up. Every row is the same width.
  function buildCsvRows(result, F) {
    var m = result.main;
    var rows = [[TITLE], [DISCLAIMER], [], ["Section", "Item", "Value", "Unit", "Note"]];
    function add(section, item, value, unitText, note) {
      rows.push([section, item, value, unitText || "", note || ""]);
    }
    result.spend.lines.forEach(function (line) {
      if (line.amount !== null) add("Spend", line.name, round(line.amount, 2), result.currency, line.included ? "Counted in CAC" : "Left out of CAC");
    });
    if (result.spend.included !== null) add("Spend", "Total counted in CAC", round(result.spend.included, 2), result.currency);
    add("Input", "New customers won", round(result.customers, 4), "customers");
    add("Input", "Lag between spend and wins", round(result.lag, 4), "months");
    add("Input", "Average revenue per account", round(result.arpaTyped, 2), result.currency + " " + per(result.arpaUnit));
    add("Input", "Gross margin", round(result.margin, 4), "percent");
    add("Input", "Logo churn", round(result.churnTyped, 4), "percent " + per(result.churnUnit));
    add("Input", "Expansion", round(result.expansion, 4), "percent a year");
    add("Input", "Net revenue retention", round(result.nrrTyped, 4), "percent a year", result.expansionFrom === "both" || result.expansionFrom === "unusable" ? "Not used" : "");
    add("Input", "Discount rate", round(result.discountTyped, 4), "percent a year");
    add("Input", "Cap on lifetime", round(result.cap, 0), "months", result.cap === null ? "No cap" : "");
    add("Input", "Early logo churn", round(result.earlyTyped, 4), "percent " + per(result.churnUnit), result.earlyTyped !== null && !result.earlyUsed ? "Not used: its months are not typed" : "");
    add("Input", "Early churn applies for", round(result.earlyMonths, 0), "months");
    add("Input", "Contraction", round(result.contractionTyped, 4), "percent a month");
    add("Input", "Billing", billingWords(result), "", billingTerms(result));

    add("Result", "CAC", round(m.cac, 2), result.currency, m.cacReason);
    add("Result", "Margin per account each month", round(m.marginMonthly, 2), result.currency);
    add("Result", "Gross margin payback", round(m.paybackMargin, 2), "months", m.paybackMarginPastCap ? "Past the cap on lifetime" : m.paybackMarginReason);
    add("Result", "Simple revenue payback", round(m.paybackRevenue, 2), "months", m.paybackRevenuePastCap ? "Past the cap on lifetime" : m.paybackRevenueReason);
    add("Result", "Break-even month on the curve", m.breakEven === null ? "" : m.breakEven, "month", m.breakEvenReason);
    add("Result", "From the spend to payback", round(result.paybackFromSpend, 2), "months");
    add("Result", "Monthly churn", round(result.churn === null ? null : result.churn * 100, 4), "percent a month");
    add("Result", "Yearly churn", round(result.churnAnnual === null ? null : result.churnAnnual * 100, 4), "percent a year");
    add("Result", "Logo retention for a year", round(result.churnAnnual === null ? null : (1 - result.churnAnnual) * 100, 4), "percent a year");
    add(
      "Result",
      "Expansion for a year, as used",
      round(result.expansionFrom === "none" && result.churnAnnual !== null ? 0 : result.expansionUsed, 4),
      "percent a year",
      result.expansionFrom === "nrr" ? "From net revenue retention / (1 - yearly logo churn) - 1" : result.expansionFrom === "both" ? "Typed along with net revenue retention, so neither is used" : ""
    );
    add(
      "Result",
      "Net revenue retention for a year",
      round(result.nrr === null ? null : result.nrr * 100, 4),
      "percent a year",
      result.expansionFrom === "nrr"
        ? "As typed"
        : result.nrr === null
          ? ""
          : result.contraction !== null
            ? "(1 - yearly logo churn) x (1 + yearly expansion) x (1 - yearly contraction)"
            : "(1 - yearly logo churn) x (1 + yearly expansion)"
    );
    add("Result", "Expected lifetime, not capped", round(m.lifetimeUncapped, 2), "months", m.lifetimeUncapped === null ? m.lifetimeReason || (result.churn === 0 ? "Churn is zero, so there is no end" : "") : "");
    add("Result", "Expected lifetime, capped", round(m.lifetimeCapped, 2), "months");
    add("Result", "LTV, not capped and not discounted", round(m.ltvUncapped, 2), result.currency, m.ltvUncappedReason);
    add("Result", "LTV, capped", round(m.ltvCapped, 2), result.currency);
    add("Result", "LTV, discounted", round(m.ltvDiscounted, 2), result.currency, m.ltvDiscountedReason);
    add("Result", "LTV, headline", round(m.ltv, 2), result.currency, ltvKindText(result, F));
    add("Result", "LTV to CAC", round(m.ratio, 4), "ratio", m.ratioReason);
    add("Result", "Early monthly churn", round(result.early === null ? null : result.early * 100, 4), "percent a month");
    add("Result", "Contraction for a year", round(result.contractionAnnual === null ? null : result.contractionAnnual * 100, 4), "percent a year");
    add("Result", "Expansion for a year, net of contraction", round(result.expansionNet, 4), "percent a year");
    add("Result", "Cash payback, " + billingWords(result) + " billing", m.cashRevenue === null ? "" : m.cashRevenue, "month", m.cashRevenueReason);
    add("Result", "Cash payback on gross margin, " + billingWords(result) + " billing", m.cashMargin === null ? "" : m.cashMargin, "month", m.cashMarginReason);

    if (result.sensitivity !== null && result.sensitivity.rows.length > 0) {
      rows.push([]);
      rows.push(["Sensitivity", "Churn percent " + per(result.churnUnit), "Gross margin percent", "Gross margin payback months", "Break-even month", "LTV", "LTV to CAC"]);
      result.sensitivity.rows.forEach(function (item) {
        var s = item.metrics;
        rows.push([item.base ? "As typed" : "Moved", item.churn, item.margin, round(s.paybackMargin, 2), s.breakEven === null ? "" : s.breakEven, round(s.ltv, 2), round(s.ratio, 4)]);
      });
    }
    if (result.segments.length > 0) {
      rows.push([]);
      rows.push(["Segment", "Spend", "New customers", "CAC", "Revenue per account each month", "Churn percent " + per(result.churnUnit), "Gross margin payback months", "Break-even month", "Expected lifetime months", "LTV", "LTV to CAC"]);
      result.segments.forEach(function (segment) {
        var s = segment.metrics;
        rows.push([
          segment.name,
          round(segment.spend, 2),
          round(segment.customers, 4),
          round(s.cac, 2),
          round(segment.arpa, 2),
          round(segment.churnPercent, 4),
          round(s.paybackMargin, 2),
          s.breakEven === null ? "" : s.breakEven,
          round(s.lifetime, 2),
          round(s.ltv, 2),
          round(s.ratio, 4),
        ]);
      });
    }
    if (result.cohorts.overall !== null) {
      rows.push([]);
      rows.push(["Cohort start", "Months elapsed", "Customers at start", "Still active", "Left", "Observed monthly churn percent", "Observed yearly churn percent", "Note"]);
      result.cohorts.rows.forEach(function (item) {
        rows.push([item.start, item.months, item.atStart, item.active, item.left, round(item.churn * 100, 4), round(item.annual * 100, 4), item.small ? "Started with fewer than 20 customers" : ""]);
      });
      var all = result.cohorts.overall;
      rows.push(["All cohorts", "", all.atStart, all.active, all.left, round(all.churn * 100, 4), round(all.annual * 100, 4), "Counted as of " + result.cohorts.asOf]);
    }
    if (m.curve !== null) {
      rows.push([]);
      rows.push(["Month", "Added up margin from one customer", "CAC", "Note"]);
      var shown = shownMonths(result);
      for (var t = 0; t <= shown; t++) rows.push([t, round(m.curve[t], 2), round(m.cac, 2), t === m.breakEven ? "Break-even" : ""]);
    }

    var width = rows.reduce(function (most, cells) {
      return Math.max(most, cells.length);
    }, 0);
    rows.forEach(function (cells) {
      while (cells.length < width) cells.push("");
    });
    return rows;
  }

  var api = {
    TITLE: TITLE,
    NEEDS_MORE: NEEDS_MORE,
    DISCLAIMER: DISCLAIMER,
    BILLING_WORDS: BILLING_WORDS,
    BILLING_NOTE: BILLING_NOTE,
    SEGMENT_HEADERS: SEGMENT_HEADERS,
    SENSITIVITY_HEADERS: SENSITIVITY_HEADERS,
    CURVE_HEADERS: CURVE_HEADERS,
    COHORT_HEADERS: COHORT_HEADERS,
    escapeMarkdown: escapeMarkdown,
    verdict: verdict,
    definitions: definitions,
    cards: cards,
    notes: notes,
    paybackRows: paybackRows,
    ltvRows: ltvRows,
    worked: worked,
    retentionRows: retentionRows,
    retentionNote: retentionNote,
    cohortRows: cohortRows,
    cohortNotes: cohortNotes,
    shownMonths: shownMonths,
    chartData: chartData,
    curveRows: curveRows,
    sensitivityRows: sensitivityRows,
    sensitivityNote: sensitivityNote,
    segmentRows: segmentRows,
    inputRows: inputRows,
    buildSummary: buildSummary,
    buildCsvRows: buildCsvRows,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CacLtvReport = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
