// Tests for the math in ltv.js. The expected figures are worked by hand in
// the comments, not copied from a run.
const test = require("node:test");
const assert = require("node:assert/strict");

const C = require("../ltv.js");

const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= (tolerance || 1e-9), `${actual} is not close to ${expected}`);

// Spend 600 on 1 customer, 100 a month at a 50% margin, 5% monthly churn, no cap.
const simple = (changes) =>
  Object.assign(
    { lines: [{ name: "All", amount: "600", included: true }], customers: "1", arpa: "100", margin: "50", churn: "5", cap: "" },
    changes || {}
  );
const main = (changes) => C.compute(simple(changes)).main;

// Reading a typed number.

const NUMBERS = [
  ["120", 120],
  ["  120  ", 120],
  ["1,200,000", 1200000],
  ["1,200.50", 1200.5],
  ["$4,500", 4500],
  ["CA$10", 10],
  ["A$10", 10],
  ["\u20ac99.5", 99.5],
  ["\u00a31", 1],
  ["24%", 24],
  ["24 %", 24],
  [".5", 0.5],
  ["5.", 5],
  ["0", 0],
  ["-20", -20],
  ["-$20", -20],
  ["000012", 12],
];
for (const [text, value] of NUMBERS) {
  test(`the typed number ${JSON.stringify(text)} is read as ${value}`, () => {
    assert.equal(C.parseNumber(text), value);
  });
}

for (const text of ["", "   ", null, undefined, {}, []]) {
  test(`${JSON.stringify(text)} is read as blank`, () => {
    assert.equal(C.parseNumber(text), null);
  });
}

const NOT_NUMBERS = ["abc", "1e5", "12,34", "1,2345", "1 200", "--5", "5-", "0x10", "Infinity", "NaN", "1.2.3", "=1+1", "<b>1</b>", "1".repeat(41), "$", "%", "."];
for (const text of NOT_NUMBERS) {
  test(`${JSON.stringify(text.slice(0, 12))} is not a number`, () => {
    assert.ok(Number.isNaN(C.parseNumber(text)));
  });
}

// Converting rates.

test("a yearly churn becomes the monthly churn that compounds to it", () => {
  // 1 - (1 - 0.24)^(1/12). Twelve months of it must give 24% back.
  const monthly = C.monthlyChurn(0.24);
  near(Math.pow(1 - monthly, 12), 0.76, 1e-12);
  near(monthly, 0.0226102, 1e-7);
  assert.ok(monthly > 0.02, "compounding gives more than 24% / 12");
});

test("a yearly churn of 0 or 100 percent is the same each month", () => {
  assert.equal(C.monthlyChurn(0), 0);
  assert.equal(C.monthlyChurn(1), 1);
});

test("a monthly churn compounds to a yearly one", () => {
  // 1 - 0.9^12 = 1 - 0.282429536481 = 0.717570463519
  near(C.annualChurn(0.1), 0.717570463519, 1e-12);
  near(C.annualChurn(C.monthlyChurn(0.36)), 0.36, 1e-12);
});

test("a yearly growth rate becomes the monthly rate that compounds to it", () => {
  // (1.21)^(1/2) = 1.1, so twelve months at the monthly rate give 21% back.
  near(Math.pow(1 + C.monthlyGrowth(0.21), 12), 1.21, 1e-12);
  assert.equal(C.monthlyGrowth(0), 0);
});

test("a geometric sum adds up the series, and handles a ratio of one", () => {
  assert.equal(C.geometric(0.5, 3), 1.75);
  assert.equal(C.geometric(1, 7), 7);
  assert.equal(C.geometric(2, 4), 15);
  assert.equal(C.geometric(0, 5), 1);
});

// The core figures.

test("CAC is the counted spend divided by the customers won", () => {
  const result = C.compute({ lines: [{ amount: "540000" }], customers: "120" });
  assert.equal(result.main.cac, 4500);
});

test("the simple case: CAC, margin, both paybacks, lifetime, LTV and the ratio", () => {
  const m = main();
  assert.equal(m.cac, 600);
  assert.equal(m.marginMonthly, 50); // 100 x 50%
  assert.equal(m.paybackMargin, 12); // 600 / 50
  assert.equal(m.paybackRevenue, 6); // 600 / 100
  near(m.lifetimeUncapped, 20); // 1 / 0.05
  near(m.lifetime, 20);
  near(m.ltvUncapped, 1000); // 50 / 0.05
  near(m.ltv, 1000);
  assert.equal(m.ltvKind, "uncapped");
  near(m.ratio, 1000 / 600);
  assert.equal(m.ltvCapped, null);
  assert.equal(m.ltvDiscounted, null);
});

test("the break-even month counts churn, so it comes after the payback", () => {
  // Added up margin is 1000 x (1 - 0.95^t). It reaches 600 when 0.95^t <= 0.4,
  // which is t >= ln 0.4 / ln 0.95 = 17.86, so month 18.
  const m = main();
  assert.equal(m.breakEven, 18);
  assert.ok(m.curve[17] < 600 && m.curve[18] >= 600);
});

test("the curve starts at nothing and adds one expected month at a time", () => {
  const m = main({ churn: "50", arpa: "200" });
  // 100, then 50, then 25, then 12.5
  assert.deepEqual(m.curve.slice(0, 5), [0, 100, 150, 175, 187.5]);
});

test("a cap shortens the lifetime and the LTV, and the headline uses it", () => {
  // 0.95^12 = 0.540360087662, so 1000 x (1 - 0.540360087662) = 459.639912338
  const m = main({ cap: "12" });
  near(m.ltvCapped, 459.639912338, 1e-6);
  near(m.lifetimeCapped, 9.19279824676, 1e-8);
  assert.equal(m.ltvKind, "capped");
  assert.equal(m.ltv, m.ltvCapped);
  assert.equal(m.lifetime, m.lifetimeCapped);
  near(m.ltvUncapped, 1000);
  assert.equal(m.curve.length, 13);
});

test("payback that is never reached inside the cap gives no month, and says so", () => {
  const m = main({ cap: "12" });
  assert.equal(m.breakEven, null);
  assert.equal(m.breakEvenReason, "Not reached within the cap of 12 months.");
  // CAC / margin is exactly 12, which is not past a cap of 12.
  assert.equal(m.paybackMarginPastCap, false);
  const shorter = main({ cap: "11" });
  assert.equal(shorter.paybackMargin, 12);
  assert.equal(shorter.paybackMarginPastCap, true);
  assert.equal(shorter.breakEven, null);
});

test("with no cap, a cost that lifetime margin never covers is not reached in 600 months", () => {
  // LTV is 1000, so a CAC of 1500 is never earned back.
  const m = main({ lines: [{ amount: "1500" }] });
  assert.equal(m.breakEven, null);
  assert.equal(m.breakEvenReason, "Not reached within 600 months, the most this tool counts.");
  assert.equal(m.paybackMargin, 30);
  assert.equal(m.curve.length, 601);
});

// Customers.

test("zero customers gives no CAC and says why", () => {
  const result = C.compute(simple({ customers: "0" }));
  assert.equal(result.main.cac, null);
  assert.equal(result.main.cacReason, "No customers were won, so there is nothing to divide the spend by.");
  assert.equal(result.main.paybackMargin, null);
  assert.equal(result.main.ratio, null);
  assert.equal(result.main.breakEven, null);
  // What does not need CAC is still worked out.
  near(result.main.ltv, 1000);
  assert.equal(result.ready, true);
});

test("zero spend gives a CAC of zero, payback at once and no ratio", () => {
  const m = main({ lines: [{ amount: "0" }] });
  assert.equal(m.cac, 0);
  assert.equal(m.paybackMargin, 0);
  assert.equal(m.paybackRevenue, 0);
  assert.equal(m.breakEven, 0);
  assert.equal(m.ratio, null);
  assert.equal(m.ratioReason, "CAC is zero, so there is no ratio.");
});

// Churn at its edges.

test("zero churn has no end: no lifetime and no LTV without a cap", () => {
  const m = main({ churn: "0" });
  assert.equal(m.lifetime, null);
  assert.match(m.lifetimeReason, /^Churn is zero, so the lifetime has no end\./);
  assert.equal(m.ltv, null);
  assert.equal(m.ltvReason, m.lifetimeReason);
  assert.equal(m.ratio, null);
  // The payback and the break-even do not need an end.
  assert.equal(m.paybackMargin, 12);
  assert.equal(m.breakEven, 12);
});

test("zero churn with a cap counts every month of the cap in full", () => {
  const m = main({ churn: "0", cap: "24" });
  assert.equal(m.lifetime, 24);
  assert.equal(m.ltv, 1200); // 24 x 50
  assert.equal(m.ltvUncapped, null);
  assert.equal(m.ratio, 2);
});

test("100 percent churn is a lifetime of one month and an LTV of one month's margin", () => {
  const m = main({ churn: "100" });
  assert.equal(m.lifetime, 1);
  assert.equal(m.ltv, 50);
  assert.equal(m.breakEven, null);
  assert.deepEqual(m.curve.slice(0, 4), [0, 50, 50, 50]);
  const capped = main({ churn: "100", cap: "60" });
  assert.equal(capped.lifetime, 1);
  assert.equal(capped.ltv, 50);
});

test("100 percent yearly churn is 100 percent monthly churn", () => {
  const result = C.compute(simple({ churn: "100", churnUnit: "year" }));
  assert.equal(result.churn, 1);
  assert.equal(result.main.lifetime, 1);
});

// Margin at its edges.

test("a margin of zero never pays back, and LTV is zero", () => {
  const m = main({ margin: "0" });
  assert.equal(m.marginMonthly, 0);
  assert.equal(m.paybackMargin, null);
  assert.equal(m.paybackMarginReason, "Margin per account is zero or below, so the cost is never earned back.");
  assert.equal(m.breakEven, null);
  assert.equal(m.breakEvenReason, m.paybackMarginReason);
  assert.equal(m.ltv, 0);
  assert.equal(m.ratio, 0);
  // Revenue payback ignores margin, so it is still there.
  assert.equal(m.paybackRevenue, 6);
});

test("a margin below zero never pays back, and LTV is below zero", () => {
  const m = main({ margin: "-20" });
  assert.equal(m.marginMonthly, -20);
  assert.equal(m.paybackMargin, null);
  near(m.ltv, -400); // -20 / 0.05
  assert.ok(m.ratio < 0);
  assert.ok(m.curve[10] < 0);
});

