// Writes CSV text that is safe to open in a spreadsheet. No dependencies.
// Works in the browser and in Node.
(function (root) {
  "use strict";

  // Spreadsheet programs run a cell as a formula if it starts with one of these
  // characters. A leading apostrophe makes them treat it as plain text instead.
  // A real number cannot be a formula, so it is written as a plain number.
  function safeCell(value) {
    // A very large number is written out digit by digit, because the usual
    // text for it is exponent form, such as 2.1e+55.
    if (typeof value === "number" && isFinite(value)) return Math.abs(value) >= 1e21 ? BigInt(value).toString() : String(value);
    var text = value === null || value === undefined ? "" : String(value);
    return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  }

  function quote(text) {
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  // Writes rows as CSV text. Every cell goes through safeCell.
  function serialize(rows) {
    return rows
      .map(function (row) {
        return row
          .map(function (value) {
            return quote(safeCell(value));
          })
          .join(",");
      })
      .join("\r\n");
  }

  var api = { serialize: serialize, safeCell: safeCell };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CacLtvCsv = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
