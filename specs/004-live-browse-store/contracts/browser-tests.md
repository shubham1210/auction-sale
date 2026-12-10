# Contract: Browser Tests (Playwright)

The layout, the stand-in shop's interface, and which test proves which story and success criterion. These rules come from research R12 and the spec's Clarifications (2026-12-10):

- stand-in first;
- the real shop only when the user starts it;
- a test profile that is never logged in.

## Layout (`tests/browser/`)

```text
tests/browser/
├── package.json          # devDependency: @playwright/test (pinned by package-lock.json); scripts: test, test:real
├── package-lock.json
├── playwright.config.js  # projects: stand-in (default), real-shop; channel 'chrome' (the installed Google Chrome)
├── shop-stand-in.js      # the stand-in shop: catalogue from ../../data.json, controls, request log (plain Node)
├── helpers.js            # route setup, inject the watcher, open Browse store, read the live state
├── live-store.spec.js    # the stand-in tests below
├── real-shop.spec.js     # the real-shop run (skipped unless BFA_REAL_SHOP=yes)
└── .profile/             # real-shop browser profile, never logged in (git-ignored)
```

- **Install**, once: `cd tests/browser && npm ci`. No browser download is needed, because the tests use the installed Chrome.
- **Stand-in run**: `npm test`, headless.
- **Real-shop run**: `BFA_REAL_SHOP=yes npm run test:real`, headed, one worker.

## Routing