test("a margin outside -100 to 100 is refused with a message", () => {
  for (const margin of ["101", "-101", "abc"]) {
    const result = C.compute(simple({ margin }));
    assert.equal(result.margin, null);
    assert.equal(result.errors.margin, "Use a percent from -100 to 100.");
    assert.equal(result.ready, false);
  }
});

test("revenue of zero gives no revenue payback and says why", () => {
  const m = main({ arpa: "0" });
  assert.equal(m.paybackRevenue, null);
  assert.equal(m.paybackRevenueReason, "Revenue per account is zero, so the cost is never earned back.");
  assert.equal(m.paybackMargin, null);
});

// Expansion.

test("expansion makes each later month worth more", () => {
  // Monthly growth g with (1 + g)^12 = 1.21. LTV = 50 / (1 - 0.95 x (1 + g)).
  const g = Math.pow(1.21, 1 / 12) - 1;
  const m = main({ expansion: "21" });
  near(m.ltv, 50 / (1 - 0.95 * (1 + g)), 1e-6);
  assert.ok(m.ltv > 1000);
  // Lifetime is about customers, so expansion does not change it.
  near(m.lifetime, 20);
});

test("expansion larger than churn has no uncapped LTV, and says a cap is needed", () => {
  const m = main({ churn: "1", churnUnit: "year", expansion: "20" });
  assert.equal(m.ltvUncapped, null);
  assert.equal(m.ltv, null);
  assert.equal(
    m.ltvReason,
    "Expansion is as large as churn or larger, so lifetime value grows without bound. Set a cap on lifetime to get a figure."
  );
  assert.equal(m.ratio, null);
});

test("expansion larger than churn with a cap gives a finite figure that depends on the cap", () => {
  const short = main({ churn: "1", churnUnit: "year", expansion: "20", cap: "24" });
  const long = main({ churn: "1", churnUnit: "year", expansion: "20", cap: "48" });
  assert.ok(isFinite(short.ltv) && isFinite(long.ltv));
  assert.ok(long.ltv > 2 * short.ltv, "doubling the cap more than doubles the figure");
  assert.equal(short.ltvUncapped, null);
  assert.match(short.ltvUncappedReason, /grows without bound/);
});

test("expansion exactly as large as churn makes every month worth the same", () => {
  const m = C.metrics({ spend: 100, customers: 1, arpa: 100, margin: 50, churn: 0.5, growth: 1, discount: null, cap: 10 });
  assert.equal(m.ltvCapped, 500); // 10 months x 50
  assert.equal(m.ltvUncapped, null);
  const open = C.metrics({ spend: 100, customers: 1, arpa: 100, margin: 50, churn: 0.5, growth: 1, discount: 0.1, cap: null });
  // Every month is 50, and a 10% monthly discount gives 50 / (1 - 1 / 1.1) = 550 with no cap.
  near(open.ltv, 550, 1e-9);
  assert.equal(open.ltvReason, "");
  assert.match(open.ltvUncappedReason, /Set a cap on lifetime/);
  const flat = C.metrics({ spend: 100, customers: 1, arpa: 100, margin: 50, churn: 0.5, growth: 1, discount: 0, cap: null });
  assert.equal(flat.ltv, null, "a discount rate of zero does not end the sum");
  assert.match(flat.ltvReason, /Set a cap on lifetime/);
});

test("two months with expansion, by hand", () => {
  // Month 1: 50. Month 2: 50 x 0.5 x 2 = 50. Month 3: 50.
  const m = C.metrics({ spend: 120, customers: 1, arpa: 100, margin: 50, churn: 0.5, growth: 1, discount: null, cap: 3 });
  assert.deepEqual(m.curve, [0, 50, 100, 150]);
  assert.equal(m.breakEven, 3);
});

// Discounting.

test("the discounted LTV divides month t by (1 + d)^(t - 1)", () => {
  // Churn 50%, monthly discount 25%: each month is 0.5 / 1.25 = 0.4 of the last.
  const open = C.metrics({ spend: 100, customers: 1, arpa: 100, margin: 50, churn: 0.5, growth: 0, discount: 0.25, cap: null });
  near(open.ltvDiscounted, 50 / 0.6);
  assert.equal(open.ltvKind, "discounted");
  near(open.ltvUncapped, 100);
  const capped = C.metrics({ spend: 100, customers: 1, arpa: 100, margin: 50, churn: 0.5, growth: 0, discount: 0.25, cap: 2 });
  near(capped.ltvDiscounted, 70); // 50 + 50 x 0.4
  near(capped.ltvCapped, 75); // 50 + 25
});

test("a discount rate of zero changes nothing but is still the headline variant", () => {
  const m = main({ discount: "0", cap: "36" });
  assert.equal(m.ltvKind, "discounted");
  assert.equal(m.ltvDiscounted, m.ltvCapped);
  const open = main({ discount: "0" });
  near(open.ltvDiscounted, 1000);
});

test("a yearly discount rate becomes a monthly one by compounding", () => {
  const result = C.compute(simple({ discount: "10" }));
  near(Math.pow(1 + result.discount, 12), 1.1, 1e-12);
  assert.ok(result.main.ltvDiscounted < result.main.ltvUncapped);
});

test("the curve and the break-even month are not discounted", () => {
  assert.deepEqual(main({ discount: "50" }).curve.slice(0, 20), main().curve.slice(0, 20));
  assert.equal(main({ discount: "50" }).breakEven, 18);
});

// Yearly and monthly inputs.

test("revenue typed per year is divided by 12", () => {
  const result = C.compute(simple({ arpa: "1200", arpaUnit: "year" }));
  assert.equal(result.arpa, 100);
  assert.equal(result.main.paybackMargin, 12);
});

test("yearly and monthly inputs that mean the same thing give the same figures", () => {
  const monthlyChurn = C.monthlyChurn(0.24) * 100;
  const yearly = C.compute(simple({ arpa: "1200", arpaUnit: "year", churn: "24", churnUnit: "year", cap: "60", expansion: "5", discount: "8" }));
  const monthly = C.compute(simple({ arpa: "100", arpaUnit: "month", churn: String(monthlyChurn), churnUnit: "month", cap: "60", expansion: "5", discount: "8" }));
  for (const key of ["cac", "paybackMargin", "paybackRevenue", "lifetime", "lifetimeUncapped", "ltvUncapped", "ltvCapped", "ltvDiscounted", "ltv", "ratio"]) {
    near(yearly.main[key], monthly.main[key], 1e-6);
  }
  assert.equal(yearly.main.breakEven, monthly.main.breakEven);
  near(monthly.churnAnnual, 0.24, 1e-9);
});

// Spend lines.

test("only ticked lines are counted in CAC", () => {
  const result = C.compute(
    simple({
      lines: [
        { name: "Paid", amount: "400", included: true },
        { name: "Pay", amount: "200", included: true },
        { name: "Brand", amount: "300", included: false },
      ],
    })
  );
  assert.equal(result.spend.included, 600);
  assert.equal(result.spend.excluded, 300);
  assert.equal(result.spend.total, 900);
  assert.equal(result.spend.typed, 3);
  assert.equal(result.spend.counted, 2);
  assert.equal(result.main.cac, 600);
});

test("a spend line with no amount is ignored, and one with no name gets one", () => {
  const result = C.compute(simple({ lines: [{ name: "", amount: "600" }, { name: "Later", amount: "" }] }));
  assert.equal(result.spend.typed, 1);
  assert.equal(result.spend.lines[0].name, "Line 1");
  assert.equal(result.main.cac, 600);
});

test("no ticked line means no CAC, with a reason", () => {
  const result = C.compute(simple({ lines: [{ name: "A", amount: "600", included: false }] }));
  assert.equal(result.spend.included, null);
  assert.equal(result.main.cac, null);
  assert.equal(result.main.cacReason, "No spend line is counted in CAC. Tick at least one.");
  assert.deepEqual(result.problems, ["No spend line is counted in CAC. Tick at least one."]);
});

test("a spend amount that is not a number is flagged and left out", () => {
  const result = C.compute(simple({ lines: [{ amount: "600" }, { amount: "lots" }, { amount: "-5" }] }));
  assert.deepEqual(result.lineErrors, ["", "Use a number from 0 to 1,000,000,000,000.", "Use a number from 0 to 1,000,000,000,000."]);
  assert.equal(result.spend.included, 600);
});

// The lag.

test("the lag is added to the payback to give the time from the spend", () => {
  const result = C.compute(simple({ lag: "3" }));
  assert.equal(result.lag, 3);
  assert.equal(result.paybackFromSpend, 15);
  // It changes no other figure.
  assert.equal(result.main.cac, 600);
  assert.equal(result.main.paybackMargin, 12);
});

test("no lag, a lag of zero and a payback past the cap give no time from the spend", () => {
  assert.equal(C.compute(simple()).paybackFromSpend, null);
  assert.equal(C.compute(simple({ lag: "0" })).paybackFromSpend, null);
  assert.equal(C.compute(simple({ lag: "3", cap: "6" })).paybackFromSpend, null);
});

// Blank, bad and huge inputs.

test("nothing typed gives no figures and lists what is missing", () => {
  for (const input of [undefined, null, {}, "text", 7, []]) {
    const result = C.compute(input);
    assert.equal(result.ready, false);
    assert.deepEqual(result.problems, [
      "Type the sales and marketing spend for the period.",
      "Type the new customers won in the period.",
      "Type the average revenue per account.",
      "Type the gross margin.",
      "Type the churn.",
    ]);
    for (const key of ["cac", "marginMonthly", "paybackMargin", "paybackRevenue", "lifetime", "ltv", "ratio", "breakEven", "curve"]) {
      assert.equal(result.main[key], null, key);
    }
    assert.equal(result.cap, 60, "the cap starts at 60");
  }
});

test("each figure appears as soon as its own inputs are there", () => {
  assert.equal(C.compute({ lines: [{ amount: "100" }], customers: "4" }).main.cac, 25);
  const partial = C.compute({ arpa: "100", margin: "50" }).main;
  assert.equal(partial.marginMonthly, 50);
  assert.equal(partial.ltv, null);
  assert.equal(C.compute({ churn: "10", cap: "" }).main.lifetime, 10);
});

