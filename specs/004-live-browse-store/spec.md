# Feature Specification: A Live Browse Store

**Feature Branch**: `004-live-browse-store` (spec folder only; no git branch was created)

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "@flash-sale-capture.js If you look at this feature, there is a browser store that inside this JS, right? The initial idea of creating this browser store, I don't want to use the buy from auction.in because the UI is so pathetic. So I wanted to use a skin that can actually kind of a better, yeah, it's kind of a better view and is give me more flexibility of searching and filtering and looking at the item, searching the item. You already know what's inside the @index.html that exists at the root directory. That's actually what it belongs to. What I want this to be a bit converted into a scenario which is more like it's calling the live APIs of the buy from auction.in and give me flexibility to use my same skin as it is exists today, right? I don't want to compromise with my level of filtering, categorization, searching, all of that, right? It actually going to help me to navigate faster. Can you look at it? Can you look at it and let me know that how can this be done?"

## Terms used in this spec

Terms from [feature 001](../001-homepage-deals-feed/spec.md#terms-used-in-this-spec) mean the same here. This spec adds:

- **Clearance finder** (or **the store page**): the page in `index.html`, with its categories, search, filters, sort, market checks, saved items and detail panel.
- **Browse store**: the watcher panel's tab that shows Clearance finder. The page also opens on its own from GitHub Pages (the **standalone page**).
- **The list**: the products Clearance finder filters and shows. Today it is the built-in export of 23 October 2026, or the result of the user's last **Sync** or CSV upload.
- **Live**: the list matches what the shop has in stock now, within the times this spec sets, with no Sync click.
- **On screen**: the result cards the user can see, and the item open in the detail panel.
- **Whole-list read**: reading every listing the shop has in stock in the price range, ₹50 to ₹1,59,300. That is what **Full refresh** does today.
- **Watcher connected**: a deal watcher tab that the page can talk to. The Browse store tab always has one, because it is part of the watcher's own tab.

## What is happening today

- **The list is a stored copy.** Browse store starts from the built-in export (23 October 2026: 6,907 items, priced ₹100 to ₹45,497), or from the list the user last synced in this browser.
- **Keeping it current takes clicks.**
  - **Sync → Full refresh** reads every in-stock listing. It takes a few minutes, and it is the only thing that removes sold items.
  - **Sync new items** adds listings published since the last sync. It doesn't recheck prices or stock.
  - **Update the list**, on the watcher's banner, adds the new listings, price changes and sell-outs the watcher has seen.
- **Between clicks, the list goes stale.**
  - New listings are missing.
  - Prices may be out of date.
  - Sold items stay. The shop usually stops returning a sold listing instead of marking it sold out, so the watcher rarely learns about it. The README already advises a full refresh now and then for this reason.
- **The effect**: the user filters and opens listings that are sold, misses new ones, and falls back to the shop's own site, which is slow to navigate. Clearance finder was built to replace that site.

## Clarifications

### Session 2026-12-10

- Q: Should the live list also bring in the shop's condition grade ("Prime > Good Condition"), on the cards and in the detail panel, with a Condition filter like the one in New listings? → A: No. The store stays as it is today, only live: the same cards, filters, categories and detail panel. No condition grade and no new filters (FR-015).
- Q: Where should the acceptance tests run: against a stand-in shop on the user's computer, against the real buyfromauction.in, or both? → A: Both, in that order. Every test runs against the stand-in first. Only when everything passes there do the tests run on the real shop.
- Q: When the tests run on the real shop, which browser session should they use: a logged-out test profile, the user's login saved once, or the user's everyday Chrome? → A: A logged-out, separate test profile. Nothing from the user's everyday session is used.
- Q: When may the tests run on the real shop: only when the user starts them, also on a schedule, or only by hand outside busy hours? → A: Only when the user starts them, at a time they choose. They never run on their own.

### Session 2026-12-11

- Q: The shop's firewall refuses the automated test browser at its first page (two attempts, 2026-12-10). How is the real shop proved instead? → A: By a hand check in the user's everyday Chrome, after the stand-in tests pass. It is the user's own browsing with the store open, not an automated run, and they record what they see (quickstart step 5, "By hand"). Nothing automated ever runs in the everyday Chrome.
- Q: What should photos do when Browse store can't start inside the shop's page and loads from GitHub Pages instead? → A: The same as the GitHub Pages page today. The store is still live, but the shop refuses pictures asked for from another address, so the cards say "Photo opens on the site" (FR-017).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Open Browse store and see what is in stock now, with every filter as today (Priority: P1)

The user opens Browse store. Results show at once, from the list kept in this browser, and the page says how fresh that list is. Without any click, the page brings the list up to date with the shop: new listings come in, sold ones go, and prices change to the shop's current ones. Every search, category, filter, sort, market check, saved item and detail panel works as it does today, just as fast.

**Why this priority**: this is the feature. The user wants the shop's live stock with the page's way of finding things, and no Sync step.

**Independent Test**: start from a list that is a day old. Open Browse store and don't press anything. Within 5 minutes, while the shop answers normally, the number of items in stock matches the shop's own count for the same price range. A listing sold that morning isn't shown, and one listed that morning is. Then run through every filter and sort.

**Acceptance Scenarios**:

1. **Given** a list kept from earlier, **When** the user opens Browse store, **Then** results show within 2 seconds, the header says when the list was last checked with the shop, and the page starts bringing it up to date without a click.
2. **Given** the page has finished bringing the list up to date, **When** the user compares it with the shop, **Then** every listing in stock in the price range is in the list, no sold or removed listing is in it, and prices are the shop's. Only listings that changed during the last minute may differ.
3. **Given** the list is still being brought up to date, **When** the user searches, filters or sorts, **Then** the results come as fast as today, and the cards on screen don't jump around as updates arrive.
4. **Given** this browser has never opened the store, **When** the user opens it, **Then** it shows the built-in list marked as not yet checked with the shop, and brings it up to date the same way.
5. **Given** a live list, **When** the user uses any filter, sort or category from today's page, **Then** it gives the same results it would give on the same list today.

---

### User Story 2 - New listings, price changes and sell-outs arrive while browsing (Priority: P1)

While the store is open, everything the watcher sees reaches the store within seconds, with no **Update the list** click. That includes new Deals of the Day, new listings, price changes and listings the watcher sees sell out. New listings that fit the current filters appear. Changes never move the part of the list the user is looking at.

**Why this priority**: the user browses during flash sales, when listings arrive in bursts. A store that is live when opened but stale five minutes later is not live.

**Independent Test**: keep the store open, sorted **Newest first**, for 30 minutes during a busy period. Every new listing in the watcher's **New listings** tab that fits the store's filters appears in the store within 5 seconds of appearing there.

**Acceptance Scenarios**:

1. **Given** the store is open on **Newest first** and scrolled to the top, **When** the watcher finds a new listing that fits the filters, **Then** it appears at the top within 5 seconds, marked as just in.
2. **Given** the user has scrolled down the results, **When** new listings arrive, **Then** the cards on screen stay where they are. A bar says how many new listings fit the filters, and clicking it shows them.
3. **Given** a listing on screen sells out and the watcher sees it, **When** the change arrives, **Then** within 5 seconds the card says **Sold out** and stays in place. It leaves the results the next time the user changes the search, a filter or the sort.
4. **Given** a listing's price changes, **When** the change arrives, **Then** its card and detail panel show the new price within 5 seconds. Discount, savings, sorting and filters use the new price.
5. **Given** listings arrive or sell out, **When** the user looks at the categories and filter counts, **Then** the counts include them.

---

### User Story 3 - What the user looks at is checked with the shop (Priority: P2)

The listings on screen, and the item the user opens, are checked with the shop for stock and price when they are shown. The detail panel says when the item was last checked, or that it is sold. This catches the sales the watcher never sees, because the shop stops returning sold listings.

**Why this priority**: opening a listing that sold an hour ago wastes the user's time at the moment speed matters most. The watcher's feed alone can't prevent that.

**Independent Test**: take 20 listings from the list, including some that sold since the last whole-list read. Open each one. Each opened item shows its checked state within 5 seconds, and none that is sold says it is in stock.

**Acceptance Scenarios**:

1. **Given** a listing sold 10 minutes ago and is still in the list, **When** the user opens it, **Then** within 5 seconds the detail panel and its card say **Sold out**.
2. **Given** a screen of results has been showing for 2 seconds, **When** the shop answers normally, **Then** within 10 seconds the sold listings among them say **Sold out**, and changed prices show.
3. **Given** the shop doesn't answer the check, **When** the user has an item open, **Then** the panel says it couldn't be checked just now, and shows the last known price with when it was last checked.

---

### User Story 4 - The store says how live it is, and never slows the watcher (Priority: P2)

The header always says how live the list is. It shows one of these states:

- live, with when the shop was last checked;
- being brought up to date, with how far along;
- not live, with the reason and the time of the list it is showing.

The store's own reads come after the watcher's. Deals, alerts and Buy now are never slowed by the store, and the store stops reading when the shop refuses.

**Why this priority**: during a flash sale the watcher's alerts matter more than browsing. If the store adds to the load and the shop's bot check blocks the session, checkout is blocked too.

**Independent Test**: measure the watcher's home-page read times for 30 minutes with the store open on screen, then 30 minutes with it closed. They are the same. Then make the shop refuse requests. The store stops reading and says why, then starts again once the shop answers.

**Acceptance Scenarios**:

1. **Given** the shop refuses a read or sends its security check page, **When** the store sees that, **Then** it stops reading and says the list isn't live and why. It keeps showing the list it has, and tries again no sooner than the watcher's back-off allows. It never tries to get round the security check.
2. **Given** the watcher's checks are due while the store is reading, **When** both want the shop, **Then** the watcher's checks go first, and their timing is the same as with the store closed.
3. **Given** the connection drops, **When** the store can't reach the shop, **Then** it says the list isn't live, keeps the list, and resumes on its own when the connection returns.
4. **Given** the store isn't on screen, because another panel tab is chosen, the panel is hidden or the browser tab is in the background, **When** time passes, **Then** the store sends no requests of its own. It still takes in what the watcher sees.

---

### User Story 5 - The standalone page is live too, while a watcher tab is connected (Priority: P3)

When the user opens Clearance finder from GitHub Pages and a watcher tab is connected ("Deal watcher connected"), the page is live in the same way. It reads the shop through that tab. Without a watcher tab, it works as today: the built-in list or the last sync, with the Sync button and the bookmark.

**Why this priority**: Browse store is the main way the user opens the page. The standalone page gets the same benefit cheaply, because Browse store needs the same route through the watcher anyway when the shop's page won't run it inside the panel.

**Independent Test**: open the standalone page with a watcher tab open. It goes live as in Story 1. Close the watcher tab. Within 3 minutes the page says it isn't live and keeps its list, and Sync works as today.

**Acceptance Scenarios**:

1. **Given** a watcher tab is connected, **When** the user opens the standalone page, **Then** it behaves as in Stories 1 to 4.
2. **Given** no watcher tab is connected, **When** the user opens the standalone page, **Then** it works exactly as today.

---

### Edge Cases

- **The shop is busy** (flash-sale peak): a whole-list read is slow. The store keeps showing its list, takes updates in as they come, and never shows an empty or half-built list.
- **A read fails partway**: a whole-list read that doesn't complete removes nothing. Only a listing the shop says is sold, or that a *complete* read didn't include, leaves the list.
- **Listings change during a whole-list read**: a listing that sells or is added while the read runs is caught by the watcher's feed, by the on-screen check, or by the next read. It is never dropped by mistake.
- **A listing comes back in stock**, for example after a cancelled order: it comes back into the list at the next read or check that sees it.
- **Grouped units**: identical listings at the same price show as one item with a unit count, as today. When one unit sells, the count drops. When the last one sells, the item is sold out. A price change on one unit can split it from its group.
- **The item open in the detail panel sells out**: the panel says **Sold out**. **Open listing in a new tab** still works.
- **A saved item sells out**: while the page is open its card says **Sold out**. Then it leaves the list like any sold item, as today. Saved items stay in this browser, as today.
- **A market-checked product sells out**: it leaves the **Checked against the market** row. The market checks themselves stay as they are.
- **Price outside ₹50 to ₹1,59,300**: not in the list, as today.
- **The store is open in two shop tabs**: the shop gets one whole-list read every 30 minutes, not one per tab.
- **Watch hours** (`activeHours`, when set): outside them the watcher sends nothing, so new listings don't flow in. The store still checks what is on screen and brings the list up to date when opened, because the user is using it, the same way **Check now** works outside watch hours.
- **The shop's page won't run the store inside the panel**: if the page hasn't started inside the shop's page within 12 seconds, Browse store loads it from GitHub Pages, as today. It is still live, reading through the watcher. On that address the shop refuses its pictures (hotlink protection), so photos behave as on the GitHub Pages page today: the cards say "Photo opens on the site" (FR-017).
- **No storage in this browser** (private window, storage blocked): the store still goes live. It starts from the built-in list each time, because it can't keep the list for next time.
- **Phones**: the same behaviour. A phone pauses a background tab, so the store catches up when the user comes back to it.
- **A CSV upload while live**: it works as today. The live updates continue on top of it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When the store opens, it MUST show results within 2 seconds, from the list kept in this browser, or from the built-in list the first time. It MUST then bring the list up to date with the shop on its own, with no Sync click.
- **FR-002**: An up-to-date list MUST hold every listing the shop has in stock in the price range, and no sold or removed listing. Prices MUST be the shop's current ones. Publish dates MUST come from the shop, as Sync records them today.
- **FR-003**: While open, the store MUST take in every new listing, price change and sell-out the watcher sees, within 5 seconds and without a click. That includes the home page, the newest-listings checks and the full checks.
- **FR-004**: The store MUST check the stock and price of the listings on screen with the shop, once they have been showing for 2 seconds. It MUST check the item opened in the detail panel when it opens. When the shop answers normally, the result MUST show within 5 seconds for an opened item and within 10 seconds for a screen of results.
- **FR-005**: The store MUST do a whole-list read when its last complete one is more than 30 minutes old, while the store is on screen. The user MUST also be able to start one at any time.
- **FR-006**: Updates MUST NOT move what the user is looking at:
  - When the results are sorted **Newest first** and the user is at the top, new listings that fit the filters join at the top. Otherwise a bar gives their number, and clicking it shows them in their place (tightened during planning; see research R6).
  - A listing that sells out stays in place marked **Sold out**, until the user next changes the search, a filter or the sort.
  - Price changes update the card where it is.
- **FR-007**: Everything the page does today MUST work on the live list, with results as fast as today:
  - the search box;
  - the categories, with their counts;
  - the filters: Discount, Price (with its presets), Date added (with its presets), Brand, Photo, Market-checked, Several units in stock, and Hide items with a condition note;
  - Saved, and the six sorts, and **Show more**;
  - the market-check row;
  - the detail panel: specifications, market check, **See it on other sites**, **Live listing**, and Similar items;
  - grouping identical listings into units.
- **FR-008**: While the list is live, the **Added in the last update** filter and the **Just added** badge MUST mean "arrived since your last visit to the store", and their wording MUST say so. Listings that arrive during the visit count too.
- **FR-009**: The header MUST always say how live the list is: live, with when it was last checked; being brought up to date, with progress; or not live, with the reason and the list's time. The header line and the footer MUST describe the list's source truthfully. They MUST NOT call the list live when the shop couldn't be reached.
- **FR-010**: The store MUST be careful with the shop:
  - Its reads MUST NOT delay the watcher's checks, alerts or Buy now.
  - It MUST read without the shop login, as Sync and the watcher's listing checks do.
  - When the shop refuses or sends its security check page, it MUST stop, say so, and wait at least as long as the watcher's back-off before trying again. It MUST NOT try to get round the security check.
  - It MUST send no requests of its own while it isn't on screen.
  - With the store open in several tabs, the whole-list read MUST happen once, not once per tab.
- **FR-011**: A listing MUST leave the list only when the shop says it is sold or no longer listed, or when a complete whole-list read didn't include it. A failed or incomplete read MUST NOT remove anything.
- **FR-012**: The store MUST be live in the Browse store tab, both when the page runs inside the shop's page and when it loads from GitHub Pages. It MUST also be live in the standalone page while a watcher tab is connected. Without a watcher tab, the standalone page MUST work as today.
- **FR-013**: While live, the Sync panel MUST say that the list keeps itself up to date, and MUST offer the whole-list read (FR-005). The **Update the list** banner MUST NOT appear while live, because its changes now apply on their own. When the list isn't live, Sync and the banner MUST work as today. **Update data** (CSV) MUST work as today.
- **FR-014**: The live list MUST be kept in this browser, so the next visit starts from it.
- **FR-015**: Being live MUST NOT add anything to the cards, the filters or the detail panel. In particular, the shop's condition grade is not shown and there is no Condition filter. The page shows the same things as today, only from a live list.
- **FR-016**: Nothing else changes:
  - the page's look, layout and wording, apart from FR-008, FR-009 and FR-013;
  - the categories, which still come from words in each title;
  - the market checks of 19–20 October 2026;
  - the watcher's Matches, New listings, alerts, Buy now, cart, speed boxes and phone layout.
- **FR-017**: Photos MUST show as they do today, from the shop's current pictures:
  - In Browse store, running inside the shop's page, every listing with a picture MUST show it, as New listings does.
  - A picture that is gone (a listing sold since the list was read) MUST affect only its own card, which says "Photo opens on the site". It MUST NOT turn off the other photos.
  - On the GitHub Pages address (the standalone page, or Browse store when it loads from there) photos MUST behave as today: shown if the shop serves them to that address, otherwise "Photo opens on the site" on every card.

### Key Entities

- **Listing**: one product the shop sells. Its title, price, regular price (MRP), link, picture, publish date and stock state. Identical listings at the same price are grouped into one item with a unit count, as today.
- **The live list**: every listing in stock in the price range, kept in this browser. It also records when it was last read in full, and when each listing was last checked.
- **Listing check**: one answer from the shop about a listing's stock and price, with its time. It comes from the watcher's feed, from the store's check of what is on screen, or from a whole-list read.
- **Live state**: what the header reports. It is live, being brought up to date, or not live, with the reason and the times.
- **Last visit**: when the user last had the store open in this browser. It defines what counts as "arrived since your last visit" (FR-008).

## Success Criteria *(mandatory)*

### Measurable Outcomes

Each criterion is checked first against a stand-in shop on the user's computer. The stand-in can stage new listings, sell-outs, price changes, slow answers, refusals and the security check page on cue. Only when every check passes there do the checks run on the real shop. The real shop can't be made to refuse or to sell a listing on cue, so refusals and the security check page are proved on the stand-in only. On the real shop, SC-001 to SC-004 and SC-007 are checked by hand in the user's everyday Chrome, because the shop refuses the automated test browser (Clarifications, 2026-12-11).

- **SC-001**: Opening Browse store shows results within 2 seconds, every time.
- **SC-002**: While the shop answers normally, within 5 minutes of opening the store, its in-stock count matches the shop's own count for the same price range within 1%, apart from listings that changed in the last minute.
- **SC-003**: Over 30 minutes of a busy period, every new listing the watcher finds that fits the store's filters appears in the store within 5 seconds of the watcher finding it.
- **SC-004**: Of 20 opened listings, each shows its checked state within 5 seconds, and none that is sold says it is in stock. This holds while the shop answers normally.
- **SC-005**: On the same list, every filter, sort, category and search gives the same results as today's page. Results show within half a second of typing or clicking, with the whole list loaded.
- **SC-006**: In a week of normal use, the user never needs to press Sync or **Update the list** to see what the shop has in stock.
- **SC-007**: The load on the shop stays modest:
  - with the store on screen, the store adds on average no more than 10 requests a minute over 30 minutes;
  - it adds none while it isn't on screen, and none while the shop is refusing;
  - the watcher's home-page read timing is the same, within 1 second, with the store open or closed.
- **SC-008**: Everything that passes today still passes: both offline test files, and the 37 stand-in checks from feature 002.

## Assumptions

- **The approach**: the store keeps the shop's whole in-stock list in this browser, keeps it live, and filters it on the page. It does not send each search or filter to the shop. The shop's own search can find text, a category, a price range and stock, and sort by date, price or title. It can't filter or sort by:
  - discount, rupees saved or the gap against the market price;
  - photo, Private Label, units, or condition words in the title;
  - the page's own 19 categories, with their counts.

  Each request also takes 1.5 to 30 seconds at busy times, and every extra one raises the risk of the shop's bot check. Sending each filter to the shop would therefore lose filtering and speed, which the user ruled out.
- **Where the updates come from**, from cheapest to dearest:
  - the watcher's own checks, which already run every 5 to 10 seconds;
  - checks of only the listings on screen;
  - a whole-list read every 30 minutes.

  The 30 minutes, the 2 seconds before an on-screen check, and the 5- and 10-second targets are starting values. Planning may tune them from measurements.
- **The shop's product lists** are read without login, the way Sync, the watcher and the README's notes describe. They are the same lists Sync reads today.
- **Size**: the in-stock list is several thousand listings (7,342 in the built-in export, in a narrower price range). A whole-list read takes a few minutes, as Full refresh does. The page stays usable during it.
- **Browser**: Chrome on the user's computer, which is the watcher's main setup. Phones work the same, within the limits of a phone browser.
- **Testing**: automated tests drive the user's installed Chrome. The user asked for Playwright. They run against the stand-in shop first, then the real shop (see Success Criteria). The store reads the shop without the login, so the tests don't depend on it. An automated run on the real shop uses a separate test profile that is never logged in. Nothing from the user's everyday Chrome is used: no cookies, no login, no saved session. The shop's firewall refused that browser at its first page on both attempts (2026-12-10), so the real-shop proof is a hand check: the user opens Browse store in their everyday Chrome and records what they see, as quickstart step 5 ("By hand") lists. Nothing automated runs in the everyday Chrome. If the shop shows its security check page, the test stops and reports it. It never tries to get round it (FR-010). The real-shop run starts only when the user starts it, at a time they choose, and it never runs on its own or on a schedule. It keeps within SC-007's limits and stops at the first refusal. To prove SC-003 live, the user starts it during a busy period. The existing Node tests stay as they are, with nothing to install.
- **Out of scope**:
  - Buy now, or add to cart, inside the store; that is a possible follow-up;
  - the shop's condition grade and brand names, and filters for them; the user chose to keep the page as it is (Clarifications, 2026-12-10);
  - a new look for the page;
  - a server or any service between the page and the shop;
  - the standalone page without a watcher tab;
  - refreshing the market checks;
  - the watcher's own checks and pacing, and feature 003.
- **Depends on**: the Browse store tab and its link to the page, which are on `main` (commits 1ddeb23 and 2fedd48). The work goes mostly into the page (`index.html`). The watcher changes only where the page needs it, for example to share what it sees or to keep the store's reads behind its own. It builds on the current watcher, on branch `002-home-read-timeout`, which isn't merged into `main` yet.
- **The user's standing instruction**: only touch the part that needs to change; everything else is working fine.
