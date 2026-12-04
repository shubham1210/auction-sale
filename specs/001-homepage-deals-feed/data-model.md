# Data Model: Faster Deals of the Day from the Shop's Home Page

All of this lives in the browser running `flash-sale-capture.js`. Nothing is stored on a server. "Saved" means `localStorage` under the keys the script already uses, unless stated otherwise.

## 1. Home-page product

One product read from the home page by `readHomePage(html)` (see [contracts/home-page-reader.md](contracts/home-page-reader.md)). It has **the same shape as a Store API product**, so `evaluate()`, `slim()`, `alertUser()`, `autoCart()` and `buyNow()` work on it without changes.

| Field | Type | From the page | Notes / validation |
|---|---|---|---|
| `id` | number | `data-product_id` on the add-to-cart / read-more link; otherwise the `post-<id>` class on the `<li>` | Required. Items without one are skipped. Unique within a read (FR-010). |
| `name` | string | text of `h2.woo-loop-product__title a` (or the link's `data-title`) | Entities decoded with the existing `decode()`. Required. |
| `permalink` | string | `href` of the title link | Must be `https://` on the shop's own address; otherwise left empty. |
| `prices.price` | string (paise) | `.price ins .amount`, or `.price .amount` when there is no `<ins>` | "₹11,050.00" → `"1105000"`. Required. |
| `prices.regular_price` | string (paise) | `.price del .amount`; equals `price` when absent | |
| `prices.currency_minor_unit` | number | constant `2` | Same as the Store API. |
| `images` | `[{ src, thumbnail, srcset }]` | the product `<img>`: `data-src` before `src`, `data-srcset` before `srcset`; `data:` placeholders ignored | Empty array when the picture is the shop's `woocommerce-placeholder` image, so the Photo filter shows "No photo" as today. |
| `categories` | `[{ slug }]` | every `product_cat-<slug>` class on the `<li>` | Feeds `rule.categorySlugs` and New listings' `cat`. |
| `attributes` | `[]` | not on the page | So `brandOf()` and `conditionOf()` return `''` until a regular check reads the listing (FR-015). |
| `is_in_stock` | boolean | `instock` / `outofstock` class on the `<li>` | Required. A missing class means "not in stock" (fail safe). |
| `is_purchasable` | boolean | `purchasable` class on the `<li>` | |
| `sku` | string | `data-product_sku` | Kept for logging only. |
| `_home` | `{ section, pos }` | which section the item was in (`deals`, `tabs:<title>`, `list:<title>`) and its position there | Used to put Deals of the Day first (FR-009). Removed before anything is saved. |

## 2. Home-page read

One attempt to read the home page. It is kept in memory: the last read, plus a short rolling history (the last 60 reads) for the status line, `BFA.home()` and `BFA.probeHome()`.

| Field | Type | Notes |
|---|---|---|
| `started` | ms timestamp | Reads are paced from start to start (FR-001). |
| `ms` | number \| null | Time until the whole page arrived. `null` for a read that was given up. |
| `style` | `'you' \| 'fresh' \| 'plain'` | Which request style was used (research R1). |
| `status` | number \| null | HTTP status; `null` when there was no answer. |
| `outcome` | enum | `ok`, `slow` (time limit hit), `offline` (no answer), `refused` (HTTP 403/429/503 or a Cloudflare challenge), `notShop` (a 200 answer that isn't the shop's home page), `noDeals` (the shop's home page without a Deals of the Day section). |
| `deals` | number | Products found in Deals of the Day. |
| `others` | number | Products found in the other sections. |
| `added` | number | New listings added to New listings by this read. |
| `expireSec` | number \| null | The `data-expire` value of the Deals countdown: seconds to the shop's next midnight, rendered for each request. |
| `dealsType` | string \| null | The widget's product type from its `deals-<type>` class; `sale` on this shop (research R11). |
| `endAt` | ms \| null | `started + expireSec·1000`: when the deal period ends, as this copy sees it. |
| `ageSec` | number \| null | How old this copy looks (research R2): `(endAt − minEndAt) / 1000`, or the HTTP `Age` header if it is larger. |
| `cache` | string | `cf-cache-status`, `Age`, `x-cache` and similar headers, for `probeHome()` only. |
| `newestId` | number \| null | The highest product number on the page. Used by the out-of-date check. |

## 3. Home-check state

This is held in memory for the checking tab, next to the existing quick/full-check variables. It is not shared with other tabs: they show results through `bfaWatcher.view.v1`, as today.

| Field | Notes |
|---|---|
| `homeTimer`, `homeNextAt`, `homeRunning` | A loop separate from `timer` / `nextAt` / `running` (FR-017). |
| `homeStreak` | Refusals in a row. The wait grows `max(homeIntervalMs, 5 s) · 2^streak` (so 10, 20, 40 s… even at a 1 s pace), capped at 1 minute (and at `maxBackoffMin` if that is lower) so reads resume within a minute of the shop answering normally (FR-020, SC-006). It resets on any `ok` / `noDeals` read (FR-023). |
| `homeSlowStreak` | Slow reads in a row. At 3 or more the status says the home page is slow (Edge Cases). |
| `homeStarted` | Whether the first home read since page load has happened. That first read is a starting point for listings that aren't deals (research R8). |
| `minEndAt`, `endDay` | The freshness baseline. It resets when `endAt` jumps forward by more than 12 hours (a new deal period: the countdown passed midnight) or the local date changes. A 1-hour threshold would hide copies more than an hour old. |
| `staleSince` | When the copy first looked out of date; cleared when it looks current again. |
| `notedNoDeals` | Whether the "no Deals of the Day section" note has been shown this session, so it shows only once (FR-022). |

**Saved in `bfaWatcher.v1` (`state`)**:

| Key | Notes |
|---|---|
| `state.homeSec` | The "Home page every … sec" value, saved only when it differs from the default. Same rule as `state.intervalSec`. |
| `state.homeStyle` | The request style that last worked. Reset when the script version changes, like `state.level`. |

## 4. Settings (top of the script, `SETTINGS`)

| Key | Default | Notes |
|---|---|---|
| `homeIntervalSec` | `5` | Default for the new box. The box rejects values below 1 and above 3600 (FR-001). |
| `homeTimeoutSec` | `15` | Time limit for one home-page read (FR-004). |
| `homeStaleSec` | `60` | A copy older than this counts as out of date (FR-006). |
| `homeStyles` | `['you', 'fresh', 'plain']` | The order request styles are tried in. It can be changed after the peak probe (quickstart step 2). |
| `homeParallel` | `1` | Home-page reads allowed out at once (1–3), the panel's "… at a time" (`state.homePar`). Starts are spread over the delay: every `homeIntervalSec / homeParallel` seconds. One at a time while backing off after a refusal. |

## 5. Listing (existing `view.feed` / `view.matches` entries) — additions

| Field | Type | Notes |
|---|---|---|
| `src` | `'home' \| 'api'` | Which source first found the listing. Set once and never changed. |
| `pend` | `1` \| absent | Set when the home page found the listing first: its condition and brand are still unknown. Cleared the first time a regular check reads it (FR-015). While set, the Condition filter lets the listing through. |

**Merge rule** (both sources): a read updates `price`, `mrp`, `inStock`, `name`, `link`, `img` and `at`. It never erases `cond`, `br`, `big`, `cat`, `pl`, `t`, `base`, `src` or `found`. A home read adds `cat` only when the listing has none.

## 6. Listing life cycle across the two sources

```text
            home read sees it (in stock)                 regular check reads it
 (unknown) ──────────────────────────────▶ in feed, src=home, pend=1 ─────────────▶ in feed, details known
     │                                          │                                     ▲
     │ regular check sees it first               │ any read shows it out of stock      │
     └──────────────────────────────────────▶ in feed, src=api ─────────────────────┘
                                                │
                                                ▼
                                        inStock=false (dropped from New listings view, kept in feed)
```

Alerts and auto-cart: `state.alerted[id]` and `state.carted[id]` are shared by both sources, so whichever source finds a match first raises its one alert (FR-013).