const BAD_FIELDS = [
  ["customers", "-1"],
  ["customers", "1000000001"],
  ["lag", "121"],
  ["arpa", "1000000000001"],
  ["churn", "101"],
  ["churn", "-1"],
  ["expansion", "1001"],
  ["discount", "-3"],
  ["cap", "0"],
  ["cap", "601"],
  ["cap", "12.5"],
  ["churnStep", "0"],
  ["marginStep", "101"],
  ["arpa", "<script>"],
];
for (const [key, value] of BAD_FIELDS) {
  test(`${key} typed as ${JSON.stringify(value)} is treated as blank, with a message`, () => {
    const result = C.compute(simple({ [key]: value }));
    assert.notEqual(result.errors[key], "");
    const number = { customers: result.customers, lag: result.lag, arpa: result.arpa, churn: result.churn, expansion: result.expansion, discount: result.discount, cap: result.cap, churnStep: null, marginStep: null }[key];
    assert.equal(number, null);
  });
}

test("the largest numbers the page takes still give finite figures", () => {
  const result = C.compute({
    lines: [{ amount: "1000000000000" }],
    customers: "1",
    arpa: "1000000000000",
    margin: "100",
    churn: "0.0001",
    expansion: "1000",
    discount: "0",
    cap: "600",
  });
  const m = result.main;
  assert.equal(m.cac, 1e12);
  for (const key of ["paybackMargin", "lifetime", "ltvCapped", "ltvDiscounted", "ltv", "ratio"]) assert.ok(Number.isFinite(m[key]), key);
  assert.ok(m.curve.every(Number.isFinite));
  assert.equal(m.breakEven, 1);
});

test("a billion customers and a tiny spend still divide", () => {
  const m = main({ lines: [{ amount: "1" }], customers: "1000000000" });
  assert.equal(m.cac, 1e-9);
  assert.ok(m.ratio > 1e11);
});

test("a tiny churn with the cap emptied gives the long lifetime the cap is there for", () => {
  const m = main({ churn: "0.01" });
  near(m.lifetime, 10000, 1e-6);
  const capped = main({ churn: "0.01", cap: "60" });
  assert.ok(capped.lifetime < 60 && capped.lifetime > 59.8);
});

// Sensitivity.

test("no steps means no sensitivity table", () => {
  assert.equal(C.compute(simple()).sensitivity, null);
});

test("both steps give nine rows, with the inputs as typed in the middle", () => {
  const s = C.compute(simple({ churnStep: "1", marginStep: "10" })).sensitivity;
  assert.deepEqual(s.rows.map((row) => [row.churn, row.margin]), [
    [4, 40], [4, 50], [4, 60],
    [5, 40], [5, 50], [5, 60],
    [6, 40], [6, 50], [6, 60],
  ]);
  assert.deepEqual(s.rows.map((row) => row.base), [false, false, false, false, true, false, false, false, false]);
  near(s.rows[4].metrics.ltv, 1000);
  near(s.rows[0].metrics.ltv, 40 / 0.04); // 100 x 40% / 4%
  near(s.rows[8].metrics.ltv, 60 / 0.06);
  assert.equal(s.rows[0].metrics.paybackMargin, 15); // 600 / 40
});

test("one step gives three rows", () => {
  const churnOnly = C.compute(simple({ churnStep: "2" })).sensitivity;
  assert.deepEqual(churnOnly.rows.map((row) => [row.churn, row.margin]), [[3, 50], [5, 50], [7, 50]]);
  const marginOnly = C.compute(simple({ marginStep: "5" })).sensitivity;
  assert.deepEqual(marginOnly.rows.map((row) => [row.churn, row.margin]), [[5, 45], [5, 50], [5, 55]]);
});

test("the churn step moves churn in the unit it was typed in", () => {
  const s = C.compute(simple({ churn: "24", churnUnit: "year", churnStep: "4" })).sensitivity;
  assert.deepEqual(s.rows.map((row) => row.churn), [20, 24, 28]);
  near(s.rows[0].metrics.lifetime, 1 / C.monthlyChurn(0.2), 1e-9);
});

test("a step that takes churn or margin out of range drops those rows and counts them", () => {
  const s = C.compute(simple({ churn: "2", churnStep: "5", margin: "98", marginStep: "5" })).sensitivity;
  assert.deepEqual(s.rows.map((row) => [row.churn, row.margin]), [[2, 93], [2, 98], [7, 93], [7, 98]]);
  assert.equal(s.skipped, 5);
});

test("a decimal step leaves no long tail of digits", () => {
  const s = C.compute(simple({ churn: "0.3", churnStep: "0.1" })).sensitivity;
  assert.deepEqual(s.rows.map((row) => row.churn), [0.2, 0.3, 0.4]);
});

// Segments.

const segment = (changes) => Object.assign({ name: "", spend: "", customers: "", arpa: "", churn: "" }, changes);

test("a segment is worked out from its own four numbers", () => {
  const result = C.compute(simple({ segments: [segment({ name: "Plan A", spend: "1000", customers: "4", arpa: "200", churn: "10" })] }));
  const row = result.segments[0];
  assert.equal(row.name, "Plan A");
  assert.equal(row.metrics.cac, 250);
  assert.equal(row.metrics.paybackMargin, 2.5); // 250 / (200 x 50%)
  near(row.metrics.lifetime, 10);
  near(row.metrics.ltv, 1000); // 100 / 0.1
  near(row.metrics.ratio, 4);
  assert.equal(row.ownArpa, true);
  assert.equal(row.ownChurn, true);
});

test("a segment with no revenue or churn of its own uses the overall figure", () => {
  const result = C.compute(simple({ segments: [segment({ spend: "1200", customers: "2" })] }));
  const row = result.segments[0];
  assert.equal(row.name, "Segment 1");
  assert.equal(row.ownArpa, false);
  assert.equal(row.ownChurn, false);
  assert.equal(row.arpa, 100);
  assert.equal(row.churnPercent, 5);
  assert.equal(row.metrics.cac, 600);
  near(row.metrics.ltv, 1000);
});

test("blank segment rows are skipped, and the rest keep their place", () => {
  const result = C.compute(
    simple({ segments: [segment(), segment({ name: "B", spend: "100", customers: "1" }), segment({ spend: "  " }), segment({ name: "D" })] })
  );
  assert.deepEqual(result.segments.map((row) => [row.index, row.name]), [[1, "B"], [3, "D"]]);
  assert.equal(result.segments[1].metrics.cac, null);
  assert.equal(result.segments[1].metrics.cacReason, "");
});

test("a segment with zero customers has no CAC, with the reason", () => {
  const result = C.compute(simple({ segments: [segment({ name: "Z", spend: "100", customers: "0" })] }));
  assert.equal(result.segments[0].metrics.cac, null);
  assert.match(result.segments[0].metrics.cacReason, /^No customers were won/);
});

test("a segment number that cannot be used is flagged by field", () => {
  const result = C.compute(simple({ segments: [segment({ name: "Bad", spend: "x", customers: "-1", arpa: "1", churn: "200" }), segment({ name: "Ok", spend: "1" })] }));
  assert.deepEqual(result.segmentErrors, [["spend", "customers", "churn"], []]);
});

test("segments use the units, margin, expansion, discount rate and cap of the page", () => {
  const result = C.compute(
    simple({ arpaUnit: "year", arpa: "1200", churnUnit: "year", churn: "24", cap: "24", discount: "10", segments: [segment({ name: "S", spend: "600", customers: "1", arpa: "2400", churn: "24" })] })
  );
  const row = result.segments[0];
  assert.equal(row.arpa, 200);
  assert.equal(row.metrics.ltvKind, "discounted");
  near(row.metrics.ltv, 2 * result.main.ltv, 1e-6);
});

// Making inputs well formed.

test("the empty inputs have one ticked spend line and a cap of 60", () => {
  const state = C.emptyState();
  assert.deepEqual(state.lines, [{ name: "Sales and marketing spend", amount: "", included: true }]);
  assert.equal(state.cap, "60");
  assert.deepEqual(state.segments, []);
  assert.equal(state.arpaUnit, "month");
  assert.equal(state.churnUnit, "month");
});

test("normalize keeps what is well formed", () => {
  const state = C.normalize(simple({ currency: "EUR", arpaUnit: "year", churnUnit: "year", segments: [segment({ name: "A" })] }));
  assert.equal(state.currency, "EUR");
  assert.equal(state.arpaUnit, "year");
  assert.equal(state.churnUnit, "year");
  assert.equal(state.cap, "");
  assert.equal(state.segments.length, 1);
  assert.deepEqual(C.normalize(state), state);
});

test("normalize refuses unknown choices, long lists, long text and odd types", () => {
  const many = Array.from({ length: 30 }, (unused, i) => ({ name: "L" + i, amount: String(i), included: true }));
  const state = C.normalize({
    currency: "XXX",
    arpaUnit: "week",
    churnUnit: { toString: () => "year" },
    customers: { evil: true },
    lag: ["1"],
    arpa: 250,
    margin: "9".repeat(500),
    lines: many,
    segments: many.concat([null, 5, "x"]),
    __proto__: { polluted: true },
    extra: "ignored",
  });
  assert.equal(state.currency, "USD");
  assert.equal(state.arpaUnit, "month");
  assert.equal(state.churnUnit, "month");
  assert.equal(state.customers, "");
  assert.equal(state.lag, "");
  assert.equal(state.arpa, "250");
  assert.equal(state.margin.length, 40);
  assert.equal(state.lines.length, 8);
  assert.equal(state.segments.length, 6);
  assert.equal(state.extra, undefined);
  assert.equal({}.polluted, undefined);
  assert.deepEqual(Object.keys(state).sort(), Object.keys(C.emptyState()).sort());
});

test("a name is made one line and cut at 40 characters without splitting a character", () => {
  assert.equal(C.cleanName("  Paid\n\tmedia\u2028 one  "), "Paid media one");
  assert.equal(C.cleanName("x".repeat(100)).length, 40);
  const cut = C.cleanName("y".repeat(39) + "\ud83d\ude00");
  assert.equal(cut, "y".repeat(39));
  assert.equal(C.cleanName(42), "");
  assert.equal(C.cleanName(null), "");
});

