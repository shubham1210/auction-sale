# Research: Browse Store Fills the Screen, Filters by Condition, Hides Sold Items and Adds to Cart; the Watcher's Controls Fold Away

Phase 0 of [plan.md](plan.md). Each decision gives what was chosen, why, and what else was considered. Line numbers are on `main` at `ef57339`.

**Evidence gathered on 2026-12-12**:
- The standalone page was served locally, with every request to the shop blocked, and measured in headless Chrome at 320, 375, 430, 700, 1,000, 1,440 and 2,560 px.
- The page, the sync engine and the watcher were read.
- The existing tests were mapped against the parts that change (summary in [R13](#r13-testing)).

| Width | Page wider than the window | Elements past the right edge | Filter column overflow | First card's top | Cards per row |
|---|---|---|---|---|---|
| 320 (phone) | 383 px | `.search`, `.hacts`, `#savedBtn` | — | 577 px | 2 |
| 375 (phone) | 383 px | `.search`, `.hacts`, `#savedBtn` | — | 545 px | 2 |
| 430 (phone) | no | — | — | 496 px | 2 |
| 1,000 | no | — | `#dTo` +3 px | 435 px | 3 |
| 1,440 | no | — | `#dTo` +3 px | 435 px | 4 |
| 2,560 | no | — | `#dTo` +3 px | 435 px | 4 |

---

## R1. Widths, and where the narrow layout starts

**Decision**:
- `.bar`, `.page` and `footer` lose `max-width:1320px`. Their side padding is 24 px, or 12 px at 480 px and below.
- The narrow layout (filters in a sheet, header in two rows) starts below **960 px**, not 900 px. All `@media (max-width:900px)` rules become `(max-width:959px)`.
- The grid of cards:

| Window | Columns | Card width |
|---|---|---|
| 960 px and wider | `repeat(auto-fill, minmax(200px, 1fr))`, gap 16 px, next to a 250 px filter column | 200–272 px |
| 481–959 px | `repeat(auto-fill, minmax(180px, 1fr))`, gap 10 px | 2 to 4 per row (192–271 px) |
| 480 px and below | `repeat(2, 1fr)`, gap 10 px | 143–198 px |

Computed from those rules:

| Window | 320 | 375 | 430 | 600 | 700 | 844 | 960 | 1,000 | 1,440 | 2,560 | 3,000 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Cards per row | 2 | 2 | 2 | 2 | 3 | 4 | 3 | 3 | 5 | 10 | 12 |
| Card width (px) | 143 | 171 | 198 | 271 | 211 | 192 | 201 | 214 | 210 | 209 | 208 |

**Rationale**:
- FR-002 asks for 200–280 px cards beside the filter column. With the cut-off at 900 px, windows of 900–957 px get two cards of 279–308 px. At 960 px, three 200 px cards fit beside the column, and over 960–3,000 px the widest card is 272 px (at 1,173 px).
- `auto-fill` keeps empty tracks, so a few results keep their size instead of stretching (Story 1, scenario 4).
- At 2,560 px: 10 per row (SC-001 asks for at least 8).

**Alternatives considered**:
- A fixed card width (`minmax(200px, 280px)`) with the cards packed at the start: up to 280 px is left empty at the right edge, which looks unfinished.
- Keeping 900 px and accepting cards up to 308 px: fails FR-002.
- Two cut-offs (header at 900, filters at 960): more widths to test for no gain.

## R2. Phones: the header fits, buttons are easy to tap, typing doesn't zoom

**Decision**:
- **The header row.** The overflow at 320 and 375 px comes from it: the brand, then **Sync**, **Update data** and **Saved** need 383 px.
  - At 480 px and below, **Saved** shows the heart and the count only. The word moves into a visually hidden `.lbl`, as **Sync** and **Update data** already do below 900 px; `aria-label` keeps "Saved".
  - At 400 px and below, the brand's name is 15 px on two lines ("Clearance / finder"). The round mark stays.
- **Tap sizes and text, below 960 px**:
  - buttons, chips, presets, the sort menu and the heart are at least 40 px tall;
  - inputs and menus use 16 px text (so Safari on iPhone doesn't zoom in when the user types);
  - badges and chips use at least 12 px text, and the sticker's "off" grows to 12 px, with the sticker at 58 px.
- **The browser test** checks, at 320, 375 and 430 px, that `scrollWidth === clientWidth`, that no visible text is under 12 px and that no visible button is under 40 px (T35).

**Rationale**:
- These are the measured causes. Hiding the word "Saved" saves about 45 px, and the two-line brand about 60 px, which leaves 8 px to spare at 320 px.
- 16 px is the size below which iOS Safari zooms into a focused field.
- The watcher's phone layout already uses 40 px buttons and 16 px boxes, so the two match.

**Alternatives considered**:
- Hiding the brand's name altogether below 400 px: the page then has no visible name on a phone.
- Letting the header scroll sideways: that is the bug.

## R3. The filter column's sideways scrollbar

**Decision**:
- `.drow` and `.prow` become `grid-template-columns: repeat(2, minmax(0, 1fr))`, and their inputs get `min-width: 0`.
- T36 checks that `#filters` has `scrollWidth <= clientWidth` at 1,000, 1,440 and 2,560 px.

**Rationale**:
- A date input has a minimum width (the calendar button). A grid item's minimum width defaults to its content (`min-width: auto`), so `1fr 1fr` can't shrink below it: 3 px over at every computer width.
- `minmax(0, 1fr)` lets the tracks shrink. The date text still fits at 250 px.

**Alternative considered**: `overflow-x: hidden` on the column. It hides the symptom, and 3 px of the **To** box would be clipped.

## R4. Categories move into the filters

**Decision**:
- `<nav class="cats" id="cats">` leaves the header. A new first group in `#filters` holds it: `<div class="fg" id="catGroup"><h3>Category</h3><div id="cats" class="catlist">…</div><button class="linkbtn" id="catMore" type="button">Show all 21</button></div>`.
  - On a computer this is the top of the filter column.
  - On a narrow window it is the top of the **Filters** sheet, the same element.
- **`buildCats()` makes the same buttons** (`button.cat[data-cat]` with `aria-pressed`, the name and a `.c` count), in the same order: All first, then biggest first, Other last. The click handler is unchanged. Only the CSS changes: one row per category, the count on the right, like `.opt`.
- **The first 8 rows show.** **Show all N** or **Show fewer** toggles the rest, and the chosen category always shows. The toggle is outside `#cats`, so the text of `#cats` is the same as on `main`, which T3 compares.
- The chosen category already shows as a chip (`activeChips`, line 612). Choosing one on a narrow window leaves the sheet open, as the other filters do.
- `.filters` is sticky under the header. Its `top` and `max-height` drop by the category row's 43 px.

**Rationale**:
- The ids, classes and handler stay, so T3 and T8 keep working ([R13](#r13-testing)).
- 21 rows of about 30 px would push **Discount** and the other filters below the fold. Showing 8 keeps them in reach. Today's row already shows only the first 8 to 10 without scrolling.

**Alternative considered**: a category menu above the results on narrow windows. The user chose the Filters sheet (Clarifications 2026-12-12).

## R5. Removing the market row

**Decision**:
- Delete the `<section aria-labelledby="mkh">` (lines 322–326), `buildRail()` (666–670), and its four calls (852, 861, 1338, 1428).
- Delete the CSS that only the row uses: `.rail-h`, `.rail-note`, `.rail` and `.mcard*` (85–98). `h2`, `.v` and the verdict colours stay, because the cards and the detail panel use them.
- The market data (`ENR`), the verdict badge on cards, the detail panel's **Market check**, the **Market-checked items** filter (`#fMk`), the **Biggest gap vs market** sort, and the footer's note all stay.

**Rationale**: FR-008. No test reads the row ([R13](#r13-testing)).

## R6. Where the grade comes from

**Decision**: the grade comes in with the reads the store already makes. The request counts don't change.

1. **The whole-list read.** `BFASync.run()` asks for `_fields=id,name,permalink,prices,images,attributes` (line 139). Each row gets `g: gradeOf(p)`, a string, empty when the shop gives no Condition. That covers the store's live read and the standalone page's **Sync** (the same reader).
2. **Checks by ID.** `liveById()` (index.html 1263) adds `attributes` to its `_fields`, and `BFASync.live.byIdAnswer()` returns `g` beside `s` and `r`. A check of what is on screen therefore also fills in a missing grade.
3. **The watcher's snapshot.** `finderSnapshot()` (watcher 613) adds `g` to a row only when the watcher has read the listing through the shop's listings API: `...(x.pend ? {} : { g: x.cond || '' })`. A listing the home page found first (`pend`) has no `g`, which means "unknown", not "no grade".

**`BFASync.gradeOf(p)`** is the watcher's `conditionOf()` (watcher 226–230), copied into `bfa-sync.js`:
- take the `pa_condition` attribute (or one named "Condition");
- join its term names;
- keep what follows the last "Condition:";
- squeeze the spaces.

A Node test runs both on the same products and expects the same answers (L12).

**Measurement M2** (by hand, optional, before implementation): the size of one page of 100 listings, with and without `attributes`, from the user's shop tab (quickstart step 1). If attributes add more than 50% to a whole-list read, ask only for the Condition with nested `_fields` (`attributes.taxonomy,attributes.name,attributes.terms.name`), after checking that the shop honours nested fields on that page.

**Rationale**:
- The watcher already reads grades from the same API (`slim()`, watcher 891). The shop sends `attributes` today: the stand-in and `read-home-page.test.js` G8 expect the field.
- No new request types, so 004's request budget (SC-007) and T12's request log ("no unknown `/wp-json/` requests") still hold. SC-008 follows.

**Alternatives considered**:
- Reading each listing's page for its grade: thousands of extra requests.
- Taking grades only from the watcher: listings the watcher never saw would never get one.

## R7. Condition levels and the filter

**Decision**:
- **`BFASync.levelOf(grade)`**:
  - take the last part after `>`;
  - drop a trailing word "Condition";
  - trim it, and capitalise its first letter.

  For example "Prime > Good Condition" gives "Good", "Superb Condition" gives "Superb", and "Like New" stays "Like New". An empty grade gives "" (**No grade**).
- **A new group** `<div class="fg" id="condGroup"><h3>Condition</h3><div id="condOpts"></div></div>` goes in `#filters` right after Category. It is hidden when no item in the list has a grade (FR-013).
- **Its options**:
  - one checkbox per level, with its count, most common first;
  - then **No grade**, with its count, when there are any;
  - counts leave out sold items, like the other filters.
- **`st.conds`** is a `Set` of levels (`""` for No grade).
  - `fits()` gains `(!st.conds.size || st.conds.has(levelOf(x.g)))`.
  - The chip reads "Condition: Superb, Good" (key `cond`), and `clearAll()` empties the set.
- **Cards** show `<span class="b cond">Good</span>` in `.bd`, after the price badges. The detail panel's `.dmeta` shows the whole grade, `<span class="b cond">Prime > Good Condition</span>`.
- The level is computed when needed, by `lvOf(x)`, which uses `BFASync.levelOf()`. It isn't stored on the item, so a `bfa-sync.js` that loads late changes nothing.

**Measurement M1** (by hand, before implementation): in the shop tab's console, `[...new Set(BFA.feed().map(f => f.condition))]` lists the grades New listings has seen. No requests are sent. If any grade doesn't read well through `levelOf()`, adjust the rule, and add the grade to the Node test (L13).

**Rationale**:
- The user named levels ("superb, good"), not whole grades.
- The watcher's Condition box already splits a grade at `>` (watcher 2662–2672).
- Building the options from the data keeps a new grade working with no change (FR-012).

**Alternative considered**: one option per whole grade. "Prime > Good Condition" and "Good Condition" would then be two options for one level.

## R8. Grouping by grade, and regrouping as grades arrive

**Decision**:
- **The grouping key.** `gkey(x)` becomes title, price and grade (`…|price|grade`). It is used by the CSV import, `mergeDelta`, `groupSyncRows`, the live index and `liveAdd`.
- **The stored list.** `pack`/`unpack` (513–516) get a 16th field, `g`. Old rows unpack with `g: ""`.
- **Which units changed grade (pure, in `bfa-sync.js`).** `BFASync.live.fromRows()` reports `graded: [{ u, g }]` for each unit whose row carries a `g` (unknown is left out) that differs from the unit's `g`. `byIdAnswer()` returns each listing's `g`, and the page compares it the same way. The page's new `liveGrade(list, at)` then moves each unit. It depends on the page's groups, so it is page code, tested in the browser (T40):
  - **A group of one unit, with no other group under the new key**: set `g` in place and redraw its card. Its place doesn't change. This is nearly every group: 6,907 groups hold 7,342 units in the built-in list.
  - **Otherwise**: take the unit out, as `livePrice()` does for a price change, and `liveAdd()` it under the new key. It joins the group with that key, or starts one at the end.
  - **A group left empty by that** gets `sold: true` and `merged: true`. It leaves like a sold group and is never shown as Sold out ([R10](#r10-hiding-sold-items)).
- **Carrying the grade along.**
  - `livePrice()` passes the group's `g` to `liveAdd()` when it splits a unit, so a price change keeps the grade.
  - `liveAdd()` takes `g` from the row, or `""` when unknown.
  - `liveUnits()` puts `g` on each unit, so `fromRows()` can compare.

**Rationale**:
- FR-015: listings with different grades are never grouped together.
- Doing it the way prices already split keeps the view still (004 R6), and needs no rebuild of the list.

**Alternatives considered**:
- Rebuilding the list from the first graded read: it resets the view the user is reading.
- A grade per unit inside one group: it breaks FR-015.

## R9. The first read after the update

**Decision**:
- **`liveDue()` reads at once while the list has no grades.** It starts a whole-list read when `!SRC.graded`, as well as when the last complete read is over 30 minutes old (FR-014).
- **Setting `SRC.graded`.** A complete read made with `bfa-sync.js` 1.3 or later sets `SRC.graded = 1`, which is saved with the list. That happens even if the shop grades nothing, so the store doesn't read again on every open.
- **Version.** `bfa-sync.js` goes from 1.2 to 1.3, and the page's `liveFilesOK()` asks for 1.3 or later (line 1130).
  - A new page with an old `bfa-sync.js` (a half-done upload) says `Not live: this page's files are out of step`, as 004 does.
  - An old page with the new file works: it ignores `g`.
- **The other rules still apply**: the read needs the store on screen, no back-off, and the lease, so it happens once across tabs (004 FR-010).

**Rationale**: without the flag, a list saved by 004 would wait up to 30 minutes for its first grades, which SC-008 forbids.

## R10. Hiding sold items

**Decision**:
- **`st.hideSold`**, `true` by default. A checkbox `#fSold`, "Hide sold-out items", is the first row of the **Show** group. `clearAll()` sets it back to `true`. While it is off, a chip "Sold-out items shown" (key `sold`) says so; removing the chip ticks it again.
- **Sold groups stay in `items` for the visit.** `render(reset)` no longer drops them (line 641).
  - Everything that counts or groups already skips `sold`: `buildCats`, the filters, `similar`, `liveUnits`, `liveIndex`'s key map, and saving (`liveSaveNow` packs only unsold groups).
  - So they are gone after a reload (FR-019), and T9, T10 and T19 can still find them with `sold: true`.
- **`fits(x)`**: `x.sold` fails while `st.hideSold` is on, and also when `x.merged`. While it is off, sold groups that pass the other filters are shown.
- **Counts.**
  - The result count leaves out sold groups: `render` uses `cur.filter(x => !x.sold).length`, as `liveCount()` already does.
  - `liveArrive()` never brings in a sold group, because `fits()` fails for it.
- **When a group sells while on screen** (`liveSold()`, line 1185):
  - With `st.hideSold` on, its card is removed from the grid, the group leaves `cur`, and the count updates. A new `dropCard(g)` does this next to `replaceCard()`. The cards after it move up (Clarifications 2026-12-12).
  - With it off, the card is redrawn marked Sold out, as today.
- **The open item.**
  - The detail panel stays open, and `liveDrawer()` already adds **Sold out** and updates the check line.
  - **Add to cart** goes from the panel, which `liveDrawer()` does when `x.sold` (FR-018).

**Rationale**:
- Keeping the sold groups is what makes "show them again" possible, and it keeps `x.i` stable, which the open and save buttons rely on.
- `merged` keeps groups emptied by regrouping (R8) out of the "sold" view.

**Alternative considered**: filtering sold groups at redraw only, as today. The user asked for them to go at once.

## R11. Add to cart

**Decision**:
- **The button.**
  - In stock: a `<button class="cartbtn" type="button" data-cart="${x.i}">Add to cart</button>` at the bottom of the card's `.cb`, and in the detail panel's `.acts`, beside **Open listing in a new tab**.
  - Sold: no button.
- **Clicking**:
  1. Take the first unit with a known ID (`idsOf(x)`). With none, the button reads **Open to add** and opens `x.u`, the listing's page, in a new tab instead.
  2. Open the tab: `const w = window.open('', '_blank')`.
     - If `w` is null, the browser blocked it: toast "Your browser blocked the new tab. Allow pop-ups for this page and try again."
     - Otherwise `w.opener = null; w.location.href = SHOP.origin + '/cart/?add-to-cart=' + id`. `SHOP.origin` is `https://buyfromauction.in`, never `www.`, the same address as the shop tab and **Buy now**.
  3. Remember `cartSent.set(keyOf(x), id)` for this visit (not stored).

  The card's and panel's buttons then read **In cart · View cart** and open `SHOP.origin + '/cart/'`, without adding a second unit (FR-025).
- **The click handler.** The document's click handler (line 662) handles `[data-cart]` before `[data-open]`. The button isn't inside a `[data-open]` element, so the detail panel doesn't open.
- **Nothing else.** No request goes from the store itself. The cart tab is the shop's own page in the user's browser, with their cookies, as if they had clicked the shop's button (FR-028).

**Rationale**:
- WooCommerce adds the item for `?add-to-cart=ID` on any page of the shop, then shows the page asked for. The watcher's **Buy now** already relies on this with `/checkout/?add-to-cart=ID` (watcher 1443–1449), so it is proven on this shop.
- Opening an empty tab first, then setting its address, makes a blocked tab detectable (`window.open` returns `null`). Clearing `opener` still works because the tab is `about:blank`, the page's own origin, at that moment.
- It works on every address: inside Browse store, where the page runs on the shop's origin, and from GitHub Pages, because it is a top-level visit (FR-029).

**Reloading the cart tab** may send `add-to-cart` again. The shop then refuses beyond what is in stock: each listing is one unit, and the shop shows "You cannot add another". The watcher strips the parameter for its own checkout tab (watcher 1497–1499). That isn't possible from GitHub Pages (another origin), and inside Browse store it isn't needed for correctness, so it is left out.

**Alternatives considered**:
- Adding through the shop's AJAX endpoint without a tab: out of scope (spec Assumptions). It needs the shop's cookies from the page, and it can't work from GitHub Pages.
- `/checkout/?add-to-cart=`: the user chose the cart (Clarifications 2026-12-12).
- Asking the watcher to add it (its `addToCart()` queue): only works with a watcher tab, and adds a message type for no gain.

## R12. The watcher's pane folds away, and the alert row joins the controls

Computers only. On a phone (`.panel.phone`) nothing changes: no button, no fold, and the alert row stays where it is (FR-037).

**Decision**:
- **The Controls button.** The header gets `<button class="hbtn foldbtn" data-a="fold" type="button" aria-expanded="…">Controls ▾</button>`, before **Big view**.
  - Clicking toggles `prefs.fold`, saved with the other panel preferences (`bfaWatcher.ui.v1`).
  - `fold: true` joins the defaults at line 690. `load()` merges defaults into what is stored, so the pane starts folded the first time, and is then remembered (FR-036). No new key, and the internal `VERSION` is untouched.
- **What folds.** `applyLayout()` toggles `.fold` on the panel when `prefs.fold && !isPhone()`. The CSS `.panel.fold:not(.phone) .status{display:none}` hides:
  - the status lines;
  - the speed boxes;
  - **Check now** and **Checkout**;
  - the alert button, which is now inside `.controls`.

  The **note** row (`.note`) is outside the pane and still shows (spec edge case). The lists take the freed height on their own (`.lists` is the flexible part).
- **The top bar while folded.** `renderStatus()` (2433) writes the short status line into `.sum`, unless the panel is hidden (`min`), which keeps today's counts:
  - **The short line**: "Watching · home 100 s · listings 100 s", or the title when it isn't "Watching" ("The shop is refusing requests", "No connection to the shop", "Standing by", "Asleep until …").
  - **A home-page problem** (`homeFailing()`) adds the home-page part, for example "· Home page: refused (HTTP 403)".
  - **An alert problem** (`alertsInfo().off`) adds its short label (below).
  - **Colour.** `.sum.warn` (the dot's amber, `#F0B429`, on the dark bar) is used when the dot is `warn` or `bad`, or alerts are off. The dot keeps its colours.

  It updates on the same 1-second tick as the open pane (line 3064), so a problem shows at the same time (FR-035, SC-011).
- **The alert row joins the controls.** While the panel is built (line 2129), and only when `!isPhone()`, the `.alerts` element moves into `.controls`, before **Check now**. On a computer it then shows:
  - **a short label** (`.msg`):

    | State | Label |
    |---|---|
    | On | "Alerts on" |
    | Desktop alerts not yet allowed (`perm`) | "Desktop alerts off" |
    | Sound muted (`sound`) | "Sound muted" |
    | Pop-ups blocked (`denied`) | "Pop-ups blocked" |
    | Switched off in SETTINGS | "Alerts off in SETTINGS" |

    The full message today's row shows is the label's and the button's tooltip.
  - **its button**: **Test alert**, **Turn on alerts**, **Turn on sound** or **Test sound**, as today.
  - **colour**: warning states keep the warning colours as a pill (`.alerts.off`).

  `alertsInfo()` gains a `short` field. `renderAlerts()` writes `short` and sets `title` when the panel isn't a phone, and writes `msg` as today on a phone.
- **Big view.** The status grid keeps at least 480 px for the status text (`.panel.big:not(.phone) .status{grid-template-columns:minmax(480px,1fr) auto}`), so the longer controls row wraps onto a second row instead of squeezing the text (seen in a screenshot during implementation). The separate alert row is gone (Story 5, scenario 1).

**Rationale**:
- Moving one element in JS is the only way to put it in another row. Doing it only on computers keeps the phone exactly as it is.
- **Controls**, not **Show**: the header's **Hide** button already reads **Show** when the panel is hidden (`applyLayout()`, 2348).
- Reusing `.sum`, which already ellipsises, keeps the folded bar to one row in the small panel too (spec edge case "a narrow computer window").

**Alternatives considered**:
- `<details>` around the status: its summary would take a row of its own, which Q1 ruled out.
- Folding on phones too: ruled out by the user (Q2).

## R13. Testing

**Decision**: as in feature 004, stand-in first, then the real shop by hand.

**What the existing tests depend on** (traced 2026-12-12):

| Test | Depends on | Change |
|---|---|---|
| T6 | the sold card staying, marked Sold out (`.b.sold`, `.card.sold`) | **Rewrite**: the card leaves at once. Untick **Hide sold-out items** to see it marked. |
| T6, T8 (`sellViaWatcher`, spec line 157) | clicking **Check now** (`[data-a="scan"]`), which must be visible | The helper clicks `[data-a="fold"]` first if the panel has `.fold`. |
| T3 | `#cats` text equal to `main`'s, through the globals `clearAll`, `buildCats` and `buildFilters` | Kept: same buttons, the toggle outside `#cats`. Both pages build from the built-in list, so there are no grades and the grouping is the same. |
| T8 | `#cats .cat[data-cat=""] .c` | Kept. |
| T9, T10, T19 | sold groups staying in `items` with `sold: true`; the panel staying open | Kept, more reliably than today (R10). |
| T9, T10, T11 (`watcherIdle`) | "Checking now" in the shadow root's text | Kept: `.sub` stays in the DOM while folded. |
| T10 | 3 cards fully inside one screen after scrolling to 1,500 | Kept: the folded pane makes the frame taller. |
| T12 | no unknown `/wp-json/` requests | Kept: no new endpoints. The cart is `/cart/`, not `/wp-json/`. |
| T5 | card tops not moving on arrivals | Kept: no sell-outs in T5. |

None of them touches the market row, the widths or the alert row.

**The stand-in** (`tests/browser/shop-stand-in.js`) gets two opt-in options. With neither, it behaves exactly as today:
- `createShop({ grades: true })`: listing *n* gets a `pa_condition` attribute by `id % 4`, in the shop's shape (`[{ id, name: 'Condition', taxonomy: 'pa_condition', has_variations: false, terms: [{ id, name, slug, default: false }] }]`):

  | `id % 4` | Grade |
  |---|---|
  | 0 | "Prime > Superb Condition" |
  | 1 | "Prime > Good Condition" |
  | 2 | "Good Condition" |
  | 3 | none |

  Plus `grade(id, text)` to change one.
- `GET /cart/` with `?add-to-cart=ID`: records `{ id, at }` in `cart()` if the listing is in stock, otherwise a refusal, then answers a minimal cart page listing the cart. It is logged as `cart`. `GET /cart/` alone lists the cart.

**New stand-in tests**: T31–T46 ([contracts/browser-tests.md](contracts/browser-tests.md)).
- Phone sizes use `browser.newContext({ viewport, isMobile: true, hasTouch: true })`.
- For the watcher's phone layout (T46), the context also sends an iPhone user agent. The watcher decides "phone" from `navigator.userAgent` (`isPhone()`, watcher 2117), so this needs no change to the watcher.
- The user's own phone is still checked by hand (quickstart step 6).

**Node** (`tests/live-list.test.js`, extended; no packages):
- L12: `gradeOf` agrees with the watcher's `conditionOf` on the same products.
- L13: `levelOf` on the grades from M1.
- L14: `fromRows` and `byIdAnswer` report `graded`, and leave out unknown grades.
- L15: `byIdAnswer` returns `g` for each in-stock listing, and none for a product without `attributes` in the answer.
- L16: `finderSnapshot` sets `g` only for listings that aren't pending.

**The 37 checks of feature 002** stay by hand with `tests/slow-shop.js`, unchanged. They read the status lines, the tooltip on the second line and the **… at a time** box, so the checker opens **Controls** first (quickstart step 4).

**The real shop, by hand** (quickstart step 6): as in 004, the user's everyday Chrome, with nothing automated:
- the layout on a large screen and on the user's phone;
- the Condition filter;
- **Add to cart** on 3 cheap listings, then removing them from the cart.

`real-shop.spec.js` gains nothing new, because the shop refuses the automated browser (004 Clarifications, 2026-12-11).

## R14. What must not change, and versions

**Decision**:
- **Watcher**: `@version` goes from 2.10.0 to 2.11.0 (Tampermonkey update). The internal `VERSION` (`'2.1.0'`) is untouched: bumping it resets the saved request styles.
- **`bfa-sync.js`**: `version` goes from "1.2" to "1.3".
- **Branch**: create `005-store-layout-cart` from `main` (`ef57339`, where feature 004 is merged) before implementation. Git is still on `004-live-browse-store`, which is level with `main`. No question to the user: 004 is merged.
- **Not touched**:
  - the watcher's checks, pacing, home-page reads, alerts, **Buy now**, cart and phone layout;
  - the page's search, sorts, saved items, CSV import, specs and market checks, apart from the row;
  - `data.json` and `tests/slow-shop.js`.

  The touch lists in [plan.md](plan.md) are the whole change.

---

## Validation notes

### Baseline (T002), 2026-12-12, on `005-store-layout-cart` = `main` (`ef57339`), before any change

- Node: `live-list`, `read-home-page` and `keywords` all print `all checks passed`. `require('./flash-sale-capture.js')` and `require('./bfa-sync.js')` print no error.
- `npm test` (T0–T30 without `@long`, two workers): 25 passed, 3 failed, in 28.7 min.
  - **T23** can't pass on `main` itself. It serves `main`'s `bfa-sync.js` as the "old" file, which is the same file here. With `bfa-sync.js` at 1.3 (T022) it is old again, and the test means something.
  - **T8 and T16** passed when re-run on their own, unchanged (7.9 min). They are flaky under two workers. T16's stall is already noted in commit `ef57339`. Neither comes from this feature.
- **M1 (T003) and M2 (T004)**: waiting for the user. Until M1 is in, `levelOf()` follows [contracts/bfa-sync.md](contracts/bfa-sync.md), and the read asks for `attributes` (T004's default when skipped).

### US1, the layout (T007–T013)

- Browser tests T31–T36 pass, and so does T3 (the categories' text equals `main`'s). T5, T8, T10 and T22 pass (5.7 min).
- Two test fixes, not page fixes:
  - T34 picks the price preset with the most results, and clicks a card already on screen, because Playwright scrolls to whatever it clicks.
  - The stand-in's home page gained a `<meta name="viewport">` like the shop's. Without it, a phone lays the shop out 980 px wide, and the store frame gets 3 or more cards per row.
- Seen in screenshots at 2,560, 1,440, 700 and 375 px: 10 per row at 2,560; categories at the top of the column and of the phone's sheet. `.shop`'s 22 px top margin, which separated it from the market row, is now 0.

### US2, sold items (T014–T018)

- T6 (rewritten), T9, T19, T37 and T38 pass. T10 passes too (3 sold within 4.8 s, 4 store checks in the first minute).
- T10 and T37 now scroll to the first *whole* row at 1,500 or below. In Big view the store frame is about 525 px tall, and a row of cards with many spec chips can be taller. With the rows moved up 22 px, "exactly 1,500" cut every row. This is a test fix.
- `setItems()` (a new list from **Sync** or CSV) resets **Hide sold-out items** to ticked, with the other filters. This is one line not in plan.md's table.

### US3, condition (T019–T027)

- Node L12–L16 pass, as do the existing checks. Browser tests T39 and T40 pass, as do T3 (same results as `main` on the built-in list), T23 and T28.
- T23 passes again: `main`'s `bfa-sync.js` (1.2) is now older than the page needs (1.3), so the page says it's out of step.
- What was built differs from the plan in four small ways:
  - The level is a function, `lvOf(x)`, not a stored `x.lv`. It works the same whether `bfa-sync.js` is late or not.
  - `gradeOf()` decodes the few HTML entities a grade can carry itself. In Node, `bfa-sync.js`'s `decode()` doesn't decode `&gt;`, and the watcher's does.
  - `liveSnapshot()` takes grades from *every* snapshot row, not only the newer ones. The watcher learns a grade (`pend` removed) without the listing's `at` changing.
  - `liveGrade()` keeps the key map up to date as it goes, and rebuilds it once at the end. Rebuilding per listing would be about 9,000 × 9,000 on the first graded read.
- T40: the read after reopening starts at once (`live.reading` within 10 s). Its first request goes out once the just-started watcher's own checks leave a gap (004 R2), within 90 s. The test reseeds the old-format list after the reload, because the store saves its list when the tab goes.
- M1 (T003) is still with the user. `levelOf()` is as in the contract until then.

### US4, add to cart (T028–T031)

- Browser tests T41 and T42 pass, and so does T38 (no cart button once sold).
- Found while testing: cards drawn from the built-in list, before the first read, have no shop IDs, so their button reads **Open to add**. The whole-list read, and another tab's read (`liveAdopt`), now redraw the cards of items that just got their first ID. That is a few lines in each, not in plan.md's table.

### US5, the watcher's panel (T032–T035)

- Browser tests T43–T46 pass, and so do T6 and T8, through `openControls()`. SC-012: listing checks came every 1.77 s folded and 1.91 s open, at `BFA.interval(2)`.
- T44 refuses *every* request. If only some are refused, the watcher tries its other ways of asking, and never shows "refusing". The home page's own wording is "Home page refused (HTTP 403); next try in … s", with no colon, so the contract's example is corrected.
- Seen in screenshots at 1,440 × 900, Big view:
  - Folded, the top bar reads "Watching · home 5 s · listings 10 s · Desktop alerts off" in amber.
  - Open, the longer controls row first squeezed the status text into a column 170 px wide. Big view now keeps at least 480 px for the status (`.panel.big:not(.phone) .status`), and the controls wrap onto a second row, with the alert label beside **Check now**. That is one CSS rule more than research R12 planned.
- Scope: `git diff main -- flash-sale-capture.js` touches only the parts in plan.md's table. `VERSION` is unchanged. The one new `.phone` rule hides the new **Controls** button on a phone, and no existing phone rule changed.

### Full regression (T038), 2026-12-12

- Node: `live-list`, `read-home-page` and `keywords` each print "all checks passed".
- Browser, `npm run test:all` on the stand-in (all 47 tests, `@long` included, 1 worker): **47 passed** in 1.1 h. No test's `blocked` list had entries.
  - T8 and T16, flaky on the baseline under 2 workers, passed first time.
  - T24: 8 store requests in 30 minutes on screen (0.3 a minute; the limit is 10).
  - T25: 31 pictures and 17 placeholders, as on `main`.
  - T43: listing checks every 1.74 s folded, 1.94 s open.

### 002's checks against `tests/slow-shop.js` (T039), 2026-12-12

- **How they were run**: driven, not by hand. Each scenario had its own headless Chrome with a fresh profile and its own `slow-shop.js` on a local port. Every request not to that port was aborted, 13 per scenario (pictures and the Clearance finder page), so nothing reached the shop. Desktop alerts and the sound were counted through stand-ins for the browser's alert and sound APIs.
  - The watcher was pasted into the stand-in's page as in 002.
  - In all 9 scenarios the pane started folded, and **Controls** opened it first.
  - There were no page errors.
  - The scratch driver is not in the repository, as in 002.
- **Result: 39 of 39.** 002's own driver wasn't kept, so these are 39 checks rebuilt from 002's recorded results for the same scenarios, not its exact 37.
  - `--wait 40`:
    - The status counted up 1, 5, 10 s.
    - Then it read "Home page: nothing new 0 s ago (answered in 40 s) · reading… 0 s".
    - `last` had `ttfbMs` 40015, `at − started` 40015 and `bytes` 258649.
    - After 3 answers: "Watching · home page every 5 sec (a new copy about every 40 s) · listings every 10 sec".
    - No read ended at 15 s, and none was cancelled or dropped.
  - `--wait 1,160`: "no answer within 150 s". The next read started 150.0 s after the slow one, and the panel kept its 11 listings. The only cancelled request was the watcher's own 150-second limit.
  - `--wait 100 --status 524`: "the shop timed out (HTTP 524)" at 100.1 s, also on the status line. Streak 0, and the next read was already out.
  - `--wait 40 --new-every 3`, watching `hotwav`: 9000003 was at the top of New listings and in Matches 119 ms after the third page arrived. Its desktop alert came at 7 ms, with the sound.
  - `--wait 40,10 --sold-after 20`, **… at a time** set to 2 from the open pane:
    - Read 2 answered at +12.5 s, with the deal in stock.
    - Read 1 answered at +40.0 s, with it sold out.
    - The deal left New listings at +40.1 s, before the next answer at +50.0 s.
  - The out-of-date sequence, in one tab:
    - `--wait 70`: four pages, all aged 0 s, with no note.
    - `--wait 1`: aged 0 s, with no note.
    - `--wait 1 --stale 180`: aged 180 s and flagged, and the status line said "Home page copy looks about 3 min old".
  - `--wait 5 --pause 200`: "page incomplete after 150 s (88 KB arrived)" (90046 bytes sent before the pause). `ttfbMs` was 5014, the status line said so, and nothing reached the lists.
  - `--wait 40`, 2 at a time: "… · 2 reads out, oldest 38 s", with `inFlight` 2 and `outSince` set.
  - `--nav-wait 30 --wait 30`:
    - `normalLoads[0]`: `ttfbMs` 30008, `type: 'navigate'`.
    - The tooltip read "normal home page load at 13:50: the shop answered in 30 s, the page in 30 s".
    - The watcher's read took 30.0 s.
    - `probeHome({ rounds: 1 })` printed 1 of 3 (you), 2 of 3 (fresh) and 3 of 3 (plain), each HTTP 200 in 30.0 s, then the table.
- The first run had 37 of 39. Both misses were the driver's own mistakes, fixed before the second run of those two scenarios:
  - it looked for Matches as rows, but they are cards;
  - it checked the stand-in's log before the stand-in's own 160-second wait had ended.
  - Rerun, both scenarios passed, 8 of 8.

### Scope check (T040)

- `git diff --stat main -- . ':!specs'`: `bfa-sync.js`, `flash-sale-capture.js`, `index.html`, `README.md`, and in `tests/`: `live-list.test.js`, `browser/helpers.js`, `browser/live-store.spec.js` and `browser/shop-stand-in.js`.
- Every change is in plan.md's tables. Those found during implementation are marked "Added while building" there.
- Not changed: `VERSION`, any existing `.phone` rule, `proxyFetch`, `tick`, `homeFetch`, `buyNow`, the watcher's `addToCart`, `toCSV`, `afterFullRead`, `backoffMs`, `data.json`, `tests/slow-shop.js`, `real-shop.spec.js` and `playwright.config.js`.
