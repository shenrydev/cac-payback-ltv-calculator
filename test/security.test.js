// Guards the promises in SECURITY.md so a later change cannot quietly break them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const scripts = ["guard.js", "format.js", "ltv.js", "share.js", "csv.js", "report.js", "chart.js", "sample.js", "app.js"];
const pure = ["format.js", "ltv.js", "share.js", "csv.js", "report.js", "sample.js"];
const html = read("index.html");
const readme = read("README.md");
const C = require("../ltv.js");
const F = require("../format.js");
const Report = require("../report.js");
const Csv = require("../csv.js");
const Sample = require("../sample.js");

const PAGE = "https://shenrydev.github.io/cac-payback-ltv-calculator/";
const EXAMPLE_LINK =
  "#v=1&sp=Paid%20media:180000:1,Sales%20team%20pay:240000:1,Marketing%20team%20pay:96000:1,Tools%20and%20software:24000:1,Brand%20and%20events:60000:0" +
  "&cur=USD&n=120&lag=2&ar=500&gm=80&ch=24&ex=5&dr=10&cap=60&cs=4&ms=5&au=m&cu=y" +
  "&sg=Self%20serve:90000:60:200:36,Sales%20led:330000:45:900:15,Partner:120000:15:700:20";

// Every file in the project, apart from what git and the editor keep.
function listFiles(dir, prefix) {
  let found = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    if (entry.name === ".git" || entry.name === "node_modules") return;
    const name = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) found = found.concat(listFiles(path.join(dir, entry.name), name));
    else found.push(name);
  });
  return found.sort();
}
const files = listFiles(root, "");
const textFiles = files.filter((name) => !/\.png$/.test(name));

test("the page forbids all network requests and unsafe script sinks", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /script-src 'self'(;|$)/);
  assert.match(policy, /require-trusted-types-for 'script'/);
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval|https?:|\*/);
});

test("the policy is exactly the one the series uses, with nothing loosened", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.equal(
    policy,
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'"
  );
  assert.equal(html.match(/Content-Security-Policy/g).length, 1);
});

test("the policy allows no connections, frames, fonts, media or objects", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.doesNotMatch(policy, /connect-src|frame-src|child-src|font-src|media-src|object-src|worker-src|manifest-src/);
});

test("the policy comes before anything the page loads", () => {
  assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<link"));
  assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<script"));
});

test("the page sends no referrer when a link is followed", () => {
  assert.match(html, /<meta name="referrer" content="no-referrer" \/>/);
});