test("the same inputs always give the same result", () => {
  assert.deepEqual(C.compute(simple({ churnStep: "1" })), C.compute(simple({ churnStep: "1" })));
});

test("compute does not change what it was given", () => {
  const input = simple({ segments: [segment({ name: "A", spend: "1" })] });
  const copy = JSON.parse(JSON.stringify(input));
  C.compute(input);
  assert.deepEqual(input, copy);
});

// Discounted lifetime value with no cap.

// The discounted series added up term by term, as a check on the closed form.
const discountedSum = (margin, keep, discount, terms) => {
  let total = 0;
  let month = margin;
  for (let t = 0; t < terms; t++) {
    total += month;
    month *= keep / (1 + discount);
  }
  return total;
};

test("zero churn with a discount rate and no cap: the discounted figure is finite", () => {
  // 50 a month for ever, discounted at 10% a year. d = 1.1^(1/12) - 1 = 0.00797414.
  // LTV = 50 / (1 - 1 / 1.00797414) = 50 x 1.00797414 / 0.00797414 = 6,320.27.
  const m = main({ churn: "0", discount: "10" });
  near(m.ltvDiscounted, 6320.27, 0.01);
  near(m.ltvDiscounted, discountedSum(50, 1, Math.pow(1.1, 1 / 12) - 1, 20000), 1e-6);
  assert.equal(m.ltvDiscountedReason, "");
  assert.equal(m.ltv, m.ltvDiscounted);
  assert.equal(m.ltvKind, "discounted");
  near(m.ratio, 6320.27 / 600, 1e-4);
  // The figure without the discount still has no end, and says so.
  assert.equal(m.ltvUncapped, null);
  assert.equal(m.ltvUncappedReason, "Churn is zero, so the lifetime has no end. Set a cap on lifetime to get a figure.");
});

test("expansion above churn with a larger discount rate and no cap: the discounted figure is finite", () => {
  // 12% a year churn, 15% expansion, 30% discount. A year of the plain series keeps
  // 0.88 x 1.15 = 1.012, so it grows. Discounted it keeps 1.012 / 1.3 = 0.7785 a year.
  const m = main({ churn: "12", churnUnit: "year", expansion: "15", discount: "30" });
  const keep = Math.pow(0.88 * 1.15, 1 / 12);
  const discount = Math.pow(1.3, 1 / 12) - 1;
  assert.ok(keep > 1);
  near(m.ltvDiscounted, 50 / (1 - keep / (1 + discount)), 1e-6);
  near(m.ltvDiscounted, discountedSum(50, keep, discount, 20000), 1e-6);
  assert.equal(m.ltvDiscountedReason, "");
  assert.equal(m.ltv, m.ltvDiscounted);
  assert.match(m.ltvUncappedReason, /grows without bound/);
});

test("expansion above churn and the discount rate together still needs the cap", () => {
  // 0.88 x 1.5 = 1.32 a year, discounted at 30%: 1.32 / 1.3 is above 1.
  const m = main({ churn: "12", churnUnit: "year", expansion: "50", discount: "30" });
  assert.equal(m.ltvDiscounted, null);
  assert.equal(m.ltv, null);
  assert.equal(
    m.ltvDiscountedReason,
    "Expansion is as large as churn and the discount rate together, or larger, so lifetime value grows without bound even when discounted. Set a cap on lifetime to get a figure."
  );
  assert.equal(m.ltvReason, m.ltvDiscountedReason);
  const capped = main({ churn: "12", churnUnit: "year", expansion: "50", discount: "30", cap: "60" });
  assert.ok(capped.ltvDiscounted > 0);
});

test("a discount rate of zero does not rescue a series with no end", () => {
  assert.equal(main({ churn: "0", discount: "0" }).ltvDiscounted, null);
  assert.equal(main({ churn: "0", discount: "0" }).ltvDiscountedReason, "Churn is zero, so the lifetime has no end. Set a cap on lifetime to get a figure.");
  assert.match(main({ churn: "1", churnUnit: "year", expansion: "20", discount: "0" }).ltvDiscountedReason, /^Expansion is as large as churn or larger/);
});

test("the discounted closed form with no cap matches the series added up, across many inputs", () => {
  // A fixed spread of churn, expansion and discount, with no random numbers.
  let checked = 0;
  for (const churn of [0, 0.5, 2, 5, 20, 60]) {
    for (const expansion of [0, 3, 15, 80, 400]) {
      for (const discount of [1, 8, 30, 250]) {
        const m = main({ churn: String(churn), expansion: String(expansion), discount: String(discount) });
        const keep = (1 - churn / 100) * Math.pow(1 + expansion / 100, 1 / 12);
        const d = Math.pow(1 + discount / 100, 1 / 12) - 1;
        if (keep / (1 + d) < 0.999) {
          const sum = discountedSum(50, keep, d, 40000);
          assert.ok(Math.abs(m.ltvDiscounted - sum) <= 1e-6 * Math.max(1, sum), `${churn} ${expansion} ${discount}`);
          checked++;
        } else if (keep / (1 + d) >= 1) assert.equal(m.ltvDiscounted, null);
      }
    }
  }
  assert.ok(checked > 60);
});

// Net revenue retention.

const yearly = (changes) => C.compute(simple(Object.assign({ churn: "20", churnUnit: "year" }, changes || {})));

test("net revenue retention is logo retention times one plus expansion, by hand", () => {
  // 20% yearly churn and 10% expansion: 0.8 x 1.1 = 0.88.
  const result = yearly({ expansion: "10" });
  near(result.nrr, 0.88, 1e-12);
  assert.equal(result.expansionFrom, "typed");
  assert.equal(result.expansionUsed, 10);
  assert.equal(result.nrrTyped, null);
});

test("with no expansion typed, net revenue retention is logo retention", () => {
  const result = yearly();
  near(result.nrr, 0.8, 1e-12);
  assert.equal(result.expansionFrom, "none");
  assert.equal(result.growth, null);
  // A monthly churn of 5% is 1 - 0.95^12 = 45.96% a year, so 54.04% stay.
  near(C.compute(simple()).nrr, Math.pow(0.95, 12), 1e-12);
});

test("a typed net revenue retention is turned into expansion, by hand", () => {
  // 110% with 20% yearly churn: 1.1 / 0.8 - 1 = 0.375.
  const result = yearly({ nrr: "110" });
  assert.equal(result.expansionFrom, "nrr");
  near(result.expansionUsed, 37.5, 1e-9);
  near(result.growth, Math.pow(1.375, 1 / 12) - 1, 1e-12);
  assert.equal(result.nrr, 1.1);
  assert.equal(result.expansion, null, "the expansion field itself stays empty");
  assert.equal(result.errors.nrr, "");
});

test("typing net revenue retention gives the same figures as typing the expansion it stands for", () => {
  const byNrr = yearly({ nrr: "110", cap: "60", discount: "10" }).main;
  const byExpansion = yearly({ expansion: "37.5", cap: "60", discount: "10" }).main;
  ["ltv", "ltvCapped", "ltvDiscounted", "ratio"].forEach((key) => near(byNrr[key], byExpansion[key], 1e-6));
  assert.equal(byNrr.breakEven, byExpansion.breakEven);
  // And the other way: the retention the page shows for an expansion gives that expansion back.
  const shown = yearly({ expansion: "12.5" });
  const back = yearly({ nrr: String(shown.nrr * 100) });
  near(back.expansionUsed, 12.5, 1e-6);
});

test("net revenue retention below logo retention means expansion below zero", () => {
  // 72% with 20% yearly churn: 0.72 / 0.8 - 1 = -0.1.
  const result = yearly({ nrr: "72" });
  near(result.expansionUsed, -10, 1e-9);
  assert.ok(result.growth < 0);
  // Each month is worth less than churn alone would leave, so lifetime value is below the plain figure.
  assert.ok(result.main.ltvUncapped < yearly().main.ltvUncapped);
  assert.ok(result.main.ltvUncapped > 0);
});

test("net revenue retention of zero leaves the first month only", () => {
  const result = yearly({ nrr: "0" });
  assert.equal(result.expansionUsed, -100);
  assert.equal(result.growth, -1);
  assert.equal(result.main.ltvUncapped, 50);
  assert.deepEqual(result.main.curve.slice(0, 4), [0, 50, 50, 50]);
  assert.equal(yearly({ nrr: "0", cap: "24" }).main.ltvCapped, 50);
});

test("typing both expansion and net revenue retention is refused, and nothing that needs expansion is shown", () => {
  const result = yearly({ expansion: "10", nrr: "88", cap: "60", discount: "5" });
  assert.equal(result.expansionFrom, "both");
  assert.equal(result.expansionUsed, null);
  assert.equal(result.nrr, null);
  assert.equal(result.errors.expansion, "Net revenue retention is typed too. Clear one of the two.");
  assert.equal(result.errors.nrr, "Expansion is typed too. Clear one of the two.");
  const m = result.main;
  assert.equal(m.blocked, true);
  ["ltv", "ltvUncapped", "ltvCapped", "ltvDiscounted", "ratio", "breakEven", "curve"].forEach((key) => assert.equal(m[key], null, key));
  assert.match(m.ltvReason, /^Expansion and net revenue retention are both typed\./);
  assert.equal(m.ltvKind, "discounted");
  // What does not need expansion is still worked out.
  assert.equal(m.cac, 600);
  assert.equal(m.paybackMargin, 12);
  assert.ok(m.lifetime > 0);
  // Even when the two agree, it is one or the other.
  assert.equal(yearly({ expansion: "10", nrr: "88" }).main.blocked, true);
});

test("the refusal reaches the sensitivity rows and the segments too", () => {
  const result = yearly({ expansion: "10", nrr: "88", churnStep: "5", segments: [{ name: "A", spend: "100", customers: "1", arpa: "", churn: "" }] });
  assert.equal(result.sensitivity.rows.length, 3);
  result.sensitivity.rows.forEach((row) => assert.equal(row.metrics.ltv, null));
  assert.equal(result.segments[0].metrics.blocked, true);
  assert.equal(result.segments[0].metrics.cac, 100);
});

test("net revenue retention with no churn typed waits for the churn", () => {
  const result = C.compute(simple({ churn: "", nrr: "110" }));
  assert.equal(result.nrr, null);
  assert.equal(result.growth, null);
  assert.equal(result.expansionFrom, "nrr");
  assert.equal(result.errors.nrr, "");
});

