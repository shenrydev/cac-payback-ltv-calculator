# Security

## What this tool does with your data

Nothing leaves your browser.

- There is no server, no database, no login, no cookies, and no analytics.
- The page has no third-party scripts, fonts, or images.
- A content security policy in `index.html` sets `default-src 'none'`. The browser itself refuses any network request the page tries to make, including to this project's author.
- The numbers and names you type live only in the open page. Nothing is saved, on a server or in your browser. Reload the page and they are gone.
- The page reads no file. Everything comes from what you type or paste into a field, or from a link you open.
- The page never reads the clock. The cohort table is counted as of a month you type, so the same inputs give the same figures on any day.
- The address bar does not change while you type, so your numbers do not end up in browser history.
- The example is built into the page. Loading it makes no request.
- The download is built by the page and handed to your browser to save on your device. It happens only when you press the download button, and it makes no request.
- "Copy summary as Markdown" puts text on your clipboard when you press it, or shows it in a read-only box when the clipboard is not available. The page never reads your clipboard.
- "Copy link to these inputs" builds a link with the inputs after the `#`. Browsers do not send that part of an address to any server. When someone opens the link, the page reads the inputs and then removes them from the address. The link holds every input on the page, with the names of your spend lines and segments. Anyone you send the link to can see them, and the link you opened stays in your own history. The cohort table is in the link only when the link stays inside the length the page accepts. When it would not fit, the link is made without it and the page says so.

## How to check this yourself

1. Open the page, then open your browser's developer tools and select the Network tab.
2. Type numbers, load the example, copy a summary, copy a link and download the CSV. No requests appear.
3. Read the source. It is ten small files: `index.html`, `guard.js`, `format.js`, `ltv.js`, `share.js`, `csv.js`, `report.js`, `chart.js`, `sample.js`, `app.js`.

You can also download the repo, turn off your internet connection, and open `index.html`. It works the same.

## What it defends against

