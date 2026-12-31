// Tests for the link format in share.js, with hostile input.
const test = require("node:test");
const assert = require("node:assert/strict");

const Share = require("../share.js");
const C = require("../ltv.js");
const Sample = require("../sample.js");

// The example as a link made before net revenue retention and the cohort table existed.
const OLD_LINK =
  "v=1&sp=Paid%20media:180000:1,Sales%20team%20pay:240000:1,Marketing%20team%20pay:96000:1,Tools%20and%20software:24000:1,Brand%20and%20events:60000:0" +
  "&cur=USD&n=120&lag=2&ar=500&gm=80&ch=24&ex=5&dr=10&cap=60&cs=4&ms=5&au=m&cu=y" +
  "&sg=Self%20serve:90000:60:200:36,Sales%20led:330000:45:900:15,Partner:120000:15:700:20";
// The example as a link made before early churn, contraction and billing existed.
const OLDER_LINK = OLD_LINK + "&co=2025-07:40:30,2025-09:36:29,2025-11:44:38,2026-01:50:45,2026-03:15:14,2026-05:48:47&ao=2026-06";
// The example is billed once a year, and nothing else in it is new.
const EXAMPLE_LINK = OLD_LINK + "&bi=y&co=2025-07:40:30,2025-09:36:29,2025-11:44:38,2026-01:50:45,2026-03:15:14,2026-05:48:47&ao=2026-06";

const base = (changes) => Object.assign(C.emptyState(), { lines: [{ name: "All", amount: "600", included: true }] }, changes || {});

test("the example becomes one fixed link", () => {
  assert.equal(Share.encode(C.normalize(Sample.EXAMPLE)), EXAMPLE_LINK);
});

test("the example comes back from its link exactly as it went in", () => {
  assert.deepEqual(Share.decode(EXAMPLE_LINK), C.normalize(Sample.EXAMPLE));
  assert.deepEqual(Share.decode("#" + EXAMPLE_LINK), C.normalize(Sample.EXAMPLE));
});

test("the link of the example gives the same figures as the example", () => {
  assert.deepEqual(C.compute(Share.decode(EXAMPLE_LINK)), C.compute(Sample.EXAMPLE));
});

// Links made before net revenue retention and the cohort table existed.

test("a link made before the new inputs existed still opens, with the new inputs empty", () => {
  const before = Object.assign({}, Sample.EXAMPLE, { cohorts: "", asOf: "", billing: "month" });
  assert.deepEqual(Share.decode(OLD_LINK), C.normalize(before));
  assert.equal(Share.decode(OLD_LINK).nrr, "");
  assert.equal(Share.decode(OLD_LINK).cohorts, "");
  assert.equal(Share.decode(OLD_LINK).asOf, "");
});

test("a link made before the new inputs existed gives the same figures as it always did", () => {
  const old = C.compute(Share.decode(OLD_LINK));
  const now = C.compute(Object.assign({}, Sample.EXAMPLE, { billing: "month" }));
  assert.deepEqual(old.main, now.main);
  assert.deepEqual(old.sensitivity, now.sensitivity);
  assert.deepEqual(old.segments, now.segments);
  // The figures themselves, pinned, so a change to the math cannot hide behind both sides moving.
  assert.equal(old.main.cac, 4500);
  assert.equal(old.main.paybackMargin, 11.25);
  assert.equal(old.main.breakEven, 13);
  assert.equal(Math.round(old.main.ltv * 100) / 100, 12110.8);
  assert.equal(Math.round(old.main.ltvUncapped * 100) / 100, 21472.82);
  assert.equal(Math.round(old.main.ltvCapped * 100) / 100, 14524.12);
  assert.equal(old.expansionFrom, "typed");
  assert.equal(old.growth, C.monthlyGrowth(0.05));
  assert.equal(old.cohorts.typed, false);
  assert.equal(old.cohorts.overall, null);
});

test("inputs with no net revenue retention and no cohort table make the same link as before", () => {
  const before = Object.assign({}, Sample.EXAMPLE, { cohorts: "", asOf: "", billing: "month" });
  assert.equal(Share.encode(C.normalize(before)), OLD_LINK);
  assert.doesNotMatch(Share.encode(C.emptyState()), /nr=|co=|ao=/);
});