test("net revenue retention at full churn, or one that needs too much expansion, is not used and says why", () => {
  const full = C.compute(simple({ churn: "100", nrr: "50" }));
  assert.equal(full.expansionFrom, "unusable");
  assert.equal(full.errors.nrr, "At 100% churn nobody stays, so this says nothing about expansion. It is not used.");
  assert.equal(full.growth, null);
  assert.equal(full.nrr, null);
  // 1,100% with 50% yearly churn would be 11 / 0.5 - 1 = 2,100% expansion.
  const steep = C.compute(simple({ churn: "50", churnUnit: "year", nrr: "1100" }));
  assert.equal(steep.expansionFrom, "unusable");
  assert.match(steep.errors.nrr, /expansion above 1,000% a year/);
  // At the edge it is taken: 1,100% with no churn is exactly 1,000% expansion.
  const edge = C.compute(simple({ churn: "0", nrr: "1100", cap: "12" }));
  assert.equal(edge.expansionUsed, 1000);
});

test("a net revenue retention that is not a number in range is treated as blank, with a message", () => {
  for (const text of ["-5", "1100.1", "lots", "1e3"]) {
    const result = yearly({ nrr: text });
    assert.equal(result.nrrTyped, null, text);
    assert.equal(result.errors.nrr, "Use a percent from 0 to 1,100.", text);
    assert.equal(result.expansionFrom, "none", text);
  }
  assert.equal(yearly({ nrr: "110%" }).nrrTyped, 110);
});

test("the sensitivity rows and segments keep the expansion worked out from the typed churn", () => {
  const result = yearly({ nrr: "110", churnStep: "5", cap: "60" });
  const growth = Math.pow(1.375, 1 / 12) - 1;
  result.sensitivity.rows.forEach((row) => {
    const alone = C.metrics({ spend: 600, customers: 1, arpa: 100, margin: 50, churn: C.monthlyChurn(row.churn / 100), growth, discount: null, cap: 60, blocked: "" });
    near(row.metrics.ltv, alone.ltv, 1e-6);
  });
});

// The cohort table.

const cohorts = (text, asOf) => C.readCohorts(text, asOf === undefined ? "2026-06" : asOf);

test("one cohort, by hand: 100 down to 81 in two months is 10% a month", () => {
  const read = cohorts("2026-04, 100, 81");
  assert.equal(read.rows.length, 1);
  const row = read.rows[0];
  assert.equal(row.start, "2026-04");
  assert.equal(row.months, 2);
  assert.equal(row.left, 19);
  near(row.churn, 0.1, 1e-12);
  // 1 - 0.9^12 = 0.7176.
  near(row.annual, 0.7176, 1e-4);
  near(read.overall.churn, 0.1, 1e-9);
  assert.equal(read.overall.percent, "10");
  assert.equal(read.asOf, "2026-06");
  assert.deepEqual(read.problems, []);
});

test("months are counted from the start month to the as of month, across a year end", () => {
  assert.equal(cohorts("2025-11, 10, 10", "2026-02").rows[0].months, 3);
  assert.equal(cohorts("2024-06, 10, 10", "2026-06").rows[0].months, 24);
  assert.equal(cohorts("2026-05, 10, 10").rows[0].months, 1);
});

test("all cohorts together: one rate that leaves the same total still active, by hand", () => {
  // Both at 10% a month: 100 x 0.9^2 + 1000 x 0.9^3 = 81 + 729.
  near(cohorts("2026-04, 100, 81\n2026-03, 1000, 729").overall.churn, 0.1, 1e-9);
  // One month each, 100 to 50 and 100 to 100: 200 x (1 - c) = 150, so c = 25%.
  const mixed = cohorts("2026-05, 100, 50\n2026-05, 100, 100");
  near(mixed.overall.churn, 0.25, 1e-9);
  assert.equal(mixed.overall.atStart, 200);
  assert.equal(mixed.overall.active, 150);
  assert.equal(mixed.overall.left, 50);
  assert.equal(mixed.overall.cohorts, 2);
  // 100 to 64 in two months and 100 to 80 in one are both 20% a month.
  near(cohorts("2026-04, 100, 64\n2026-05, 100, 80").overall.churn, 0.2, 1e-9);
});

test("the rate for all cohorts does leave the same total still active", () => {
  const read = C.readCohorts(require("../sample.js").EXAMPLE.cohorts, "2026-06");
  const left = read.rows.reduce((sum, row) => sum + row.atStart * Math.pow(1 - read.overall.churn, row.months), 0);
  near(left, read.overall.active, 1e-6);
  assert.equal(read.overall.active, 203);
  // It sits between the lowest and the highest cohort rate.
  const rates = read.rows.map((row) => row.churn);
  assert.ok(read.overall.churn > Math.min(...rates) && read.overall.churn < Math.max(...rates));
});

test("nobody left and everybody left are 0% and 100%, with no odd numbers", () => {
  const kept = cohorts("2026-01, 40, 40\n2026-02, 7, 7");
  assert.equal(kept.overall.churn, 0);
  assert.equal(kept.rows[0].churn, 0);
  assert.equal(kept.overall.percent, "0");
  const lost = cohorts("2026-01, 40, 0\n2026-02, 7, 0");
  assert.equal(lost.overall.churn, 1);
  assert.equal(lost.rows[0].churn, 1);
  assert.equal(lost.rows[0].annual, 1);
  assert.equal(lost.overall.percent, "100");
  const part = cohorts("2026-01, 40, 0\n2026-02, 7, 7");
  assert.ok(part.overall.churn > 0 && part.overall.churn < 1);
  [kept, lost, part].forEach((read) => assert.doesNotMatch(JSON.stringify(read), /NaN|Infinity|null,"churn"/));
});

test("commas, tabs, semicolons and spaces all separate the three values, and a full date is read as its month", () => {
  const expected = cohorts("2026-01, 50, 45").rows;
  for (const line of ["2026-01,50,45", "2026-01\t50\t45", "2026-01; 50; 45", "2026-01 50 45", "  2026-01 ,  50 ,45  ", "2026-01-01, 50, 45", "2026-01-31\t50\t45"]) {
    assert.deepEqual(cohorts(line).rows, expected, JSON.stringify(line));
  }
});

test("a heading line and blank lines are skipped, and line numbers count every line", () => {
  const read = cohorts("Start month, At start, Still active\n\n2026-01, 50, 45\n\nnot a row\n2026-02, 10, 9");
  assert.deepEqual(read.rows.map((row) => [row.line, row.start]), [[3, "2026-01"], [6, "2026-02"]]);
  assert.deepEqual(read.problems, ["Line 5: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them."]);
  // Only the first line can be a heading.
  assert.equal(cohorts("2026-01, 50, 45\nStart, a, b").problems.length, 1);
});

test("a row that cannot be used is left out with a plain reason", () => {
  const read = cohorts(["2026-01, 50, 51", "2026-02, 0, 0", "2026-07, 10, 9", "2026-06, 10, 9", "2026-13, 10, 9", "2026-01, 1,200, 900", "2026-01, 50", "2026-01, 5.5, 5", "2026-01, -5, 1", "2026-01, 12345678901, 1", "2026-03, 20, 18"].join("\n"));
  assert.deepEqual(read.rows.map((row) => row.start), ["2026-03"]);
  assert.deepEqual(read.problems, [
    "Line 1: more customers are still active than there were at the start.",
    "Line 2: customers at start must be from 1 to 1,000,000,000.",
    "Line 5: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.",
    "Line 6: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.",
    "Line 7: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.",
    "Line 8: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.",
    "Line 9: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.",
    "Line 10: cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.",
    "Line 3: the cohort starts after the as of month.",
    "Line 4: the cohort starts in the as of month, so no time has passed.",
  ]);
  assert.equal(read.overall.cohorts, 1);
});

test("the as of month comes from the user: blank or malformed, there is no rate at all", () => {
  const blank = cohorts("2026-01, 50, 45", "");
  assert.deepEqual(blank.rows, []);
  assert.equal(blank.overall, null);
  assert.equal(blank.typed, true);
  assert.equal(blank.asOfError, "Type the month the counts are as of, written as YYYY-MM. The page never reads today's date.");
  for (const text of ["June 2026", "2026", "2026-6", "06/2026", "2026-00", "today", "now", "<b>"]) {
    const read = cohorts("2026-01, 50, 45", text);
    assert.equal(read.asOfError, "Use a month written as YYYY-MM, such as 2026-06.", text);
    assert.equal(read.overall, null, text);
  }
  assert.equal(cohorts("2026-01, 50, 45", " 2026-06 ").rows.length, 1);
  assert.equal(cohorts("2026-01, 50, 45", "2026-06-30").asOf, "2026-06");
  // With no table, an empty as of month is not an error.
  assert.equal(cohorts("", "").asOfError, "");
  assert.equal(cohorts("", "").typed, false);
});

test("the same table with a later as of month gives a lower rate, so the month matters", () => {
  const early = cohorts("2026-01, 100, 80", "2026-03").rows[0].churn;
  const late = cohorts("2026-01, 100, 80", "2026-11").rows[0].churn;
  assert.ok(late < early);
  near(early, 1 - Math.sqrt(0.8), 1e-12);
});

test("at most 120 rows are used, and the page says how many were left out", () => {
  const line = (index) => "20" + String(10 + Math.floor(index / 12)) + "-" + String(101 + (index % 12)).slice(1) + ", 100, 90";
  const full = cohorts(Array.from({ length: 120 }, (_, index) => line(index)).join("\n"), "2099-01");
  assert.equal(full.rows.length, 120);
  assert.equal(full.rows[119].start, "2019-12");
  assert.deepEqual(full.problems, []);
  const more = cohorts("Start, At start, Active\n" + Array.from({ length: 123 }, (_, index) => line(index)).join("\n"), "2099-01");
  assert.equal(more.rows.length, 120);
  assert.equal(more.extra, 3);
  assert.deepEqual(more.problems, ["Only the first 120 rows are used. 3 more rows were left out."]);
  assert.deepEqual(cohorts(Array.from({ length: 121 }, (_, index) => line(index)).join("\n"), "2099-01").problems, ["Only the first 120 rows are used. 1 more row was left out."]);
  assert.equal(C.MAX_COHORTS, 120);
  // A full table in the widest form the page writes fits in the text the page keeps.
  const widest = Array.from({ length: 120 }, () => "2026-01, 1000000000, 1000000000").join("\n");
  assert.ok(widest.length <= C.MAX_COHORT_TEXT);
});