| Attack | Defense |
|---|---|
| Your numbers being sent somewhere | The content security policy blocks every outbound request. There is no code that makes one. |
| A hostile shared link: script, markup or odd values after the `#` | The part after the `#` is read by one function. It must be `v=1` followed by pairs from a fixed list of twenty-two keys, no key twice, and no longer than 8,000 characters in all. Each number must be plain digits with at most six decimal places and inside a fixed range, each unit must be `m` or `y`, billing must be `q` or `y`, and the currency must be one of five codes. There can be at most 8 spend lines, 6 segments and at most 120 cohort rows, each with an exact number of parts. A cohort row must be a month written as four digits, a dash and 01 to 12, then two whole numbers of at most ten digits, with no more still active than at start. The as of month has the same form. Anything else is ignored whole, and the page opens empty. No part of a refused link is written to the page. |
| A spend line or segment name with script or markup in it, typed or from a link | The page never builds HTML from text. Trusted Types is enforced, so browsers that support it refuse to let any script do so. A name is only ever placed as the value of its own field or as the plain text of a table cell, a list item or a sentence. It is never placed in an attribute, a link, an element id, a class or a file name. A name is made one line and cut at 40 characters. |
| Running text as code | The policy blocks `eval` and similar. Inline scripts and inline styles are blocked too. |
| Another site embedding the tool to trick you (clickjacking) | The page stays hidden unless it is the top-level page. |
| A name that a spreadsheet would run as a formula when you open the CSV | The download is written by one function. A text cell that starts with `=`, `+`, `-`, `@`, a tab, or a carriage return gets a leading apostrophe, so it is shown as text. Figures are written as plain numbers. |
| A name that holds Markdown, markup or a link, copied in the summary | Each name goes through one escape function. `\` is escaped first, then `&`, `<`, and `>` become entities, then `` \| ` * _ [ ] ~ # `` get a backslash. Line breaks become spaces, so a name cannot start a heading or a table row. An `@` with a letter or digit after it is followed by an empty HTML comment, `@<!-- -->`, so a line called `@someone` or `pay@evil.example` in a shared link does not become a mention or a mail link where the summary is pasted. A backslash or an entity would not stop that. The comment shows nothing where Markdown is rendered, and it is the only markup the summary ever holds. A backslash is put into `http:`, `https:`, `ftp:`, `mailto:`, and `www.` so a bare address is not turned into a link. |
| A link on the page that leads somewhere unexpected | The page has three fixed links: the demo, the author's site and this repository. No link is ever made from typed text. Each is marked `noopener`, and the page sends no referrer. |
| A download with a misleading name | The download always has the same fixed file name. No typed text is used in a file name. |
| A value chosen to break the page's own code, such as a key named `__proto__` | A link's keys are checked against a fixed list and held in an object with no prototype. The inputs are rebuilt, field by field, into a fixed shape before they are used. Names are never used as the keys of an object. |
| Hostile text pasted as the cohort table: script, markup, a formula, a mention, or megabytes of it | The pasted text is cut at 6,000 characters and only ever shown in its own box. One function reads it line by line, and a line counts only when it is exactly a month and two whole numbers. A line that is anything else is left out and named by its line number alone: no part of the pasted text is ever put into a message, a table, the summary, the CSV or a link. The link is written from the numbers that were read, never from the text. The button that uses the observed churn types a number the page worked out. So does the button that uses the observed early and later churn: it types two numbers the page worked out into the two churn fields and changes nothing else. When the table cannot give two rates, the reason shown is a fixed sentence with a whole number of months in it. |
| A link made by the page that the page would then refuse | The link writer checks the length before it hands the link over, and leaves the cohort table out when the link would pass 8,000 characters. A test builds the longest inputs there can be and checks that every link the page makes is one the page accepts. |
| A typed number chosen to break the math: negative, huge, or not a number | Every input is checked before it is used. A value that is not a plain number inside its range is treated as blank, with a message under the field. Money is capped at 1,000,000,000,000, customers at 1,000,000,000, churn at 100 percent, and the cap on lifetime at 600 months, which is also the most months the curve is ever counted over. Net revenue retention is capped at 1,100 percent. Early churn and contraction are capped at 100 percent, and the early months must be a whole number from 1 to 600. Zero customers, zero churn, a margin of zero or below, expansion as large as churn, net revenue retention at full churn, and expansion typed together with net revenue retention each have their own wording, so nothing is divided by zero and no figure is shown that is not a real number. A figure too large to write out is shown as "more than" the largest figure the page writes in full, never in exponent form. |
| A billing choice that is not one of the three, typed into the page's code or carried in a link | Billing is a choice from a fixed list of three. Anything else is read as monthly, and a link with any other value is refused whole. The value is never shown as text: the page writes its own words for the three choices. |
| A chart made to draw outside its box | Every coordinate is a number worked out by the page and clamped to the drawing. The words beside the chart are plain text. |
| A compromised dependency | There are none. |
| Tracking or data left behind | No cookies, no local storage, no analytics, and nothing written to the address while you type. |

Tests in `test/security.test.js` check these on every change, so a later edit cannot quietly remove one. They also run the page's scripts against hostile links and hostile names, and check where every piece of that text ends up.

## Limits you should know

- This is a static page hosted on GitHub Pages. Whoever controls this repository controls what the demo serves. If that matters to you, download the files, read them, and run your own copy.
- The frame protection relies on script, because GitHub Pages cannot send the response header that does this job natively. It fails closed: if scripts are disabled, the page stays hidden.
- Browser extensions you have installed can read any page you visit. No web page can prevent that.
- A downloaded file is an ordinary file on your device. It holds your numbers and the names you typed. Whoever you send it to can read them.
- A shared link contains every input in it. Anyone who has the link can read them, and it is stored in the history of any browser that opens it.
- Text on your clipboard can be read by whatever you paste it into.

## Supply chain

- Zero runtime dependencies and zero build step. What is in the repo is what runs.
- The test workflow pins its one GitHub Action to a commit and has read-only permissions.

## Reporting a problem

Open a private report from the repository's Security tab, under "Report a vulnerability". Please do not open a public issue for security problems.
