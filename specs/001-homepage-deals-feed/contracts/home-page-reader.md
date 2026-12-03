# Contract: `readHomePage(html)`

A pure function in section 2 of `flash-sale-capture.js` ("Matching (pure functions — no DOM)"). It is exported through the Node test hook, next to `evaluate`, `feedArrivals` and the rest. It does no network access, uses no DOM, keeps no state and never throws.

## Input

`html`: the full text of a response from `GET /` on the shop. It may be:

- the server's own HTML (what the watcher receives);
- a page saved from the browser after its scripts ran (carousel slides cloned, lazy images swapped). It must read the same, apart from duplicates (FR-010);
- something that isn't the home page at all: Cloudflare's "403 Forbidden" page with its challenge script, a "Just a moment…" challenge, a login page, an error page, an empty string.

## Output

```js
{
  kind: 'home' | 'notShop',
  why: string,                 // set when kind is 'notShop', e.g. 'no WooCommerce product markup', 'Cloudflare challenge'
  deals: HomeProduct[],        // Deals of the Day, in page order, de-duplicated by id
  others: HomeProduct[],       // every other product section, in page order, de-duplicated by id and against `deals`
  sections: [{ key, title, count }],   // e.g. { key: 'deals', title: 'Deals Of The Day', count: 12 }, { key: 'tabs:Electronics', … }
  expireSec: number | null,    // data-expire of the Deals countdown; null when there is no Deals section
  dealsType: string | null,    // from the wrapper's deals-<type> class: 'sale' on this shop; also 'deals', 'day', 'week', 'month'
  newestId: number | null,     // highest id across deals and others
}
```

`HomeProduct` is described in [data-model.md §1](../data-model.md#1-home-page-product).

## Recognition rules

These are based on the page saved on 2026-12-03 (Martfury theme with Elementor, Martfury Addons widgets, WooCommerce loop markup).

1. **Is it the shop's home page?** The page counts as the home page only if it contains both the `<body class="... home ...">` marker and at least one `<li class="... product type-product post-N ...">`.
   - Pages that have neither are `notShop`.
   - A page whose title is "Just a moment…" or "Error 403 Forbidden", or which contains `/cdn-cgi/challenge-platform/` **and** has no product markup, is `notShop` with `why: 'Cloudflare challenge'`. The shop's normal pages carry Cloudflare's beacon script too, so that script on its own doesn't count.
2. **Sections** are found by their Elementor widget wrapper, in page order:

   | Section | Wrapper class | Title read from |
   |---|---|---|
   | Deals of the Day | `elementor-widget-martfury-product-deals-carousel` | `h3.cat-title` |
   | Category tabs | `elementor-widget-martfury-product-tabs-carousel` | `.tabs-cat__heading .cat-title` |
   | Hot New Arrivals and similar | `elementor-widget-martfury-products-list` | `.cat-header .cat-title` |

   - A section runs from its wrapper to the next wrapper, or to the end of `#content`.
   - In the category tabs, only the server-filled panel (`tabs-panel tabs-recent`) holds products. The Best Seller and Most Popular panels load later in the browser and are empty in the server's HTML.
3. **Products** are the `<li>` elements whose class list contains both `product` and `type-product`.
   - Anything outside the sections is ignored. This includes the header mini-cart, whose items are `li.mini_cart_item`.
   - Fields are taken as listed in data-model §1. Prices are read from the `woocommerce-Price-amount` text: digits and the decimal point, with commas removed.
4. **Countdown and type**:
   - `expireSec` is the integer in `data-expire` on the `.martfury-countdown` inside the Deals section. It gives the seconds to the shop's next midnight (research R11).
   - `dealsType` is the `<type>` in the `deals-<type>` class on the `mf-product-deals-day` element.
5. **Duplicates**: the first appearance of each `id` wins. Clones after the browser's carousel script ran are the same product.

## Guarantees (checked by `tests/read-home-page.test.js`)

| # | Given | Then |
|---|---|---|
| G1 | the trimmed saved page (`tests/fixtures/home-saved.html`) | `kind: 'home'`, 12 unique deals including id 5174425 (Hotwav Tab R9 Pro, in stock, ₹35,296 / ₹54,301, category `smartphones`) and id 5174429 (out of stock), `expireSec: 83433`, `dealsType: 'sale'` |
| G2 | the same page | the `others` sections are Home, Electronics, Groceries and Hot New Arrivals. Id 5174423, which is also in Deals, appears only in `deals`. |
| G3 | a product with the placeholder picture (id 5174417) | `images: []` |
| G4 | the Cloudflare 403 page seen on 2026-12-03 (`tests/fixtures/cf-403.html`) | `kind: 'notShop'`, `why: 'Cloudflare challenge'`, no products |
| G5 | the saved page with the Deals widget removed | `kind: 'home'`, `deals: []`, `expireSec: null`, `others` unchanged |
| G6 | `''`, `null`, or a page without any product markup | `kind: 'notShop'` and no exception |
| G7 | the raw server HTML captured with `BFA.saveHome()` (`tests/fixtures/home-raw.html`, added after the peak probe) | the same rules hold without browser-made clones |
| G8 | any input | each returned product passes `evaluate()`'s input expectations: `prices.*` are strings of digits, `attributes` is an array |

## Not in scope

- Reading product pages.
- Reading the AJAX-loaded Best Seller and Most Popular tabs.
- Reading the deal progress or "sold" counts (see research R11).