test("a cohort that started with fewer than 20 customers is marked small, with the rate one customer either way", () => {
  const read = cohorts("2026-03, 19, 18\n2026-03, 20, 18\n2026-03, 5, 5\n2026-03, 5, 0");
  assert.deepEqual(read.rows.map((row) => row.small), [true, false, true, true]);
  // 19 to 18 in three months. One more still active is nobody lost. One fewer is 17 of 19.
  assert.equal(read.rows[0].churnLow, 0);
  near(read.rows[0].churnHigh, 1 - Math.pow(17 / 19, 1 / 3), 1e-12);
  // The ends do not go past what is possible.
  assert.equal(read.rows[2].churnLow, 0);
  assert.equal(read.rows[3].churnHigh, 1);
  assert.equal(C.SMALL_COHORT, 20);
});

test("hostile text in the cohort table is data: it is never run, never echoed, and never breaks the reader", () => {
  const hostile = [
    "<script>alert(1)</script>, 1, 1",
    "=HYPERLINK(\"http://bad.example\"), 5, 5",
    "__proto__, 1, 1",
    "2026-01, 1e3, 1",
    "2026-01, 0x10, 1",
    "2026-01, 10, 9, extra",
    "2026-01," + "9".repeat(400) + ",1",
    "\u202e2026-01, 10, 9",
    "2026-01, \u0661\u0660, 9",
    "constructor, toString, valueOf",
  ].join("\n");
  const read = cohorts(hostile);
  assert.deepEqual(read.rows, []);
  assert.equal(read.overall, null);
  assert.equal(read.problems.length, 10);
  read.problems.forEach((problem, index) => {
    assert.equal(problem, "Line " + (index + 1) + ": cannot be read. Use a month as YYYY-MM, then two whole numbers with no commas inside them.");
  });
  assert.doesNotMatch(JSON.stringify(read), /script|HYPERLINK|proto|bad\.example/);
  const result = C.compute(simple({ cohorts: hostile, asOf: "2026-06" }));
  assert.doesNotMatch(result.errors.cohorts, /script|HYPERLINK|proto/);
  assert.match(result.errors.cohorts, /^Line 1: cannot be read\..* And 6 more\.$/);
  assert.equal({}.polluted, undefined);
});

test("the pasted table is kept as text, with line breaks made alike and cut to a fixed length", () => {
  assert.equal(C.normalize({ cohorts: "2026-01, 5, 5\r\n2026-02, 6, 6\r2026-03, 7, 7" }).cohorts, "2026-01, 5, 5\n2026-02, 6, 6\n2026-03, 7, 7");
  assert.equal(C.normalize({ cohorts: "a\u0000b\u0007c\td" }).cohorts, "abc\td");
  assert.equal(C.normalize({ cohorts: "x".repeat(9000) }).cohorts.length, C.MAX_COHORT_TEXT);
  for (const value of [undefined, null, 5, {}, ["2026-01, 5, 5"]]) assert.equal(C.normalize({ cohorts: value }).cohorts, "");
  assert.equal(C.normalize({ asOf: "2".repeat(90) }).asOf.length, C.MAX_TEXT);
  assert.equal(C.emptyState().cohorts, "");
  assert.equal(C.emptyState().asOf, "");
  assert.equal(C.emptyState().nrr, "");
});

test("the cohort table changes no figure on the page until its rate is typed into the churn field", () => {
  const without = C.compute(simple());
  const withTable = C.compute(simple({ cohorts: "2026-01, 100, 50", asOf: "2026-06" }));
  assert.deepEqual(withTable.main, without.main);
  assert.equal(withTable.churn, 0.05);
  assert.ok(withTable.cohorts.overall.churn > 0.05);
  // Typing the observed figure in gives that churn.
  const used = C.compute(simple({ churn: withTable.cohorts.overall.percent, churnUnit: "month" }));
  near(used.churn, withTable.cohorts.overall.churn, 1e-6);
});

// Early and later churn.

test("blank early churn, blank months, or only one of the two leaves every figure as it was", () => {
  for (const changes of [{}, { cap: "60" }, { discount: "10", expansion: "5", cap: "24" }, { churn: "0", cap: "12" }]) {
    const before = main(changes);
    assert.deepEqual(main(Object.assign({ earlyChurn: "", earlyMonths: "" }, changes)), before);
    assert.deepEqual(main(Object.assign({ earlyMonths: "3" }, changes)), before);
    assert.deepEqual(main(Object.assign({ earlyChurn: "40" }, changes)), before);
  }
  // The same early rate as the later one is one rate, to the last digit that matters.
  const same = main({ earlyChurn: "5", earlyMonths: "7" });
  near(same.ltvUncapped, 1000, 1e-9);
  near(same.lifetimeUncapped, 20, 1e-9);
  assert.equal(same.breakEven, main().breakEven);
});

test("an early churn of 50% for one month, by hand", () => {
  // Month 1 is paid in full. Half leave after it, then 5% a month.
  // Lifetime = 1 + 0.5 / 0.05 = 11 months. LTV = 50 x 11 = 550.
  const m = main({ earlyChurn: "50", earlyMonths: "1" });
  near(m.lifetimeUncapped, 11);
  near(m.ltvUncapped, 550);
  assert.equal(m.ltv, m.ltvUncapped);
  near(m.ratio, 550 / 600);
  // The curve: 50, then 25, then 25 x 0.95.
  near(m.curve[1], 50);
  near(m.curve[2], 75);
  near(m.curve[3], 98.75);
  // 550 in all never reaches 600.
  assert.equal(m.breakEven, null);
  assert.equal(m.breakEvenReason, "Not reached within 600 months, the most this tool counts.");
  // Payback on gross margin ignores churn, so it does not move.
  assert.equal(m.paybackMargin, 12);
});

test("the cap cuts the early months too", () => {
  // 20% for 2 months. Inside a cap of 2 only months 1 and 2 count: 50 x (1 + 0.8) = 90.
  const two = main({ earlyChurn: "20", earlyMonths: "2", cap: "2" });
  near(two.ltvCapped, 90);
  near(two.lifetimeCapped, 1.8);
  // A cap of 3 adds month 3 at 0.8 x 0.8: 50 x 2.44 = 122.
  near(main({ earlyChurn: "20", earlyMonths: "2", cap: "3" }).ltvCapped, 122);
  // A cap of 4 adds month 4 at 0.64 x 0.95: 50 x 3.048 = 152.4.
  near(main({ earlyChurn: "20", earlyMonths: "2", cap: "4" }).ltvCapped, 152.4);
  // Early months longer than the cap: the later rate is never reached.
  near(main({ earlyChurn: "20", earlyMonths: "50", cap: "3" }).ltvCapped, 122);
});

test("the break-even month moves with the early churn", () => {
  // CAC 300. One rate: 1000 x (1 - 0.95^n) reaches 300 at n = 7.
  const lines = [{ name: "All", amount: "300", included: true }];
  assert.equal(main({ lines }).breakEven, 7);
  // Half leave after month 1: 50 + 500 x (1 - 0.95^n) reaches 300 at n = 14, which is month 15.
  assert.equal(main({ lines, earlyChurn: "50", earlyMonths: "1" }).breakEven, 15);
});

test("an early churn of 100% leaves one month, whatever the later churn", () => {
  const m = main({ earlyChurn: "100", earlyMonths: "2", churn: "0" });
  assert.equal(m.lifetimeUncapped, 1);
  assert.equal(m.ltvUncapped, 50);
  assert.equal(m.ltvUncappedReason, "");
});

test("an early churn does not rescue a later churn of zero", () => {
  const m = main({ earlyChurn: "30", earlyMonths: "2", churn: "0" });
  assert.equal(m.lifetimeUncapped, null);
  assert.equal(m.ltvUncapped, null);
  assert.equal(m.ltvUncappedReason, "Churn is zero, so the lifetime has no end. Set a cap on lifetime to get a figure.");
  // 0.7 x 0.7 = 0.49 of customers stay for good: 1 + 0.7 + 0.49 x 10 = 6.6 months inside a cap of 12.
  near(main({ earlyChurn: "30", earlyMonths: "2", churn: "0", cap: "12" }).lifetimeCapped, 6.6);
});

test("the early churn is typed in the unit of the churn", () => {
  const yearly = C.compute(simple({ churn: "24", churnUnit: "year", earlyChurn: "60", earlyMonths: "3" }));
  near(yearly.early, 1 - Math.pow(0.4, 1 / 12));
  near(yearly.earlyAnnual, 0.6);
  const monthly = C.compute(simple({ churn: String(100 * (1 - Math.pow(0.76, 1 / 12))), earlyChurn: String(100 * (1 - Math.pow(0.4, 1 / 12))), earlyMonths: "3" }));
  near(monthly.main.ltvUncapped, yearly.main.ltvUncapped, 1e-6);
});

test("an early churn with no months is not used, and the page says so under the months", () => {
  const result = C.compute(simple({ earlyChurn: "40" }));
  assert.equal(result.earlyUsed, false);
  assert.equal(result.errors.earlyMonths, "Type how many months the early churn applies for. Until then the page uses the one churn rate.");
  assert.equal(result.errors.earlyChurn, "");
  // Months alone are no mistake: they ask the cohort table for two rates.
  assert.equal(C.compute(simple({ earlyMonths: "3" })).errors.earlyMonths, "");
});

for (const [key, value] of [["earlyChurn", "-1"], ["earlyChurn", "101"], ["earlyChurn", "abc"], ["earlyMonths", "0"], ["earlyMonths", "2.5"], ["earlyMonths", "601"], ["earlyMonths", "1e2"], ["contraction", "-1"], ["contraction", "100.1"], ["contraction", "<b>"]]) {
  test(`${key} typed as ${JSON.stringify(value)} is treated as blank, with a message`, () => {
    const result = C.compute(simple({ earlyChurn: "10", earlyMonths: "2", [key]: value }));
    assert.notEqual(result.errors[key], "");
    assert.doesNotMatch(result.errors[key], /abc|<b>/);
    if (key !== "contraction") assert.equal(result.earlyUsed, false);
    else assert.equal(result.contraction, null);
    assert.ok(isFinite(result.main.ltv));
  });
}

