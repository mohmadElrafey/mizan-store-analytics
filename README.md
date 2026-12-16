# Mizan (ميزان)

**Live demo:** https://mizan-store-analytics.vercel.app

Small online stores know what they sold. Few know what they kept. Mizan reads the orders file a store already has and shows where each 100 of sales goes, which products lose money, and what is worth doing this week. English and Arabic, entirely in the browser.

![Mizan showing the sample store: 14.75 of every 100 EGP stays with the owner](docs/screenshot.webp)

## What it does

- Splits every 100 EGP, SAR or AED of sales into discounts, returns, product cost, shipping, payment fees, ads and what is left. Pick a part to see how it was worked out.
- Lists decisions ordered by the money at stake: a best seller that loses money, a discount that cost more than it brought, stock that runs out before a new order could arrive.
- Reads a CSV by drop or picker: comma, semicolon, tab or pipe, UTF-8 or Windows-1256, Arabic or Latin digits. It proposes a column mapping that you can correct, asks when dates are ambiguous, and lists every row it could not use in a file you can download.
- Recalculates at once when an assumption moves. Hatched means assumed, solid means from the file.
- Also: products as a chart and a table, a what-if for one product, trend against the period before, returns, days of stock, a one-page printed report and a CSV export.

## How it is built

Vite, React 19 and TypeScript. The charts are hand-written SVG; `d3-scale` and `d3-shape` only do the arithmetic.

```
src/domain     pure rules: ledger, period, stock, discounts, decisions
src/ingest     CSV parsing, encoding, dates, numbers, column detection
src/sample     the generated sample store
src/worker     owns the orders; answers typed requests from the page
src/features   one folder per part of the page
src/i18n       every visible string, in both languages
```

**One ledger line per order line, in whole minor units.** Order-level amounts (shipping, discounts, ads) are allocated so that the lines add up exactly, and the parts of the 100 are rounded together so they always total 100. This costs more code than floating-point averages, but every total on the page agrees with every other, and the tests assert it.

**The orders stay in the worker.** The page receives totals only, so a large file never blocks it. The price is a message for each slider step, so at most one request is in flight and only the newest waits.

**No server.** Privacy is enforced rather than promised: the content security policy allows connections to the site itself and nowhere else, and `npm run preview` sends the same headers as production. In exchange there is no sync between devices. A file is kept, in IndexedDB, only if the owner asks.

Measured in headless Chrome on an i7-7820HQ laptop that was busy with other builds: 100,000 rows (8.2 MB, 62,456 orders) read in 0.9 to 1.6 seconds over six runs, and 1,000,000 rows in 14 to 17 seconds. The longest main-thread task during an import was 67 ms. Dragging a slider afterwards, with 800 products on the page, gave tasks of 50 to 67 ms.

## Run it

Node 20.19 or newer; built and tested on 22.

```
npm install
npm run dev       # http://localhost:4103
npm run check     # types, lint, tests
npm run build
npm run preview   # production build with production headers
```

`vercel.json` is ready. No environment variables and no database.

## What is simulated, and what is a guess

- The sample store, its products and its orders are invented by `src/sample`, with a few problems planted on purpose.
- Column detection knows the header names used by Shopify, Salla and Zid style exports. It was tested with files written for the tests, not with exports from real accounts.
- The discount effect compares sales with the four weeks before the code. It is an estimate and cannot separate the season from the discount.
- "Left for you" is before rent, salaries and tax, which are not in an orders file.
