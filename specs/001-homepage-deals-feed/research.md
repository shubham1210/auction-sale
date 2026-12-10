# Research: Faster Deals of the Day from the Shop's Home Page

**Date**: 2026-12-03 · **Inputs**: [spec.md](spec.md), the current `flash-sale-capture.js` (v2.8.0), the home page saved from a logged-in browser at about 00:49 IST on 2026-12-03, and live requests to the shop at 01:19 IST (outside peak hours).

## What we know about the shop's stack

| Layer | Evidence | What it means here |
|---|---|---|
| **Cloudflare** in front, with Bot Management | Every response has `server: cloudflare` and `cf-ray`, and sets the `__cf_bm` cookie. Requests from `curl` to `/`, `/?nc=…` and the Store API all got **HTTP 403**: a small "Error 403 Forbidden" page with Cloudflare's `/cdn-cgi/challenge-platform/…/jsd/main.js` script, and `cf-cache-status: DYNAMIC`. | Anything outside a real browser session is refused, so all live measurement and reading has to happen from the shop tab itself. A refusal arrives as an HTML page, so "is this really the home page?" has to be checked by content, not only by status code. |
| **WordPress page cache** (`WP_CACHE` on) | Contact Form 7 prints `"cached": 1` on the page, which it does only when `WP_CACHE` is defined. Font paths reveal a `/home/<user>/htdocs/<domain>/` layout, which is CloudPanel's, and CloudPanel's usual page cache is Varnish. | Logged-out visitors probably get a **saved copy** of the home page. Logged-in visitors, which is what the user saw (`<body class="… logged-in …">`, mini-cart filled), normally bypass it. This explains why the home page "feels fast" while also raising the risk of stale copies. It is unconfirmed until the peak probe runs (R1). |
| **WooCommerce 11.3.1** on **WordPress 7.1.5** | `<meta name="generator">` tags. | Products use WooCommerce's standard loop markup: `<li class="… product type-product post-<id> … instock\|outofstock … purchasable …">` with `data-product_id` / `data-product_sku` on the button, and `woocommerce-Price-amount` prices. |
| **Martfury theme + Martfury Addons + Elementor 4.4** | Classes `elementor-widget-martfury-product-deals-carousel`, `-product-tabs-carousel`, `-products-list`; `mf-product-deals-day`; `martfury-countdown`. | Section boundaries can be found from the widget wrappers (R4). |
| **WooCommerce Deals plugin** (`woocommerce-deals`, `tawc-deals.js/css`) | It is loaded on the home page. Its countdown shows `data-expire="83433"`, which at about 00:49 IST is exactly the seconds left until midnight. | `data-expire` is computed when the page is rendered, so it shows how old a copy is (R2). The carousel is set to `deals-sale`, so it shows the 12 newest on-sale products, which on this shop means the 12 newest listings (R11). |
| Perfmatters (lazy-load, cart fragments) | `perfmatters-lazy`, `data-src` / `data-srcset` on product images. | Real image addresses are in `data-src` and `data-srcset`; `src` is often an inline SVG placeholder (R3). |

What the saved page held:

- Deals Of The Day: 12 unique products, ids 5174405–5174429 (odd numbers only, the highest on the page).
- Three category tab carousels: Home, Electronics and Groceries, 6 products each in the "New Arrivals" panel.
- Hot New Arrivals: 8 products.
- Id 5174423 appeared both in Deals and in Electronics.

---

## R1. Which request gives a fast *and* current home page?

