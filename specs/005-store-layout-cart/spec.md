# Feature Specification: Browse Store Fills the Screen, Filters by Condition, Hides Sold Items and Adds to Cart; the Watcher's Controls Fold Away

**Feature Branch**: `005-store-layout-cart` (spec folder only; no git branch was created)

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "the browestore is not on the full screen see the the snapshop from left and rightthere is the spaces so i want this to utlise more space from left and right and kaing sure it also support the mobile view when i open this in mobile browser and i sqeueeze the windeow to make a small size , there is the one filter to add for the at condition of the listing as superb, good etc. look at the new listing tag to get that context.. also items that are sold out we dont need to show it here so better you add a by defualt filter for the now showing those items remove the section that is attached checked against market not needed taking space only, add a button of adding to car directly on the listing page it may open the page in new tab and add it in to the cart"

## Terms used in this spec

Terms from [feature 001](../001-homepage-deals-feed/spec.md#terms-used-in-this-spec) and [feature 004](../004-live-browse-store/spec.md#terms-used-in-this-spec) mean the same here. This spec adds:

- **Condition grade**: the shop's own grade for a listing, as the watcher's **New listings** shows it on each listing, for example "Prime > Good Condition".
- **Condition level**: the quality word in a grade: "Good" in "Prime > Good Condition". The user named "Superb" and "Good" as examples.
- **Narrow window**: a window, or the watcher's panel, less than 960 px wide: a phone, or a computer window the user has squeezed. From 960 px the filters sit in a column beside the results (set during planning; see research R1).
- **Wide window**: a window wider than the page's fixed width today (1,320 px), for example a large monitor.

## What is happening today

Seen on 2026-12-12, in the user's two screenshots and on the standalone page at window widths of 375, 700, 1,000 and 2,560 px:

- **The page stops at 1,320 px.** On a 2,560 px window, the header, categories, filters and results sit in a column about 1,280 px wide, with about 640 px empty on each side. Results show 4 cards per row. The user's screenshot of Browse store at 2,950 px shows the same empty bands.
- **The filter column scrolls sideways.** The **Date added** boxes stick out of the column by a few pixels, so the column gets its own sideways scrollbar. It shows at 1,000 and 2,560 px, and in the user's screenshot.
- **On a phone the page is wider than the screen.** At 375 px, a common phone width, the page is 8 px wider than the screen. It scrolls sideways, and the **Saved** button is cut off at the right edge.
- **In between, space goes unused.** At 700 px the results show 2 cards per row, each about 330 px wide.
- **The "Checked against the market" row** takes about 270 px at the top of the page, above the results, often for one or a few products. On a laptop screen it pushes the first row of results to the middle of the screen.
- **No condition grade.** The store doesn't show the shop's grade and can't filter by it; feature 004 left it out on purpose (004 FR-015). The watcher's New listings shows the grade on every listing and has a Condition box.
- **Sold items stay on screen.** When the store learns that a listing on screen has sold, the card stays in place marked **Sold out** until the user next changes the search, a filter or the sort (004 FR-006). Until a whole-list read finishes, the check of what's on screen finds many sold listings, so a screen can fill with Sold out cards.
- **No way to add to cart from the store.** The user opens the listing on the shop's site, waits for its slow page, and adds it there. The watcher's **Buy now** is only in Matches and New listings.
- **The category row takes a row of its own** at the top of the store, under the header, on every screen.
- **The watcher's controls take several rows above every tab.** On a computer, the panel shows, above the tabs:
  - the status, in two lines ("Watching · home page every 100 sec · listings every 100 sec", then the details of the last reads);
  - the speed boxes, **Check now** and **Checkout**, in the same row;
  - a row of its own for the alerts: "Alerts on: 2-second sound + desktop pop-up." and **Test alert**.

  In Browse store, the store's own header and category row come below all of that, so the results start far down the screen. On a phone, a **Settings** button already hides the speed boxes and the alert row.

## What changes from feature 004

At the user's request, this feature reverses five decisions of feature 004. Everything else in 004 stands.

| Feature 004 | This feature |
|---|---|
| FR-015: no condition grade and no Condition filter | The grade shows, and there is a Condition filter (FR-009 to FR-015) |
| FR-006: a listing that sells stays in place, marked Sold out | By default it leaves the results at once (FR-016 to FR-020) |
| FR-007 and FR-016: the market-check row stays; the look and layout don't change | The row goes, the categories move into the filter column, and the layout fills the window and fits phones (FR-001 to FR-008a) |
| Assumptions: add to cart inside the store is out of scope | An **Add to cart** button on every listing in stock (FR-021 to FR-029) |
| FR-016: the watcher's panel doesn't change | The alert row joins the row above it, and the status and controls fold away (FR-032 onwards) |

## Clarifications

### Session 2026-12-12

- Q: Should **Add to cart** open the cart page, or go straight to checkout? → A: The cart page. The watcher's **Buy now** still goes straight to checkout.
- Q: When a listing on screen sells, should it leave the results at once, with the cards after it moving up? → A: Yes. This replaces 004's rule that nothing moves while you read.
- Q: Where should the store's categories go, now that their row takes height above the results? → A: Into the filter column on the left, so the results get more height.
- Q: Should the watcher's alert line ("Alerts on: …" and **Test alert**) keep a row of its own? → A: No. It joins the row above it, with **Check now** and **Checkout**.
- Q: Should the watcher's status lines, speed boxes and buttons stay on view above every tab? → A: No. They go into a pane that folds away, so the content gets more room.
- Q: When the watcher's pane is folded, what should still show? → A: Only the panel's top bar. It shows the coloured status dot, a short status line and a **Show** button, and any problem in the warning colour. (During planning the button was named **Controls**, so it isn't confused with the panel's own **Show** and **Hide**.)
- Q: Where should the watcher's pane fold away: computers, phones, or only Big view? → A: On computers only, in the small panel and in Big view, on every tab. The phone layout stays exactly as today, with its **Settings** button.
- Q: On a phone or a squeezed window, where the filters open as a sheet, where should the categories go? → A: Into the **Filters** sheet, the same place as the filter column on a computer. The chosen category still shows as a chip above the results.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The store uses the whole window, on any screen (Priority: P1)

The user opens Browse store on a large monitor. The page fills the window from edge to edge, with a small margin, and fits many more cards in each row. Results start near the top, because the market row is gone. The user squeezes the window to half its width: the page rearranges at once, nothing is cut off, and nothing scrolls sideways. On a phone the page fits the screen, the text reads without zooming, and every button is easy to tap.

**Why this priority**: the user scans thousands of listings. Every extra row of cards on the screen saves scrolling, and the user also browses on the phone. This is the first thing the user asked for.

**Independent Test**: open the store at 3,000, 2,560, 1,440, 1,000, 700, 430, 375 and 320 px wide, and on the user's phone. At each width the page fills the width, never scrolls sideways, and every control is visible and works.

**Acceptance Scenarios**:

1. **Given** a window 2,560 px wide, **When** the store opens, **Then** the header, filters, results and footer span the window with a margin of no more than 24 px on each side, and the results show at least 8 cards per row.
2. **Given** a window 1,440 × 900 px, **When** the store opens, **Then** the first row of results shows without scrolling, and there is no "Checked against the market" section.
3. **Given** any window, **When** the store opens, **Then** there is no category row above the results. The categories, with their counts, are at the top of the filters: in the filter column on the left on a computer, and in the **Filters** sheet on a narrow window. Choosing one works as today, and the chosen category shows as a chip above the results.
4. **Given** only a few results (for example 3) on a wide window, **When** they show, **Then** the cards keep their usual size, starting from the left, instead of stretching across the window.
5. **Given** the store is open with a search, filters, a scroll position and an item open, **When** the user narrows or widens the window, or turns the phone, **Then** the layout changes at once and keeps all four.
6. **Given** a phone 320 to 430 px wide, **When** the store opens, **Then** it fits the screen with no sideways scroll and shows 2 cards per row. The search box is full width, and **Sync**, **Update data** and **Saved** are all in reach. The categories and filters open from a **Filters** button, the detail panel fills the screen, and every button is at least 40 px tall.
7. **Given** any width, **When** the user looks at the filters, **Then** they have no sideways scrollbar, and the date boxes fit.
8. **Given** Browse store in the watcher's panel, on a computer and on a phone, **When** the user does the above, **Then** the store behaves as the standalone page does.

---

### User Story 2 - Sold items don't show (Priority: P1)

By default the results show only what is in stock. When the store learns that a listing has sold, the listing leaves the results, even when it's on screen. A **Hide sold-out items** option, ticked by default, lets the user see sold items again when they want to.

**Why this priority**: a sold listing can't be bought. It takes up screen space and the user's time, and a screen full of Sold out cards hides the listings that matter.

**Independent Test**: on the stand-in shop, open the store on a screen of results, then sell 5 of the listings on screen. Each one leaves the results, and the counts, within 5 seconds of the store learning it sold. Untick **Hide sold-out items**: the 5 come back, marked Sold out.

**Acceptance Scenarios**:

1. **Given** the store opens, **When** the user looks at the filters, **Then** **Hide sold-out items** is ticked.
2. **Given** it is ticked, **When** a listing on screen sells and the store learns it, **Then** within 5 seconds the card leaves the results, and the result count, category counts and filter counts drop. The store learns it as in feature 004: from the watcher, from the check of what's on screen, from opening the item, or from a whole-list read.
3. **Given** it is ticked and the item open in the detail panel sells, **When** the store learns it, **Then** the panel stays open, says **Sold out** and offers no **Add to cart**. Behind the panel, its card leaves the results.
4. **Given** the user unticks it, **When** the results redraw, **Then** the listings the store learned were sold during this visit show where they would sort, marked **Sold out** and greyed. They aren't counted, and ticking the option again hides them.
5. **Given** any filters, **When** the user clicks **Clear all filters**, **Then** **Hide sold-out items** is ticked again.

---

### User Story 3 - Filter by condition (Priority: P2)

The user ticks "Superb" in a **Condition** filter and sees only the listings the shop grades Superb. Each card shows its condition, the way New listings does.

**Why this priority**: two listings of the same product can be in very different condition, and the grade decides whether a discount is a real deal. The user can't see the grade in the store today without opening the shop's own page.

**Independent Test**: on the stand-in shop, with listings in three grades and some with none, open the store. The Condition filter lists the three levels and **No grade**, with the right counts. Ticking one or two of them shows exactly those listings, and every card shows its level.

**Acceptance Scenarios**:

1. **Given** the list holds graded listings, **When** the user looks at the filters, **Then** a **Condition** filter lists each condition level in the list (for example Superb, Good), each with the number of items that have it, most common first.
2. **Given** the Condition filter, **When** the user ticks one or more levels, **Then** the results show only items with one of them. The other counts update, and an active-filter chip says which levels are on, for example "Condition: Superb, Good".
3. **Given** some items have no grade, **When** the user looks at the Condition filter, **Then** they are counted under **No grade**, which can be ticked like a level.
4. **Given** a graded item, **When** it shows, **Then** its card shows the condition level as a tag, and the detail panel shows the whole grade as the shop writes it.
5. **Given** a list kept from before this feature, which has no grades, **When** the user first opens the store after the update, **Then** the store starts a whole-list read at once. Within 5 minutes, while the shop answers normally, every listing the shop grades shows its grade.
6. **Given** a new listing arrives from the watcher, **When** it joins the list, **Then** it carries its grade if the watcher knows it, or gets it at the next check that reads it.
7. **Given** no listing in the list has a grade (the built-in list, a CSV upload, or a list not read from the shop since this feature, such as the standalone page without a watcher tab before a **Full refresh**), **When** the store shows, **Then** there is no Condition filter and no grade on the cards.

---

### User Story 4 - Add to cart from the store (Priority: P2)

Every listing in stock has an **Add to cart** button, on its card and in the detail panel. Clicking it opens a new tab, where the shop puts the listing in the user's cart and shows the cart. The store stays as it was, so the user can carry on browsing and add more.

**Why this priority**: the shop's listing pages are slow, most of all during sales. Going straight from the store to the cart saves that wait and the shop's clumsy navigation, which is why the user built the store.

**Independent Test**: on the stand-in shop, click **Add to cart** on 5 different cards. 5 tabs open, each showing the stand-in's cart with that listing in it. The store keeps its results, filters and scroll position.

**Acceptance Scenarios**:

1. **Given** a card in stock, **When** the user clicks **Add to cart**, **Then** a new tab opens on the shop, the listing goes into the user's cart, and the tab shows the cart. The store's tab doesn't change: the same results, scroll position and filters. The click doesn't open the detail panel.
2. **Given** the detail panel is open on an item in stock, **When** the user looks at it, **Then** it offers the same **Add to cart**.
3. **Given** an item grouped from several units, **When** the user clicks **Add to cart**, **Then** one unit goes into the cart.
4. **Given** the user has already clicked **Add to cart** for an item during this visit, **When** they look at it again, **Then** the button says it's in the cart and offers **View cart**, which opens the cart without adding a second one.
5. **Given** the store doesn't know the shop's ID for a listing (the built-in list or a CSV upload), **When** the user looks at its card, **Then** the button says it opens the listing to add it there, and clicking it opens the listing's own page in a new tab.
6. **Given** the listing sold before the cart opened, **When** the tab loads, **Then** it shows the shop's own message, and the store treats the listing as sold once it learns it (Story 2).
7. **Given** the browser blocks the new tab, **When** the user clicks **Add to cart**, **Then** the store says the tab was blocked and how to allow it.
8. **Given** the user also uses the watcher's **Buy now**, **When** they open the cart, **Then** items from both are in the same cart.

---

### User Story 5 - The watcher's controls take less room (Priority: P2)

The alert test moves into the row with **Check now** and **Checkout**, so it no longer takes a row of its own. The status, the speed boxes and the buttons sit in a pane that the user folds away with one click, and opens again with one click. Folded, they leave the tabs and their content more of the screen: Matches, New listings and Browse store all start higher up.

**Why this priority**: in Big view and Browse store, these rows push the content down on every tab, and the user rarely changes the speed boxes. It matters less than the store's own layout (Story 1), because the panel works as it is.

This is for computers, in the small panel and in Big view, on every tab. The phone layout stays as it is, with its **Settings** button.

**Independent Test**: in Big view on a 1,440 × 900 window, fold the pane. The tabs and their content move up by at least the height the rows took. Open it again: everything is there, and works as today. On a phone, the panel is unchanged.

**Acceptance Scenarios**:

1. **Given** the panel on a computer, **When** it shows, **Then** the alert message and its button are in the same row as **Check now** and **Checkout**, with no alert row of its own.
2. **Given** the pane is open, **When** the user folds it, **Then** the status, speed boxes and buttons hide, and the tabs and their content move up.
3. **Given** the pane is folded, **When** the user opens it, **Then** everything is back as it was, and works as today.
4. **Given** the pane is folded, **When** time passes, **Then** the watcher keeps checking, alerting and buying exactly as with the pane open. Folding changes only what shows.
5. **Given** the pane is folded, **When** the user looks at the panel, **Then** nothing of the pane shows below the top bar. The top bar shows the coloured status dot, a short status line such as "Watching · home 100 s · listings 100 s", and a **Controls** button.
6. **Given** the user left the pane folded, or open, **When** the panel next shows, in this tab or after a reload, **Then** it is the way they left it. The first time, it starts folded.
7. **Given** the pane is folded, **When** something goes wrong (the shop refuses or sends its security check page, the connection drops, or alerts are off, muted or blocked), **Then** the top bar says so in the warning colour within the time the open pane would show it.

---

### Edge Cases

- **A very wide window with few results**: the cards keep their usual size, starting from the left (Story 1, scenario 4).
- **A long title or grade on a narrow card**: it wraps or ends with "…". It never makes the card or the page wider.
- **A long list of categories**: **All** and the categories sit in the filter column or sheet in the order of today's row: biggest first, with Other last. They never make the column wider, and the column scrolls up and down as it does today.
- **A category with no items left** after sell-outs: it leaves the list, as it leaves today's row.
- **A phone on its side** (short and wide): the header takes no more than half the screen height, so results stay visible.
- **Typing on a phone**: typing in the search, price or date boxes doesn't make the phone zoom the page in.
- **Listings with different grades**: they are never grouped into one item, even with the same title and price.
- **A grade the shop starts using later**: it appears in the Condition filter on its own, with no change to the page.
- **A listing the shop doesn't grade**: once read, it counts under **No grade**. So do listings the store hasn't read with a grade yet, such as ones the home page found first.
- **"Condition note"**: the existing **Condition note** badge, and **Hide items with a condition note**, stay as they are. They are about words in the title, such as "damaged", which is a different thing from the shop's grade.
- **A saved item that sells**: with **Hide sold-out items** ticked, it leaves the **Saved** view as well. It stays saved in this browser, as today.
- **Unticked, then the store reopens**: sold listings from the last visit are gone. The list doesn't keep sold items between visits (004 FR-011).
- **The store isn't live** (the standalone page without a watcher tab): it can hide only listings it knows have sold. Sold listings it hasn't learned about still show, as today.
- **A market-checked product**: it stays easy to find with the **Market-checked items** filter, the **Biggest gap vs market** sort and the verdict badge on its card. Only the row at the top goes.
- **Add to cart on the GitHub Pages address** (the standalone page, or Browse store loaded from there): it works the same, because the new tab is the shop's own page in the user's browser.
- **The user isn't logged in to the shop**: the shop keeps a guest cart, as it does when the user clicks its own button. Checkout asks them to log in, as the shop does today.
- **The shop's two addresses**: the cart tab opens on the address the user shops on (`buyfromauction.in`, not `www.buyfromauction.in`), so the item lands in the same cart as the shop tab and **Buy now** (Story 4, scenario 8).
- **The shop is refusing requests or showing its security check page**: **Add to cart** still opens the tab. What the shop shows there is the shop's own page, as if the user had opened it themselves. The store doesn't try to get round it.
- **Clicking Add to cart twice quickly**: only one unit goes into the cart (Story 4, scenario 4).
- **A note from the watcher while the pane is folded** (for example that the browser blocked a tab): it shows as it does today, under the top bar, until it clears. It isn't part of the pane.
- **The panel hidden** (**Hide**): it shows what it shows today, whether the pane was folded or open.
- **A narrow computer window**: the folded top bar shortens its status line with "…" rather than taking a second row. The warning colour still shows.

## Requirements *(mandatory)*

### Functional Requirements

**Layout**

- **FR-001**: The page MUST use the full width of its window, or of the watcher's panel, with a margin of no more than 24 px on each side on a computer and 12 px on a phone. The header, filters, results and footer MUST share that width.
- **FR-002**: The results MUST fit as many cards per row as the width allows. With the filter column (960 px and wider), each card MUST be 200 to 280 px wide, about its size on a laptop screen today. A wider window gets more cards per row, not bigger cards. With few results, the cards keep that size instead of stretching.
- **FR-003**: At every width from 320 px up, the page MUST NOT scroll sideways, and nothing MUST be cut off at its edges. Nothing on the page scrolls sideways, not even inside itself, since the category row is gone (FR-008a).
- **FR-004**: The filters MUST fit their column, or their sheet on a narrow window, with no sideways scrollbar.
- **FR-005**: On a narrow window, the page MUST adapt:
  - the header keeps the search box, **Sync**, **Update data** and **Saved** in reach;
  - the categories and the filters open from a **Filters** button, as the filters do today;
  - the detail panel fills the screen;
  - a phone shows 2 cards per row;
  - every button is at least 40 px tall, and no text is smaller than 12 px;
  - typing in a box doesn't make the phone zoom the page in.
- **FR-006**: The layout MUST follow the window as it is resized or a phone is turned, at once and without reloading. The search, filters, sort, scroll position and open item MUST stay as they were.
- **FR-007**: FR-001 to FR-006 MUST hold on the standalone page and in Browse store, both on a computer at any window size and in the watcher's phone layout. The watcher's own panel around the store changes only as FR-032 onwards say.
- **FR-008**: The "Checked against the market" section MUST be removed from the top of the page. The verdict badges on cards, the market check in the detail panel, the **Market-checked items** filter, the **Biggest gap vs market** sort and the footer's note on market prices MUST stay as they are.
- **FR-008a**: The categories, with their counts, MUST be at the top of the filters, with no row of their own above the results: in the filter column on a computer, and in the **Filters** sheet on a narrow window. Choosing a category MUST work as today, including its counts, and the chosen category MUST show as a chip above the results, as today.

**Condition**

- **FR-009**: Each listing in the list MUST carry its condition grade as the shop states it, the same grade the watcher's New listings shows. The grade MUST come from the reads the store and the watcher already make, with no extra requests to the shop. It MUST be kept in this browser with the list.
- **FR-010**: A graded item's card MUST show its condition level as a tag, and the detail panel MUST show the whole grade.
- **FR-011**: The filters MUST include a **Condition** filter:
  - one option for each condition level in the list, with its count, most common first;
  - a **No grade** option for items without a known grade;
  - the user can tick several; then the results show items with any of them; with none ticked, every item shows;
  - an active-filter chip, removable like the others, and **Clear all filters** clears it.
- **FR-012**: The Condition options MUST come from the grades in the list, so a new grade shows up on its own. Their counts MUST update as listings arrive, sell or change, like the other counts.
- **FR-013**: When no listing in the list has a grade, the Condition filter MUST NOT show, and the cards MUST show no grade.
- **FR-014**: When the list has no grades yet, such as a list kept from before this feature, the store MUST start a whole-list read when it opens, instead of waiting for the 30-minute read of 004 FR-005. It still follows 004 FR-010: never while the shop refuses, and once across tabs.
- **FR-015**: Listings with different grades MUST NOT be grouped into one item.

**Sold items**

- **FR-016**: The **Show** filters MUST include **Hide sold-out items**. It MUST be ticked each time the store opens, and **Clear all filters** MUST tick it again.
- **FR-017**: While it is ticked, a sold listing MUST NOT show in the results. When the store learns that a listing has sold, the listing MUST leave the results within 5 seconds, even when it is on screen, and the cards after it move up. The result count, category counts and filter counts MUST drop with it.
- **FR-018**: When the item open in the detail panel sells, the panel MUST stay open and say **Sold out**, with no **Add to cart**.
- **FR-019**: While it is unticked, the listings the store learned were sold during this visit MUST show in the results, marked **Sold out** and greyed. They MUST NOT be counted in any count, and MUST NOT be kept for the next visit.
- **FR-020**: The store learns about sales as in feature 004: from the watcher, from its check of what is on screen, from the item the user opens, and from whole-list reads. This feature adds no new way of learning, and no extra requests.

**Add to cart**

- **FR-021**: Every item in stock MUST have an **Add to cart** button on its card and in the detail panel. A sold item MUST NOT have one.
- **FR-022**: Clicking it MUST open a new tab in which the shop puts the listing in the user's cart and shows the cart. The store's own tab MUST NOT change: the same results, filters and scroll position. The click MUST NOT open the detail panel.
- **FR-023**: The item MUST go into the same cart that the user's shop tab and the watcher's **Buy now** use.
- **FR-024**: For an item grouped from several units, one unit in stock MUST go into the cart.
- **FR-025**: Once the user has clicked **Add to cart** for an item during this visit, the button MUST say the item is in the cart and offer **View cart**. Clicking it again MUST open the cart without adding a second unit.
- **FR-026**: When the store doesn't know the shop's ID for a listing, the button MUST say that it opens the listing, and clicking it MUST open the listing's own page in a new tab.
- **FR-027**: When the browser blocks the new tab, the store MUST say so, and how to allow it.
- **FR-028**: Nothing MUST go into the cart without the user's click on **Add to cart**. The store's own reads MUST still never use the shop login (004 FR-010). The cart tab is the shop's own page in the user's browser, as if the user had clicked the shop's own button.
- **FR-029**: **Add to cart** MUST work the same in Browse store, on the standalone page and on the GitHub Pages address.

**Unchanged**

- **FR-030**: Everything else MUST work as in feature 004, including:
  - being live, and the header's live states;
  - the search, the categories and the other filters, including **Market-checked items** and **Hide items with a condition note**;
  - the six sorts, **Saved**, **Show more** and the detail panel;
  - **Sync**, **Update data** (CSV) and photos.
- **FR-031**: The watcher MUST keep working as today: Matches, New listings (with its own Condition box), alerts, **Buy now**, auto-cart, the speed boxes and the phone layout. It changes only where the store needs it, for example to pass on the grade it already reads, and in its panel as FR-032 onwards say.

**The watcher's panel**

- **FR-032**: On a computer, the alert message and its button (**Test alert**, or **Turn on alerts**, **Turn on sound** or **Test sound**, as today) MUST sit in the same row as **Check now** and **Checkout**, with no row of their own. A warning about alerts (off, muted or blocked) MUST stand out as it does today.
- **FR-033**: On a computer, in the small panel and in Big view, on every tab, the status lines, the speed boxes and the buttons MUST sit in a pane that the user folds and opens with one click each. Folding MUST change only what shows: the watcher keeps checking, alerting and buying as before, and the speed boxes keep their values.
- **FR-034**: While the pane is folded, nothing of it MUST show below the panel's top bar. The top bar MUST show the coloured status dot, a short status line, and a **Controls** button that opens the pane. (Not **Show**: the panel's **Hide** button already becomes **Show** when the panel is hidden.)
- **FR-035**: While the pane is folded, any problem the open pane would show MUST show in the top bar, in the warning colour, at the same time: the shop refusing or sending its security check page, no connection, the home page failing, and alerts off, muted or blocked. The status dot MUST keep its colours as today.
- **FR-036**: The pane MUST stay folded or open as the user last left it, in this browser, including after a reload. The first time, it MUST start folded.
- **FR-037**: The watcher's phone layout MUST stay exactly as today, including its **Settings** button and its alert row. FR-032 to FR-036 apply to computers only.

