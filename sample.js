// The example the page loads when asked. Every number and name in it is
// made up. None of it is a benchmark or a typical figure.
(function (root) {
  "use strict";

  var EXAMPLE = {
    currency: "USD",
    lines: [
      { name: "Paid media", amount: "180000", included: true },
      { name: "Sales team pay", amount: "240000", included: true },
      { name: "Marketing team pay", amount: "96000", included: true },
      { name: "Tools and software", amount: "24000", included: true },
      { name: "Brand and events", amount: "60000", included: false },
    ],
    customers: "120",
    lag: "2",
    arpa: "500",
    arpaUnit: "month",
    margin: "80",
    churn: "24",
    churnUnit: "year",
    expansion: "5",
    nrr: "",
    discount: "10",
    cap: "60",
    churnStep: "4",
    marginStep: "5",
    segments: [
      { name: "Self serve", spend: "90000", customers: "60", arpa: "200", churn: "36" },
      { name: "Sales led", spend: "330000", customers: "45", arpa: "900", churn: "15" },
      { name: "Partner", spend: "120000", customers: "15", arpa: "700", churn: "20" },
    ],
    // Start month, customers at start, customers still active in the as of month.
    cohorts: ["2025-07, 40, 30", "2025-09, 36, 29", "2025-11, 44, 38", "2026-01, 50, 45", "2026-03, 15, 14", "2026-05, 48, 47"].join("\n"),
    asOf: "2026-06",
    earlyChurn: "",
    earlyMonths: "",
    contraction: "",
    // Billed once a year, upfront, so cash payback differs from the others.
    billing: "year",
  };

  var api = { EXAMPLE: EXAMPLE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CacLtvSample = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
