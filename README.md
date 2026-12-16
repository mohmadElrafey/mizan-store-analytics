# Mizan (ميزان)

**Live demo:** https://mizan-store-analytics.vercel.app

Small online stores know what they sold. Few know what they kept. Mizan reads the orders file a store already has and shows where each 100 of sales goes, which products lose money, and what is worth doing this week. English and Arabic. The orders file never leaves the browser.

![Mizan showing the sample store: 14.75 of every 100 EGP stays with the owner](docs/screenshot.webp)

## What it does

- Splits every 100 EGP, SAR or AED of sales into discounts, returns, product cost, shipping, payment fees, ads and what is left. Pick a part to see how it was worked out.
- Lists decisions ordered by the money at stake: a best seller that loses money, a discount that cost more than it brought, stock that runs out before a new order could arrive.
- Reads a CSV by drop or picker: comma, semicolon, tab or pipe, UTF-8 or Windows-1256, Arabic or Latin digits. It proposes a column mapping that you can correct, asks when dates are ambiguous, and lists every row it could not use in a file you can download.
- Recalculates at once when an assumption moves. Hatched means assumed, solid means from the file.
- Also: products as a chart and a table, a what-if for one product, trend against the period before, returns, days of stock, a one-page printed report and a CSV export.

## The owner's dashboard

`/admin` is where the owner of the demo edits the sample store that every visitor sees first. It is not linked from the site and asks search engines to stay away.

- **Products:** code, name in both languages, price, cost (or "missing from the file"), demand, demand around Ramadan, return rate, extra delivery cost and days of stock. Add, edit, reorder, hide, delete.
- **Discounts:** code, dates, percentage, how many orders use it, how much busier those days are.
- **Typed orders:** single orders, entered by hand, on top of the generated ones.
- **Store settings:** orders per day, delivery prices, the all-year code, and the figures visitors start from.

A save is live at once, and the dashboard says what it did to the headline: "What stays of every 100 went from 14.75 to 15.92". Pages already open ask every four seconds and follow without a reload. A visitor who moved a figure is offered the new store instead, and a visitor with their own file open is left alone. "Restore the original data" brings back the store that ships with the code. If two tabs edit at once, the second save is refused and keeps what was typed.

## How it is built

Vite, React 19 and TypeScript. The charts are hand-written SVG; `d3-scale` and `d3-shape` only do the arithmetic.

```
src/domain     pure rules: ledger, period, stock, discounts, decisions
src/ingest     CSV parsing, encoding, dates, numbers, column detection
src/sample     the sample store: its definition, its limits, the generated orders
src/worker     owns the orders; answers typed requests from the page
src/features   one folder per part of the page
src/i18n       every visible string, in both languages
src/admin      the owner's dashboard, a separate page that visitors never download
src/server     sign-in, reading and saving the sample store
api            the three functions Vercel runs; each one only names its handler
```

**One ledger line per order line, in whole minor units.** Order-level amounts (shipping, discounts, ads) are allocated so that the lines add up exactly, and the parts of the 100 are rounded together so they always total 100. This costs more code than floating-point averages, but every total on the page agrees with every other, and the tests assert it.

**The orders stay in the worker.** The page receives totals only, so a large file never blocks it. The price is a message for each slider step, so at most one request is in flight and only the newest waits.

**A server for the sample store, none for your file.** Three small functions hold the definition of the sample store and the owner's sign-in. None of them accepts a visitor's file, and the page has no code that sends one. The content security policy allows connections to the site itself and nowhere else, `npm run preview` sends the same policy, and while a visitor's file is open the page stops asking the server about the sample store, as the network tab shows. In exchange there is no sync between devices. A file is kept, in IndexedDB, only if the owner of the file asks.

**The site does not need the database.** It waits two seconds for the saved store, then opens the original one and follows later. A saved store that no longer passes validation is logged and the original is shown. The definition is one versioned JSON document, checked with the same schema in the form and on the server; a save names the version it started from, so nothing is overwritten unseen.

**Editing one product moves only what it should.** The year is generated from a seed, and a plain seeded stream has a trap: one extra draw early in the year shifts every later one, so adding one lamp would reshuffle the whole store. Here the original year is generated once, in its original order, and every random number is filed under the decision it was used for ("day 12, order 3, was it returned"). An edited store looks its numbers up by that name, and a decision the original never made gets a number hashed from its name. When demand changes, an order keeps its product unless that product lost share. So the untouched store is the same file, byte for byte, as before the dashboard existed, a new price changes only money, and a new product takes a few orders from the others. The cost is that the original year is always generated first, and that a test pins the original file.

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

`npm run dev` also runs the functions in `api`. The public site needs no variables. For `/admin`, copy `.env.example` to `.env.local`:

| Variable | |
| --- | --- |
| `ADMIN_PASSWORD` | At least 12 characters. No default: without it `/admin` says it is not set up. |
| `SESSION_SECRET` | At least 32 characters. Changing it, or the password, ends every session. |
| `DATABASE_URL` | Postgres. The tables are created on first use. Left empty, `npm run dev` keeps edits in memory. If it names the production database, local edits are live edits. |
| `ALLOW_MEMORY_STORE` | `1` allows the memory store with `npm run preview`. Not for a deployment. |

On Vercel, set the first three and deploy again; `vercel.json` has the rest. Sign-in allows 8 attempts in 10 minutes per address and 60 in total, so someone guessing on purpose can also lock the owner out for those minutes.

## What is simulated, and what is a guess

- The sample store, its products and its orders are invented by `src/sample`, with a few problems planted on purpose. The owner of the demo may have edited them since, so the live figures can differ from the screenshot.
- Column detection knows the header names used by Shopify, Salla and Zid style exports. It was tested with files written for the tests, not with exports from real accounts.
- The discount effect compares sales with the four weeks before the code. It is an estimate and cannot separate the season from the discount.
- "Left for you" is before rent, salaries and tax, which are not in an orders file.
