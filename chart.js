// Draws the margin one customer has brought in by each month as a line,
// against CAC, in plain SVG. No library. Every coordinate is a number made
// here and clamped to the drawing, and every word is written beside the
// drawing as plain text. Colors come from classes in style.css.
(function (root) {
  "use strict";

  var SVG = "http://www.w3.org/2000/svg";
  var WIDTH = 100;
  var HEIGHT = 50;

  function el(name, attrs) {
    var node = document.createElementNS(SVG, name);
    Object.keys(attrs).forEach(function (key) {
      node.setAttribute(key, attrs[key]);
    });
    return node;
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // A number from 0 to `top` with two decimal places, whatever was passed in.
  function clamp(value, top) {
    var number = Math.round(Number(value) * 100) / 100;
    return isFinite(number) ? Math.min(top, Math.max(0, number)) : 0;
  }

  // `data` is what chartData() in report.js returned: { values, cac,
  // breakEven, months, legend, label }, or null when there is nothing to draw.
  function draw(container, data) {
    while (container.firstChild) container.removeChild(container.firstChild);
    if (!data || data.values.length < 2) {
      container.setAttribute("aria-label", "No chart yet. It needs revenue per account, gross margin and churn.");
      return;
    }
    var low = 0;
    var high = data.cac === null ? 0 : data.cac;
    data.values.forEach(function (value) {
      if (value < low) low = value;
      if (value > high) high = value;
    });
    if (high <= low) high = low + 1;
    function x(month) {
      return clamp((month / data.months) * WIDTH, WIDTH);
    }
    function y(value) {
      return clamp(HEIGHT - ((value - low) / (high - low)) * HEIGHT, HEIGHT);
    }

    var legend = make("ul", "chart-legend");
    var keys = ["key-curve", "key-cac", "key-even"];
    data.legend.forEach(function (text, index) {
      var item = make("li", keys[index] || "");
      item.appendChild(make("span", "key"));
      item.appendChild(make("span", "", text));
      legend.appendChild(item);
    });
    container.appendChild(legend);

    var svg = el("svg", { class: "line-chart", viewBox: "0 0 " + WIDTH + " " + HEIGHT, preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" });
    svg.appendChild(el("rect", { class: "chart-track", x: 0, y: 0, width: WIDTH, height: HEIGHT }));
    if (low < 0) svg.appendChild(el("line", { class: "chart-zero", x1: 0, y1: y(0), x2: WIDTH, y2: y(0) }));
    if (data.cac !== null) svg.appendChild(el("line", { class: "chart-cac", x1: 0, y1: y(data.cac), x2: WIDTH, y2: y(data.cac) }));
    if (data.breakEven !== null) svg.appendChild(el("line", { class: "chart-even", x1: x(data.breakEven), y1: 0, x2: x(data.breakEven), y2: HEIGHT }));
    var points = data.values.map(function (value, month) {
      return x(month) + "," + y(value);
    });
    svg.appendChild(el("polyline", { class: "chart-curve", points: points.join(" ") }));
    container.appendChild(svg);

    var axis = make("div", "chart-axis");
    axis.appendChild(make("span", "", "Month 0"));
    axis.appendChild(make("span", "", "Month " + data.months));
    container.appendChild(axis);
    container.setAttribute("aria-label", data.label);
  }

  var api = { draw: draw };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CacLtvChart = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