test("the sensitivity rows and the segments use the early churn, and the step moves the later one", () => {
  const result = C.compute(simple({ earlyChurn: "50", earlyMonths: "1", churnStep: "1", segments: [{ name: "A", spend: "100", customers: "1", arpa: "", churn: "10" }] }));
  // Later churn 4%, 5% and 6%: LTV = 50 x (1 + 0.5 / c).
  near(result.sensitivity.rows[0].metrics.ltv, 50 * (1 + 0.5 / 0.04));
  near(result.sensitivity.rows[1].metrics.ltv, 550);
  near(result.sensitivity.rows[2].metrics.ltv, 50 * (1 + 0.5 / 0.06));
  near(result.segments[0].metrics.ltv, 50 * (1 + 0.5 / 0.1));
});

// Early and later churn from the cohort table.

test("two rates from cohorts of different ages, by hand", () => {
  // As of 2026-06 with 2 early months. The 2 month old cohort went 100 to 81: 10% a month.
  // The 3 month old cohort went 1000 to 810 in 2 months at that rate, then to 405: 50% in its third month.
  const read = C.readCohorts("2026-04, 100, 81\n2026-03, 1000, 405", "2026-06", 2);
  near(read.split.early, 0.1);
  near(read.split.later, 0.5);
  assert.equal(read.split.percentEarly, "10");
  assert.equal(read.split.percentLater, "50");
  assert.deepEqual([read.split.months, read.split.young, read.split.old], [2, 1, 1]);
  assert.equal(read.splitReason, "");
  // The single rate for all of them is still there.
  assert.ok(read.overall.churn > 0.1 && read.overall.churn < 0.5);
});

test("the two rates do leave each side of the table with the customers it has", () => {
  const text = "2025-07, 400, 150\n2025-10, 300, 140\n2026-01, 500, 260\n2026-03, 200, 120\n2026-04, 150, 105\n2026-05, 90, 80";
  const read = C.readCohorts(text, "2026-06", 3);
  const { early, later } = read.split;
  let young = 0;
  let old = 0;
  read.rows.forEach((row) => {
    if (row.months <= 3) young += row.atStart * Math.pow(1 - early, row.months);
    else old += row.atStart * Math.pow(1 - early, 3) * Math.pow(1 - later, row.months - 3);
  });
  near(young, 120 + 105 + 80, 1e-6);
  near(old, 150 + 140 + 260, 1e-6);
  assert.ok(early > later, "this table loses customers faster early on");
});

test("when the table cannot give two rates it says why, and gives none", () => {
  const table = "2026-04, 100, 81\n2026-03, 1000, 405";
  const none = C.readCohorts(table, "2026-06");
  assert.equal(none.split, null);
  assert.equal(none.splitReason, "Type how many months the early churn applies for, and the page will look for an early and a later rate in this table.");
  assert.equal(C.readCohorts(table, "2026-06", null).split, null);
  const allOld = C.readCohorts(table, "2026-06", 1);
  assert.equal(allOld.split, null);
  assert.equal(allOld.splitReason, "Every cohort is older than 1 month, so the table cannot tell the early rate from the later one. It needs a cohort that is 1 month old or younger.");
  const allYoung = C.readCohorts(table, "2026-06", 3);
  assert.equal(allYoung.split, null);
  assert.equal(allYoung.splitReason, "No cohort is older than 3 months, so the table cannot show a later rate. It needs a cohort that is older than that.");
  // The older cohort kept 900 of 1000, more than 10% a month for 2 months allows.
  const noFit = C.readCohorts("2026-04, 100, 81\n2026-03, 1000, 900", "2026-06", 2);
  assert.equal(noFit.split, null);
  assert.match(noFit.splitReason, /^The older cohorts kept more customers than the early rate of the younger ones allows, so two steady rates do not fit this table\./);
  // Everybody in the young cohort left, so nothing is known about later.
  const gone = C.readCohorts("2026-04, 100, 0\n2026-03, 1000, 0", "2026-06", 2);
  assert.equal(gone.split, null);
  assert.match(gone.splitReason, /^Nobody is left in the cohorts that are 2 months old or younger/);
  // With no usable table there is nothing to say.
  assert.equal(C.readCohorts("", "2026-06", 2).splitReason, "");
  assert.equal(C.readCohorts(table, "", 2).split, null);
});

test("the edges of the later rate: nobody else left is 0%, and everybody left is 100%", () => {
  assert.equal(C.readCohorts("2026-04, 100, 81\n2026-03, 1000, 810", "2026-06", 2).split.later, 0);
  assert.equal(C.readCohorts("2026-04, 100, 81\n2026-03, 1000, 0", "2026-06", 2).split.later, 1);
  assert.equal(C.readCohorts("2026-04, 100, 100\n2026-03, 1000, 1000", "2026-06", 2).split.early, 0);
});

test("the two observed rates change no figure until they are typed in", () => {
  const table = { cohorts: "2026-04, 100, 81\n2026-03, 1000, 405", asOf: "2026-06" };
  const result = C.compute(simple(Object.assign({ earlyMonths: "2" }, table)));
  assert.deepEqual(result.main, main());
  assert.equal(result.cohorts.split.percentEarly, "10");
  const typed = C.compute(simple(Object.assign({ earlyMonths: "2", earlyChurn: result.cohorts.split.percentEarly, churn: result.cohorts.split.percentLater }, table)));
  // 1 + 0.9 + 0.81 / 0.5 = 3.52 months.
  near(typed.main.lifetimeUncapped, 3.52, 1e-6);
});

// Contraction: revenue lost to downgrades by customers who stay.

test("contraction is netted against expansion, by hand", () => {
  // 5% churn and 10% contraction a month: each month is 0.95 x 0.9 = 0.855 of the one before.
  const m = main({ contraction: "10" });
  near(m.ltvUncapped, 50 / 0.145);
  near(m.curve[2], 50 + 50 * 0.855);
  // Logo churn is not touched, so the lifetime is the same.
  assert.equal(m.lifetimeUncapped, 20);
  assert.equal(m.paybackMargin, 12);
});

test("blank contraction leaves every figure as it was, and 0% changes nothing", () => {
  assert.deepEqual(main({ contraction: "" }), main());
  assert.deepEqual(C.compute(simple({ contraction: "" })).nrr, C.compute(simple()).nrr);
  near(main({ contraction: "0" }).ltvUncapped, 1000);
  near(main({ contraction: "0", expansion: "30", cap: "24" }).ltvCapped, main({ expansion: "30", cap: "24" }).ltvCapped);
});

test("contraction that cancels expansion gives the figures of neither", () => {
  // 3% a month of contraction against expansion of 1 / 0.97^12 - 1 a year.
  const expansion = String((Math.pow(1 / 0.97, 12) - 1) * 100);
  near(main({ contraction: "3", expansion }).ltvUncapped, 1000, 1e-6);
});

test("net revenue retention with contraction, by hand", () => {
  // Churn 20% a year, expansion 10% a year, contraction 1% a month.
  // Contraction for a year = 1 - 0.99^12 = 0.113615. NRR = 0.8 x 1.1 x 0.886385 = 0.780019.
  const result = yearly({ expansion: "10", contraction: "1" });
  near(result.contractionAnnual, 0.113615, 1e-6);
  near(result.nrr, 0.780019, 1e-6);
  near(result.expansionNet, (1.1 * Math.pow(0.99, 12) - 1) * 100);
  near(result.growthNet, Math.pow(1.1, 1 / 12) * 0.99 - 1);
  assert.equal(result.growth, C.monthlyGrowth(0.1));
  // A year of the series keeps exactly the net revenue retention.
  near(Math.pow((1 - result.churn) * (1 + result.growthNet), 12), result.nrr);
  // With no expansion: 0.8 x 0.886385.
  near(yearly({ contraction: "1" }).nrr, 0.8 * Math.pow(0.99, 12));
});

test("a typed net revenue retention already counts downgrades, so contraction changes the split and not the value", () => {
  const plain = yearly({ nrr: "70" });
  const split = yearly({ nrr: "70", contraction: "1" });
  near(split.main.ltvUncapped, plain.main.ltvUncapped, 1e-6);
  assert.equal(split.nrr, 0.7);
  // Expansion before contraction: 0.7 / 0.8 / 0.99^12 - 1.
  near(split.expansionUsed, (0.7 / 0.8 / Math.pow(0.99, 12) - 1) * 100, 1e-6);
  near(split.expansionNet, -12.5, 1e-6);
});

test("net revenue retention at 100% contraction, or one that needs too much expansion, is not used and says why", () => {
  const all = yearly({ nrr: "70", contraction: "100" });
  assert.equal(all.expansionFrom, "unusable");
  assert.equal(all.errors.nrr, "At 100% contraction nothing is left to grow, so this says nothing about expansion. It is not used.");
  const much = yearly({ nrr: "900", contraction: "20" });
  assert.equal(much.expansionFrom, "unusable");
  assert.equal(much.errors.nrr, "With this churn and contraction, that means expansion above 1,000% a year, which is more than this tool takes. It is not used.");
  // 100% contraction alone leaves the first month only.
  assert.equal(main({ contraction: "100" }).ltvUncapped, 50);
});

// Billing timing and cash payback.

test("cash payback by billing choice, by hand", () => {
  // 100 a month, 5% churn, CAC 600. Cash collected through month n is 2000 x (1 - 0.95^n).
  // Monthly: 603 by month 7. Quarterly: the payment at month 7 covers months 7 to 9, 740 by then,
  // and the one before it only reached 530. Annual upfront: the first payment is 919.
  assert.equal(main({ billing: "month" }).cashRevenue, 7);
  assert.equal(main({ billing: "quarter" }).cashRevenue, 7);
  assert.equal(main({ billing: "year" }).cashRevenue, 1);
  // On gross margin it is 1000 x (1 - 0.95^n), which passes 600 at n = 18.
  // Quarterly payments land in months 1, 4, 7, 10, 13 and 16, and the one in month 16 covers month 18.
  // Annual: 460 from the first payment, 708 with the second, in month 13.
  assert.equal(main({ billing: "month" }).cashMargin, 18);
  assert.equal(main({ billing: "quarter" }).cashMargin, 16);
  assert.equal(main({ billing: "year" }).cashMargin, 13);
});

