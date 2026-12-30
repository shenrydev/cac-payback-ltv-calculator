# Contributing to CAC Payback and LTV Calculator

Thanks for wanting to help. Small, focused changes are the easiest to review.

## Before you start

- For a bug, open an issue with the steps to see it. For a new feature, open an issue first so we can agree on the shape before you write code.
- For a security problem, do not open a public issue. Follow [SECURITY.md](SECURITY.md).

## Where things live

- The math is in `ltv.js`. It takes the inputs as typed and returns numbers and plain reasons. It never touches the page.
- The words are in `report.js`: the short answer, the definitions in use, the worked arithmetic, the Markdown summary and the CSV rows.
- The link format is in `share.js`.
- A change to a formula also changes the section "How this is worked out" on the page and in the README.

## Rules for a change

- No dependencies. The project has none, and a test fails if one is added.
- No network code. Nothing here sends data anywhere, and that is a promise to the people who use it.
- The page must keep working from a plain file with no build step, and the content security policy in `index.html` stays as strict as it is.
- Every change in behavior comes with a test. A change to the math comes with a case worked by hand.
- No statistics, no industry benchmarks, no "typical" numbers and no targets. The page never says whether a figure is good. A default is a starting value to replace, and the page says so.
- When a term can be counted more than one way, the page names the way it uses.
- The example's numbers and names are made up. Never commit a real company's figures.
- Plain words in text people read. No em dashes.

## Run the tests

```bash
npm test
```

There is no install step.

## Send the change

1. Fork the repository and make a branch.
2. Make the change with its test.
3. Run the tests.
4. Open a pull request that says what changed and why.

By contributing, you agree that your work is released under the [MIT license](LICENSE).