### Key Entities

- **Listing**: as in feature 004, plus its **condition grade** (when the shop gives one) and the shop's **ID**, which **Add to cart** needs. Identical listings at the same price and with the same grade are grouped into one item with a unit count.
- **Condition level**: the quality word in a grade, such as Superb or Good. The store builds the Condition filter's options from the levels in the list, each with its count.
- **Sold this visit**: the listings the store learned were sold since it opened. They are shown only when **Hide sold-out items** is unticked, and are never kept for the next visit.
- **Pane state**: whether the watcher's pane is folded or open, kept in this browser (FR-036).
- **Cart request**: one click on **Add to cart**: the listing and its unit. The store remembers it for the rest of the visit, to show **View cart**.

## Success Criteria *(mandatory)*

### Measurable Outcomes

Each criterion is checked first against the stand-in shop on the user's computer, as in feature 004. The real shop is then checked by the user's own hand check in their everyday Chrome, because the shop refuses the automated test browser (004, Clarifications, 2026-12-11).

- **SC-001**: On a window 2,560 px wide, the results show at least 8 cards per row (4 today), and the page leaves no more than 24 px empty on either side.
- **SC-002**: On a window 1,440 × 900 px, the first row of results shows without scrolling.
- **SC-003**: At 320, 375, 430, 700, 1,000, 1,440, 2,560 and 3,000 px wide, and on the user's phone: the page never scrolls sideways, the filters have no sideways scrollbar, and every control is visible and works.
- **SC-004**: On a phone, the user can search, filter by condition, open an item and add it to the cart in under a minute, without zooming or scrolling sideways.
- **SC-005**: For every condition level, ticking it shows exactly as many results as its count says. Every graded item shows its level on its card.
- **SC-006**: With the default settings, no card in the results ever says **Sold out**. On the stand-in, 20 of 20 listings sold while on screen leave the results within 5 seconds of the store learning it.
- **SC-007**: On the stand-in, 20 of 20 clicks on **Add to cart** each put exactly one unit of the right listing into the cart, in the same cart as **Buy now**, and the store keeps its place. On the real shop, the user's hand check adds 3 listings (then removes them from the cart) with the same result.
- **SC-008**: Showing grades adds no requests: with the store on screen, its requests stay within the limits of 004 SC-007. Within 5 minutes of the first opening after this feature, while the shop answers normally, every listing the shop grades shows its grade.
- **SC-009**: Everything that passes today still passes: the offline test files, the 37 stand-in checks from feature 002, and the 004 stand-in browser tests. The only exceptions are the tests of behaviour this feature changes on purpose (a sold card staying in place, the market row, the category row, and the alert row and status in the watcher's panel), and they are updated to the new behaviour.
- **SC-010**: In Big view on a 1,440 × 900 computer window, with the watcher's pane folded, nothing of the pane shows below the panel's top bar, and Browse store shows its first row of results without scrolling.
- **SC-011**: With the pane folded, every problem the open pane would show (refusal, security check page, no connection, home page failing, alerts off or muted) shows in the top bar within the same second. Each case is staged on the stand-in.
- **SC-012**: The watcher's check and home-page timings are the same, within 1 second, with the pane folded or open.

## Assumptions

- **"Full screen"** means the page's own width: it fills its window or the watcher's panel. Browse store already fills the panel in Big view. The watcher's panel gets more room for its tabs by folding its controls (Story 5), not by any other change to it.
- **Card size**: 200 to 280 px wide on a computer, about today's size on a laptop, so a wider window shows more cards rather than bigger ones (FR-002). Planning picks the exact size within that range.
- **Phones**: the page goes by its width, as it does today, so a phone and a squeezed computer window get the same narrow layout. The watcher's panel still goes by the device (README, "On a phone"), and this feature doesn't change that.
- **The grades**: the store reads them as the watcher does, from the shop's Condition attribute, with the same product reads it already makes. The set of grades isn't fixed in the page: the Condition filter shows whatever levels are in the list. The user named "Superb" and "Good", and the watcher has seen "Prime > Good Condition". Planning confirms the shop's grades from a real read, and how to take the level from each one. The part before the level (such as "Prime") shows in the detail panel only.
- **Order of the levels**: most common first, as the watcher's Condition suggestions are. If planning finds the shop's own order from best to worst, that order may be used instead.
- **Hide sold-out items** isn't remembered between visits: it is ticked each time the store opens, because the user asked for it on by default.
- **The watcher's pane** remembers whether the user left it folded or open, and starts folded the first time, because the user asked for more room. These two defaults weren't asked about; `/speckit-clarify` can revisit them.
- **The alert row's message** ("Alerts on: 2-second sound + desktop pop-up.") joins the row with **Check now** and **Checkout**. Planning decides how much of it shows there, for example the message shortened with the full text on hover. Its warnings keep their warning colour (FR-032).
- **Add to cart** goes to the cart, not to checkout, as the user asked, so they can add several items and carry on browsing. The watcher's **Buy now** still goes straight to checkout. Adding without opening a tab is out of scope; the user said a new tab is fine.
- **The market row only**: the user asked to remove the section because of the space it takes. The other market-check features take little space and stay.
- **Testing**, as in feature 004: Playwright drives the user's installed Chrome against the stand-in shop first, with phone-sized windows for the layout. The stand-in gains condition grades and a cart that records what is added. The watcher's pane is tested on the stand-in like the rest of the panel, on a computer-sized window, with a phone check that the phone layout is unchanged. The real shop is proved by the user's hand check in their everyday Chrome, including adding 3 cheap listings to the cart and removing them. Nothing automated runs in the everyday Chrome, and the tests never use the user's shop login or cookies.
- **Depends on**: feature 004, which is on `main`. The work goes mostly into the page (`index.html`). The sync engine (`bfa-sync.js`) changes so that it brings back the grade with what it already reads. The watcher (`flash-sale-capture.js`) changes in two places only: its panel's top section on computers (Story 5), and, if needed, passing on the grade it already reads. Its internal state version is not bumped.
- **Out of scope**:
  - adding to cart without opening a tab, and going to checkout from the store;
  - a quantity choice;
  - any other change to the watcher's panel: its tabs, lists, Big view and phone layout;
  - grades for the built-in list or a CSV upload;
  - refreshing the market checks;
  - the watcher's New listings and its Condition box.
- **The user's standing instruction**: only touch the part that needs to change; everything else is working fine.