test("with monthly billing, cash payback on gross margin is the break-even month", () => {
  for (const changes of [{}, { expansion: "20" }, { cap: "30" }, { churn: "1", cap: "" }, { earlyChurn: "30", earlyMonths: "2", lines: [{ amount: "200" }] }, { contraction: "2", lines: [{ amount: "150" }] }]) {
    const m = main(changes);
    assert.equal(m.cashMargin, m.breakEven, JSON.stringify(changes));
    assert.equal(m.cashMarginReason, m.breakEvenReason, JSON.stringify(changes));
  }
});

test("billing timing changes cash payback and nothing else", () => {
  for (const changes of [{}, { cap: "60", discount: "10", expansion: "5" }, { earlyChurn: "30", earlyMonths: "2", contraction: "1" }]) {
    const monthly = main(Object.assign({ billing: "month" }, changes));
    for (const billing of ["quarter", "year"]) {
      const other = main(Object.assign({ billing }, changes));
      const strip = (m) => Object.assign({}, m, { cashRevenue: null, cashMargin: null, cashRevenueReason: "", cashMarginReason: "" });
      assert.deepEqual(strip(other), strip(monthly), billing);
      assert.ok(other.cashRevenue <= monthly.cashRevenue);
    }
  }
});

test("billing left out, blank or unknown is monthly", () => {
  for (const billing of [undefined, "", "weekly", 12, null, "YEAR", { toString: () => "year" }]) {
    const result = C.compute(simple({ billing }));
    assert.equal(result.billing, "month");
    assert.equal(result.billingMonths, 1);
    assert.equal(result.main.cashRevenue, 7);
  }
  assert.equal(C.compute(simple({ billing: "quarter" })).billingMonths, 3);
  assert.equal(C.compute(simple({ billing: "year" })).billingMonths, 12);
});

test("cash payback has no month when there is none, and says why", () => {
  // Inside a cap of 6 the cash collected is 530, short of 600.
  const capped = main({ cap: "6", billing: "year" });
  assert.equal(capped.cashRevenue, null);
  assert.equal(capped.cashRevenueReason, "Not reached within the cap of 6 months.");
  // A payment that runs past the cap counts only the months inside it: 7 months is 603.
  assert.equal(main({ cap: "7", billing: "year" }).cashRevenue, 1);
  const noMargin = main({ margin: "0", billing: "quarter" });
  assert.equal(noMargin.cashRevenue, 7);
  assert.equal(noMargin.cashMargin, null);
  assert.equal(noMargin.cashMarginReason, "Margin per account is zero or below, so the cost is never earned back.");
  const noRevenue = main({ arpa: "0" });
  assert.equal(noRevenue.cashRevenue, null);
  assert.equal(noRevenue.cashRevenueReason, "Revenue per account is zero, so the cost is never earned back.");
  const free = main({ lines: [{ amount: "0" }] });
  assert.deepEqual([free.cashRevenue, free.cashMargin], [0, 0]);
  const none = main({ customers: "0" });
  assert.deepEqual([none.cashRevenue, none.cashRevenueReason, none.cashMargin, none.cashMarginReason], [null, "", null, ""]);
  const both = main({ expansion: "5", nrr: "90" });
  assert.equal(both.cashRevenue, null);
  assert.match(both.cashRevenueReason, /^Expansion and net revenue retention are both typed/);
});

// The brute-force check. Every figure that the three inputs above touch is
// worked out again here, one customer and one month at a time, with no
// closed form, and set beside what the page gives.

function byHand(o) {
  // o: arpa, marginPercent, cac, churn, early, earlyMonths, growth, contraction,
  // discount (monthly, or null), cap (or null), every (months per payment).
  const months = o.cap === null ? 20000 : o.cap;
  let customers = 1; // the share still a customer in this month
  let price = 1; // what one of them pays, as a share of the first month
  let revenue = 0;
  let lifetime = 0;
  let discounted = 0;
  let factor = 1;
  const earned = [0];
  for (let t = 1; t <= months; t++) {
    const paid = o.arpa * customers * price;
    revenue += paid;
    lifetime += customers;
    discounted += (paid * o.marginPercent) / 100 / factor;
    if (t <= 600) earned.push(revenue);
    customers *= 1 - (t <= o.earlyMonths ? o.early : o.churn);
    price *= (1 + o.growth) * (1 - o.contraction);
    if (o.discount !== null) factor *= 1 + o.discount;
    // Nobody is left, so no later month adds anything.
    if (customers === 0) {
      while (earned.length <= 600) earned.push(revenue);
      break;
    }
  }
  const horizon = o.cap === null ? 600 : o.cap;
  // The first month the added up margin reaches CAC.
  let breakEven = null;
  for (let t = 1; t <= horizon && breakEven === null; t++) if ((earned[t] * o.marginPercent) / 100 >= o.cac * (1 - 1e-9)) breakEven = t;
  // Cash: walk the months, and take a payment whenever one falls due.
  let cash = 0;
  let cashRevenue = null;
  let cashMargin = null;
  for (let t = 1; t <= horizon; t++) {
    if ((t - 1) % o.every === 0) cash = earned[Math.min(t + o.every - 1, horizon)];
    if (cashRevenue === null && cash >= o.cac * (1 - 1e-9)) cashRevenue = t;
    if (cashMargin === null && (cash * o.marginPercent) / 100 >= o.cac * (1 - 1e-9)) cashMargin = t;
  }
  return { ltv: (revenue * o.marginPercent) / 100, lifetime, discounted, breakEven, cashRevenue, cashMargin, earned };
}

test("early churn, contraction and billing match a month by month count, across many inputs", () => {
  // A fixed spread, with no random numbers. Each case is worked with no cap and with a cap.
  let checked = 0;
  let split = 0;
  const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 1e-6 * Math.max(1, Math.abs(expected)), `${label}: ${actual} is not ${expected}`);
  for (const churn of [0.5, 3, 12, 100])
    for (const [early, earlyMonths] of [["", ""], ["0", "4"], ["9", "1"], ["25", "3"], ["100", "2"], ["2", "24"]])
      for (const expansion of ["", "20", "150"])
        for (const contraction of ["", "0.8", "6"])
          for (const discount of ["", "12"])
            for (const cap of ["", "5", "36"])
              for (const billing of ["month", "quarter", "year"])
                for (const spend of ["90", "700"]) {
                  const label = [churn, early, earlyMonths, expansion, contraction, discount, cap, billing, spend].join(" ");
                  const result = C.compute(simple({ lines: [{ amount: spend }], churn: String(churn), earlyChurn: early, earlyMonths, expansion, contraction, discount, cap, billing }));
                  const m = result.main;
                  const o = {
                    arpa: 100,
                    marginPercent: 50,
                    cac: Number(spend),
                    churn: churn / 100,
                    early: early === "" ? 0 : Number(early) / 100,
                    earlyMonths: early === "" ? 0 : Number(earlyMonths),
                    growth: expansion === "" ? 0 : Math.pow(1 + Number(expansion) / 100, 1 / 12) - 1,
                    contraction: contraction === "" ? 0 : Number(contraction) / 100,
                    discount: discount === "" ? null : Math.pow(1 + Number(discount) / 100, 1 / 12) - 1,
                    cap: cap === "" ? null : Number(cap),
                    every: { month: 1, quarter: 3, year: 12 }[billing],
                  };
                  // What a later month is worth as a share of the one before, to tell whether the sum has an end.
                  const keep = (1 - o.churn) * (1 + o.growth) * (1 - o.contraction);
                  const dead = o.earlyMonths > 0 && o.early === 1;
                  const ends = dead || keep < 0.9985;
                  const endsDiscounted = dead || keep / (1 + (o.discount || 0)) < 0.9985;
                  const hand = byHand(o);
                  if (o.cap !== null) {
                    close(m.ltvCapped, hand.ltv, "capped " + label);
                    close(m.lifetimeCapped, hand.lifetime, "lifetime capped " + label);
                    if (o.discount !== null) close(m.ltvDiscounted, hand.discounted, "discounted " + label);
                  } else {
                    if (ends) close(m.ltvUncapped, hand.ltv, "uncapped " + label);
                    else if (keep >= 1) assert.equal(m.ltvUncapped, null, label);
                    close(m.lifetimeUncapped, hand.lifetime, "lifetime " + label);
                    if (o.discount !== null && endsDiscounted) close(m.ltvDiscounted, hand.discounted, "discounted " + label);
                  }
                  for (let t = 0; t <= m.horizon; t += 7) close(m.curve[t], hand.earned[t] / 2, "curve " + t + " " + label);
                  assert.equal(m.breakEven, hand.breakEven, "break-even " + label);
                  assert.equal(m.cashRevenue, hand.cashRevenue, "cash " + label);
                  assert.equal(m.cashMargin, hand.cashMargin, "cash on margin " + label);
                  assert.equal(result.earlyUsed, early !== "");
                  if (early !== "") split++;
                  checked++;
                }
  assert.equal(checked, 4 * 6 * 3 * 3 * 2 * 3 * 3 * 2);
  assert.ok(split > 6000);
});

test("the sensitivity rows match the month by month count too", () => {
  const result = C.compute(simple({ lines: [{ amount: "250" }], churn: "4", churnStep: "2", marginStep: "10", earlyChurn: "15", earlyMonths: "3", contraction: "1", expansion: "10", cap: "48", billing: "quarter" }));
  assert.equal(result.sensitivity.rows.length, 9);
  result.sensitivity.rows.forEach((row) => {
    const hand = byHand({ arpa: 100, marginPercent: row.margin, cac: 250, churn: row.churn / 100, early: 0.15, earlyMonths: 3, growth: Math.pow(1.1, 1 / 12) - 1, contraction: 0.01, discount: null, cap: 48, every: 3 });
    near(row.metrics.ltvCapped, hand.ltv, 1e-6);
    assert.equal(row.metrics.breakEven, hand.breakEven);
    assert.equal(row.metrics.cashRevenue, hand.cashRevenue);
    assert.equal(row.metrics.cashMargin, hand.cashMargin);
  });
});