| Address | Stand-in project | Real-shop project |
|---|---|---|
| `https://buyfromauction.in/**` and `www.` | answered by `shop-stand-in.js` | real |
| `https://buyfromauction.in/wp-content/uploads/**` | a 1×1 picture | real |
| `https://shubham1210.github.io/auction-sale/**` | the repo's `index.html`, `bfa-sync.js`, `data.json` | the repo's files (the new page before it is uploaded) |
| anything else | aborted and logged; the test fails if anything was aborted | allowed (the shop's own scripts, pictures and so on) |

The watcher is started by `page.evaluate()` of the repo's `flash-sale-capture.js` once the shop page has loaded, as a console paste would. No code in `index.html`, `bfa-sync.js` or the watcher exists only for tests.

## Stand-in shop (`shop-stand-in.js`)

### What it answers

| Request | Answer |
|---|---|
| `GET /` | `tests/fixtures/home-saved.html`, as `slow-shop.js` serves it |
| `GET /wp-json/wc/store/v1/products` | The catalogue, honouring `stock_status`/`stock_status[]`, `min_price`/`max_price` (minor units), `per_page`, `page`, `orderby` (`id`, `date`), `order`, `before`, `after`, `include`, `search`. It sends `x-wp-total` and `x-wp-totalpages`. Each item has `id, name, permalink, prices{price, regular_price, sale_price, currency_minor_unit: 2}, images[{src, thumbnail}], is_in_stock, is_purchasable, categories, attributes`. |
| `GET /wp-json/wp/v2/product?include=…` | `[{ id, date_gmt }]` |
| `GET /product/<slug>/` | a minimal product page that says `In stock` or `Out of stock` |

### Its catalogue

- **Source**: every unit in `data.json` becomes one listing. That is 7,342 listings, priced ₹100 to ₹45,497.
- **IDs**: made up, from 1,000,001 upwards, in row order.
- **Dates**: each listing's publish date is the row's `pub`.

### Controls

Called in the test process:
- `sell(id)`, `add(n, { price, title })`, `reprice(id, s)`;
- `refuse({ status: 403 | 429 | 503, for: n | ms })`, `challenge(on)`, `slow(ms)`;
- `shiftDuringRead(page)`, which sells one listing on that page while a read is running (research R4);
- `log()` and `resetLog()`.

### Request log

Each entry is `{ at, kind, url, status }`.

| `kind` | Recognised by |
|---|---|
| `home` | `GET /` |
| `newest` | the watcher's listings check: `orderby=date&order=desc` |
| `watch-byid` | the watcher's by-ID request: `include=` with the watcher's `_fields` |
| `full-read` | `orderby=id&order=asc` with `min_price` |
| `dates` | `/wp/v2/product` |
| `store-check` | `include=` with `_fields=id,prices,is_in_stock,is_purchasable` |
| `other` | anything else |

## Stand-in tests (`live-store.spec.js`)

| # | Test | Proves |
|---|---|---|
| T1 | Open Browse store with a list kept in the browser: the first card is visible within 2 s of the click. | Story 1 (1), SC-001 |
| T2 | First visit, built-in list: the header says `Updating`; after the read, the store's count equals the stand-in's in-stock count; sold listings are gone and new ones are in. | Story 1 (2, 4), FR-002, SC-002 |
| T3 | Every filter, sort and category on a fixed list gives the same results as the unchanged page (the `main` copy of `index.html`, also routed). | Story 1 (5), FR-007, SC-005 |
| T4 | `add()` a listing, Newest first, at the top: it appears at the top of the store within 5 s of appearing in the watcher's New listings. | Story 2 (1), FR-003, SC-003 |
| T5 | Scrolled down, `add()` three: the card positions on screen don't move (within 1 px); the bar says `3 new listings fit your filters`; **Show them** shows them. | Story 2 (2), FR-006 |
| T6 | `sell()` a listing on screen and in the watcher's feed: within 5 s its card says `Sold out` and stays; after a filter change it is gone. | Story 2 (3), FR-006 |
| T7 | `reprice()`: the card and detail panel show the new price within 5 s; the discount sort uses it. | Story 2 (4) |
| T8 | Categories and filter counts change on arrival and sale. | Story 2 (5) |
| T9 | `sell()` a listing not in the watcher's feed, then open it: the detail panel says `Sold` within 5 s. | Story 3 (1), FR-004, SC-004 |
| T10 | A screen of results with 3 sold: they say `Sold out` within 10 s; at most 6 `store-check` requests a minute. | Story 3 (2), FR-004 |
| T11 | `slow(60000)` on checks, then open an item: `Couldn't check with the shop just now · last checked …`. | Story 3 (3) |
| T12 | `refuse({ status: 403 })` during a read: `Not live: the shop is refusing requests…`; no store request until the back-off passes; never a different way of asking; then live again. | Story 4 (1), FR-010 |
| T13 | `challenge(true)`: the same as T12, with the security-check text. | Story 4 (1) |
| T14 | Home-page read times over 10 minutes are the same, within 1 s, with the store on screen and reading as with it closed; no `store-*` or `full-read` request while a listings check runs. | Story 4 (2), SC-007 |
| T15 | Go offline (`context.setOffline`): `Not live: no connection`; back online: live again with no click. | Story 4 (3) |
| T16 | Switch to the Matches tab, hide the panel, then hide the browser tab: no `store-check`, `full-read` or `dates` requests from the store while it is off screen; snapshots are still applied. | Story 4 (4), FR-010 |
| T17 | Two shop tabs with Browse store, clock advanced 30 min: one `full-read` sequence, not two. | Edge case, FR-010 |
| T18 | `page.clock` advanced 31 min with the store on screen: a whole-list read starts; with it off screen, none starts. | FR-005 |
| T19 | `shiftDuringRead()`: the skipped listing is still in the list after the read (confirmed by ID); a really sold one becomes `Sold out`. | R4, FR-011, edge case |
| T20 | A read cut off halfway (`refuse` mid-read): nothing is removed. | FR-011, edge case |
| T21 | Standalone page (routed github.io address in its own tab) with a watcher tab: goes live; close the watcher tab: within 3 min `Not live`, and Sync works as today. | Story 5, FR-012 |
| T22 | Second visit after 15 min (clock): only listings that arrived in between show `New since last visit` and count in the filter. | FR-008 |
| T23 | `index.html` with an old `bfa-sync.js` (1.1, routed): `Not live: this page's files are out of step…`; Sync works as today. | R13 |
| T24 | Request budget: 30 min (clock) with the store on screen; the store's requests average 10 a minute or fewer. | SC-007 |
| T25 | Stand-in with hotlink protection (pictures refused unless the referrer is the shop): Browse store shows the listings' photos, and no picture request is refused. | FR-017 |
| T26 | One listing's picture missing (404): the other photos still show; only that card says `Photo unavailable`. | FR-017 |
| T27 | The page on its GitHub Pages address keeps asking for pictures with no referrer; with hotlink protection on, it turns photos off as today. | R13, today's behaviour |
| T28 | `bfa-sync.js` arrives 4 s after the list is shown (a slower file host): the page goes live; it never says `out of step`. | R13 |
| T29 | Hotlink protection on, and the 5 newest built-in listings' pictures gone (404), as on a weeks-old list: photos stay on in Browse store. | FR-017 |
| T30 | The shop's page stops the store page from starting inside it (`csp`): after 12 s Browse store loads it from GitHub Pages; it goes live through the watcher; with hotlink protection on, photos are off and the cards say `Photo opens on the site`, as on GitHub Pages today. | FR-012, FR-017, edge case |

## Real-shop run (`real-shop.spec.js`)

It runs only with `BFA_REAL_SHOP=yes`, with one worker, headed, and the persistent profile `tests/browser/.profile/`, which is never logged in.

The shop's firewall refused this run at its first page on both attempts (2026-12-10). Until it lets it through, the real-shop proof is the hand check in quickstart step 5, "By hand".

- **Guard**: on a 403, 429 or 503 from the shop's product lists (`/wp-json/`) or a page load, or the security check page, the run stops at once with `stopped: the shop refused or asked for a security check`. Pictures the shop won't serve don't count; the page already shows `Photo unavailable` for them.
- **The watcher**: it keeps its default speeds. The run doesn't change the boxes.

| # | Test | Proves | Requests it adds beyond the store's own |
|---|---|---|---|
| R1 | Open Browse store twice (the second opening uses the kept list): first card within 2 s. | SC-001 | none |
| R2 | Wait for `Live`, then compare the store's count with the shop's count on `/shop/?min_price=50&max_price=159300&filter_stock_status=instock`: within 1%. | SC-002 | one page load |
| R3 | Open 20 listings, 10 s apart: each shows its check line within 5 s. For each one the store says is in stock, open its product page in a second tab 5 s later and confirm it isn't `Out of stock`. | SC-004 | 20 page loads, 5 s apart |
| R4 | Long test (`--grep @long`): 30 min with the store on screen. Count the store's requests: an average of 10 a minute or fewer. | SC-007 | none |
| R5 | Long test, run during a busy period by choice: every new listing in the watcher's New listings that fits the store's filters appears in the store within 5 s. | SC-003 | none |
