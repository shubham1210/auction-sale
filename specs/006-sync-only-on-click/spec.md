# Feature Specification: Browse Store Reads the Shop Only When You Click Sync, and the Screen Stays Still

**Feature Branch**: `006-sync-only-on-click` (spec folder only; no git branch was created)

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "If you see the attached snapshot, it is actually syncing the shop from this page from the shop, and that is what is intended to be done on the browse store section. What's happening: I don't know why it's randomly starting to sync in between when I scroll the pages. It does display items first and then remove items automatically, and then it starts syncing and making calls in the background. I know I have applied the default filter of "hide sold-out item." That could be one reason, but I'm not sure. I'm seeing my screen is not stable, and I don't know why. Can you investigate? Ideal scenario: it should sync the whole shop at once, and then it does not sync automatically. It only syncs when I click on a sync button. That's the only moment I want this sync to happen, not before that."

The screenshot shows the store's header: "Clearance finder — Updating from BuyFromAuction · 36% of the shop read · showing the list from 25 Dec, 12:20 am".

## Terms used in this spec

Terms from [feature 001](../001-homepage-deals-feed/spec.md#terms-used-in-this-spec), [feature 004](../004-live-browse-store/spec.md#terms-used-in-this-spec) and [feature 005](../005-store-layout-cart/spec.md#terms-used-in-this-spec) mean the same here, except **Live**, which this feature retires. This spec adds:

- **Sync**: the button in the store's header, and its panel. After this feature, it is the only thing that reads the shop for the store.
- **Whole-shop read**: reading every listing the shop has in stock in the price range, ₹50 to ₹1,59,300. Feature 004 called it the whole-list read.
- **On its own**: with no click by the user on Sync.
- **The kept list**: the list the store shows when it opens. It is the result of the user's last Sync (or of the older ways of loading a list), kept in this browser, or the built-in list of 23 October 2026 the first time. After a **Clear** it is empty until the next Sync.
- **Clear**: a button that removes every listing from the store, so that a Sync can start from nothing. Added on 2026-12-26.
- **Calls to the shop**: every request the store sends to buyfromauction.in to learn about listings (stock, price, grade, publish date). Pictures on the cards, and the shop's own pages that open in a new tab (**Add to cart**, **View cart**, **Live listing**), are not calls of this kind.

## What is happening today

Found on 2026-12-25 by reading the page's code against the user's screenshot. It was not reproduced on the real shop, which refuses automated browsers (feature 004's notes); the stand-in shop tests will show each of these before anything changes.

Since feature 004, the store keeps itself "live". Five things run without any click:

1. **A whole-shop read starts by itself.** It starts when the store opens, and the store checks every 30 seconds whether it is due. It is due when the last complete read is more than 30 minutes old, when the kept list has no condition grades (feature 005), or when there has never been one. At the size of the 23 October export (6,907 listings, 100 to a page) that is about 70 requests one after another, then lookups for the publish dates of listings it hasn't seen, then up to 1,000 re-checks by ID of listings the read didn't return. This is the screenshot's "36% of the shop read". The word "Updating" (not "Live") shows because there is no complete read from the last 2 hours. An interrupted read (a closed tab or a reload) keeps nothing, so the next one starts again from 0%.
2. **Scrolling starts checks.** A card that stays at least half in view for 2 seconds is queued for a check with the shop. The store asks about up to 50 listings in one call, up to 6 calls a minute. Each time the user stops on new cards, new calls go out. This is the "starts syncing when I scroll".
3. **The watcher feeds the store.** After every one of the watcher's own checks, the new listings, price changes and sell-outs it saw are put into the list within seconds, with more lookups for publish dates.
4. **The filter column redraws.** Two seconds after any of the above, the category counts and the filter options are rebuilt.
5. **Opening an item checks it.** The detail panel asks the shop about that listing when it opens.

**Why items show first and then disappear.** The store shows the kept list at once (feature 004, FR-001). It can be days old, or two months old for the built-in list. Then the five things above learn that some of those listings have sold. With **Hide sold-out items** ticked (feature 005), each such card is removed on the spot and the cards after it move up.

**The default filter is not the cause.** It decides only how a sold listing looks once the store learns of it: gone, or greyed and marked **Sold out**. The reads and checks are the same with it ticked or unticked. It made the problem easy to see: before feature 005, the same checks ran, but a sold card stayed in place.

## What the user wants

The store reads the shop **only when the user clicks Sync**. The click reads the whole shop at once. Before that click, and after it finishes, the store makes no calls to the shop and nothing on screen changes by itself.

Added on 2026-12-26: "can you also add a button to clear the shop fully button so i can clear all items in the browse store tab then a sync button to sync". **Clear** empties the store. A Sync then fills it from the shop (User Story 4).

Also added on 2026-12-26: "Suppose the whole sync is complete, and some items from the main list are not coming out of the whole sync, then remove them. That's the only truth because the newer sync is always going to tell what items are present as of today." And: "sync an item from a high-level value… start from the highest-price things, then go to the mid, then go to the least one." (FR-022, FR-023)

## What changes from features 004 and 005

This feature reverses these decisions. Everything else in 004 and 005 stands.

| Earlier | This feature |
|---|---|
| 004 FR-001: after opening, the store brings the list up to date on its own | The store shows the kept list and stops there (FR-001) |
| 004 FR-003: new listings, price changes and sell-outs the watcher sees are taken in within 5 seconds | The store ignores them until the next Sync (FR-003) |
| 004 FR-004: listings on screen and the item opened are checked with the shop | Nothing is checked (FR-001, FR-005) |
| 004 FR-005: a whole-shop read when the last is over 30 minutes old | Only when the user clicks Sync (FR-001, FR-006) |
| 004 FR-006: arrivals join at the top, or wait behind a bar, without moving the view | Nothing arrives on its own; a Sync updates the list in one step (FR-008) |
| 004 FR-009 and FR-013: the header and Sync panel say the list keeps itself live | They say when the list was last read, and that it changes only on Sync (FR-013, FR-014) |
| 004 SC-006: the user never needs to press Sync | Pressing Sync is the way to update |
| 005 FR-014: a whole-shop read at opening when the list has no grades | Grades arrive with the first Sync (FR-012) |
| 005 FR-017 and FR-020: a sold listing leaves within 5 seconds of the store learning it, from four sources | The store learns of sales only from a Sync (FR-008) |

## Clarifications

### Session 2026-12-25

- Q: When should the store read the shop? → A: Only when the user clicks Sync. Never on its own: not when it opens, not on a timer, not while the user scrolls.
- Q: What should a Sync read? → A: The whole shop, in one go.

### Session 2026-12-26

- Q: After the user clicks Clear, should the store stay empty until they click Sync, even after a reload or a later visit? → A: Yes. The store shows no cards, only a message to click Sync to read the whole shop. It stays empty after a reload and on later visits until a Sync finishes.
- Q: When the user clicks Clear, should their saved items (the hearts) be cleared too? → A: No. Clear keeps the hearts. After the next Sync, every saved listing still in stock shows with its heart again.
- Q: Should Clear ask the user to confirm before it empties the store? → A: Yes. It says how many listings will go and that Sync reads them back in a few minutes, and offers Clear and Keep.
- Q: When a finished Sync didn't return a listing that is in the kept list, what should happen to it? → A: It leaves. The latest finished Sync is the only truth about what the shop has today. The store keeps exactly the listings that Sync returned, and doesn't ask the shop about the missing ones separately.
- Q: A Sync reads from the most expensive listings down to the cheapest (the user's request). When should the screen show what it has read? → A: Once, at the end. The order shows only in the progress line, which gives the price the read has reached. A stopped Sync changes nothing.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The store never reads the shop or changes the list on its own (Priority: P1)

The user opens Browse store. It shows the kept list and says how old it is. The user scrolls for as long as they like: no card appears, leaves or changes, no count or filter option moves, and the store makes no calls to the shop. It stays that way for hours, while the Deal watcher carries on with its own checks.

**Why this priority**: this is the whole complaint. Cards vanish while the user reads, the screen won't hold still, and calls go out at random. Nothing else in the store can be trusted until it holds still.

**Independent Test**: on the stand-in shop, keep a list in which 40 listings have since sold, 20 are new and 20 are repriced, and let the watcher report all of them. Open the store, scroll through the whole list for 10 minutes, then leave it open for 50 more. The stand-in's log shows no request from the store. The cards, counts, prices and labels at the end are the ones at the start.

**Acceptance Scenarios**:

1. **Given** a list kept from an earlier visit, **When** the store opens, **Then** results show within 2 seconds, and the first results drawn are already the kept list's. No other list shows first, even for a moment. The store makes no call to the shop, then or later.
2. **Given** the store has been open for more than 30 minutes, **When** the user looks at it, **Then** nothing has been read and nothing has changed.
3. **Given** the user scrolls and cards rest on screen for 2 seconds or longer, **When** they do, **Then** no card is checked, removed or relabelled, and the cards around them don't jump.
4. **Given** the Deal watcher sees new listings, price changes or sell-outs, **When** it does, **Then** the store's results, counts and filters don't change, and no bar or message about those findings shows in the store. The watcher's own tabs show them as today.
5. **Given** the user opens an item in the detail panel, **When** it opens, **Then** the panel shows what the list knows, and says when this listing was last read from the shop. It doesn't check the listing.
6. **Given** there is no kept list (the user has never synced, uploaded a list or cleared), or only the built-in list, **When** the store opens, **Then** it shows the built-in list, says its date, and makes no call to the shop.
7. **Given** the store is open in several tabs, **When** time passes, **Then** none of them reads the shop or changes its list on its own.

---

### User Story 2 - Sync reads the whole shop, once, when the user clicks (Priority: P1)

The user clicks **Sync**. Its panel says the store is reading the whole shop, with progress and a **Cancel** button. The user can keep scrolling, searching and opening items while it reads, and nothing on screen moves because of the read. When it is done, the list updates in one step and a message says what changed. That is the only time the list updates.

**Why this priority**: the user still needs the list to catch up with the shop, and this is the one moment they want the shop read. Without it, the store of Story 1 would go stale for good.

**Independent Test**: on the stand-in shop with 2,000 listings in stock, start from a kept list that lacks 50 of them, still holds 40 that have sold, and has 20 at old prices. Click Sync. While it reads, the user's scrolling and searching work and nothing else on screen changes. At the end the list changes once. It then matches the stand-in, and the message says 50 new, 40 sold and 20 repriced.

**Acceptance Scenarios**:

1. **Given** the store is open, **When** the user opens the Sync panel, **Then** it offers one action that reads the whole shop, and says that this is the only time the store reads the shop.
2. **Given** the user clicks it, **When** the read starts, **Then** the store reads every listing in stock in the price range, from the most expensive down to the cheapest. The panel and the header show progress as a percentage, and the panel also shows the price the read has reached. **Cancel** is on offer.
3. **Given** a Sync is reading, **When** the user scrolls, searches, filters, sorts or opens an item, **Then** all of it works as usual, and the cards, counts and prices on screen change only because of the user's own actions until the read ends.
4. **Given** the read has finished, **When** the list updates, **Then** it does so in one step: new listings join, sold and removed listings leave, and prices and grades are the shop's. The user's search, filters and sort stay as they left them, and when they are scrolled down, the listing they were looking at stays in view unless it left. A message says how many listings are new, sold and repriced. The header shows the time of this Sync.
5. **Given** **Hide sold-out items** is ticked and the Sync finds sold listings, **When** it updates the list, **Then** those cards leave the results in the same step, and the counts drop. If the item open in the detail panel sold, the panel stays open, says **Sold out** and offers no **Add to cart** (005 FR-018).
6. **Given** the user cancels, the connection drops, the shop refuses, or the shop sends its security check page, **When** that happens, **Then** nothing in the list changes, the message says what happened in plain words, and the store doesn't try again by itself.
7. **Given** the shop refused a moment ago, **When** the user clicks Sync within the wait the store keeps after a refusal (004 FR-010), **Then** the click isn't ignored in silence: the store says when it can try again.
8. **Given** a Sync is reading, **When** the user clicks Sync again, in this tab or in another tab with the same list, **Then** no second read starts. The message says one is already running, and the tab where the user clicked takes its result when it ends.
9. **Given** the kept list has no condition grades, **When** the first Sync finishes, **Then** every listing the shop grades shows its grade, and the **Condition** filter appears. Until then there is no Condition filter (005 FR-013).

---

### User Story 3 - The header, the Sync panel and the detail panel say what the list is (Priority: P2)

Wherever the store says how fresh its list is, it says when the list was last read from the shop, and that it changes only when the user clicks Sync. It never says **Live** or **Updating**, except while the user's own Sync is running.

**Why this priority**: "Updating from BuyFromAuction · 36% of the shop read" was the user's first sign that something was going on that they hadn't asked for. The words must match what the store does. It matters less than Stories 1 and 2 because it changes no behaviour.

**Independent Test**: stage four states on the stand-in: never synced (built-in list), synced, Sync running, and Sync refused. In each, read the header, the Sync panel, the footer's source line and the detail panel of one item.

**Acceptance Scenarios**:

1. **Given** the built-in list, **When** the store shows, **Then** the header names the built-in list and its date, and says that Sync reads the shop.
2. **Given** a Sync finished at 12:20 am on 25 December, **When** the store shows, **Then** the header gives that date and time and says the list changes only when the user clicks Sync.
3. **Given** a Sync is running, **When** the user looks at the header, **Then** it shows the progress. When the Sync ends, the header goes back to the previous state, with the new time.
4. **Given** a Sync was refused, **When** the user looks at the header, **Then** it says the shop refused, gives the time of the list still on screen, and says the list didn't change.
5. **Given** an item is open, **When** the user looks at its check line, **Then** it says when the listing was last read from the shop. It never says "Checking with the shop…" or "checked 12 s ago".
6. **Given** any state, **When** the user reads the Sync panel and the footer's source line, **Then** they describe the list as read from the shop at the last Sync, and never as "kept up to date" or "read live".

---

### User Story 4 - Clear empties the store, so a Sync starts from nothing (Priority: P2)

The user clicks **Clear**. Every card leaves the store, and it says that it is empty and that Sync reads the whole shop. It stays empty, after a reload or on a later visit, until the user clicks Sync. That Sync reads the whole shop and fills the store in one step.

**Why this priority**: it gives the user a clean start. Everything on screen afterwards comes from one Sync, with nothing left over from older lists. It matters less than Stories 1 and 2 because the store works without it.

**Independent Test**: on the stand-in shop with 2,000 listings in stock and a kept list, click Clear and confirm. The store shows no cards, and the stand-in's log shows no request from the store. Reload the page: still empty. Click Sync. When it ends, the store holds exactly the 2,000 listings, added in one update.

**Acceptance Scenarios**:

1. **Given** the store shows a list, **When** the user clicks **Clear**, **Then** the store first asks them to confirm. It says how many listings will go and that Sync reads them back in a few minutes, and offers **Clear** and **Keep**. **Keep** changes nothing. **Clear** removes every card, category count and filter option in one step. The store says it is empty and that Sync reads the whole shop. No call goes to the shop, and no Sync starts.
2. **Given** the store is empty after a Clear, **When** the user reloads the page, opens Browse store again or comes back another day, **Then** it is still empty, with the same message. It shows neither the cleared list nor the built-in list.
3. **Given** the store is empty, **When** the user clicks Sync and the read finishes, **Then** every listing in stock joins in one step, and the message says how many. None is marked **New since your last visit**.
4. **Given** the store is empty, **When** a Sync is cancelled, fails or is refused, **Then** the store is still empty and says why.
5. **Given** the store is empty, **When** the user looks at the header, **Then** it says the store is empty and that Sync reads the shop. It gives no list time.
6. **Given** the store is empty, **When** the user chooses **Go back to the built-in list** (in Update data), **Then** the built-in list comes back, as today.
7. **Given** the user has saved items, **When** they click **Clear** and then Sync, **Then** the hearts are kept. While the store is empty, **Saved** keeps its count but has no cards to show. After the Sync, every saved listing still in stock shows with its heart again.

---

### Edge Cases

- **The first Sync from the built-in list**: it takes a few minutes, as **Full refresh** does today. Until then the store shows the 23 October list, marked as such.
- **The user switches away during a Sync** (to another browser tab, or to another tab of the watcher's panel): the read pauses and says so, and carries on when the store is shown again. It doesn't finish in the background (004 FR-010).
- **The user closes or reloads the tab during a Sync**: nothing changes, and the next visit shows the previous list (as in Story 2, scenario 6).
- **A listing sells between Syncs**: the store doesn't know, and still shows it in stock. After **Add to cart**, the new tab shows the shop's own message; the store learns of the sale at the next Sync.
- **A very large update**: when a Sync removes hundreds of sold cards at once, the user sees them go in one step, never one by one. The message says how many.
- **Two tabs with the same list**: a Sync in one tab doesn't change the screen of another tab where the user hasn't clicked Sync. That tab shows the new list when it is next opened.
- **The Deal watcher tab goes away**: the store can't reach the shop through it, says so, and changes nothing. The standalone page, without a watcher, works as today.
- **Hide sold-out items unticked**: listings that a Sync found sold show greyed and marked **Sold out**, as in 005 FR-019. Nothing changes with this setting between Syncs.
- **Saved items, the Condition filter, Add to cart, search and every other filter**: they work on the kept list as they do today.
- **The first Sync after a Clear**: with no list kept, the store knows no publish dates, so the Sync reads the date of every listing as well as the listings. That is about twice as many calls as a Sync from a kept list, and it takes longer.
- **Clear on the standalone page without a watcher tab**: the store empties in the same way. Its own Sync then reads the whole shop (Full refresh), because a "new items only" read would bring back almost nothing.
- **Listings sell while a Sync reads**: the read must still return every listing that stays in stock (FR-022). A listing that sells after the read has passed its price was read in stock, and stays until the next Sync. A listing that comes back in stock or changes price during the read can be missed. If it is, it leaves and returns at the next Sync. The store doesn't ask the shop about it separately.
- **Clear in one of two tabs**: the other tab's screen doesn't change (FR-004). It shows the empty store when it is next opened, unless a Sync has finished since.

## Requirements *(mandatory)*

### Functional Requirements

**Nothing happens on its own**

- **FR-001**: The store MUST make no calls to the shop on its own: not when it opens, not on a timer (the 30-minute whole-shop read goes), not when the user scrolls or cards rest on screen (the check of listings on screen goes), not when the user opens an item, and not for the publish dates of new listings. The only calls it makes are those of the Sync the user clicks.
- **FR-002**: What the results show MUST change only because of the user's own action: a search, a filter, a category, a sort, **Show more**, **Sync** clicked in this tab, **Clear**, **Update data**, or going back to the built-in list. Between those actions, no card appears, leaves or changes, and no price, label, count or filter option changes. Pictures are the one exception: a picture that fails to load shows "No photo" in its place, and the **With a photo** counts follow; when the shop refuses pictures, the cards show without them from opening. Neither adds, removes or moves a card.
- **FR-003**: The store MUST NOT take in what the Deal watcher sees (new listings, price changes, sell-outs) until the user's next Sync. It MUST NOT show a bar or message about those findings. The watcher's own checks, alerts, Matches and New listings MUST work as today.
- **FR-004**: When the store is open in several tabs, none of them MUST read the shop or change its list on its own.
- **FR-005**: The detail panel MUST NOT check the opened listing with the shop. Its check line MUST say when the listing was last read from the shop.

**Sync**

- **FR-006**: **Sync** MUST read the whole shop in one go: every listing in stock in the price range, as the whole-shop read does today. In Browse store there MUST be one action for it, not a choice between a full and a partial read.
- **FR-007**: While a Sync reads, it MUST show progress and offer **Cancel**. What is on screen MUST NOT change because of the read until it ends. The user MUST be able to scroll, search, filter, sort and open items meanwhile.
- **FR-008**: When the read ends, the list MUST update in one step. New listings join. Every listing the finished read didn't return leaves (004 FR-011), and the store doesn't ask the shop about it separately: the latest finished Sync is the only truth about what the shop has. Prices and grades are the shop's. The user's search, filters and sort MUST stay as they left them, and the update MUST NOT throw them to another part of the list: when they are scrolled down, the listing they were looking at stays in view unless that listing itself left. A message MUST say how many listings are new, sold and repriced, and the header MUST show the time of the Sync.
- **FR-009**: A Sync that is cancelled, fails, is refused, or meets the shop's security check page MUST change nothing, say why in plain words, and MUST NOT try again on its own. A Sync clicked within the wait that follows a refusal MUST say when it can try again, instead of failing in silence. The store MUST NOT try to get round the security check (004 FR-010).
- **FR-010**: Only one read MUST run at a time, across the tabs that share the list. A tab where the user clicked Sync while another tab was reading takes that read's result; a tab where nobody clicked doesn't change.
- **FR-011**: A Sync MUST keep to the care 004 FR-010 sets for the shop: it reads without the shop's login, sends nothing while the store isn't on screen, and never delays the watcher's checks, alerts or **Buy now**.
- **FR-012**: A Sync MUST bring in the shop's condition grades. The store MUST NOT start a read at opening because the kept list has none (this replaces 005 FR-014). Until a Sync has brought grades in, 005 FR-013 stands: no Condition filter, and no grade on the cards.

**Honest wording**

- **FR-013**: The header MUST say when the list was last read from the shop, or that it is the built-in list and its date, or that the store is empty after a Clear, and that the list changes only when the user clicks Sync. It MUST NOT say **Live** or **Updating**, except to show progress while the user's own Sync is running.
- **FR-014**: The Sync panel and the footer's source line MUST describe the list as read from the shop at the last Sync. They MUST NOT say that the list keeps itself up to date or is read live.
- **FR-015**: The list MUST be kept in this browser after each Sync and each Clear, so the next visit starts from it (004 FR-014).

**Nothing else changes**

- **FR-016**: These MUST stay as they are:
  - the page's look and layout, and the filters, including **Hide sold-out items** (ticked by default) and **Condition**;
  - **Add to cart** and **View cart**, and the shop's own pages that open in a new tab;
  - the categories, the search, the six sorts, **Show more**, **Saved**, **Update data** and the built-in list;
  - photos, and the **New since your last visit** filter and badge, which still mean what arrived since the user's last visit, including what a Sync brings in during this visit;
  - the Deal watcher itself: its checks, alerts, Matches, New listings, **Buy now**, cart, speed boxes, controls pane and phone layout.
- **FR-017**: All of this MUST hold in Browse store (inside the shop's page and from the GitHub Pages address) and on the standalone page while a watcher tab is connected. Without a watcher tab, the standalone page MUST work as today, with two differences: it offers **Clear**, and its Sync reads in the order of FR-023, one page at a time, so a **Full refresh** takes longer than today (research R13).

**Clear**

- **FR-018**: The store MUST offer **Clear**, which removes every listing from the store in one step. Before it does, it MUST ask the user to confirm, saying how many listings will go and that a Sync reads them back in a few minutes. **Keep** MUST change nothing. Clear MUST make no call to the shop and MUST NOT start a Sync. It MUST NOT remove the user's saved items (the hearts): each saved listing that a later Sync brings back shows as saved again.
- **FR-019**: After a Clear, the store MUST show no cards, only a message that it is empty and that Sync reads the whole shop. It MUST stay empty after a reload, on a later visit and in a newly opened tab. Only a finished Sync, a CSV upload in **Update data**, or **Go back to the built-in list** fills it again.
- **FR-020**: After a Clear, the next Sync MUST read the whole shop wherever it runs, including the standalone page's own Sync. Like a first Sync, it MUST mark nothing as **New since your last visit**.
- **FR-021**: A Sync from an empty store that is cancelled, fails or is refused MUST leave the store empty (FR-009).

**What a Sync keeps, and the order it reads in**

- **FR-022**: A Sync MUST ask the shop only for listings in stock, and for the publish dates of listings it has just read in stock. After a finished Sync, the kept list MUST hold exactly the listings that Sync returned, so no listing it didn't return stays (FR-008). Because a missed listing leaves, the read MUST NOT miss listings that stay in stock when other listings sell while it runs.
- **FR-023**: A Sync MUST read from the most expensive listing in stock down to the cheapest. The order MUST show only in the Sync panel's progress, which gives the price the read has reached. It MUST NOT change when the screen updates: once, at the end (FR-007, FR-008). A stopped Sync still changes nothing (FR-009).

### Key Entities *(include if feature involves data)*

- **The kept list**: the listings the store shows, with the time they were last read from the shop. It changes only at a Sync, a Clear, a CSV upload, or a return to the built-in list. After a Clear it is empty, and it is kept empty.
- **A Sync**: one read of the whole shop, started by the user. It has a progress, an end (finished, cancelled, failed or refused) and, only when finished, one update of the kept list.
- **The list's time**: the time shown in the header, and in the detail panel's check line. It is the time of the last finished Sync, or the date of the built-in list. After a Clear there is none until the next Sync.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With the store open for 60 minutes on the stand-in shop (10 minutes of scrolling the whole list, then 50 idle), it makes 0 calls to the shop. Today it starts a whole-shop read at once when the list is stale, and sends up to 6 checks a minute while cards rest on screen.
- **SC-002**: In the same hour, with the stand-in changing underneath (50 listings sold, 20 new, 20 repriced) and the watcher reporting every change, the cards, every count (photo counts aside, FR-002), every price and every label at the end are the ones at the start. 0 cards leave or arrive on their own.
- **SC-003**: From the click on Sync, the list matches the shop within 5 minutes while the shop answers normally: every listing in stock is in it, no sold listing is, and prices are the shop's.
- **SC-004**: From the click on Sync to the end of the read, nothing on screen changes except what the user does. At the end, exactly 1 update is applied, not a stream of them.
- **SC-005**: In 8 of 8 staged cases (cancel, closed tab mid-read, no connection, refusal, security check page, an incomplete read, a click during a refusal wait, a second click during a read), the list afterwards is exactly the list before, and the store makes no further call on its own.
- **SC-006**: In 4 of 4 staged states (built-in list, synced, Sync running, Sync refused), the header, Sync panel, footer and detail panel give the list's true time and never call it live.
- **SC-007**: On the real shop, in the user's own hand check (the way feature 004 proves the real shop): the user opens the store, scrolls for 5 minutes with the browser's network panel open and sees no call from the store to the shop. Then one click on Sync shows progress and, at the end, one change on screen.
- **SC-008**: The watcher's check and home-page timings are the same, within 1 second, with the store closed, open and idle, or running a Sync.
- **SC-009**: Everything that passes today still passes: the offline test files, the 37 stand-in checks from feature 002, and the stand-in browser tests of features 004 and 005. The only exceptions are the tests of behaviour this feature changes on purpose (reads at opening, on a timer or by scrolling, the watcher's feed applied, the opened item checked, a sold card leaving on its own, the "live" wording).
- **SC-010**: On the stand-in shop, a Clear makes 0 calls to the shop and leaves 0 cards on screen, and there are still 0 after a reload. One Sync then makes the store match the shop, in 1 update, within 10 minutes at today's size (about 7,000 listings): every listing in stock is in it, and no sold listing is.
- **SC-011**: On the stand-in shop, with 30 listings selling while a Sync reads (some at prices the read has already passed, some at prices it hasn't reached), 0 of the listings that stayed in stock are missing afterwards, and 0 of those that sold before the read reached their price remain. A listing that sold after the read passed it was in stock when read, and stays until the next Sync, like any sale after a Sync. The store makes 0 calls about single listings.
- **SC-012**: On the stand-in shop, the listings a Sync reads arrive from the highest price to the lowest, and the Sync panel's price falls as the read goes on. The screen still changes exactly once, at the end (SC-004).

## Assumptions

- **Where it applies**: the same places the store was live in feature 004 (FR-012): Browse store, and the standalone page while a watcher tab is connected. The standalone page without a watcher never read on its own, and stays as it is.
- **"Only on Sync" is read strictly.** That includes opening an item: the one-listing check on opening goes too (FR-005). The trade-off is that an opened item can show "in stock" for a listing that has since sold, until the next Sync. If the user wants that single check back, it is a small separate change to Story 1 scenario 5 and FR-005, not part of this feature.
- **The watcher's findings wait for a Sync.** The watcher keeps checking and alerting as before, so the user still hears about deals there. The store takes them in with a Sync, which reads the whole shop and so covers everything the watcher saw.
- **No reminders.** The store doesn't nag the user to Sync or colour the header when the list is old. It shows the list's date, and the user decides.
- **A Sync is one action, the whole shop.** The "new items only" option of the standalone page's Sync stays only where the store isn't live (no watcher tab).
- **Pace and care are unchanged** from feature 004: no shop login, one read at a time, a pause when the store isn't on screen, and a wait after a refusal that grows as it repeats. A click can't override the wait; it is told when to try again.
- **A first Sync takes a few minutes**, as **Full refresh** does today (about 70 pages at today's size).
- **Testing follows feature 004**: every scenario runs on the stand-in shop first, and the real shop is proved by the user's own hand check in their everyday Chrome. Nothing automated runs there.
- **Clear sits in the Sync panel**, next to the action that reads the shop, so the two steps are together. While a Sync reads, Clear isn't offered; the user can Cancel first. When the store is already empty, Clear isn't offered either.
- **Clear empties only the store's list.** The user's saved items stay (FR-018). The Deal watcher's own lists (Matches, New listings, what it has seen) don't change.
- **The watcher script is not changed.** The change is in the store page. Nothing is added to the watcher's own work or its saved settings.