test("empty inputs make a short link that opens as empty inputs with the starting cap", () => {
  const link = Share.encode(C.emptyState());
  assert.equal(link, "v=1&sp=Sales%20and%20marketing%20spend::1&cur=USD&cap=60&au=m&cu=m");
  assert.deepEqual(Share.decode(link), C.emptyState());
});

test("an emptied cap stays empty through a link, so no cap means no cap", () => {
  const state = base({ cap: "" });
  const link = Share.encode(state);
  assert.doesNotMatch(link, /cap=/);
  assert.equal(Share.decode(link).cap, "");
  assert.equal(C.compute(Share.decode(link)).cap, null);
});

test("numbers are written as plain digits, whatever way they were typed", () => {
  const link = Share.encode(base({ customers: "1,200", arpa: "$4,500.50", margin: "80%", churn: " 2.5 ", lines: [{ name: "A", amount: "\u00a31,000", included: true }] }));
  assert.match(link, /sp=A:1000:1/);
  assert.match(link, /&n=1200&/);
  assert.match(link, /&ar=4500\.5&/);
  assert.match(link, /&gm=80&/);
  assert.match(link, /&ch=2\.5&/);
});

test("a margin below zero travels in the link", () => {
  const link = Share.encode(base({ margin: "-20" }));
  assert.match(link, /&gm=-20&/);
  assert.equal(Share.decode(link).margin, "-20");
});

test("what is not a number, or is out of range, is left out of the link", () => {
  const link = Share.encode(base({ customers: "many", arpa: "=1+1", margin: "500", churn: "-4", cap: "9999", lag: "<b>", discount: "1e3" }));
  assert.equal(link, "v=1&sp=All:600:1&cur=USD&au=m&cu=m");
});

test("a name is percent encoded, cleaned and cut at 40 characters", () => {
  const link = Share.encode(base({ lines: [{ name: "A & B: 50%, <i>x</i>\n#1", amount: "5", included: false }] }));
  assert.match(link, /^v=1&sp=A%20%26%20B%3A%2050%25%2C%20%3Ci%3Ex%3C%2Fi%3E%20%231:5:0&/);
  assert.equal(Share.decode(link).lines[0].name, "A & B: 50%, <i>x</i> #1");
  const long = Share.decode(Share.encode(base({ lines: [{ name: "n".repeat(90), amount: "", included: true }] })));
  assert.equal(long.lines[0].name.length, 40);
});

test("names in other scripts and with emoji round trip", () => {
  const names = ["Canal \u00e9v\u00e9nements", "\u5e7f\u544a", "Ads \ud83d\ude80", "a,b:c&d=e#f/g"];
  const state = base({ lines: names.map((name) => ({ name, amount: "1", included: true })) });
  assert.deepEqual(Share.decode(Share.encode(state)).lines.map((line) => line.name), names);
});

test("half of a character pair in a name cannot break the link", () => {
  const link = Share.encode(base({ lines: [{ name: "bad \ud83d", amount: "1", included: true }] }));
  assert.ok(Share.decode(link) !== null);
});

test("segments round trip, blank cells included", () => {
  const segments = [
    { name: "A", spend: "100", customers: "2", arpa: "", churn: "" },
    { name: "", spend: "", customers: "", arpa: "", churn: "" },
    { name: "C", spend: "", customers: "", arpa: "9.5", churn: "3" },
  ];
  const link = Share.encode(base({ segments }));
  assert.match(link, /&sg=A:100:2::,::::,C:::9\.5:3$/);
  assert.deepEqual(Share.decode(link).segments, segments);
});

test("at most 8 spend lines and 6 segments are written", () => {
  const lines = Array.from({ length: 12 }, (unused, i) => ({ name: "L" + i, amount: "1", included: true }));
  const segments = Array.from({ length: 9 }, (unused, i) => ({ name: "S" + i, spend: "1", customers: "1", arpa: "", churn: "" }));
  const state = Share.decode(Share.encode(base({ lines, segments })));
  assert.equal(state.lines.length, 8);
  assert.equal(state.segments.length, 6);
});

test("encode copes with anything it is handed", () => {
  for (const input of [null, undefined, 5, "text", [], { lines: "no" }, { lines: [null, 3], segments: [null] }]) {
    const link = Share.encode(input);
    assert.match(link, /^v=1&sp=/);
    assert.ok(Share.decode(link) !== null, JSON.stringify(input));
  }
});

