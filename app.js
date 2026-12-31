// Reads the inputs, runs the math in ltv.js, and writes the result to the
// page. Nothing here stores or sends anything.
(function () {
  "use strict";

  var F = window.CacLtvFormat;
  var Calc = window.CacLtvCalc;
  var Share = window.CacLtvShare;
  var Csv = window.CacLtvCsv;
  var Report = window.CacLtvReport;
  var Chart = window.CacLtvChart;
  var Sample = window.CacLtvSample;

  var CSV_NAME = "cac-payback-ltv-results.csv";

  // The fields that are always on the page, by id. Each is also a key of the inputs.
  var TEXT_FIELDS = ["customers", "lag", "arpa", "margin", "churn", "expansion", "nrr", "discount", "cap", "churnStep", "marginStep", "asOf", "earlyChurn", "earlyMonths", "contraction"];
  var SEGMENT_FIELDS = [
    ["name", "Name"],
    ["spend", "Spend"],
    ["customers", "New customers"],
    ["arpa", "Revenue per account"],
    ["churn", "Churn (%)"],
  ];

  // How many spend lines and segments the page holds right now.
  var lineCount = 0;
  var segmentCount = 0;
  var lastResult = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function empty(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function showError(id, text) {
    var node = byId(id);
    node.textContent = text;
    node.hidden = text === "";
  }

  // One labelled text field built by script. The label always points at it.
  function field(id, labelText, value, decimal, maxLength) {
    var wrap = make("div", "field");
    var label = make("label", "", labelText);
    label.setAttribute("for", id);
    var input = make("input");
    input.type = "text";
    input.id = id;
    input.maxLength = maxLength;
    input.autocomplete = "off";
    input.spellcheck = false;
    if (decimal) input.setAttribute("inputmode", "decimal");
    input.value = value;
    wrap.appendChild(label);
    wrap.appendChild(input);
    return wrap;
  }

  function removeButton(id, words, onClick) {
    var button = make("button", "button small", "Remove");
    button.type = "button";
    button.id = id;
    button.setAttribute("aria-label", words);
    button.addEventListener("click", onClick);
    return button;
  }

  // The spend lines: a name, an amount and a tick for each.
  function buildLines(lines) {
    var box = byId("lines");
    empty(box);
    lineCount = lines.length;
    lines.forEach(function (line, index) {
      var number = index + 1;
      var row = make("div", "line");
      row.appendChild(field("line-name-" + index, "Name of spend line " + number, line.name, false, Calc.MAX_NAME));
      var amount = field("line-amount-" + index, "Amount of spend line " + number, line.amount, true, Calc.MAX_TEXT);
      var error = make("p", "error");
      error.id = "line-error-" + index;
      error.hidden = true;
      amount.appendChild(error);
      // The id is built from the line's position, never from typed text.
      amount.children[1].setAttribute("aria-describedby", error.id);
      row.appendChild(amount);
      var tick = make("div", "check");
      var box2 = make("input");
      box2.type = "checkbox";
      box2.id = "line-in-" + index;
      box2.checked = line.included;
      var label = make("label", "", "Count line " + number + " in CAC");
      label.setAttribute("for", box2.id);
      tick.appendChild(box2);
      tick.appendChild(label);
      row.appendChild(tick);
      if (lines.length > 1) {
        row.appendChild(removeButton("line-remove-" + index, "Remove spend line " + number, function () {
          var state = readForm();
          state.lines.splice(index, 1);
          applyState(state);
          byId("add-line").focus();
        }));
      }
      box.appendChild(row);
    });
    byId("add-line").disabled = lines.length >= Calc.MAX_LINES;
  }

  // The segments: five fields each, all optional.
  function buildSegments(segments) {
    var box = byId("segments");
    empty(box);
    segmentCount = segments.length;
    segments.forEach(function (segment, index) {
      var number = index + 1;
      var row = make("div", "segment");
      SEGMENT_FIELDS.forEach(function (entry) {
        var isName = entry[0] === "name";
        row.appendChild(field("segment-" + entry[0] + "-" + index, entry[1] + ", segment " + number, segment[entry[0]], !isName, isName ? Calc.MAX_NAME : Calc.MAX_TEXT));
      });
      row.appendChild(removeButton("segment-remove-" + index, "Remove segment " + number, function () {
        var state = readForm();
        state.segments.splice(index, 1);
        applyState(state);
        byId("add-segment").focus();
      }));
      var error = make("p", "error");
      error.id = "segment-error-" + index;
      error.hidden = true;
      row.appendChild(error);
      box.appendChild(row);
    });
    byId("add-segment").disabled = segments.length >= Calc.MAX_SEGMENTS;
  }

  // Puts a set of inputs on the page. It is made well formed first, so
  // whatever is passed in, only short strings and fixed choices get through.
  function applyState(input) {
    var state = Calc.normalize(input);
    byId("currency").value = state.currency;
    byId("arpaUnit").value = state.arpaUnit;
    byId("churnUnit").value = state.churnUnit;
    byId("billing").value = state.billing;
    TEXT_FIELDS.forEach(function (key) {
      byId(key).value = state[key];
    });
    // The pasted cohort table only ever goes back into its own box.
    byId("cohorts").value = state.cohorts;
    buildLines(state.lines);
    buildSegments(state.segments);
    render();
  }

  // The inputs as the page holds them now.
  function readForm() {
    var state = { currency: byId("currency").value, arpaUnit: byId("arpaUnit").value, churnUnit: byId("churnUnit").value, billing: byId("billing").value, lines: [], segments: [] };
    TEXT_FIELDS.forEach(function (key) {
      state[key] = byId(key).value;
    });
    for (var i = 0; i < lineCount; i++)
      state.lines.push({ name: byId("line-name-" + i).value, amount: byId("line-amount-" + i).value, included: byId("line-in-" + i).checked });
    for (var s = 0; s < segmentCount; s++) {
      var segment = {};
      SEGMENT_FIELDS.forEach(function (entry) {
        segment[entry[0]] = byId("segment-" + entry[0] + "-" + s).value;
      });
      state.segments.push(segment);
    }
    state.cohorts = byId("cohorts").value;
    return Calc.normalize(state);
  }

  function fillList(id, texts) {
    var list = byId(id);
    empty(list);
    texts.forEach(function (text) {
      list.appendChild(make("li", "", text));
    });
    list.hidden = texts.length === 0;
  }

  // Replaces the rows of a table body. Each row is a list of plain text
  // cells, and the first cell is the row's heading.
  function fillRows(id, rows, classes) {
    var body = byId(id);
    empty(body);
    rows.forEach(function (texts, index) {
      var row = make("tr", classes ? classes[index] : "");
      texts.forEach(function (text, at) {
        var cell = make(at === 0 ? "th" : "td", "", text);
        if (at === 0) cell.setAttribute("scope", "row");
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
  }

  // Runs the math on what the page holds and redraws everything.
  function render() {
    var result = Calc.compute(readForm());
    lastResult = result;
    var code = result.currency;

    TEXT_FIELDS.forEach(function (key) {
      showError(key + "-error", result.errors[key]);
    });
    showError("cohorts-error", result.errors.cohorts);
    result.lineErrors.forEach(function (message, index) {
      showError("line-error-" + index, message);
    });
    result.segmentErrors.forEach(function (bad, index) {
      showError("segment-error-" + index, bad.length === 0 ? "" : "A number in this segment cannot be used. Use plain numbers of zero or more, and a churn from 0 to 100.");
    });

    var spend = result.spend;
    byId("spend-total").textContent =
      spend.typed === 0
        ? "Nothing typed yet."
        : "Counted in CAC: " + F.money(spend.included === null ? 0 : spend.included, code) + ". Left out: " + F.money(spend.excluded, code) + ".";
    byId("arpa-help").textContent =
      result.arpa === null
        ? "Recurring revenue from one customer, on average."
        : result.arpaUnit === "year"
          ? "That is " + F.money(result.arpa, code) + " a month: the yearly figure / 12."
          : "That is " + F.money(result.arpa * 12, code) + " a year.";
    byId("churn-help").textContent =
      result.churn === null
        ? "The share of customers who leave. A yearly figure is converted to a monthly one by compounding."
        : result.churnUnit === "year"
          ? F.percent(result.churnTyped) + " a year is " + F.percent(result.churn * 100) + " a month, by compounding. It is not the yearly figure / 12."
          : F.percent(result.churnTyped) + " a month compounds to " + F.percent(result.churnAnnual * 100) + " a year.";

    // The cohort table: what was observed, beside what is typed.
    var observed = result.cohorts.overall;
    byId("use-observed").disabled = observed === null;
    byId("cohort-status").textContent =
      observed === null
        ? result.cohorts.typed
          ? "No cohort can be used yet."
          : "No cohort table pasted."
        : "Observed: " + F.percent(observed.churn * 100) + " a month from " + F.plural(observed.cohorts, "cohort", "cohorts") + ". " +
          (result.churn === null ? "No churn is typed yet." : "Typed: " + F.percent(result.churn * 100) + " a month.");

    // An early and a later rate from the same table, when it can give both.
    var two = result.cohorts.split;
    byId("use-observed-split").disabled = two === null;
    byId("split-status").textContent =
      two !== null
        ? "Observed: " + F.percent(two.early * 100) + " a month for the first " + F.months(two.months) + ", then " + F.percent(two.later * 100) + " a month."
        : observed === null
          ? "Needs a cohort table and the months the early churn applies for."
          : result.cohorts.splitReason;

    byId("verdict").textContent = Report.verdict(result, F);
    byId("copy-box").hidden = true;
    var started = spend.typed > 0 || result.customers !== null || result.arpa !== null || result.margin !== null || result.churn !== null || observed !== null;
    byId("results-body").hidden = !started;
    if (!started) return;

    Report.cards(result, F).forEach(function (card, index) {
      byId("card-label-" + index).textContent = card.label;
      byId("card-" + index).textContent = card.text;
    });
    fillList("notes", Report.notes(result, F));
    fillList("definitions", Report.definitions(result, F));
    fillRows("payback-rows", Report.paybackRows(result, F).map(function (row) {
      return [row.label, row.formula, row.text];
    }));
    byId("payback-note").textContent = Report.BILLING_NOTE;
    var ltv = Report.ltvRows(result, F);
    fillRows("ltv-rows", ltv.map(function (row) {
      return [row.label, row.formula, row.text, row.ratio, row.used ? "Headline" : ""];
    }), ltv.map(function (row) {
      return row.used ? "marked" : "";
    }));

    var retention = Report.retentionRows(result, F);
    byId("retention-results").hidden = retention.length === 0;
    byId("retention-note").textContent = Report.retentionNote(result, F);
    fillRows("retention-rows", retention.map(function (row) {
      return [row.label, row.formula, row.text];
    }));

    var cohorts = Report.cohortRows(result, F);
    byId("cohort-results").hidden = cohorts.length === 0;
    fillRows("cohort-rows", cohorts.map(function (row) {
      return row.cells;
    }), cohorts.map(function (row) {
      return row.total ? "total" : "";
    }));
    fillList("cohort-notes", Report.cohortNotes(result, F));

    var chart = Report.chartData(result, F);
    Chart.draw(byId("chart"), chart);
    var curve = Report.curveRows(result, F);
    byId("curve-wrap").hidden = curve.length === 0;
    byId("curve-note").textContent =
      chart === null
        ? result.main.blocked
          ? "The curve needs expansion or net revenue retention, not both."
          : "The curve needs revenue per account, gross margin and churn."
        : "Month 1 is paid in full. After each month, churn takes its share of customers and expansion grows what the rest pay. The curve is not discounted.";
    fillRows("curve-rows", curve.map(function (row) {
      return row.cells;
    }), curve.map(function (row) {
      return row.breakEven ? "marked" : "";
    }));

    fillList("worked", Report.worked(result, F));

    var sensitivity = Report.sensitivityRows(result, F);
    byId("sensitivity-results").hidden = sensitivity.length === 0;
    byId("sensitivity-note").textContent = Report.sensitivityNote(result, F);
    fillRows("sensitivity-rows", sensitivity.map(function (row) {
      return row.cells;
    }), sensitivity.map(function (row) {
      return row.base ? "marked" : "";
    }));

    var segments = Report.segmentRows(result, F);
    byId("segment-results").hidden = segments.length === 0;
    fillRows("segment-rows", segments);
  }

  function setStatus(id, text) {
    var status = byId(id);
    status.textContent = text;
    setTimeout(function () {
      if (status.textContent === text) status.textContent = "";
    }, 6000);
  }

  // Shows text in a read-only box to copy by hand, for when the clipboard is not available.
  function showCopyBox(text, label) {
    byId("copy-box-label").textContent = label;
    var area = byId("copy-text");
    area.value = text;
    byId("copy-box").hidden = false;
    area.focus();
    area.select();
  }

  function copyText(text, doneMessage, boxLabel) {
    function done() {
      setStatus("copy-status", doneMessage);
    }
    function fallback() {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.className = "offscreen";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (error) {}
      document.body.removeChild(area);
      if (ok) done();
      else showCopyBox(text, boxLabel);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }

  // The download is built in the browser and saved straight to the device.
  // The file name is always the fixed name above.
  function saveFile(text, type, fileName, doneMessage) {
    try {
      var blob = new Blob([text], { type: type });
      var url = URL.createObjectURL(blob);
      var link = make("a", "offscreen");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      setStatus("copy-status", doneMessage);
    } catch (error) {
      setStatus("copy-status", "The download did not work in this browser.");
    }
  }

  // The inputs travel in the part of the address after the "#", which a
  // browser never sends to a server. The link is only built when someone
  // asks for it. The address bar is never updated while typing, so the
  // numbers stay out of browser history.
  function inputsLink() {
    return location.href.split("#")[0] + "#" + Share.encode(readForm());
  }

  // Fills the fields from a shared link, then removes the inputs from the
  // address. A fragment that is not a well formed link is left alone and ignored.
  function readHash() {
    var state = Share.decode(location.hash);
    if (state === null) return false;
    applyState(state);
    try {
      history.replaceState(null, "", location.href.split("#")[0]);
    } catch (error) {
      // Some browsers refuse this for local files. The tool still works.
    }
    return true;
  }

  applyState(Calc.emptyState());
  if (readHash()) setStatus("start-status", "Numbers loaded from the link.");

  window.addEventListener("hashchange", function () {
    if (readHash()) setStatus("start-status", "Numbers loaded from the link.");
  });

  byId("inputs").addEventListener("input", render);
  byId("inputs").addEventListener("change", render);

  byId("add-line").addEventListener("click", function () {
    var state = readForm();
    if (state.lines.length >= Calc.MAX_LINES) return;
    state.lines.push({ name: "", amount: "", included: true });
    applyState(state);
    byId("line-name-" + (lineCount - 1)).focus();
  });

  byId("add-segment").addEventListener("click", function () {
    var state = readForm();
    if (state.segments.length >= Calc.MAX_SEGMENTS) return;
    state.segments.push({ name: "", spend: "", customers: "", arpa: "", churn: "" });
    applyState(state);
    byId("segment-name-" + (segmentCount - 1)).focus();
  });

  byId("load-example").addEventListener("click", function () {
    applyState(Sample.EXAMPLE);
    setStatus("start-status", "Example loaded. Every number and name in it is made up.");
  });

  byId("clear").addEventListener("click", function () {
    applyState(Calc.emptyState());
    setStatus("start-status", "Cleared.");
  });

  byId("copy-summary").addEventListener("click", function () {
    copyText(Report.buildSummary(lastResult, F), "Summary copied.", "Copy this summary by hand");
  });

  // What to say once the link is copied. The cohort table is left out of a
  // link that would be too long for the page to accept, and the page says so.
  function linkMessage() {
    return Share.leavesOutCohorts(readForm())
      ? "Link copied. It holds every input on this page, the names included, but not the cohort table, which does not fit in a link this long."
      : "Link copied. It holds every input on this page, the names included.";
  }

  byId("copy-link").addEventListener("click", function () {
    copyText(inputsLink(), linkMessage(), "Copy this link by hand");
  });

  // Puts the churn observed in the cohort table into the churn field, per
  // month. The figure is a number the page worked out, never pasted text.
  byId("use-observed").addEventListener("click", function () {
    var observed = lastResult.cohorts.overall;
    if (observed === null) return;
    var state = readForm();
    state.churn = observed.percent;
    state.churnUnit = "month";
    applyState(state);
    setStatus("start-status", "Churn is now " + observed.percent + "% a month, the figure observed in the cohort table.");
  });

  // The same for the early and the later rate. Both are numbers the page
  // worked out. The months stay as typed.
  byId("use-observed-split").addEventListener("click", function () {
    var two = lastResult.cohorts.split;
    if (two === null) return;
    var state = readForm();
    state.earlyChurn = two.percentEarly;
    state.churn = two.percentLater;
    state.churnUnit = "month";
    applyState(state);
    setStatus("start-status", "Churn is now " + two.percentEarly + "% a month for the first " + F.months(two.months) + " and " + two.percentLater + "% a month after, the figures observed in the cohort table.");
  });

  byId("save-csv").addEventListener("click", function () {
    var rows = Report.buildCsvRows(lastResult, F);
    saveFile("\ufeff" + Csv.serialize(rows), "text/csv;charset=utf-8", CSV_NAME, "Saved " + CSV_NAME + ".");
  });

  byId("print").addEventListener("click", function () {
    window.print();
  });
})();