- **Decision**: try three request styles in this order and remember the first that works: `you`, then `fresh`, then `plain` ([contracts/watcher-interfaces.md §4](contracts/watcher-interfaces.md#4-network-behaviour-what-the-shop-sees)).
  - `you`: the user's own cookies, `cache: 'no-store'`.
  - `fresh`: no cookies, with a unique `?_bfa=<time>` query.
  - `plain`: no cookies, plain `/`.

  On the first peak afternoon, the user runs `BFA.probeHome()` to confirm the order (quickstart step 2).
  - **Peak probe results (T011)**: *not run yet.* Paste the two tables from `await BFA.probeHome({ rounds: 5 })` and the `ms` column of `await BFA.probe()` here, taken on a working day between 12:00 and 19:00 IST, with a one-paragraph conclusion: which style is fastest, answers `200`, is the home page, and has `ageSec` ≤ 10, and how its time compares with the Store API at the same moment.
- **Rationale**:
  - The page the user experienced as fast was the **logged-in** one. That skips the WordPress page cache, so it is current.
  - It carries the tab's Cloudflare cookies (`__cf_bm`, and `cf_clearance` if one was issued), so Cloudflare sees the same browser session it already let in.
  - It costs the shop the same as the user pressing reload, which meets FR-005.
  - `fresh` is the fallback if cookie-carrying reads get refused. The existing script found that cookie-carrying *Store API* calls trip a bot check. A unique query skips any saved copy, though Cloudflare may treat a no-cookie request more strictly.
  - `plain` is last because it may be a saved copy. The freshness check (R2) flags it when it is.
- **Alternatives considered**:
  - **Store API only, faster** (today's approach): this is the thing that times out at peak.
  - **Loading `/` in a hidden iframe**: it looks exactly like a page load, but runs every script and loads every image, so it is rejected by FR-005.
  - **Changing the user-agent or other headers to look like a page load**: rejected by FR-020.
  - **Calling the WooCommerce Deals AJAX endpoint directly**: none is used by the home page (the user's network trace shows the deals arrive inside the HTML), and finding one would mean guessing private endpoints.

## R2. How to tell that a copy of the home page is out of date

- **Decision**: use the Deals countdown.
  - For each read: `endAt = started + data-expire × 1000`.
  - Within one deal period, the smallest `endAt` seen is the true end, and each copy's age is `endAt − minEndAt`.
  - The baseline resets when `endAt` jumps forward by more than 1 hour, or when the local date changes.
  - Also take the HTTP `Age` header (Cloudflare/Varnish) if it is larger.
  - A copy older than `SETTINGS.homeStaleSec` (60 s) counts as out of date.
  - A second signal is used as a cross-check: for 3 home reads in a row, covering at least 30 s, the regular quick check knows an in-stock listing newer than anything on the home page.
- **Rationale**:
  - `data-expire` is rendered by the server for each request; at 00:49 IST it equalled the seconds left until midnight. A fresh copy keeps `endAt` constant to within a second or two, while a saved copy drifts by exactly its age.
  - It needs no clock agreement between the computer and the server.
  - It works for every request style.
- **Alternatives considered**:
  - **Only the `Age` / `cf-cache-status` headers**: Varnish behind Cloudflare may not send `Age` through, and `cf-cache-status` was `DYNAMIC`.
  - **Comparing whole pages**: nonces, cart and countdown digits change on every render, which gives false "fresh" results.

## R3. How to read the products out of the HTML

- **Decision**: a pure, string-based reader, `readHomePage(html)`, in section 2 of the script.
  - It finds the section wrappers.
  - It splits each section on `<li` tags whose class list has `product` and `type-product`.
  - It pulls each field with small, anchored patterns: `data-product_id`, the title link, `<ins>` / `<del>` amounts, `data-src` / `data-srcset` / `src`, `product_cat-*`, `instock` / `outofstock`, `purchasable`.
  - It decodes text with the existing `decode()`, and returns Store-API-shaped products ([data-model §1](data-model.md#1-home-page-product)).
- **Rationale**:
  - It can be tested in plain Node through the existing `module.exports` hook, with no jsdom and no packages, and it is consistent with how the script already keeps logic pure.
  - It is faster than building a whole DOM for about 300 KB.
  - It parses nothing it doesn't need, and it can never load an image or run a script.
- **Alternatives considered**:
  - **`DOMParser`**: robust, but browser-only, so it can't be tested in Node without adding jsdom, and it is slower.
  - **One big regex over the page**: too fragile.
  - **Streaming and stopping after the Deals section**: little gain, because the server sends the page after rendering it all. It can be revisited if the probe shows long download times after the first byte.

## R4. Which sections to read, and where they start and end

- **Decision**: read three kinds of Elementor widget in page order: the deals carousel (key `deals`), the category tab carousels (`tabs:<title>`, only the server-filled `tabs-recent` panel), and product lists (`list:<title>`, for example Hot New Arrivals). Ignore products outside these sections, such as the header mini-cart when logged in.
- **Rationale**: these are the sections the user named (Electronics, Groceries, Hot New Arrivals, Deals of the Day). The Best Seller and Most Popular tabs load later in the browser and are empty in the server's HTML.
- **Alternatives considered**: reading every product `<li>` on the page. That would include cart contents when logged in, and would lose the deals-first order.

## R5. Recognising a refusal or "not the home page"

- **Decision**:
  - HTTP 403, 429 or 503, a `cf-mitigated` response header, or a body that `readHomePage` classes as `notShop` all count as `refused` / `notShop`. That includes a Cloudflare challenge page ("Just a moment…" / "Error 403 Forbidden" with `/cdn-cgi/challenge-platform/`) and a page without `body.home` and product markup.
  - The response is either one of those or `ok`/`noDeals`. After a refusal, the next read waits `homeInterval × 2^streak`, capped at `maxBackoffMin`.
  - A refusal doesn't stop the regular checks and doesn't touch the lists.
- **Rationale**: the 403 page seen on 2026-12-03 is an ordinary HTML page, so a status check alone could be fooled by a 200 challenge page. Backing off is what the existing loop already does with Store API refusals (FR-020).
- **Alternatives considered**:
  - **Retrying at the normal pace**: that makes a bot score worse.
  - **Solving or forwarding the challenge**: rejected by FR-020.

## R6. Keeping its own pace, including in a background tab

- **Decision**: a separate loop (`homeSchedule` / `homeTick`) with its own timer, its own "in progress" flag and its own next-due time.
  - It is paced start to start.
  - The next read is scheduled when the current read's network answer arrives, as the existing loop does.
  - It shares `windowAt()` (watch hours), `haveLock()` / `touchLock()` (one checking tab), "Check now", the `online` event, and the existing `catchUp()` handling for frozen tabs and sleep.
- **Rationale**: this keeps FR-017 simple to guarantee, because neither loop ever waits on the other. Chrome throttles timers in hidden tabs, and much more after 5 minutes hidden when timers are chained from timer callbacks. Scheduling from network completion avoids most of that chaining. When the browser still delays a read, the existing catch-up note and immediate catch-up read cover it.
- **Alternatives considered**:
  - **One combined loop**: a 30 s Store API timeout would hold back home reads, which is exactly the current problem.
  - **A Web Worker timer**: kept in reserve if quickstart step 7 shows heavy throttling.

## R7. Fitting home products into the existing lists and alerts

- **Decision**: home products have the Store API shape, so `slim()`, `evaluate()` and `firstHit()` work on them, and so do the alert pop-up text, `addToCart(p)` and `buyNow(item)` (which need only `id`).
  - The post-request half of `tick()` becomes `ingest(products, opts)`, called by both loops.
  - `state.alerted` and `state.carted` are shared, so a listing alerts and auto-carts at most once whichever source finds it first (FR-013).
- **Rationale**: it reuses the one tested path for "new listing → New listings, match → Matches → alert → Buy now → checkout", which the user asked to keep exactly (clarification Q3).
- **Alternatives considered**: a separate light-weight path for home items. It would duplicate the alert and cart logic and drift from it over time.

## R8. New or already listed? (the first read and mixed sections)

- **Decision**:
  - The existing `feedArrivals()` position rule ("unknown items below the last known one moved up because something sold") applies to the quick check only.
  - For home reads, any in-stock listing not yet in New listings is an arrival.
  - The exception is the **first** home read after the watcher starts. There, unseen listings are marked `base` (shown under "Already listed at …"), except deals whose id is higher than the newest id New listings already holds.
  - Matches and alerts follow today's rules regardless: an in-stock match that hasn't been alerted before alerts.
- **Rationale**: home sections mix categories, so the position rule would wrongly hide new items. Without a starting point, the first read after a midday start would label hours-old category items as "new".
- **Alternatives considered**:
  - **Treating every unseen home item as new from the first read**: noisy after reloads.
  - **Product-number ranges only**: ids mostly follow publish order, but the script already notes they don't always.

## R9. Sharing the shop with the regular checks

- **Decision**: home reads don't wait for the Store API's `requestGapMs` spacing, but they do update `lastReq`, so the next Store API request keeps its 1.5 s gap after a home read.
- **Rationale**: the deal path never waits (FR-017), and the shop never sees a home read and an API call fired together. The regular checks give way by at most 1.5 s.
- **Alternatives considered**:
  - **Fully separate spacing**: it could burst both at once.
  - **Home reads waiting their turn behind the API**: that brings back the delay this feature removes.

## R10. Time limit for one home read

- **Decision**: 15 s (`SETTINGS.homeTimeoutSec`). A read that hits it is `slow`; the next read stays on schedule; after 3 in a row the status says the home page is slow.
- **Rationale**: it is long enough for a busy WordPress render, and short enough that a stuck read can't hold back more than two 5 s cycles. The regular checks keep their 30 s limit.
- **Alternatives considered**: 5 s, which would drop many peak answers, and 30 s, which is as slow as today.
- **Replaced** by [002 research R1](../002-home-read-timeout/research.md#r1-the-time-limit-150-seconds) on 2026-12-10: 150 s.

## R11. WooCommerce Deals: which products appear in Deals of the Day

- **Decision**: treat Deals of the Day as **the newest on-sale listings, newest first, up to the widget's count** (12 on this shop).
  - `readHomePage` records the widget's type from its `deals-<type>` wrapper class as `dealsType`. The saved page has `deals-sale`. `BFA.home()` and `BFA.probeHome()` show it so a change in the shop's set-up is visible.
  - Deal progress markup (`.deal-progress`, "Sold: n") is ignored. No product on the saved page carries it, and it isn't needed for any requirement.
- **Rationale**: these points come from the source of Martfury Addons (2.3.4 / 2.4.7, `Elementor::get_product_deals()`) and WooCommerce Deals 1.0.9, read from public mirrors. They are an inference for the shop's newer versions.
  - **Which products**: the carousel queries `post__in = wc_get_product_ids_on_sale()` with the catalog-visibility filter, then narrows by the widget's product type.
    - `day` / `week` / `month` need `_deal_quantity > 0` and a sale ending within that window.
    - `deals` needs `_deal_quantity > 0` only.
    - **`sale` takes every on-sale product.** That is this shop's setting.
  - **Count and order**: it shows 12 by default (2–50 allowed). The order is empty by default, which WordPress treats as `post_date DESC`.
  - **Stock**: out-of-stock items stay in unless "Hide out of stock items" is on. That matches the many "Out Of Stock" ribbons on the saved page.
  - **Countdown**: `data-expire` is `strtotime('00:00 +1 day', now) − now` with `now = current_time()`, the seconds to the next site-local midnight, rendered for each request. That is what R2 relies on. India has no daylight saving, so there are no clock-change days.
  - **Caching**: the widget has no cache of its own. Elementor's Element Cache skips Martfury widgets. WooCommerce's `wc_products_onsale` transient is cleared when a product is saved and by the scheduled-sale cron. A newly published listing is therefore in the section on the next render, so **the only lag comes from a saved copy of the whole page** (R1, R2).
  - **What this means for the plan**:
    - Every listing on this shop carries a sale price (every product `<li>` has the `sale` class), so the section is effectively the shop's 12 newest listings. That is the same list the quick check asks the Store API for, delivered inside the HTML.
    - A burst of more than 12 new listings between two reads is caught by the quick check (spec Edge Cases).
    - The "quick check knows something newer" cross-check in R2 is valid.
- **Alternatives considered**:
  - **Assuming "of the Day" means sales ending today**: wrong for this shop; the class says `deals-sale`, and "Deals Of The Day" is only the widget's default title.
  - **Using deal quantities or sold counts**: not set on this shop's products.
- **Sources**:
  - martfury-addons `inc/elementor.php` and `inc/elementor-widgets/product-deals-carousel.php` (mirror: github.com/marfatislam/Dorgora).
  - woocommerce-deals `includes/deal-functions.php` and `class-admin.php` (mirror: github.com/sabbirsam/Martfury-Theme-for-WordPress).
  - WooCommerce `wc-product-functions.php` (`wc_get_product_ids_on_sale`).
  - Elementor `includes/base/element-base.php` (Element Cache).
- **To confirm on the live page**: the `deals-sale` class and 12 items in the raw server HTML captured by `BFA.saveHome()` (contract G7).

## R12. Address of the home page

- **Decision**: always `new URL('/', location.origin)`, with no redirects to another address. If the tab is on `www.` and the shop redirects to the bare domain, the read ends as `offline` with the explanation `the home page is on another address`. The fix is to use a `buyfromauction.in` tab, which the README will say.
- **Rationale**: the existing Store API calls use `location.origin` too. A redirect to a different address turns a same-origin read into a cross-origin one, which the browser blocks.
- **Alternatives considered**: following the redirect with `mode: 'no-cors'`, which gives an unreadable answer.

---

## Validation notes

### 2026-12-03, offline (before the peak probe)

**Reader** (`node tests/read-home-page.test.js`): G1–G6 and G8 pass, plus the "Just a moment…" check (T024) and a `trimHomePage` check against the untrimmed saved page (kept in the git-ignored `tests/fixtures/_source/`). G7 is skipped until `tests/fixtures/home-raw.html` is captured. A read of the 258 KB saved page takes about 1 ms.

Two things in the saved copy differ from the server's HTML and are allowed for in the tests:

- the browser rewrote the first slides' `src` to local files (`./Buy From Auction_files/…`), so those products have no usable picture in the fixture;
- 6 of the 8 Hot New Arrivals are also in a category tab, so the page yields 12 deals and 19 other unique products (section counts 12, 6, 6, 6, 8).

**Browser part**: run in jsdom against a fake shop, with the watch hours removed and the paces shortened (scratch harness, not in the repo). These all behaved as specified:

- **Start-up**: the home page is read first, and the listings request keeps its gap after it.
- **First read**:
  - On an empty panel, the first home read and the first listings check are both the starting point.
  - After a restart with listings, unseen category items are the starting point, and a deal newer than every known listing is news.
- **A new deal**:
  - It goes to the top of New listings (`src: home`, `pend`).
  - It appears in Matches with one pop-up, before the listings check knows it.
  - When the listings check sees it: still one row, one card and one alert; `pend` is cleared, and condition and brand are filled in.
  - A later home read doesn't erase condition and brand.
- **Condition box**: it lets `pend` listings through and filters the rest as before.
- **Refusals and failures**:
  - HTTP 403 (Cloudflare page): "refused (HTTP 403)", warn dot, back-off, switch to `fresh`, no listing changed.
  - 200 "Just a moment…": "sent a security check page".
  - No connection: "no connection", and the listings check carries on.
  - Time limit hit: `slow`, then "Home page slow" after 3 in a row, at the normal pace.
  - No Deals section: the note shows once, and the other sections are still used.
  - It recovers to the box's pace after a good answer.
- **Out-of-date copy** (countdown 2 min too long):
  - The status says "copy looks about 2 min old" and the note shows.
  - The new deal from the copy is listed and alerted.
  - The copy's "sold out" for a known listing is not applied.
  - A current copy clears the note.
- **Pacing**: reads never overlap and always start at least the box delay apart.
- **The box**: empty means the default, 8 is kept, and "Check every" is untouched.
- **Check now**: runs both a full check and a home read; a match the home page found during a slow full check is kept.
- **Console**: `testHome(cf-403)` shows the security text and removes nothing; `probeHome` leaves the lists alone.

**Still to do in the shop tab** (they need the live site, which refuses requests from outside the browser):

- T011: the peak probe (go/no-go).
- T019: quickstart step 4.
- T023: step 5.
- T029: steps 6–8.
- T032: capture `home-raw.html`.
- T033: SC-001 and SC-002 measurements.

### Where the build differs from the plan, and why

- **Time limit**: `homeFetch` has its own time limit covering the whole page. The existing `fetchT` stops timing once the first byte arrives, so a page that trickled in could run past 15 s (FR-004).
- **Back-off cap**: after refusals the home-page wait doubles up to **1 minute**, not `maxBackoffMin`, so reads resume within a minute of the page answering normally (SC-006). Polite enough: one request a minute.
- **Freshness baseline**: it resets on a jump of more than **12 hours** (midnight), not 1 hour. Otherwise a copy more than an hour old would reset the comparison and look current.
- **HTTP 5xx other than 503** (500, 502, 504, 520–524) count as `slow` ("the shop answered HTTP 524"): an overloaded shop, not a refusal, so the pace is kept.
- **An out-of-date copy** only adds listings that aren't in the panel yet (and alerts on them). It doesn't change the price or stock of known listings (FR-021 together with FR-006).
- **Matching home products**: they are matched with the brand and condition an earlier read knew. Without that, a match found by the listings check could drop out of Matches at the next home read and come back at the next check.
- **First listings check on an empty panel** (first run, or **Clear list** / `BFA.clearFeed()`): still a starting point after the home page has added listings. Otherwise older listings would show as new. The same goes the other way: after a clear, the next home-page read is a starting point even if a listings check refilled the list first. A clear in another tab resets both in the checking tab.
- **The cross-check** ("the listings check knows a newer listing") only counts listings it found in the last 15 minutes. An in-stock listing that never appears on the home page then can't keep the out-of-date note up all afternoon.
- **`BFA.probe()`** now shows how long each listings request took (`ms`) and lists a request that didn't answer instead of stopping. That is what T011 compares against.