test("a link never holds anything but the fixed safe characters", () => {
  const hostile = base({
    lines: [{ name: "<script>alert(1)</script>", amount: "javascript:alert(1)", included: true }],
    customers: "\"><img src=x onerror=alert(1)>",
    segments: [{ name: "'; DROP TABLE x; --", spend: "${7*7}", customers: "{{7*7}}", arpa: "", churn: "" }],
  });
  assert.match(Share.encode(hostile), /^[A-Za-z0-9\-_.!~*'()%:,&=]+$/);
});

// Hostile and malformed links. Every one must be refused whole.

const REFUSED = [
  ["nothing", ""],
  ["only a hash", "#"],
  ["only the version", "v=1"],
  ["no spend lines", "v=1&n=120"],
  ["a wrong version", "v=2&sp=A:1:1"],
  ["a version that is not first", "sp=A:1:1&v=1"],
  ["a key used twice", "v=1&sp=A:1:1&n=1&n=2"],
  ["spend lines twice", "v=1&sp=A:1:1&sp=B:1:1"],
  ["an unknown key", "v=1&sp=A:1:1&zz=1"],
  ["a key in capitals", "v=1&sp=A:1:1&N=1"],
  ["a key that is __proto__", "v=1&sp=A:1:1&__proto__=1"],
  ["a key that is constructor", "v=1&sp=A:1:1&constructor=1"],
  ["a pair with no equals sign", "v=1&sp=A:1:1&n"],
  ["a pair with no key", "v=1&sp=A:1:1&=5"],
  ["an empty pair", "v=1&sp=A:1:1&&n=1"],
  ["a number given but empty", "v=1&sp=A:1:1&n="],
  ["a negative number of customers", "v=1&sp=A:1:1&n=-5"],
  ["a number with an exponent", "v=1&sp=A:1:1&n=1e5"],
  ["a number in hex", "v=1&sp=A:1:1&n=0x10"],
  ["a number with a comma", "v=1&sp=A:1:1&n=1,000"],
  ["a number with a space", "v=1&sp=A:1:1&n=1%200"],
  ["a number with too many decimals", "v=1&sp=A:1:1&ar=1.1234567"],
  ["a number with too many digits", "v=1&sp=A:1:1&ar=12345678901234"],
  ["a number that is Infinity", "v=1&sp=A:1:1&n=Infinity"],
  ["a number that is NaN", "v=1&sp=A:1:1&n=NaN"],
  ["too many customers", "v=1&sp=A:1:1&n=1000000001"],
  ["a margin above 100", "v=1&sp=A:1:1&gm=101"],
  ["a margin below -100", "v=1&sp=A:1:1&gm=-101"],
  ["churn above 100", "v=1&sp=A:1:1&ch=100.1"],
  ["a negative churn", "v=1&sp=A:1:1&ch=-1"],
  ["a cap of zero", "v=1&sp=A:1:1&cap=0"],
  ["a cap above 600", "v=1&sp=A:1:1&cap=601"],
  ["a lag above 120", "v=1&sp=A:1:1&lag=121"],
  ["expansion above 1,000", "v=1&sp=A:1:1&ex=1001"],
  ["an unknown currency", "v=1&sp=A:1:1&cur=XXX"],
  ["a currency in lower case", "v=1&sp=A:1:1&cur=usd"],
  ["an unknown unit", "v=1&sp=A:1:1&au=w"],
  ["a unit spelled out", "v=1&sp=A:1:1&cu=year"],
  ["a spend line with two fields", "v=1&sp=A:1"],
  ["a spend line with four fields", "v=1&sp=A:1:1:1"],
  ["a spend line with a tick that is not 0 or 1", "v=1&sp=A:1:2"],
  ["a spend line with no tick", "v=1&sp=A:1:"],
  ["a negative spend", "v=1&sp=A:-1:1"],
  ["a spend above the limit", "v=1&sp=A:1000000000001:1"],
  ["nine spend lines", "v=1&sp=" + Array(9).fill("A:1:1").join(",")],
  ["a name with markup that is not encoded", "v=1&sp=<b>A</b>:1:1"],
  ["a name with a space that is not encoded", "v=1&sp=A B:1:1"],
  ["a name with a quote", 'v=1&sp=A":1:1'],
  ["a name with a broken percent code", "v=1&sp=A%ZZ:1:1"],
  ["a name with a lone percent sign", "v=1&sp=100%:1:1"],
  ["a name that is not valid UTF-8", "v=1&sp=%E0%A4%A:1:1"],
  ["a name longer than the pattern allows", "v=1&sp=" + "a".repeat(481) + ":1:1"],
  ["a segment with four fields", "v=1&sp=A:1:1&sg=S:1:1:1"],
  ["a segment with six fields", "v=1&sp=A:1:1&sg=S:1:1:1:1:1"],
  ["a segment with churn above 100", "v=1&sp=A:1:1&sg=S:1:1:1:101"],
  ["a segment with a negative spend", "v=1&sp=A:1:1&sg=S:-1:1:1:1"],
  ["a segment with text for a number", "v=1&sp=A:1:1&sg=S:x:1:1:1"],
  ["seven segments", "v=1&sp=A:1:1&sg=" + Array(7).fill("S:1:1:1:1").join(",")],
  ["a script address", "javascript:alert(1)"],
  ["a query string instead", "?v=1&sp=A:1:1"],
  ["two hashes", "##v=1&sp=A:1:1"],
  ["a space before the version", " v=1&sp=A:1:1"],
  ["a line break in it", "v=1&sp=A:1:1\n&n=1"],
  ["a zero byte in it", "v=1&sp=A:1:1&n=1\u0000"],
  ["more than twenty pairs", "v=1&sp=A:1:1" + "&n=1".repeat(20)],
  ["a link that is too long", "v=1&sp=A:1:1&sg=" + "a".repeat(8000) + ":1:1:1:1"],
];
for (const [what, link] of REFUSED) {
  test(`a link with ${what} is refused whole`, () => {
    assert.equal(Share.decode(link), null);
    assert.equal(Share.decode("#" + link), null);
  });
}

for (const value of [null, undefined, 5, {}, [], true]) {
  test(`${JSON.stringify(value)} in place of a link is refused`, () => {
    assert.equal(Share.decode(value), null);
  });
}

test("a hostile name that is correctly encoded comes back only as cleaned text", () => {
  const state = Share.decode("v=1&sp=%3Cscript%3Ealert(1)%3C%2Fscript%3E%0A%0D%00x:5:1");
  assert.equal(state.lines[0].name, "<script>alert(1)</script> x");
  assert.equal(typeof state.lines[0].name, "string");
});

test("a decoded link holds only strings, booleans and the fixed keys", () => {
  const state = Share.decode(EXAMPLE_LINK);
  assert.deepEqual(Object.keys(state).sort(), Object.keys(C.emptyState()).sort());
  state.lines.forEach((line) => {
    assert.deepEqual(Object.keys(line), ["name", "amount", "included"]);
    assert.equal(typeof line.included, "boolean");
  });
  state.segments.forEach((segment) => Object.values(segment).forEach((value) => assert.equal(typeof value, "string")));
});

test("the longest link the page can make is inside the length limit", () => {
  // Forty characters that each take nine characters once encoded.
  const name = "\u5e7f".repeat(40);
  const lines = Array.from({ length: 8 }, () => ({ name, amount: "999999999999.999999", included: true }));
  const segments = Array.from({ length: 6 }, () => ({ name, spend: "999999999999.999999", customers: "999999999.999999", arpa: "999999999999.999999", churn: "99.999999" }));
  const link = Share.encode(base({ lines, segments, customers: "999999999.999999", arpa: "999999999999.999999", margin: "-99.999999", churn: "99.999999" }));
  assert.ok(link.length <= Share.MAX_LENGTH, String(link.length));
  assert.ok(link.length > 5000, "the limit has to be this large");
  assert.equal(Share.decode(link).segments[5].name, name);
});

test("the share file and the math agree on the limits", () => {
  assert.deepEqual(Share.CURRENCIES, C.CURRENCIES);
  assert.equal(Share.decode("v=1&sp=A:1:1&cap=" + C.MAX_MONTHS).cap, String(C.MAX_MONTHS));
  assert.equal(Share.decode("v=1&sp=A:1:1&lag=" + C.MAX_LAG).lag, String(C.MAX_LAG));
  assert.equal(Share.decode("v=1&sp=A:" + C.MAX_MONEY + ":1").lines[0].amount, String(C.MAX_MONEY));
  assert.equal(Share.decode("v=1&sp=A:1:1&n=" + C.MAX_CUSTOMERS).customers, String(C.MAX_CUSTOMERS));
  assert.equal(Share.decode("v=1&sp=A:1:1&ex=" + C.MAX_RATE).expansion, String(C.MAX_RATE));
  assert.equal(Share.decode("v=1&sp=A:1:1&gm=" + C.MIN_MARGIN).margin, String(C.MIN_MARGIN));
});

// Net revenue retention and the cohort table in a link.

test("net revenue retention travels in the link under its own key", () => {
  const link = Share.encode(base({ nrr: "110", churn: "20", churnUnit: "year" }));
  assert.match(link, /&nr=110&/);
  assert.doesNotMatch(link, /ex=/);
  assert.equal(Share.decode(link).nrr, "110");
  assert.equal(Share.decode(link).expansion, "");
});

test("a link can hold both expansion and net revenue retention, and the page then refuses the pair in plain words", () => {
  const link = Share.encode(base({ expansion: "5", nrr: "110", customers: "1", arpa: "100", margin: "50", churn: "5" }));
  const state = Share.decode(link);
  assert.equal(state.expansion, "5");
  assert.equal(state.nrr, "110");
  assert.equal(C.compute(state).main.blocked, true);
});

test("a net revenue retention outside its range makes the whole link void", () => {
  for (const value of ["1100.5", "-1", "abc", "", "1e2", "110%"]) {
    assert.equal(Share.decode("v=1&sp=A:1:1&nr=" + value), null, value);
  }
  assert.equal(Share.decode("v=1&sp=A:1:1&nr=1100").nrr, "1100");
  assert.equal(Share.decode("v=1&sp=A:1:1&nr=0").nrr, "0");
});

test("the cohort table comes back from a link as the same rows, written out afresh", () => {
  const state = base({ cohorts: "Start\tAt start\tActive\n2026-01\t50\t45\n2026-02-01; 0030; 30\n\n2026-03 15 14", asOf: "2026-06-30" });
  const link = Share.encode(state);
  assert.match(link, /&co=2026-01:50:45,2026-02:30:30,2026-03:15:14&ao=2026-06$/);
  const back = Share.decode(link);
  assert.equal(back.cohorts, "2026-01, 50, 45\n2026-02, 30, 30\n2026-03, 15, 14");
  assert.equal(back.asOf, "2026-06");
  assert.deepEqual(C.compute(back).cohorts.rows, C.compute(state).cohorts.rows.map((row, index) => Object.assign({}, row, { line: index + 1 })));
  assert.deepEqual(C.compute(back).cohorts.overall, C.compute(state).cohorts.overall);
});

test("the link and the math read the same rows out of a pasted table", () => {
  const tables = [
    Sample.EXAMPLE.cohorts,
    "2026-01, 50, 51\n2026-02, 0, 0\n2026-03, 20, 18\nnot a row\n2026-04,7,7",
    "Month, A, B\n2025-12 100 99\n2026-01\t5\t5\n2026-13, 1, 1\n2026-01, 1,200, 900",
    "2026-01, 5.5, 5\n2026-01, 12345678901, 1\n 2026-05 ; 9 ; 0 ",
    Array.from({ length: 130 }, (_, index) => "20" + (10 + (index % 80)) + "-01, 1000, " + index).join("\n"),
    "<script>alert(1)</script>, 1, 1\n2026-01, 10, 9",
  ];
  tables.forEach((text) => {
    const read = C.readCohorts(C.normalize({ cohorts: text }).cohorts, "2199-01");
    const link = Share.encode(base({ cohorts: text, asOf: "2199-01" }));
    const sent = link.includes("&co=") ? link.split("&co=")[1].split("&")[0].split(",") : [];
    assert.deepEqual(sent, read.rows.map((row) => row.start + ":" + row.atStart + ":" + row.active), text.slice(0, 30));
  });
});

test("pasted text is never copied into the link: only rows that are a month and two whole numbers get in", () => {
  const link = Share.encode(base({ cohorts: "<script>alert(1)</script>, 1, 1\n=cmd|x, 2, 2\n2026-01, 10, 9\njavascript:alert(1)", asOf: "<img src=x>" }));
  assert.match(link, /&co=2026-01:10:9$/);
  assert.doesNotMatch(link, /script|alert|cmd|img|ao=/i);
  // With no usable row there is no key at all.
  assert.doesNotMatch(Share.encode(base({ cohorts: "hello\nworld", asOf: "" })), /co=|ao=/);
});

test("an as of month travels alone, and a table travels without one", () => {
  assert.match(Share.encode(base({ asOf: "2026-06" })), /&ao=2026-06$/);
  assert.equal(Share.decode("v=1&sp=A:1:1&ao=2026-06").asOf, "2026-06");
  const alone = Share.decode("v=1&sp=A:1:1&co=2026-01:10:9");
  assert.equal(alone.cohorts, "2026-01, 10, 9");
  assert.equal(alone.asOf, "");
});

for (const [name, fragment] of [
  ["markup as a cohort", "v=1&sp=A:1:1&co=<script>alert(1)</script>:1:1"],
  ["a month that does not exist", "v=1&sp=A:1:1&co=2026-13:10:9"],
  ["a month with a day", "v=1&sp=A:1:1&co=2026-01-01:10:9"],
  ["more active than at start", "v=1&sp=A:1:1&co=2026-01:10:11"],
  ["nobody at start", "v=1&sp=A:1:1&co=2026-01:0:0"],
  ["a count with a decimal", "v=1&sp=A:1:1&co=2026-01:10.5:9"],
  ["a count that is too long", "v=1&sp=A:1:1&co=2026-01:12345678901:9"],
  ["a count above the most customers", "v=1&sp=A:1:1&co=2026-01:2000000000:9"],
  ["a negative count", "v=1&sp=A:1:1&co=2026-01:10:-1"],
  ["a row with four parts", "v=1&sp=A:1:1&co=2026-01:10:9:8"],
  ["a row with two parts", "v=1&sp=A:1:1&co=2026-01:10"],
  ["an empty table", "v=1&sp=A:1:1&co="],
  ["an empty row", "v=1&sp=A:1:1&co=2026-01:10:9,"],
  ["one row too many", "v=1&sp=A:1:1&co=" + Array(121).fill("2026-01:10:9").join(",")],
  ["an encoded name as a cohort", "v=1&sp=A:1:1&co=%3Cb%3E:1:1"],
  ["an as of month that is words", "v=1&sp=A:1:1&ao=today"],
  ["an as of month with a day", "v=1&sp=A:1:1&ao=2026-06-01"],
  ["an as of month that is markup", "v=1&sp=A:1:1&ao=<b>"],
  ["an empty as of month", "v=1&sp=A:1:1&ao="],
  ["the cohort key twice", "v=1&sp=A:1:1&co=2026-01:10:9&co=2026-02:10:9"],
]) {
  test(`a link with ${name} is ignored whole`, () => {
    assert.equal(Share.decode(fragment), null);
    assert.equal(Share.decode("#" + fragment), null);
  });
}

test("the most cohort rows there can be are read, and come back as that many lines", () => {
  const state = Share.decode("v=1&sp=A:1:1&co=" + Array(120).fill("2026-01:10:9").join(","));
  assert.equal(state.cohorts.split("\n").length, 120);
  assert.equal(Share.MAX_COHORTS, C.MAX_COHORTS);
});

test("when the cohort table would make the link too long, the link leaves it out and still opens", () => {
  // Forty characters that each take nine characters once encoded, in every name there is.
  const name = "\u5e7f".repeat(40);
  const lines = Array.from({ length: 8 }, () => ({ name, amount: "999999999999.999999", included: true }));
  const segments = Array.from({ length: 6 }, () => ({ name, spend: "999999999999.999999", customers: "999999999.999999", arpa: "999999999999.999999", churn: "99.999999" }));
  const table = Array.from({ length: 120 }, (_, index) => "20" + String(10 + Math.floor(index / 12)) + "-" + String(101 + (index % 12)).slice(1) + ", 1000000000, 999999999").join("\n");
  const state = base({ lines, segments, customers: "999999999.999999", arpa: "999999999999.999999", margin: "-99.999999", churn: "99.999999", cohorts: table, asOf: "2099-01" });
  assert.equal(Share.leavesOutCohorts(state), true);
  const link = Share.encode(state);
  assert.doesNotMatch(link, /co=|ao=/);
  assert.ok(("#" + link).length <= Share.MAX_LENGTH);
  const back = Share.decode("#" + link);
  assert.notEqual(back, null, "the page accepts the link it made");
  assert.equal(back.cohorts, "");
  assert.equal(back.segments[5].name, name);
  // The same table with short names fits, and travels.
  const small = base({ cohorts: table, asOf: "2099-01" });
  assert.equal(Share.leavesOutCohorts(small), false);
  assert.equal(Share.decode("#" + Share.encode(small)).cohorts.split("\n").length, 120);
  // With no table there is nothing to leave out.
  assert.equal(Share.leavesOutCohorts(base({ lines, segments })), false);
  assert.equal(Share.leavesOutCohorts(null), false);
});

test("every link the page can make is one the page accepts, with the table in or out", () => {
  const name = "\u5e7f".repeat(40);
  let inside = 0;
  let outside = 0;
  for (let rows = 0; rows <= 120; rows += 4) {
    for (const count of [1, 4, 8]) {
      const lines = Array.from({ length: count }, () => ({ name, amount: "999999999999.999999", included: true }));
      const segments = Array.from({ length: 6 }, () => ({ name, spend: "999999999999.999999", customers: "999999999.999999", arpa: "999999999999.999999", churn: "99.999999" }));
      const table = Array.from({ length: rows }, (_, index) => "20" + String(10 + Math.floor(index / 12)) + "-" + String(101 + (index % 12)).slice(1) + ", 1000000000, 999999999").join("\n");
      const state = base({ lines, segments, cohorts: table, asOf: "2099-01", nrr: "1099.999999", expansion: "999.999999" });
      if (rows > 0 && Share.leavesOutCohorts(state)) outside++;
      else if (rows > 0) inside++;
      const link = "#" + Share.encode(state);
      assert.ok(link.length <= Share.MAX_LENGTH, `${rows} rows, ${count} lines: ${link.length}`);
      const back = Share.decode(link);
      assert.notEqual(back, null, `${rows} rows, ${count} lines`);
      assert.equal(back.cohorts === "", rows === 0 || Share.leavesOutCohorts(state));
      if (back.cohorts !== "") assert.equal(back.cohorts.split("\n").length, rows);
    }
  }
  // Both cases happen: the table travels when it fits and is left out when it does not.
  assert.ok(inside > 20 && outside > 5, `${inside} in, ${outside} out`);
});

// Early churn, contraction and billing in a link.

test("the example's link from before billing existed still opens, as monthly billing with the same figures", () => {
  const state = Share.decode(OLDER_LINK);
  assert.deepEqual(state, C.normalize(Object.assign({}, Sample.EXAMPLE, { billing: "month" })));
  assert.deepEqual([state.earlyChurn, state.earlyMonths, state.contraction, state.billing], ["", "", "", "month"]);
  const old = C.compute(state);
  const now = C.compute(Sample.EXAMPLE);
  // Billing moves cash payback and nothing else.
  const strip = (m) => Object.assign({}, m, { cashRevenue: null, cashMargin: null });
  assert.deepEqual(strip(old.main), strip(now.main));
  assert.deepEqual(old.cohorts, now.cohorts);
  assert.equal(old.nrr, now.nrr);
  assert.equal(Math.round(old.main.ltv * 100) / 100, 12110.8);
  assert.equal(Math.round(old.main.lifetime * 1000) / 1000, 33.014);
  assert.equal(old.main.breakEven, 13);
  assert.equal(old.earlyUsed, false);
  assert.equal(old.contraction, null);
  // Opened and copied again, it is the same link, character for character.
  assert.equal(Share.encode(state), OLDER_LINK);
  assert.equal(Share.encode(Share.decode(OLD_LINK)), OLD_LINK);
});

test("inputs with none of the new ones make a link with none of the new keys", () => {
  assert.doesNotMatch(Share.encode(C.emptyState()), /ec=|em=|ct=|bi=/);
  assert.doesNotMatch(Share.encode(base({ billing: "month" })), /bi=/);
  assert.doesNotMatch(Share.encode(base({ billing: "weekly" })), /bi=/);
});

test("early churn, its months, contraction and billing round trip under their own keys", () => {
  const state = base({ churn: "3", earlyChurn: "8.5", earlyMonths: "3", contraction: "0.75", billing: "quarter" });
  const link = Share.encode(state);
  assert.match(link, /&ec=8\.5&em=3&ct=0\.75&bi=q$/);
  assert.deepEqual(Share.decode(link), state);
  assert.equal(Share.decode(Share.encode(base({ billing: "year" }))).billing, "year");
  assert.deepEqual(C.compute(Share.decode(link)), C.compute(state));
  // Each travels alone too.
  assert.equal(Share.decode("v=1&sp=A:1:1&em=6").earlyMonths, "6");
  assert.equal(Share.decode("v=1&sp=A:1:1&ec=0").earlyChurn, "0");
  assert.equal(Share.decode("v=1&sp=A:1:1&ct=100").contraction, "100");
});

test("the new keys sit after the segments and before the cohort table, so the table is still the part left out of a long link", () => {
  const link = Share.encode(Object.assign({}, C.normalize(Sample.EXAMPLE), { earlyChurn: "6", earlyMonths: "3", contraction: "0.5" }));
  assert.match(link, /&sg=[^&]+&ec=6&em=3&ct=0\.5&bi=y&co=[^&]+&ao=2026-06$/);
  const rows = Array.from({ length: 120 }, (_, i) => "2020-01, 1000000000, 999999999").join("\n");
  const name = "\u5e7f".repeat(40);
  const long = base({ lines: Array.from({ length: 8 }, () => ({ name, amount: "1", included: true })), segments: Array.from({ length: 6 }, () => ({ name, spend: "1", customers: "1", arpa: "1", churn: "1" })), cohorts: rows, asOf: "2026-06", earlyChurn: "6", earlyMonths: "3", contraction: "0.5", billing: "year" });
  assert.equal(Share.leavesOutCohorts(long), true);
  const short = Share.encode(long);
  assert.match(short, /&ec=6&em=3&ct=0\.5&bi=y$/);
  assert.equal(Share.decode(short).billing, "year");
});

test("a new key with a value outside its fixed form makes the whole link void", () => {
  const bad = [
    "ec=101", "ec=-1", "ec=abc", "ec=", "ec=1e1", "ec=5%25",
    "em=0", "em=601", "em=-3", "em=", "em=three", "em=0x10",
    "ct=100.5", "ct=-0.5", "ct=", "ct=<script>", "ct=1,5",
    "bi=m", "bi=", "bi=year", "bi=Q", "bi=qq", "bi=__proto__", "bi=constructor", "bi=toString", "bi=%3Cscript%3E", "bi=q&bi=y",
  ];
  for (const pair of bad) assert.equal(Share.decode("v=1&sp=A:1:1&" + pair), null, pair);
  assert.equal(Share.decode("v=1&sp=A:1:1&ec=100&em=600&ct=0&bi=q").billing, "quarter");
});

test("what is typed badly in a new field is left out of the link, never copied into it", () => {
  const link = Share.encode(base({ earlyChurn: "<img src=x>", earlyMonths: "javascript:1", contraction: "=1+1", billing: "<script>" }));
  assert.doesNotMatch(link, /ec=|em=|ct=|bi=|img|script|javascript/);
  assert.match(Share.encode(base({ earlyChurn: "8%", earlyMonths: " 3 ", contraction: "0.50" })), /&ec=8&em=3&ct=0\.5$/);
});

test("a link with every key there is still opens, and one key more than that is refused", () => {
  const all = "v=1&sp=A:1:1&cur=USD&n=1&lag=1&ar=1&gm=1&ch=1&ex=1&nr=1&dr=1&cap=1&cs=1&ms=1&au=m&cu=m&sg=B:1:1:1:1&ec=1&em=1&ct=1&bi=q&co=2026-01:2:1&ao=2026-06";
  assert.equal(all.split("&").length, 23);
  assert.notEqual(Share.decode(all), null);
  assert.equal(Share.decode(all + "&zz=1"), null);
  assert.equal(Share.decode(all + "&a=1&b=1"), null);
});
