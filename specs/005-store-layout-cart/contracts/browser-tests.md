# Contract: Browser Tests for Feature 005

Additions to [004's browser tests](../../004-live-browse-store/contracts/browser-tests.md): the same folder (`tests/browser/`), the same routing, and Playwright driving the installed Chrome. As in 004:
- the stand-in comes first;
- the real shop is checked only by the user's hand ([quickstart](../quickstart.md) step 6);
- no test code goes into `index.html`, `bfa-sync.js` or the watcher.

## Stand-in additions (`shop-stand-in.js`)

Both options are opt-in. With neither, the stand-in answers exactly as today, so T0–T30 see no difference.

| Addition | What it does |
|---|---|
| `createShop({ grades: true })` | Every product's `attributes` holds a Condition attribute by `id % 4`: "Prime > Superb Condition", "Prime > Good Condition", "Good Condition", or none (an empty array). The shape is the shop's: `{ id, name: 'Condition', taxonomy: 'pa_condition', has_variations: false, terms: [{ id, name, slug, default: false }] }`. |
| `grade(id, text)`, `grades(on)`, `gradeOf(id)` | Set one product's grade (`''` removes it, `null` goes back to the made-up one); turn the made-up grades on or off for all; read a product's grade. |
| The home page's `<meta name="viewport">` | Like the shop's, so a phone context lays the shop out at the phone's width (T35, T46). Desktop contexts ignore it. |
| Store checks with `attributes` | `kindOf` still calls a check by ID `store-check` when its `_fields` end with `,attributes`. |
| `GET /cart/?add-to-cart=<id>` | If the listing is in stock and not already in the cart, records `{ id, at }`. Either way it answers a small cart page listing the cart. It is logged with `kind: 'cart'`. |
| `GET /cart/` | The same page, with nothing added. |
| `cart()`, `emptyCart()` | Read or clear what was added. |

## Helpers (`helpers.js`)

- **`openControls(page)`**: clicks `#bfa-w [data-a="fold"]` if the panel has `.fold`. `sellViaWatcher` calls it before clicking **Check now**. This is the only change T6 and T8 need on the watcher side.
- **`standalone(browser, { width, height, phone })`**: opens the GitHub Pages copy of the page in a new context.
  - It sets `isMobile` and `hasTouch` when `phone` is set.
  - It returns `{ page, frame }`, where `frame` is the page's main frame, so the same checks run on the standalone page and in Browse store.
- **`layout(frame)`**: returns, in one `evaluate`:
  - `scrollWidth` and `clientWidth` of the document and of `#filters`;
  - the left and right margins of `.bar`, `.page` and `footer`;
  - the number of columns and each card's width in `#grid`;
  - the smallest visible font size, and the smallest visible button height;
  - the first card's top.

## Changed tests

| Test | Was | Now |
|---|---|---|
| T6 | The sold card says **Sold out** and stays until a filter change. | The sold card is gone from `#grid` within 5 s, and the count drops by one. Unticking `#fSold` brings it back, marked `.sold` with **Sold out**. Ticking it again removes it. |
| T6, T8 | `sellViaWatcher` clicks **Check now**. | It calls `openControls()` first. |
| T10 | Scrolls to exactly 1,500 and takes 3 cards fully on screen. | Scrolls to the first whole row at 1,500 or below that fits on screen (`rowBelow()`). Rows moved up 22 px, and a row with many spec chips can be taller than the 525 px store frame in Big view. |

T0–T5 and T7–T30 run unchanged and must still pass.

## New stand-in tests

| Id | What it does | Proves |
|---|---|---|
| T31 | Standalone page at 2,560 × 1,200: `.bar`, `.page` and `footer` have margins of 24 px or less; there are at least 8 columns; no `#rail` or `#mkh`. At 1,440 × 900, the first card's top is under 900. | SC-001, SC-002, FR-001, FR-008 |
| T32 | Card widths at 960, 1,000, 1,173, 1,440, 2,560 and 3,000 px are all 200–280. With a search that leaves 3 results at 2,560 px, the cards are still 200–280 px and start at the left. | FR-002, Story 1 (4) |
| T33 | At 320, 375 and 430 (phone context), and 700, 1,000, 1,440, 2,560 and 3,000: the document's `scrollWidth` equals its `clientWidth`; `#filters` has no sideways overflow; the search, **Sync**, **Update data**, **Saved**, the sort menu and the **Filters** button (below 960) are visible and inside the window. | SC-003, FR-003, FR-004, FR-005 |
| T34 | At 1,440, set a search, a category, a price preset and a scroll position, and open an item. Resize to 700, then back to 1,440. All of them are as they were, and the item is still open. | FR-006 |
| T35 | Phone context at 375 × 812, on the standalone page and in Browse store: 2 cards per row; every visible button is 40 px or taller; no visible text is under 12 px; boxes have 16 px text; the **Filters** sheet opens with **Category** first; choosing one keeps the sheet open and shows its chip; an opened item's panel is the window's width. | Story 1 (6), FR-005 |
| T36 | At 1,440, `#cats` is inside `#filters`, with 8 rows and **Show all N**. **Show all** shows every row; choosing the 15th keeps it visible after **Show fewer**. The counts match T3's on the same list. | FR-008a, Story 1 (3) |
| T37 | Live Browse store, sorted by discount. Sell 5 listings that are on screen (stand-in `sell()`, then an on-screen check). Each card leaves `#grid` within 5 s of the check's answer. The count, the category counts and the filter counts drop by 5. Untick: the 5 show with **Sold out**. Tick: gone. **Clear all** ticks it again. | Story 2, SC-006, FR-016, FR-017, FR-019 |
| T38 | Open an item, then sell it. The panel stays open, says **Sold out**, and has no cart button; the card behind it is gone. | FR-018 |
| T39 | `createShop({ grades: true })`, live store after its read. The Condition group shows Superb, Good and No grade with counts. Ticking Superb shows exactly that many results, all with the `Superb` tag. The chip reads "Condition: Superb". An opened item shows "Prime > Superb Condition". | Story 3, SC-005, FR-010, FR-011 |
| T40 | Seed IndexedDB with a 004-format list (15 fields per row, no `graded`), with one 2-unit group whose units get different grades, then open Browse store with `grades: true`. A whole-list read starts at once. When it ends, every graded listing shows its grade; the 2-unit group is now two items; single-unit groups kept their place in `items`. No new request kinds are in the log, and the request count stays within 004's T12 limits. | FR-014, FR-015, SC-008 |
| T41 | Live store. **Add to cart** on 5 cards: 5 new pages open at `/cart/?add-to-cart=<id>`; `cart()` holds those 5 IDs, once each; the store's scroll and filters haven't moved. Each button now reads **In cart · View cart**, and clicking one opens `/cart/` and adds nothing. A 2-unit item adds one unit. On the built-in list (no IDs) the button reads **Open to add** and opens the listing's page. | Story 4, SC-007, FR-021–FR-026, FR-029 |
| T42 | In the store frame, `window.open` is replaced by one that returns `null`, and **Add to cart** is clicked: the toast says the tab was blocked, and nothing is recorded. | FR-027 |
| T43 | A fresh profile, 1,440 × 900, Big view: `.panel.fold` is set; `.status` isn't visible; `.sum` reads "Watching · home … · listings …"; **Controls** has `aria-expanded="false"`. Click it: `.status` is visible, the alert label and **Test alert** are inside `.controls` on the same row as **Check now**, and there is no `.alerts` outside `.status`. Reload: it is still open. Fold it again, reload: folded. | Story 5, FR-032–FR-034, FR-036 |
| T44 | Folded, staged on the stand-in: refuse (403), the security check page, a home-page refusal, and alerts not allowed. Each time `.sum` shows the matching text with `.warn` in the same second as the open pane's `.state` or `.sub` would. | FR-035, SC-011 |
| T45 | Folded, Big view, 1,440 × 900, Browse store open: in the store frame, the first card is fully inside the frame's height without scrolling. | SC-010 |
| T46 | An iPhone user agent, 390 × 844, `isMobile`: the panel has `.phone`; **Controls** isn't visible; `.alerts` isn't inside `.controls`; **Settings** works as before. Browse store's frame has no sideways scroll and shows 2 cards per row. | FR-037, FR-007 |

Timing check for SC-012: T43 also records the watcher's check start times (`BFA.home().recent` and the request log) over 60 s folded and 60 s open, at `BFA.interval(2)`. The gaps match within 1 s.

## Run

- `npm test` runs T0–T46, except those tagged `@long`. None of the new tests is `@long`: T37 and T40 take one to two minutes each.
- `npm run test:all` runs everything.
- No new real-shop tests.