test("the page loads nothing from another site", () => {
  const loaded = [...html.matchAll(/<(?:script|link|img|iframe)[^>]*\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(loaded.length > 0);
  for (const url of loaded) assert.doesNotMatch(url, /^(https?:)?\/\//, `${url} is loaded from another site`);
});

test("everything the page loads is a file in the project", () => {
  const loaded = [...html.matchAll(/<(?:script|link)[^>]*\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(loaded, ["style.css"].concat(scripts));
  loaded.forEach((name) => assert.ok(files.includes(name), name));
});

test("the page has no images, frames, forms that post, or embedded objects", () => {
  assert.doesNotMatch(html, /<(img|iframe|object|embed|video|audio|source|base)\b/i);
  assert.doesNotMatch(html, /\saction\s*=|\smethod\s*=|<input[^>]*type="(submit|file|hidden)"/i);
  assert.doesNotMatch(html, /<button(?![^>]*type="button")/);
});

test("the page has no inline scripts, handlers, or styles", () => {
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /\sstyle\s*=|<style/i);
});

test("the frame guard runs before every other script", () => {
  const order = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, scripts);
  assert.ok(html.indexOf('<script src="guard.js">') < html.indexOf("<body"));
});

test("the page stays hidden until the frame guard says it is the top page", () => {
  const css = read("style.css");
  assert.match(css, /main \{\s*visibility: hidden;\s*\}/);
  assert.match(css, /\.ready main \{\s*visibility: visible;\s*\}/);
  assert.match(css, /\.framed main \{\s*display: none;\s*\}/);
  assert.match(read("guard.js"), /framed = window\.top !== window\.self/);
});

test("the frame guard hides the page when it is framed and shows it when it is not", () => {
  const run = (top, self) => {
    const document = { documentElement: { className: "" } };
    const window = { self };
    Object.defineProperty(window, "top", { get: top });
    vm.runInNewContext(read("guard.js"), { window, document });
    return document.documentElement.className;
  };
  const self = {};
  assert.equal(run(() => self, self), "ready");
  assert.equal(run(() => ({}), self), "framed");
  assert.equal(
    run(() => {
      throw new Error("blocked");
    }, self),
    "framed"
  );
});

test("scripts never build HTML from text, run text as code, store data, or call out", () => {
  const banned =
    /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function|localStorage|sessionStorage|indexedDB|document\.cookie|\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|\bimport\s*\(/;
  for (const name of scripts) assert.doesNotMatch(read(name), banned, `${name} uses a banned API`);
  assert.doesNotMatch(html, banned);
});

test("scripts open no windows, workers, sockets or channels", () => {
  const banned =
    /window\.open|postMessage|new Worker|SharedWorker|serviceWorker|RTCPeerConnection|BroadcastChannel|new Image|\.src\s*=|setAttribute\(\s*["']src["']|require\s*\(|FileReader|caches\.|navigator\.(share|credentials|geolocation)/;
  for (const name of scripts) assert.doesNotMatch(read(name), banned, `${name} uses a banned API`);
});

test("scripts never run a string on a timer", () => {
  for (const name of scripts) {
    assert.doesNotMatch(read(name), /set(Timeout|Interval)\(\s*["'`]/, name);
    assert.doesNotMatch(read(name), /setInterval/, name);
  }
});

test("scripts never set inline styles, which the policy would block", () => {
  const banned = /\.style\b|cssText|setAttribute\(\s*["']style["']|createElement\(\s*["']style["']\)/;
  for (const name of scripts) assert.doesNotMatch(read(name), banned, `${name} sets a style from script`);
});

test("text is only ever placed on the page as plain text", () => {
  const app = read("app.js");
  // Every node is built by one helper that sets textContent.
  assert.match(app, /node\.textContent = text/);
  for (const name of scripts) {
    assert.doesNotMatch(read(name), /createContextualFragment|DOMParser|srcdoc|\.setHTML|document\.execCommand\(\s*["']insertHTML|createHTML|trustedTypes/, name);
  }
});

test("only the page script, the chart and the frame guard touch the page", () => {
  pure.forEach((name) => {
    assert.doesNotMatch(read(name), /\bdocument\b|\bwindow\b|\bnavigator\b|\blocation\b|\bhistory\b/, name);
  });
});

test("nothing reads the clock or a random number, so the same inputs give the same figures", () => {
  for (const name of scripts) assert.doesNotMatch(read(name), /new Date|Date\.now|performance\.now|Math\.random|crypto\./, name);
});

test("nothing uses the device's locale, so the same inputs give the same text everywhere", () => {
  for (const name of scripts) assert.doesNotMatch(read(name), /toLocale|Intl\./, name);
});

test("a shared link is read by one function that only accepts the fixed format", () => {
  const app = read("app.js");
  const reader = app.slice(app.indexOf("function readHash()"), app.indexOf("applyState(Calc.emptyState());"));
  assert.ok(reader.length > 0);
  // The fragment goes straight to the strict reader and nowhere else.
  assert.match(reader, /var state = Share\.decode\(location\.hash\);/);
  assert.match(reader, /if \(state === null\) return false;/);
  assert.equal(app.match(/location\.hash/g).length, 1);
  assert.doesNotMatch(app, /location\.search|URLSearchParams|decodeURI|unescape|document\.referrer|document\.URL|window\.name/);
  // The strict reader checks every number and every name against a fixed pattern.
  const share = read("share.js");
  assert.match(share, /var NUMBER = \/\^\(\\d\{1,13\}\(\\\.\\d\{1,6\}\)\?\)\?\$\/;/);
  assert.match(share, /var SIGNED = \/\^\(-\?\\d\{1,13\}\(\\\.\\d\{1,6\}\)\?\)\?\$\/;/);
  assert.match(share, /var NAME = \/\^\[A-Za-z0-9\\-_\.!~\*'\(\)%\]\{0,480\}\$\/;/);
  assert.match(share, /if \(typeof fragment !== "string" \|\| fragment\.length > MAX_LENGTH\) return null;/);
  assert.equal(share.match(/decodeURIComponent\(/g).length, 1);
});

test("inputs are made well formed again before anything is put on the page", () => {
  const app = read("app.js");
  const apply = app.slice(app.indexOf("function applyState("), app.indexOf("function readForm("));
  assert.match(apply, /var state = Calc\.normalize\(input\);/);
  assert.equal(app.match(/\.checked = /g).length, 1);
  assert.equal(app.match(/Calc\.normalize\(/g).length, 2);
});

test("typing never changes the address, so the numbers stay out of browser history", () => {
  const app = read("app.js");
  assert.doesNotMatch(app, /pushState|location\.hash\s*=|location\.href\s*=|location\.assign|location\.replace|location\s*=/);
  // The one allowed use removes a link's inputs from the address after reading them.
  assert.equal(app.match(/replaceState/g).length, 1);
  assert.match(app, /replaceState\(null, "", location\.href\.split\("#"\)\[0\]\)/);
  for (const name of scripts.filter((item) => item !== "app.js")) assert.doesNotMatch(read(name), /replaceState|pushState|location/, name);
});

test("the page has no link that jumps to a part of itself, which would change the address", () => {
  assert.doesNotMatch(html, /href="#/);
});

test("the link is only built when its button is pressed", () => {
  const app = read("app.js");
  assert.equal(app.match(/inputsLink\(\)/g).length, 2);
  const builder = app.slice(app.indexOf("function inputsLink()"), app.indexOf("function readHash()"));
  assert.match(builder, /return location\.href\.split\("#"\)\[0\] \+ "#" \+ Share\.encode\(readForm\(\)\);/);
  assert.equal(app.match(/Share\.encode\(/g).length, 1);
  const press = app.slice(app.indexOf('byId("copy-link").addEventListener("click"'));
  assert.match(press, /^byId\("copy-link"\)\.addEventListener\("click", function \(\) \{\s*copyText\(inputsLink\(\),/);
});

test("the only web address a script puts in a link is a file it just built", () => {
  const app = read("app.js");
  assert.deepEqual(app.match(/\.href = [^;]+;/g), [".href = url;"]);
  assert.match(app, /var url = URL\.createObjectURL\(blob\);/);
  for (const name of scripts.filter((item) => item !== "app.js")) assert.doesNotMatch(read(name), /\.href\b/, name);
});

test("the page itself links to three fixed places, each with rel noopener", () => {
  const links = [...html.matchAll(/<a\s([^>]*)>/g)].map((m) => m[1]);
  assert.deepEqual(
    links.map((attrs) => attrs.match(/href="([^"]+)"/)[1]),
    [PAGE, "https://seankhenry.com/?intent=project#contact", "https://github.com/shenrydev/cac-payback-ltv-calculator"]
  );
  links.forEach((attrs) => assert.match(attrs, /rel="noopener"/));
  assert.doesNotMatch(html, /target="_blank"/);
});

test("the download is saved by one function under one fixed name", () => {
  const app = read("app.js");
  assert.equal(app.match(/\.download = /g).length, 1);
  assert.match(app, /link\.download = fileName;/);
  assert.match(app, /var CSV_NAME = "cac-payback-ltv-results\.csv";/);
  assert.equal(app.match(/saveFile\(/g).length, 2);
  assert.equal(app.match(/new Blob\(/g).length, 1);
});

test("the CSV download goes through the writer that makes formula cells safe", () => {
  const app = read("app.js");
  assert.match(app, /saveFile\("\\ufeff" \+ Csv\.serialize\(rows\), "text\/csv;charset=utf-8", CSV_NAME/);
  assert.equal(app.match(/Csv\./g).length, 1);
  assert.match(read("csv.js"), /return \/\^\[=\+\\-@\\t\\r\]\/\.test\(text\) \? "'" \+ text : text;/);
});

test("the page writes to the clipboard when asked and never reads it", () => {
  for (const name of scripts) assert.doesNotMatch(read(name), /readText|clipboard\.read|["']paste["']/, name);
  assert.equal(read("app.js").match(/clipboard\.writeText\(/g).length, 1);
});

test("the only attributes a script sets are a fixed, harmless few", () => {
  const allowed = ["for", "aria-label", "aria-describedby", "inputmode", "scope", "readonly"];
  const names = [];
  ["app.js", "chart.js"].forEach((name) => {
    [...read(name).matchAll(/setAttribute\(\s*"([^"]+)"/g)].forEach((m) => names.push(m[1]));
  });
  assert.ok(names.length > 0);
  names.forEach((name) => assert.ok(allowed.includes(name), `setAttribute("${name}")`));
  // The one place that sets an attribute by a name held in a variable is the chart's own helper.
  assert.equal(read("app.js").match(/setAttribute\(\s*[^"\s]/g), null);
  assert.deepEqual(read("chart.js").match(/setAttribute\(\s*[^"\s][^)]*\)/g), ["setAttribute(key, attrs[key])"]);
});

test("the chart sets its own attributes from a fixed list and its coordinates from clamped numbers", () => {
  const chart = read("chart.js");
  assert.match(chart, /function clamp\(value, top\)/);
  assert.match(chart, /return clamp\(\(month \/ data\.months\) \* WIDTH, WIDTH\);/);
  assert.match(chart, /return clamp\(HEIGHT - \(\(value - low\) \/ \(high - low\)\) \* HEIGHT, HEIGHT\);/);
  const keys = [...chart.matchAll(/[{,]\s*"?([a-zA-Z-]+[a-zA-Z0-9]*)"?:/g)].map((m) => m[1]);
  const allowed = ["class", "viewBox", "preserveAspectRatio", "aria-hidden", "focusable", "x", "y", "width", "height", "x1", "y1", "x2", "y2", "points", "draw"];
  assert.ok(keys.length > 10);
  keys.forEach((key) => assert.ok(allowed.includes(key), `chart attribute ${key}`));
  // No typed text goes into the drawing: a class is always a fixed word.
  [...chart.matchAll(/class: ([^,}]+)/g)].forEach((m) => assert.match(m[1], /^"[a-z-]+"$/, m[1]));
});

test("there are no dependencies to compromise", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
  assert.deepEqual(pkg.scripts, { test: "node --test" });
  assert.deepEqual(Object.keys(pkg).sort(), ["description", "license", "name", "private", "scripts", "version"]);
});

test("there is no lock file, no installed package folder and no build output", () => {
  ["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "node_modules", "dist", "build"].forEach((name) => {
    assert.equal(fs.existsSync(path.join(root, name)), false, name);
  });
});

test("the list of files in the project is pinned", () => {
  assert.deepEqual(files, [
    ".gitattributes",
    ".github/ISSUE_TEMPLATE/bug_report.md",
    ".github/ISSUE_TEMPLATE/config.yml",
    ".github/ISSUE_TEMPLATE/feature_request.md",
    ".github/dependabot.yml",
    ".github/workflows/test.yml",
    "CONTRIBUTING.md",
    "LICENSE",
    "README.md",
    "SECURITY.md",
    "app.js",
    "chart.js",
    "csv.js",
    "format.js",
    "guard.js",
    "index.html",
    "ltv.js",
    "package.json",
    "report.js",
    "sample.js",
    "screenshot.png",
    "share.js",
    "style.css",
    "test/csv.test.js",
    "test/format.test.js",
    "test/ltv.test.js",
    "test/report.test.js",
    "test/sample.test.js",
    "test/security.test.js",
    "test/share.test.js",
  ]);
});

test("the tests load only Node's own modules and the project's own files", () => {
  files.filter((name) => name.startsWith("test/")).forEach((name) => {
    [...read(name).matchAll(/require\("([^"]+)"\)/g)].forEach((m) => {
      assert.match(m[1], /^(node:(test|assert\/strict|fs|path|vm)|\.\.\/[a-z]+\.js)$/, `${name} requires ${m[1]}`);
    });
  });
});

test("the test workflow is pinned to a commit, read-only, and runs on Linux and Windows", () => {
  const workflow = read(".github/workflows/test.yml");
  const uses = [...workflow.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  assert.equal(uses.length, 1);
  assert.match(uses[0], /^actions\/checkout@[0-9a-f]{40}$/);
  assert.match(workflow, /permissions:\s*\n\s*contents: read/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /os: \[ubuntu-latest, windows-latest\]/);
  assert.match(workflow, /- run: node --test/);
});

test("no file in the project has a long dash", () => {
  for (const name of textFiles) {
    const text = read(name);
    assert.ok(!text.includes(String.fromCharCode(0x2014)), `${name} has an em dash`);
    assert.ok(!text.includes(String.fromCharCode(0x2013)), `${name} has an en dash`);
  }
});

test("no file name has a character that Windows refuses", () => {
  files.forEach((name) => assert.match(name, /^[A-Za-z0-9._\/-]+$/, name));
});

test("the styles set no fixed width that could push a narrow screen sideways", () => {
  const css = read("style.css");
  assert.doesNotMatch(css, /(^|[\s;{])(min-)?width:\s*\d{3,}px/);
  assert.doesNotMatch(css, /@import|url\(|expression\(|javascript:/i);
});

test("text that carries a typed name wraps, so one long word cannot push a narrow screen sideways", () => {
  const css = read("style.css");
  assert.match(css, /\.results p \{\s*overflow-wrap: anywhere;\s*\}/);
  assert.match(css, /\.field label \{\s*overflow-wrap: anywhere;\s*\}/);
  assert.match(css, /\.notes li \{[^}]*overflow-wrap: anywhere;/);
  assert.match(css, /\.plain li \{[^}]*overflow-wrap: anywhere;/);
  assert.match(css, /\.chart-legend li \{[^}]*overflow-wrap: anywhere;/);
  assert.match(css, /th,\s*td \{[^}]*overflow-wrap: anywhere;/);
});

test("every control on the page has a label, and every button has words on it", () => {
  const ids = [...html.matchAll(/<(?:input|select|textarea|progress)\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["currency", "customers", "lag", "arpa", "arpaUnit", "margin", "churn", "churnUnit", "expansion", "discount", "cap", "churnStep", "marginStep", "copy-text"]);
  ids.forEach((id) => assert.match(html, new RegExp(`<label for="${id}"`), `${id} has no label`));
  const buttons = [...html.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)];
  assert.equal(buttons.length, 8);
  buttons.forEach((m) => {
    assert.ok(m[1].trim().length > 3, m[0]);
    assert.match(m[0], /type="button"/);
  });
});

test("every table that can scroll sideways can be reached and scrolled from the keyboard", () => {
  const wraps = [...html.matchAll(/<div\b([^>]*class="table-wrap"[^>]*)>/g)].map((m) => m[1]);
  assert.equal(wraps.length, 5);
  wraps.forEach((attrs) => {
    assert.match(attrs, /tabindex="0"/);
    assert.match(attrs, /role="region"/);
    assert.match(attrs, /aria-labelledby="[a-z-]+"/);
  });
  assert.equal(html.match(/<table\b/g).length, 5);
  assert.match(html, /<div id="chart" class="curve-chart" role="img"><\/div>/);
});

test("no id is used twice on the page", () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test("the page says in plain words that every number is the user's own", () => {
  const flat = html.replace(/\s+/g, " ");
  assert.match(flat, /Every number on this page is your own: there are no benchmarks and no targets in it\./);
  assert.match(flat, /Every number here comes from the inputs you typed\. There are no benchmarks and no targets in it\. It is arithmetic on those inputs, not a forecast\./);
  assert.match(flat, /The page never says whether a figure is good\. The example's numbers are made up\./);
  assert.match(flat, /It starts at 60 as a round number to change, not as advice\./);
});

test("no file prints a rule of thumb, a target ratio or a target payback", () => {
  const banned =
    /rule of thumb|\b3\s?:\s?1\b|\b3 to 1\b|three to one|(?<![\d.])3x\b|healthy|best practice|world class|good (ratio|payback|ltv|cac)|(ratio|payback|ltv|cac) (should|must|ought)|should be (at least|under|above|below|over)|aim for|under 12 months|12 month payback|target (ratio|payback)|great companies|investors (want|expect|look)/i;
  for (const name of textFiles.filter((item) => !item.startsWith("test/"))) {
    assert.doesNotMatch(read(name), banned, name);
  }
});

test("the words the page builds never grade a figure", () => {
  const inputs = [Sample.EXAMPLE, {}, { lines: [{ amount: "1" }], customers: "1", arpa: "100", margin: "90", churn: "0.1", cap: "600" }, { lines: [{ amount: "100000" }], customers: "1", arpa: "1", margin: "5", churn: "50" }];
  inputs.forEach((input) => {
    const result = C.compute(input);
    const words = [Report.verdict(result, F), Report.buildSummary(result, F), Report.notes(result, F).join(" ")].join(" ");
    assert.doesNotMatch(words, /\b(good|bad|great|poor|strong|weak|healthy|unhealthy|excellent|too (high|low|long|short)|well done|warning|danger)\b/i);
  });
});

test("the page and the docs carry no prices and no sales pitch beyond the one footer line", () => {
  for (const name of ["index.html", "README.md", "SECURITY.md", "CONTRIBUTING.md"]) {
    assert.doesNotMatch(read(name), /hire me|book a call|pricing|per seat|limited time|free trial|sign up|consult/i, name);
  }
  assert.equal(html.match(/Talk to Sean Henry/g).length, 1);
});

test("no file states a statistic or an industry figure as fact", () => {
  for (const name of textFiles.filter((item) => !item.startsWith("test/"))) {
    assert.doesNotMatch(read(name), /industry (average|standard)|studies show|research shows|according to|on average, (companies|teams)|best in class|top performers|median (saas|company)|typical (saas|company|cac|ltv|payback|churn)/i, name);
  }
});

// A stand-in for the page, with just enough of the DOM to run the page's
// scripts in Node. It records every element the scripts make and every
// attribute they set, so the tests below can check where text ends up.
function openPage(hash, options) {
  const made = [];
  const downloads = [];
  const blobs = new Map();
  const byId = {};
  const copied = [];
  class Node {
    constructor(tag) {
      this.tagName = tag;
      this.children = [];
      this.attributes = {};
      this.listeners = {};
      this.text = "";
      this.value = "";
      this.checked = false;
      this.hidden = false;
      this.disabled = false;
      this.className = "";
      made.push(this);
    }
    set id(value) {
      this.idValue = value;
      byId[value] = this;
    }
    get id() {
      return this.idValue;
    }
    set textContent(value) {
      this.children = [];
      this.text = String(value);
    }
    get textContent() {
      return this.text + this.children.map((child) => child.textContent).join("");
    }
    get firstChild() {
      return this.children[0] || null;
    }
    appendChild(child) {
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      this.children = this.children.filter((item) => item !== child);
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    }
    addEventListener(type, handler) {
      (this.listeners[type] = this.listeners[type] || []).push(handler);
    }
    fire(type) {
      (this.listeners[type] || []).forEach((handler) => handler({ target: this }));
    }
    focus() {
      context.focused = this.id;
    }
    select() {}
    click() {
      if (this.tagName === "a") downloads.push({ name: this.download, text: blobs.get(this.href) });
      else if (!this.disabled) this.fire("click");
    }
  }
  // The elements index.html already holds.
  [...html.matchAll(/<([a-z0-9]+)\b([^>]*)\sid="([^"]+)"([^>]*)>/g)].forEach((m) => {
    const node = new Node(m[1]);
    node.id = m[3];
    node.hidden = /\shidden\b/.test(m[2] + m[4]);
  });
  const location = { href: PAGE + (hash || ""), hash: hash || "" };
  const replaced = [];
  const windowListeners = {};
  const context = {
    document: {
      body: new Node("body"),
      getElementById: (id) => byId[id] || null,
      createElement: (tag) => new Node(tag),
      createElementNS: (ns, tag) => new Node(tag),
      execCommand: () => false,
    },
    location,
    history: {
      replaceState: (state, title, url) => {
        replaced.push(url);
        location.href = url;
        location.hash = "";
      },
    },
    // An old or locked down browser has no clipboard to write to.
    navigator: options && options.noClipboard ? {} : { clipboard: { writeText: (text) => (copied.push(text), { then: (done) => done() }) } },
    setTimeout: () => 0,
    Blob: function (parts) {
      this.text = parts.join("");
    },
    URL: {
      createObjectURL: (blob) => {
        const url = "blob:" + blobs.size;
        blobs.set(url, blob.text);
        return url;
      },
      revokeObjectURL: () => {},
    },
    focused: null,
  };
  context.window = context;
  context.globalThis = context;
  context.addEventListener = (type, handler) => (windowListeners[type] = handler);
  context.print = () => {
    context.printed = (context.printed || 0) + 1;
  };
  vm.createContext(context);
  scripts.slice(1).forEach((name) => vm.runInContext(read(name), context, { filename: name }));
  const get = (id) => byId[id];
  const text = (id) => get(id).textContent;
  const rows = (id) => get(id).children.map((row) => row.children.map((cell) => cell.textContent));
  return {
    get,
    text,
    rows,
    made,
    downloads,
    copied,
    replaced,
    location,
    printed: () => context.printed || 0,
    focused: () => context.focused,
    click: (id) => get(id).click(),
    // Types into a field the way a person would: the value changes, then the form hears about it.
    type: (id, value) => {
      get(id).value = value;
      get("inputs").fire("input");
    },
    tick: (id, on) => {
      get(id).checked = on;
      get("inputs").fire("change");
    },
    pick: (id, value) => {
      get(id).value = value;
      get("inputs").fire("change");
    },
    cards: () => [0, 1, 2, 3, 4].map((index) => text("card-" + index)),
    list: (id) => get(id).children.map((item) => item.textContent),
    lineNames: () => get("lines").children.map((row) => row.children[0].children[1].value),
    openLink: (fragment) => {
      location.hash = fragment;
      location.href = location.href.split("#")[0] + fragment;
      windowListeners.hashchange();
    },
  };
}

// Fills the simple case: 600 spent on 1 customer, 100 a month at 50%, 5% monthly churn, no cap.
function typeSimple(page) {
  page.type("line-amount-0", "600");
  page.type("customers", "1");
  page.type("arpa", "100");
  page.type("margin", "50");
  page.type("churn", "5");
  page.type("cap", "");
}

test("a fresh page has one ticked spend line, a cap of 60, no numbers, and says what is missing", () => {
  const page = openPage();
  assert.deepEqual(page.lineNames(), ["Sales and marketing spend"]);
  assert.equal(page.get("line-in-0").checked, true);
  assert.equal(page.get("line-amount-0").value, "");
  assert.equal(page.get("cap").value, "60");
  assert.equal(page.get("currency").value, "USD");
  assert.equal(page.get("arpaUnit").value, "month");
  assert.equal(page.get("churnUnit").value, "month");
  assert.equal(page.get("segments").children.length, 0);
  assert.equal(page.get("results-body").hidden, true);
  assert.equal(
    page.text("verdict"),
    "Type the sales and marketing spend for the period. Type the new customers won in the period. Type the average revenue per account. Type the gross margin. Type the churn."
  );
  assert.equal(page.text("spend-total"), "Nothing typed yet.");
  assert.deepEqual(page.replaced, []);
});

test("the example fills the page with the figures the math tests expect", () => {
  const page = openPage();
  page.click("load-example");
  assert.equal(page.text("verdict"), "CAC $4,500. Paid back in 11.3 months on gross margin. Lifetime value $12,111, 2.7x CAC.");
  assert.deepEqual(page.cards(), ["$4,500", "11.3 months", "33 months", "$12,111", "2.7x"]);
  assert.equal(page.text("card-label-2"), "Expected lifetime, capped");
  assert.equal(page.get("results-body").hidden, false);
  assert.equal(page.get("notes").hidden, true);
  assert.deepEqual(page.lineNames(), ["Paid media", "Sales team pay", "Marketing team pay", "Tools and software", "Brand and events"]);
  assert.deepEqual([0, 1, 2, 3, 4].map((index) => page.get("line-in-" + index).checked), [true, true, true, true, false]);
  assert.equal(page.text("spend-total"), "Counted in CAC: $540,000. Left out: $60,000.");
  assert.equal(page.text("churn-help"), "24% a year is 2.26% a month, by compounding. It is not the yearly figure / 12.");
  assert.equal(page.text("arpa-help"), "That is $6,000 a year.");
  assert.equal(page.list("definitions").length, 5);
  assert.equal(page.list("definitions")[0], "CAC counts 4 of 5 spend lines: $540,000 of $600,000. Left out: Brand and events ($60,000). With every line counted, CAC would be $5,000.");
  assert.deepEqual(page.rows("payback-rows").map((row) => [row[0], row[2]]), [
    ["Gross margin payback", "11.3 months"],
    ["Simple revenue payback", "9 months"],
    ["Break-even month on the curve", "Month 13"],
    ["From the spend to payback", "13.3 months"],
  ]);
  assert.deepEqual(page.rows("ltv-rows").map((row) => [row[0], row[2], row[3], row[4]]), [
    ["Not capped, not discounted", "$21,473", "4.8x", ""],
    ["Capped at 60 months", "$14,524", "3.2x", ""],
    ["Capped at 60 months and discounted at 10% a year", "$12,111", "2.7x", "Headline"],
  ]);
  assert.equal(page.rows("curve-rows").length, 12);
  assert.deepEqual(page.rows("curve-rows")[6], ["13", "$4,657", "$156.71 ahead, break-even"]);
  assert.equal(page.list("worked").length, 14);
  assert.equal(page.list("worked")[0], "CAC = $540,000 / 120 customers = $4,500");
  assert.equal(page.get("sensitivity-results").hidden, false);
  assert.equal(page.rows("sensitivity-rows").length, 9);
  assert.deepEqual(page.rows("sensitivity-rows")[4], ["24% a year (as typed)", "80%", "11.3 months", "Month 13", "$12,111", "2.7x"]);
  assert.equal(page.get("segment-results").hidden, false);
  assert.deepEqual(page.rows("segment-rows"), Report.segmentRows(C.compute(Sample.EXAMPLE), F));
  assert.equal(page.text("start-status"), "Example loaded. Every number and name in it is made up.");
  assert.equal(
    page.get("chart").attributes["aria-label"],
    "Line chart of the margin one customer has brought in by each month, from month 0 to month 60. Added up margin from one customer: $14,524 by month 60. CAC: $4,500. Break-even: month 13. The table below has the same figures."
  );
});

test("the rows marked on the page are the headline variant, the break-even month and the inputs as typed", () => {
  const page = openPage();
  page.click("load-example");
  assert.deepEqual(page.get("ltv-rows").children.map((row) => row.className), ["", "", "marked"]);
  assert.deepEqual(page.get("curve-rows").children.map((row) => row.className).indexOf("marked"), 6);
  assert.deepEqual(page.get("sensitivity-rows").children.map((row) => row.className), ["", "", "", "", "marked", "", "", "", ""]);
});

test("typing updates the results at once and never touches the address", () => {
  const page = openPage();
  page.type("line-amount-0", "600");
  assert.equal(page.get("results-body").hidden, false);
  assert.deepEqual(page.cards(), ["Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers", "Needs more numbers"]);
  page.type("customers", "1");
  assert.equal(page.cards()[0], "$600");
  typeSimple(page);
  assert.equal(page.text("verdict"), "CAC $600. Paid back in 12 months on gross margin. Lifetime value $1,000, 1.7x CAC.");
  assert.deepEqual(page.cards(), ["$600", "12 months", "20 months", "$1,000", "1.7x"]);
  assert.equal(page.text("card-label-2"), "Expected lifetime");
  assert.equal(page.text("churn-help"), "5% a month compounds to 45.96% a year.");
  assert.deepEqual(page.replaced, []);
  assert.equal(page.location.hash, "");
  assert.equal(page.location.href, PAGE);
});

test("yearly and monthly inputs that mean the same thing show the same figures", () => {
  const monthly = openPage();
  typeSimple(monthly);
  const yearly = openPage();
  typeSimple(yearly);
  yearly.type("arpa", "1200");
  yearly.pick("arpaUnit", "year");
  yearly.type("churn", String(C.annualChurn(0.05) * 100));
  yearly.pick("churnUnit", "year");
  assert.equal(yearly.text("arpa-help"), "That is $100 a month: the yearly figure / 12.");
  assert.deepEqual(yearly.cards(), monthly.cards());
  assert.deepEqual(yearly.rows("payback-rows"), monthly.rows("payback-rows"));
  assert.deepEqual(yearly.rows("curve-rows"), monthly.rows("curve-rows"));
});

test("unticking a spend line takes it out of CAC and the page says which line is left out", () => {
  const page = openPage();
  page.click("load-example");
  page.tick("line-in-0", false);
  assert.equal(page.cards()[0], "$3,000");
  assert.equal(page.text("spend-total"), "Counted in CAC: $360,000. Left out: $240,000.");
  assert.match(page.list("definitions")[0], /^CAC counts 3 of 5 spend lines: \$360,000 of \$600,000\. Left out: Paid media \(\$180,000\), Brand and events \(\$60,000\)\./);
  page.tick("line-in-4", true);
  page.tick("line-in-0", true);
  assert.equal(page.cards()[0], "$5,000");
  assert.equal(page.list("definitions")[0], "CAC counts every spend line typed in: 5 lines, $600,000 in all.");
});

test("zero customers shows no CAC and the reason, and no NaN anywhere", () => {
  const page = openPage();
  typeSimple(page);
  page.type("customers", "0");
  assert.deepEqual(page.cards(), ["No figure", "Needs more numbers", "20 months", "$1,000", "No ratio"]);
  assert.deepEqual(page.list("notes"), ["No customers were won, so there is nothing to divide the spend by."]);
  assert.equal(page.get("notes").hidden, false);
  page.made.forEach((node) => assert.doesNotMatch(node.text, /NaN|Infinity|undefined|null/));
});

test("payback that is not reached inside the cap shows no month anywhere on the page", () => {
  const page = openPage();
  typeSimple(page);
  page.type("cap", "6");
  assert.equal(page.cards()[1], "Not within 6 months");
  // Revenue payback is 600 / 100 = 6 months, which is inside the cap. The other two are not.
  assert.deepEqual(page.rows("payback-rows").map((row) => row[2]), ["Not within 6 months", "6 months", "Not reached"]);
  assert.ok(page.rows("curve-rows").every((row) => !/break-even/.test(row[2])));
  assert.match(page.get("chart").attributes["aria-label"], /Break-even: not reached by month 6\./);
  assert.ok(page.get("chart").children[1].children.every((node) => node.attributes.class !== "chart-even"));
  assert.match(page.list("notes")[0], /^CAC \/ margin per month comes to 12 months, which is past the cap of 6 months\./);
});

test("expansion larger than churn needs the cap, and the page says so", () => {
  const page = openPage();
  typeSimple(page);
  page.type("churn", "1");
  page.pick("churnUnit", "year");
  page.type("expansion", "20");
  assert.equal(page.cards()[3], "No finite figure");
  assert.equal(page.cards()[4], "No ratio");
  assert.deepEqual(page.list("notes"), ["Expansion is as large as churn or larger, so lifetime value grows without bound. Set a cap on lifetime to get a figure."]);
  page.type("cap", "60");
  assert.match(page.cards()[3], /^\$[\d,]+$/);
  assert.equal(page.list("notes").length, 2);
  assert.deepEqual(page.rows("ltv-rows").map((row) => row[2])[0], "No finite figure");
});

test("zero churn, full churn and a margin of zero or below each show plain words", () => {
  const page = openPage();
  typeSimple(page);
  page.type("churn", "0");
  assert.deepEqual(page.cards().slice(2), ["No end", "No finite figure", "No ratio"]);
  page.type("churn", "100");
  assert.deepEqual(page.cards(), ["$600", "12 months", "1 month", "$50", "0.1x"]);
  page.type("churn", "5");
  page.type("margin", "0");
  assert.deepEqual(page.cards(), ["$600", "Never", "20 months", "$0", "0.0x"]);
  page.type("margin", "-20");
  assert.deepEqual(page.cards(), ["$600", "Never", "20 months", "-$400", "-0.7x"]);
  page.made.forEach((node) => assert.doesNotMatch(node.text, /NaN|Infinity|undefined|null/));
});

test("a number that cannot be used gets a message under its field and is treated as blank", () => {
  const page = openPage();
  typeSimple(page);
  page.type("churn", "150");
  assert.equal(page.text("churn-error"), "Use a percent from 0 to 100.");
  assert.equal(page.get("churn-error").hidden, false);
  assert.equal(page.cards()[3], "Needs more numbers");
  page.type("churn", "5");
  assert.equal(page.get("churn-error").hidden, true);
  page.type("line-amount-0", "lots");
  assert.equal(page.text("line-error-0"), "Use a number from 0 to 1,000,000,000,000.");
  assert.equal(page.get("line-error-0").hidden, false);
  page.type("cap", "12.5");
  assert.equal(page.text("cap-error"), "Use a whole number of months from 1 to 600.");
});

test("a spend line can be added up to eight and removed down to one, by button", () => {
  const page = openPage();
  assert.equal(page.get("line-remove-0"), undefined);
  page.click("add-line");
  assert.deepEqual(page.lineNames(), ["Sales and marketing spend", ""]);
  assert.equal(page.focused(), "line-name-1");
  assert.equal(page.get("line-in-1").checked, true);
  for (let i = 0; i < 6; i++) page.click("add-line");
  assert.equal(page.lineNames().length, 8);
  assert.equal(page.get("add-line").disabled, true);
  page.click("add-line");
  assert.equal(page.lineNames().length, 8);
  assert.equal(page.get("line-remove-7").attributes["aria-label"], "Remove spend line 8");
  for (let i = 0; i < 7; i++) page.get("lines").children[1].children[3].click();
  assert.deepEqual(page.lineNames(), ["Sales and marketing spend"]);
  assert.equal(page.get("lines").children[0].children.length, 3);
  assert.equal(page.get("add-line").disabled, false);
  assert.equal(page.focused(), "add-line");
});

test("a segment can be added up to six and removed, and blank rows are skipped in the results", () => {
  const page = openPage();
  typeSimple(page);
  page.click("add-segment");
  assert.equal(page.focused(), "segment-name-0");
  assert.equal(page.get("segment-results").hidden, true);
  for (let i = 0; i < 5; i++) page.click("add-segment");
  assert.equal(page.get("segments").children.length, 6);
  assert.equal(page.get("add-segment").disabled, true);
  page.type("segment-name-3", "Plan B");
  page.type("segment-spend-3", "1200");
  page.type("segment-customers-3", "2");
  assert.equal(page.get("segment-results").hidden, false);
  assert.deepEqual(page.rows("segment-rows"), [["Plan B", "$1,200", "2", "$600", "$100 (overall)", "5% a month (overall)", "12 months", "Month 18", "20 months", "$1,000", "1.7x"]]);
  page.type("segment-churn-3", "abc");
  assert.equal(page.get("segment-error-3").hidden, false);
  page.get("segment-remove-0").click();
  assert.equal(page.get("segments").children.length, 5);
  assert.equal(page.get("segment-name-2").value, "Plan B");
  assert.equal(page.get("add-segment").disabled, false);
});

test("what was typed is kept when a line or a segment is added or removed", () => {
  const page = openPage();
  page.click("load-example");
  page.click("add-line");
  page.click("add-segment");
  assert.equal(page.get("line-amount-1").value, "240000");
  assert.equal(page.get("line-in-4").checked, false);
  assert.equal(page.get("segment-churn-2").value, "20");
  assert.equal(page.get("churn").value, "24");
  assert.equal(page.get("churnUnit").value, "year");
  assert.equal(page.cards()[0], "$4,500");
});

test("every field a script builds has a label that points at it", () => {
  const page = openPage();
  page.click("load-example");
  const inputs = page.made.filter((node) => node.tagName === "input" && /^(line|segment)-/.test(String(node.id)));
  const live = inputs.filter((node) => page.get(node.id) === node);
  assert.equal(live.length, 5 * 3 + 3 * 5);
  const labels = page.made.filter((node) => node.tagName === "label" && node.attributes.for);
  live.forEach((input) => {
    const label = labels.filter((node) => node.attributes.for === input.id).pop();
    assert.ok(label && label.textContent.length > 3, input.id);
  });
  // Each amount points at its own message, by an id made from its position.
  [0, 1, 2, 3, 4].forEach((index) => assert.equal(page.get("line-amount-" + index).attributes["aria-describedby"], "line-error-" + index));
  assert.equal(page.text("line-remove-2"), "Remove");
  assert.equal(page.get("segment-remove-1").attributes["aria-label"], "Remove segment 2");
});

test("clearing takes every number away and leaves one spend line and the starting cap", () => {
  const page = openPage();
  page.click("load-example");
  page.click("clear");
  assert.deepEqual(page.lineNames(), ["Sales and marketing spend"]);
  assert.equal(page.get("segments").children.length, 0);
  ["customers", "lag", "arpa", "margin", "churn", "expansion", "discount", "churnStep", "marginStep"].forEach((id) => assert.equal(page.get(id).value, "", id));
  assert.equal(page.get("cap").value, "60");
  assert.equal(page.get("churnUnit").value, "month");
  assert.equal(page.get("results-body").hidden, true);
  assert.equal(page.text("start-status"), "Cleared.");
});

test("the copied link holds the inputs, and opening it restores them and cleans the address", () => {
  const page = openPage();
  page.click("load-example");
  page.click("copy-link");
  assert.deepEqual(page.copied, [PAGE + EXAMPLE_LINK]);
  assert.deepEqual(page.replaced, []);
  assert.equal(page.text("copy-status"), "Link copied. It holds every input on this page, the names included.");
  const opened = openPage(EXAMPLE_LINK);
  assert.deepEqual(opened.cards(), page.cards());
  assert.deepEqual(opened.lineNames(), page.lineNames());
  assert.equal(opened.get("line-in-4").checked, false);
  assert.equal(opened.get("churnUnit").value, "year");
  assert.deepEqual(opened.rows("segment-rows"), page.rows("segment-rows"));
  assert.deepEqual(opened.rows("sensitivity-rows"), page.rows("sensitivity-rows"));
  assert.equal(opened.text("start-status"), "Numbers loaded from the link.");
  // The inputs are taken out of the address once they are read.
  assert.deepEqual(opened.replaced, [PAGE]);
  assert.equal(opened.location.hash, "");
});

test("a link pasted into a page that is already open replaces the inputs", () => {
  const page = openPage();
  typeSimple(page);
  page.click("add-segment");
  page.openLink("#v=1&sp=Ads:900:1,Events:100:0&n=3&ar=50&gm=40&ch=10&au=m&cu=m");
  assert.deepEqual(page.lineNames(), ["Ads", "Events"]);
  assert.equal(page.get("customers").value, "3");
  assert.equal(page.get("cap").value, "", "a link with no cap means no cap");
  assert.equal(page.get("segments").children.length, 0);
  assert.deepEqual(page.cards(), ["$300", "15 months", "10 months", "$200", "0.7x"]);
  assert.deepEqual(page.replaced, [PAGE]);
});

for (const [name, fragment] of [
  ["a script tag", "#<script>alert(1)</script>"],
  ["a script tag after the version", "#v=1&sp=<script>alert(document.domain)</script>:1:1"],
  ["an image with a handler as a raw line name", "#v=1&sp=<img src=x onerror=alert(1)>:50:1"],
  ["a javascript address", "#javascript:alert(1)"],
  ["a prototype key", "#__proto__[x]=1&constructor[prototype][y]=2"],
  ["a prototype key after a good start", "#v=1&sp=A:1:1&__proto__=1"],
  ["nine spend lines", "#v=1&sp=" + Array(9).fill("A:1:1").join(",")],
  ["an amount that is not a number", "#v=1&sp=A:lots:1"],
  ["a churn above 100", "#v=1&sp=A:1:1&ch=250"],
  ["a negative number of customers", "#v=1&sp=A:1:1&n=-4"],
  ["a cap of a million months", "#v=1&sp=A:1:1&cap=1000000"],
  ["a megabyte of text", "#v=1&sp=A:" + "1".repeat(1000000) + ":1"],
  ["an ordinary anchor", "#results"],
  ["a segment that is markup", "#v=1&sp=A:1:1&sg=<svg onload=alert(1)>:1:1:1:1"],
  ["an unknown key", "#v=1&sp=A:1:1&redirect=https://bad.example"],
  ["a key used twice", "#v=1&sp=A:1:1&n=5&n=6"],
]) {
  test(`a link with ${name} changes nothing on the page`, () => {
    const page = openPage(fragment);
    assert.deepEqual(page.lineNames(), ["Sales and marketing spend"]);
    assert.equal(page.get("customers").value, "");
    assert.equal(page.get("cap").value, "60");
    assert.equal(page.get("results-body").hidden, true);
    assert.deepEqual(page.replaced, []);
    // No part of the fragment was written anywhere.
    const marker = fragment.slice(1, 14);
    page.made.forEach((node) => {
      assert.ok(!node.text.includes(marker));
      assert.ok(!String(node.value).includes(marker));
      Object.keys(node.attributes).forEach((key) => assert.ok(!node.attributes[key].includes(marker)));
    });
    // The same link pasted into the open page, after typing, leaves what was typed alone.
    page.type("customers", "4242");
    page.openLink(fragment);
    assert.equal(page.get("customers").value, "4242");
    assert.deepEqual(page.replaced, []);
  });
}

test("hostile line and segment names only ever land as plain text, escaped in Markdown and neutralized in the CSV", () => {
  const line = '=HYPERLINK("http://bad.example")<b>x</b>';
  assert.equal(line.length, 40);
  const segment = "<script>alert(1)</script>[x](y)";
  // Arrives through a well formed link, which is the only way in besides typing.
  const link = EXAMPLE_LINK.replace("sp=Paid%20media:", "sp=" + encodeURIComponent(line) + ":")
    .replace("Brand%20and%20events:", encodeURIComponent("@SUM(1+1)") + ":")
    .replace("sg=Self%20serve:", "sg=" + encodeURIComponent(segment) + ":");
  const page = openPage(link);
  assert.equal(page.get("line-name-0").value, line);
  assert.equal(page.get("segment-name-0").value, segment);
  assert.equal(page.rows("segment-rows")[0][0], segment);
  assert.match(page.list("definitions")[0], /Left out: @SUM\(1\+1\) \(\$60,000\)\./);
  page.made.forEach((node) => {
    // Typed text is only ever a field's value or plain text.
    Object.keys(node.attributes).forEach((key) => assert.ok(!/bad\.example|alert\(1\)|SUM\(/.test(node.attributes[key]), key));
    assert.ok(node.href === undefined || !/bad\.example|alert/.test(String(node.href)));
    assert.ok(!/bad\.example|alert|SUM/.test(String(node.id)));
    assert.ok(!/bad\.example|alert|SUM/.test(node.className));
  });
  page.click("copy-summary");
  const summary = page.copied[0];
  assert.ok(summary.includes('| Spend: =HYPERLINK("http\\://bad.example")&lt;b&gt;x&lt;/b&gt; | $180,000, counted in CAC |'));
  assert.ok(summary.includes("| &lt;script&gt;alert(1)&lt;/script&gt;\\[x\\](y) | $90,000 | 60 |"));
  // The one piece of markup the summary may hold is the empty comment that splits an at sign from a name.
  assert.ok(summary.includes("Left out: @<!-- -->SUM(1+1) ($60,000)."));
  assert.doesNotMatch(summary.split("<!-- -->").join(""), /<|>/);
  page.click("save-csv");
  assert.deepEqual(page.downloads.map((file) => file.name), ["cac-payback-ltv-results.csv"]);
  const lines = page.downloads[0].text.split("\r\n");
  assert.ok(lines.includes('Spend,"\'=HYPERLINK(""http://bad.example"")<b>x</b>",180000,USD,Counted in CAC,,,,,,'));
  assert.ok(lines.includes("Spend,'@SUM(1+1),60000,USD,Left out of CAC,,,,,,"));
  lines.forEach((text) => assert.doesNotMatch(text, /^[=+@]|,[=+@]/, text));
});

test("the download of the example is the file the CSV tests expect, with a byte order mark", () => {
  const page = openPage();
  page.click("load-example");
  page.click("save-csv");
  assert.equal(page.downloads.length, 1);
  assert.equal(page.downloads[0].text, "\ufeff" + Csv.serialize(Report.buildCsvRows(C.compute(Sample.EXAMPLE), F)));
  const lines = page.downloads[0].text.split("\r\n");
  assert.equal(lines[0].charCodeAt(0), 0xfeff);
  assert.ok(lines.includes("Result,CAC,4500,USD,,,,,,,"));
  assert.ok(lines.includes("13,4656.71,4500,Break-even,,,,,,,"));
  assert.equal(page.text("copy-status"), "Saved cac-payback-ltv-results.csv.");
});

test("the copied summary of the example is the Markdown the report tests expect", () => {
  const page = openPage();
  page.click("load-example");
  page.click("copy-summary");
  assert.equal(page.copied[0], Report.buildSummary(C.compute(Sample.EXAMPLE), F));
  assert.ok(page.copied[0].startsWith("# CAC Payback and LTV Calculator\n"));
});

test("when the clipboard is not there, the text is shown in a box to copy by hand", () => {
  const page = openPage("", { noClipboard: true });
  page.click("load-example");
  assert.equal(page.get("copy-box").hidden, true);
  page.click("copy-link");
  assert.equal(page.get("copy-box").hidden, false);
  assert.equal(page.get("copy-text").value, PAGE + EXAMPLE_LINK);
  assert.equal(page.text("copy-box-label"), "Copy this link by hand");
  assert.equal(page.focused(), "copy-text");
  assert.deepEqual(page.copied, []);
});

test("the print button prints, and does nothing else", () => {
  const page = openPage();
  page.click("load-example");
  const before = page.made.length;
  page.click("print");
  assert.equal(page.printed(), 1);
  assert.equal(page.made.length, before);
  assert.deepEqual(page.copied, []);
  assert.deepEqual(page.downloads, []);
});

test("the page makes no link of its own, apart from the one that saves a file", () => {
  const page = openPage(EXAMPLE_LINK);
  page.click("copy-summary");
  page.click("copy-link");
  assert.equal(page.made.filter((node) => node.tagName === "a").length, 0);
  page.click("save-csv");
  const links = page.made.filter((node) => node.tagName === "a");
  assert.equal(links.length, 1);
  assert.match(links[0].href, /^blob:/);
});

test("the chart's line stays inside the drawing, with CAC and the break-even month marked", () => {
  const page = openPage();
  page.click("load-example");
  const svg = page.get("chart").children[1];
  assert.equal(svg.tagName, "svg");
  assert.equal(svg.attributes["aria-hidden"], "true");
  const curve = svg.children.find((node) => node.attributes.class === "chart-curve");
  const points = curve.attributes.points.split(" ").map((pair) => pair.split(",").map(Number));
  assert.equal(points.length, 61);
  assert.deepEqual(points[0], [0, 50]);
  assert.deepEqual(points[60], [100, 0]);
  points.forEach(([x, y]) => assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 50));
  for (let i = 1; i < points.length; i++) assert.ok(points[i][0] > points[i - 1][0] && points[i][1] <= points[i - 1][1]);
  const cac = svg.children.find((node) => node.attributes.class === "chart-cac");
  // 50 - 4500 / 14524.12 x 50 = 34.51
  assert.equal(Number(cac.attributes.y1), 34.51);
  assert.equal(cac.attributes.y1, cac.attributes.y2);
  const even = svg.children.find((node) => node.attributes.class === "chart-even");
  assert.equal(Number(even.attributes.x1), 21.67); // 13 / 60 x 100
  assert.deepEqual(page.get("chart").children[0].children.map((item) => item.textContent), ["Added up margin from one customer: $14,524 by month 60", "CAC: $4,500", "Break-even: month 13"]);
  assert.deepEqual(page.get("chart").children[2].children.map((item) => item.textContent), ["Month 0", "Month 60"]);
});

test("the chart copes with a margin below zero and with the largest numbers", () => {
  const page = openPage();
  typeSimple(page);
  page.type("margin", "-50");
  let svg = page.get("chart").children[1];
  assert.ok(svg.children.some((node) => node.attributes.class === "chart-zero"));
  page.type("margin", "100");
  page.type("arpa", "1000000000000");
  page.type("expansion", "1000");
  page.type("cap", "600");
  svg = page.get("chart").children[1];
  const points = svg.children.find((node) => node.attributes.class === "chart-curve").attributes.points;
  assert.match(points, /^[\d., ]+$/);
  page.made.forEach((node) => assert.doesNotMatch(node.text, /NaN|Infinity|undefined|null/));
});

test("before there is a curve, the chart says what it needs", () => {
  const page = openPage();
  page.type("line-amount-0", "600");
  assert.equal(page.get("chart").attributes["aria-label"], "No chart yet. It needs revenue per account, gross margin and churn.");
  assert.equal(page.get("chart").children.length, 0);
  assert.equal(page.get("curve-wrap").hidden, true);
  assert.equal(page.text("curve-note"), "The curve needs revenue per account, gross margin and churn.");
});

// The docs.

test("the README links the live demo and only known places", () => {
  assert.ok(readme.includes("**[Try the live demo](" + PAGE + ")**"));
  const links = [...readme.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.length > 20);
  links.forEach((url) =>
    assert.match(url, /^https:\/\/(seankhenry\.com(\/tools\/[a-z-]+)?|github\.com\/shenrydev\/[A-Za-z-]+(\/actions\/workflows\/test\.yml(\/badge\.svg)?)?|shenrydev\.github\.io\/cac-payback-ltv-calculator\/)$/, url)
  );
});

test("the README lists the other tools in the series and leaves this one out", () => {
  const start = readme.indexOf("## More free GTM tools");
  const table = readme.slice(start, readme.indexOf("## Contributing"));
  const rows = table.split("\n").filter((line) => /^\| \[/.test(line));
  assert.equal(rows.length, 16);
  rows.forEach((row) => {
    assert.match(row, /^\| \[[^\]]+\]\(https:\/\/seankhenry\.com\/tools\/[a-z-]+\) \| [^|]+ \| \[Source\]\(https:\/\/github\.com\/shenrydev\/[A-Za-z-]+\) \|$/);
  });
  assert.doesNotMatch(table, /cac-payback-ltv/i);
  for (const [name, page, repo] of [
    ["Pipeline Coverage Calculator", "pipeline-coverage-calculator", "pipeline-coverage-calculator"],
    ["Reverse Funnel Calculator", "reverse-funnel-calculator", "reverse-funnel-calculator"],
    ["Account Research Brief", "account-research-brief", "account-research-brief"],
    ["Call Transcript to CRM Notes", "call-transcript-to-crm-notes", "call-transcript-to-crm-notes"],
    ["Sales Capacity Planner", "sales-capacity-planner", "sales-capacity-planner"],
    ["GTM Systems Scorecard", "gtm-systems-scorecard", "GTM-Systems-Scorecard"],
    ["ICP Account Scorer", "icp-account-scorer", "ICP-account-scorer"],
  ]) {
    assert.ok(table.includes(`| [${name}](https://seankhenry.com/tools/${page}) |`), name);
    assert.ok(table.includes(`[Source](https://github.com/shenrydev/${repo})`), repo);
  }
  // No tool is listed twice, and the series is not given a count that goes stale.
  const names = rows.map((row) => row.match(/^\| \[([^\]]+)\]/)[1]);
  assert.equal(new Set(names).size, names.length);
  assert.ok(table.includes("This is one of a series of open source tools."));
  assert.doesNotMatch(table, /one of (two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|\d+)\b/i);
});

test("the README's example figures match a real run", () => {
  const result = C.compute(Sample.EXAMPLE);
  assert.ok(readme.includes("> " + Report.verdict(result, F)));
  Report.cards(result, F).forEach((card) => assert.ok(readme.includes(`| ${card.label} | ${card.text} |`), card.label));
  Report.paybackRows(result, F).forEach((row) => assert.ok(readme.includes(`| ${row.label} | ${row.formula} | ${row.text} |`), row.label));
  Report.ltvRows(result, F).forEach((row) => assert.ok(readme.includes(`| ${row.label} | ${row.text} | ${row.ratio} | ${row.used ? "Yes" : ""} |`), row.label));
  Report.curveRows(result, F).forEach((row) => assert.ok(readme.includes("| " + row.cells.join(" | ") + " |"), row.cells.join(" | ")));
  Report.sensitivityRows(result, F).forEach((row) => assert.ok(readme.includes("| " + row.cells.join(" | ") + " |"), row.cells.join(" | ")));
  Report.segmentRows(result, F).forEach((cells) => assert.ok(readme.includes("| " + cells.join(" | ") + " |"), cells.join(" | ")));
  Report.worked(result, F).forEach((line) => assert.ok(readme.includes("- " + line), line));
  Report.definitions(result, F).forEach((line) => assert.ok(readme.includes("- " + line), line));
  Report.inputRows(result, F).forEach((cells) => assert.ok(readme.includes("| " + cells.join(" | ") + " |"), cells.join(" | ")));
});

test("the README defines every term the page shows, with its formula", () => {
  const start = readme.indexOf("## How this is worked out");
  const section = readme.slice(start, readme.indexOf("## The example"));
  [
    "| CAC |",
    "| Revenue per account each month |",
    "| Margin per account each month |",
    "| Gross margin payback |",
    "| Simple revenue payback |",
    "| From the spend to payback |",
    "| Monthly churn |",
    "| Monthly expansion |",
    "| Monthly discount rate |",
    "| Expected lifetime |",
    "| Expected lifetime, capped |",
    "| LTV, not capped |",
    "| LTV, capped |",
    "| LTV, discounted |",
    "| LTV to CAC |",
    "| Break-even month |",
  ].forEach((term) => assert.ok(section.includes(term), term));
  assert.ok(section.includes("1 - (1 - yearly churn)^(1/12)"));
  assert.ok(section.includes("(1 + yearly expansion)^(1/12) - 1"));
});

test("the README's limits match the code", () => {
  assert.ok(readme.includes(`up to ${C.MAX_LINES} spend lines`));
  assert.ok(readme.includes(`up to ${C.MAX_SEGMENTS} segments`));
  assert.ok(readme.includes(`${C.MAX_NAME} characters`));
  assert.ok(readme.includes(`${C.MAX_MONTHS} months`));
  assert.ok(readme.includes(`starts at ${C.DEFAULT_CAP}`));
});

test("the README gives the number of tests there are", () => {
  const counted = files
    .filter((name) => name.startsWith("test/"))
    .reduce((sum, name) => sum + (read(name).match(/^(test\(|  test\()/gm) || []).length, 0);
  const stated = Number(readme.match(/There are (\d+) tests\./)[1]);
  // Tests made in a loop are counted once in the source, so the real number is at least this.
  assert.ok(stated >= counted, `${stated} stated, ${counted} written out`);
});

test("the README shows the screenshot, and the file is a real PNG", () => {
  assert.match(readme, /\]\(screenshot\.png\)\]\(https:\/\/shenrydev\.github\.io\/cac-payback-ltv-calculator\/\)/);
  const png = fs.readFileSync(path.join(root, "screenshot.png"));
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
  // The width is stored as four bytes at offset 16.
  assert.equal(png.readUInt32BE(16), 1280);
});

test("SECURITY.md names every script the page loads, and the count it gives is right", () => {
  const security = read("SECURITY.md");
  ["index.html"].concat(scripts).forEach((name) => assert.ok(security.includes("`" + name + "`"), name));
  assert.match(security, /It is ten small files/);
  assert.equal(scripts.length + 1, 10);
});

test("SECURITY.md describes the link as it is: fixed keys, length limit and what it holds", () => {
  const security = read("SECURITY.md");
  const Share = require("../share.js");
  assert.ok(security.includes(`no longer than ${F.count(Share.MAX_LENGTH)} characters`));
  assert.ok(security.includes("a fixed list of fifteen keys"));
  // Spend lines, currency and segments, and then the numbers and units listed in share.js.
  assert.equal(3 + read("share.js").match(/^    \["[a-z]+", "[a-zA-Z]+"/gm).length, 15);
  assert.ok(security.includes("the names of your spend lines and segments"));
});
