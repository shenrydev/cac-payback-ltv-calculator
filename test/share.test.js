// Tests for the link format in share.js, with hostile input.
const test = require("node:test");
const assert = require("node:assert/strict");

const Share = require("../share.js");
const C = require("../ltv.js");
const Sample = require("../sample.js");

const EXAMPLE_LINK =
  "v=1&sp=Paid%20media:180000:1,Sales%20team%20pay:240000:1,Marketing%20team%20pay:96000:1,Tools%20and%20software:24000:1,Brand%20and%20events:60000:0" +
  "&cur=USD&n=120&lag=2&ar=500&gm=80&ch=24&ex=5&dr=10&cap=60&cs=4&ms=5&au=m&cu=y" +
  "&sg=Self%20serve:90000:60:200:36,Sales%20led:330000:45:900:15,Partner:120000:15:700:20";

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
