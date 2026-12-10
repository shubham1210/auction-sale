# Feature Specification: Faster Deals of the Day from the Shop's Home Page

**Feature Branch**: `001-homepage-deals-feed` (spec folder only; no git branch was created)

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "@flash-sale-capture.js So this is a JS file. It's kind of a plugin that it just open kind of a skin that opens on the page buy from auction.it, right? And it just give me a view without loading the background screen. It just keep giving me the new product at listing, that the listing is coming on. Right, so now the challenge is that at the peak load, when things are getting updated in the background, the hot deals keeps coming, right? And just because the load on the website is too high, no one was able to get this skin is not able to load the data within 20 seconds, and that's why most of the timeouts of the API keep happening. But when I looked into the buy from auction.in page, and I just investigate the all the calls that are coming, so I get to know, based on the network traffic call, there is no separate API calls like JSON or XHR request fetching, deals of the day. Instead, the deals are delivered directly within the initial HTML document. So I'm just worried because I am more worried about only the item that's coming as a deal, because that's going to be the super important and the critical one. So that's standard page actually shows electronics, groceries, hot new arrival, and the deal of the day. Where deal of the day is the most critical thing to be for me to be get loaded. How I want to change my this particular skin is because skin in a way that it loads up things in a faster on a similar 5-second refresh kind of a setup. It's still a feature functionality, and the feature I would like to keep it as it is, because it makes sense. For me, because I somehow feel loading of the buy from auction.in is much faster than loading these API hits, whatever this plugin and the JS file is doing. So I'm not sure how to deal with the situation. That's so I want to just create in a way that it will allow me to show the whole deals similar fashion like it's doing today, but it's like a different API based. I want this to be show in a fashion like it is showing now, It's just that the loading time, I want to decrease it, so I would be able to get this a deal faster than anyone else. Would like to keep my skin UI as it is. I liked it, so it's just that the mechanism of getting that data, I want to be like much faster on that."

## Terms used in this spec

- **Deal watcher** (or **watcher**): the panel that `flash-sale-capture.js` adds to buyfromauction.in pages, with its Matches, New listings and Browse store tabs.
- **Regular checks**: what the watcher does today. The **quick check** reads the shop's newest listings at the delay set in the panel's "Check every … sec" box (10 seconds by default). The **full check** runs each watch's search, asks for listings by ID to refresh their stock, and runs every 10 minutes and on "Check now".
- **Home-page check**: the new way of getting data. The watcher reads the shop's home page (https://buyfromauction.in/) at the delay set in the panel's "Home page every … sec" box (5 seconds by default) and takes the products shown on it.
- **Deals of the Day**: the "Deals Of The Day" section at the top of the shop's home page, with its own "Ends In" countdown.
- **Other home-page sections**: the product sections further down the same page, for example Home, Electronics and Groceries ("New Arrivals" tab) and Hot New Arrivals.
- **Peak hours**: the watcher's watch hours, noon to 7 PM by default. New listings arrive in bursts then, and the shop is busiest.

## Clarifications

### Session 2026-12-05

- Q: Should any match go into the cart on its own? → A: No. Auto-cart is off for every watch, built-in or keyword (`SETTINGS.autoCart.enabled: false`). A new match beeps and pops up; Buy now or the pop-up puts it in the cart and opens checkout. Where this spec says "auto-cart follows today's rules", today's rule is now "off" unless turned back on in SETTINGS.
- Q: How should the panel work on a phone? → A: A phone layout, chosen by the device (the browser's own "mobile" flag, or iPhone / Android "Mobile" in its user-agent text), never by the window size, so computers and tablets keep the existing panel unchanged. On a phone the panel fills the screen and the list takes the room left; the speed boxes and alert line sit behind a Settings button; the filters and keyword chips are one sideways-scrolling row; boxes use 16 px text so the phone doesn't zoom in. Phone browsers can't show pop-ups for a page, so the panel stops offering them there; the sound and the panel still alert.

### Session 2026-12-04

- Q: Can "Check every" and "Home page every" go down to 1 second for busy moments? → A: Yes, both go down to 1 second (FR-001, FR-002 changed). After a refusal the wait still starts from 5 seconds and doubles, so a fast setting doesn't retry a refusing shop every few seconds.

### Session 2026-12-03

- Q (after the first build): can several home-page reads run at once, to see how many the shop takes? → A: Yes, an "… at a time" choice of 1–3 beside the Home page box, 1 by default (FR-003, SC-007 changed).

- Q: While the home page is answering normally during watch hours, should the watcher also keep running its current newest-listings check every 10 seconds? → A: Yes. It keeps running alongside the home-page check, and the user sets its delay manually in the panel's "Check every … sec" box, as today. The watcher never changes that delay on its own.
- Q: Should you also be able to set how often the home page is read, from the panel, the same way you set the newest-listings check? → A: Yes. A "Home page every … sec" box goes next to "Check every … sec": 5 seconds by default, 5 seconds at the fastest, remembered by this browser.
- Q: If the copy of the home page the watcher gets looks out of date, should deals from it still raise alerts and go into your cart? → A: Yes. They are treated like any new item today: shown with Buy now and View, alerted if they match a watch, and Buy now or the pop-up opens checkout with the item in the cart. Auto-cart follows today's rules, and the status line notes that the copy looks out of date.
- Q: Should every new in-stock Deal of the Day raise the alert, even when it doesn't match any of your watches? → A: No, same as today. Only deals that match a watch alert. All other new deals appear silently in New listings with Buy now and View.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See a new Deal of the Day within seconds at peak time (Priority: P1)

During peak hours the shop is so busy that the regular checks often get no answer within the time limit, so new deals reach the panel late or not at all. The home page still loads quickly, and it already lists the Deals of the Day. The watcher reads the home page every 5 seconds by default and puts each new in-stock deal straight into New listings. If the deal matches a watch, it also goes into Matches with the usual sound, desktop pop-up and auto-cart. It looks exactly as it does today.

**Why this priority**: Deals of the Day are the listings the user most wants and the ones that sell out first. Getting them sooner is the whole point of this feature, and on its own it removes the main problem: deals arriving late while the regular checks time out.

**Independent Test**: During peak hours, open the watcher on one tab and the shop's home page on another. When a new product appears in Deals of the Day, check that it reaches the panel's New listings (and Matches, if it matches a watch) within the time in SC-001, even while the status line shows regular checks timing out.

**Acceptance Scenarios**:

1. **Given** the watcher is running during watch hours, **When** a new in-stock product appears in Deals of the Day, **Then** it appears at the top of New listings within 10 seconds, with its name, picture, current price, original price, discount and a link to the product.
2. **Given** a new deal matches a watched product or keyword, **When** the home-page check finds it, **Then** it appears at the top of Matches marked NEW, the alert sound plays, the panel opens on Matches, and a desktop pop-up shows. One click on the pop-up or on Buy now opens checkout in a new tab with the item in the cart. If auto-cart is on for that watch, the item goes into the cart first, with the same limits as today: the most items per check and the price cap.
3. **Given** the regular checks are timing out, **When** the home page answers, **Then** new deals still reach the panel on the home-page check's own cycle, and a slow regular check does not hold them back.
4. **Given** a deal is already in New listings, **When** a later home-page check shows it again, **Then** it stays where it is and no new alert is raised.

---

### User Story 2 - Keep the panel and every current feature exactly as they are (Priority: P2)

The user likes the panel as it is. Matches, New listings with search, sort, Condition, Photo and Brand filters, Big view, Browse store, keyword watches, Buy now, alerts and auto-cart all keep working the same way. Only the way the data arrives changes. The regular checks keep running for what the home page can't provide: keyword searches, older listings, condition grades and stock refreshes.

**Why this priority**: The user said they want to keep the panel and the current features. A faster feed that breaks Matches, the filters or checkout would make things worse.

**Independent Test**: Use the panel for a full watch session with the change in place. Every tab, filter, button and alert behaves as before. Listings found only by the regular checks, such as keyword search results and older in-stock items, still appear.

**Acceptance Scenarios**:

1. **Given** the change is in place, **When** the user opens the panel, **Then** they see the same tabs, buttons and boxes in the same places as before. The only differences are the new "Home page every … sec" box next to "Check every … sec", and extra information in the status line.
2. **Given** a deal was found on the home page, which doesn't show condition grades, **When** a regular check later reads that listing, **Then** its condition grade and brand are filled in, and the Condition and Brand filters treat it like any other listing.
3. **Given** a listing is found by both the home-page check and a regular check, **When** both report it, **Then** it appears once in New listings, once in Matches if it matches, and raises one alert at most.
4. **Given** the user adds a keyword watch, **When** the next checks run, **Then** the keyword is searched for and checked against every new listing from either source, as today.

---

### User Story 3 - Know the home-page check is working, and keep going when it isn't (Priority: P3)

The user can see from the status line whether the home-page check is working: when the home page was last read, how long the shop took, and whether it was refused or slow. If the home page stops answering, is refused, or changes layout, the watcher says so, keeps everything already in the panel, and keeps running the regular checks. When the home page works again, the watcher starts reading it again without the user doing anything.

**Why this priority**: The home page is a new source the user doesn't control. Being able to trust it, and to see when it fails, matters. It does depend on Story 1 being in place first.

**Independent Test**: Simulate a refused, slow, or changed home page, for example by testing against a saved copy with the Deals of the Day section removed. The status line explains what happened, no listings disappear, regular checks continue, and home-page checks resume once the page is normal again.

**Acceptance Scenarios**:

1. **Given** the home page is refused or comes back as something other than the shop's home page, such as a security check or error page, **When** this happens, **Then** the status line says so. The watcher waits longer before the next home-page read, growing the wait the same way it does for refused regular checks. No listing is removed from either tab.
2. **Given** the home page no longer has a Deals of the Day section, **When** the watcher reads it, **Then** it shows a note once, keeps using any other product sections on the page, and continues the regular checks.
3. **Given** the home page is answering, **When** the user looks at the status line, **Then** it shows when the home page was last read and how long the shop took, alongside the information it shows today.

---

### Edge Cases

- **Same product shown more than once on the page** (the deals carousel repeats items): it counts as one listing.
- **Deal already out of stock on the page**: it is not added to New listings, which shows only in-stock items, and raises no alert.
- **A deal in New listings or Matches sells out**: once a home-page check shows it out of stock, the panel updates it straight away, the same way a regular check would.
- **Price changes on the home page**: the listing's price is updated wherever it is shown.
- **More new deals arrive between two reads than the section can show**: the ones that never appeared on the home page are found by the regular checks, as today.
- **Home page takes longer to answer than the delay between reads**: reads never overlap. The next read starts when the current one finishes or gives up, and the status line shows the time taken.
- **Home page doesn't answer within its time limit**: that read is given up and the next one runs on schedule. After several in a row, the status line says the home page is slow to answer.
- **Out-of-date copy of the home page**: the shop or its network may serve a saved copy instead of the current page. If the home page keeps showing the same deals while the regular checks find newer listings that should be on it, the status line says the home-page copy looks out of date. Deals from it are still shown and alerted, with Buy now, like any other new item. If one has already sold, the cart step reports it as it does today ("it has probably sold").
- **Watcher starts in the middle of the day**: what is on the home page at the first read follows today's rules. The very first check ever is only a starting point and raises no alerts. After a reload, the listings already saved in New listings are not alerted again, and only unseen ones are news.
- **Product with no photo yet**: the shop shows a placeholder picture. It counts as "No photo" for the Photo filter, the same as today.
- **Outside watch hours**: no home-page reads, the same as today. "Check now" still runs one.
- **Several shop tabs open**: only the tab that is doing the checking reads the home page. Other tabs show its results, as today.
- **Tab in the background, or computer asleep**: home-page checks keep their pace when the browser allows it. If they were held up, the existing "watcher was paused" note explains the gap and the watcher catches up straight away.
- **User logged out of the shop**: the home-page check still works. Only adding to the cart needs a login, as today.

## Requirements *(mandatory)*

### Functional Requirements

**Reading the home page**

- **FR-001**: During watch hours, the watcher MUST read the shop's home page at the delay set in a new "Home page every … sec" box, placed next to "Check every … sec". The delay is 5 seconds by default and 1 second at the fastest, remembered by this browser, and counted from the start of one read to the start of the next. A new delay applies from the next read.
- **FR-002**: The "Check every … sec" box MUST keep setting the delay between regular quick checks exactly as today: 10 seconds by default, 1 second at the fastest, and remembered by this browser. The watcher MUST NOT change that delay on its own, including while the home page is working.
- **FR-003**: The watcher MUST never have more home-page reads in progress than the "… at a time" choice next to the Home page box allows: 1 by default, 3 at most. With more than 1, the starts are spread evenly over the Home page delay (2 at a time and 5 s: a read every 2.5 s). When a read is due while that many are out, it starts as soon as one ends. After a refusal it is one at a time until the shop answers normally. An answer older than one already used MUST NOT undo that newer answer's stock or prices.
- **FR-004**: Each home-page read MUST have a time limit shorter than the regular checks' 30 seconds. The default is 15 seconds, and it can be changed in the script's settings. A read that hits the limit is given up without affecting the panel.
  - *Changed by feature 002 (2026-12-10): the limit is now 150 seconds, longer than the shop's network's own 125 s ([002 FR-001](../002-home-read-timeout/spec.md)).*
- **FR-005**: A home-page read MUST download only the page itself, not its pictures, styles or other files. The point is to keep the load on the shop no higher than one person refreshing the home page at the chosen delay.
- **FR-006**: The watcher MUST use the copy of the home page the shop is currently serving. When it detects that the copy it gets is out of date (see Edge Cases), it MUST say so in the status line, and MUST still handle deals from that copy like any other (FR-011, FR-012).

**Using what the home page shows**

- **FR-007**: From each read, the watcher MUST take every product in Deals of the Day. For each one it records the shop's product number, name, link, current price, original price, picture, whether it is in stock, and category.
- **FR-008**: From the same read, the watcher MUST also take the products in the other home-page sections, recording the same details, without downloading anything extra.
- **FR-009**: Deals of the Day products MUST be handled first. Their alerts and auto-cart run before products from other sections in the same read.
- **FR-010**: A product that appears more than once on the page MUST be treated as one listing.
- **FR-011**: New in-stock products from the home page MUST be added to New listings the same way as listings found today: newest at the top, earlier ones keep their place, each row has its Buy now and View buttons, the list size limit applies, and they show up in every tab that shows the panel. A product that doesn't match any watch, including a Deal of the Day, MUST NOT raise an alert or go into the cart automatically, as today.
- **FR-012**: Every product from the home page MUST be checked against every active watch, built-in and keyword, using today's matching rules. A match MUST go through today's alert-to-checkout flow unchanged:
  - it appears at the top of Matches marked NEW, with Buy now (Go to checkout once it is in the cart) and View listing;
  - the alert sound plays;
  - the tab title flashes the number of new matches;
  - the panel opens on the Matches tab if it was small or showing another tab;
  - a desktop pop-up shows and stays until it is clicked;
  - clicking the pop-up, or Buy now, opens checkout in a new tab with the item in the cart, so the watching tab keeps watching;
  - auto-cart follows today's rules and limits.

  All of this MUST work from what the home page shows, without waiting for a regular check to fill in the listing's other details.
- **FR-013**: Each listing MUST raise at most one alert and be auto-carted at most once, whichever source finds it first. A listing found by both sources MUST appear only once in each tab.
- **FR-014**: Stock and price changes seen on the home page MUST update the listing in New listings and Matches straight away. A listing that becomes out of stock leaves New listings, as today.
- **FR-015**: Details the home page doesn't show, such as the condition grade and brand, MUST be filled in when a regular check reads that listing. Until then, the listing appears without them, and the Condition filter MUST NOT hide a listing whose condition isn't known yet.

**Keeping today's behaviour**

- **FR-016**: The regular checks (quick check, full check, keyword searches, refreshing stock by product number) MUST keep running alongside the home-page check during watch hours, at the same pace and in the same way as today.
- **FR-017**: A slow or unanswered regular check MUST NOT delay the next home-page read, and a home-page read MUST NOT stop a regular check from running.
- **FR-018**: Home-page reads MUST follow the same watch hours, the same "one tab checks, the others show its results" rule, and the same "Check now" button as the regular checks. "Check now" runs a home-page read as well as a full check.
- **FR-019**: The panel MUST keep its current look and behaviour: the same tabs, buttons, boxes, filters, sorting, Big view, Browse store, keyword watches, Buy now, alerts, Turn on alerts and Test alert. The only visible changes are the "Home page every … sec" box (FR-001) and extra text in the status line.

**When the home page fails**

- **FR-020**: When a home-page read is refused, or the answer isn't the shop's home page (for example a security check, login or error page), the watcher MUST wait longer before the next home-page read, growing the wait the same way it does for refused regular checks. It MUST NOT try to get around the shop's security checks.
- **FR-021**: A failed, slow, empty or out-of-date home-page read MUST NOT remove or change any listing in the panel, and MUST NOT stop the regular checks.
- **FR-022**: When the home page has no Deals of the Day section, the watcher MUST show a note once and keep using the other sections and the regular checks.
- **FR-023**: When the home page answers normally again after a failure, the watcher MUST return to the delay set in the "Home page every … sec" box without the user doing anything.

**Status**

- **FR-024**: The status line MUST show when the home page was last read and how long the shop took. When home-page reads are failing, it MUST also say why: refused, slow, out of date, or no Deals of the Day section. This is in addition to what it shows today.

### Key Entities

- **Home-page product**: a product read from the home page. It has the shop's product number, name, link, current and original price, picture, whether it is in stock, category, which section it was in (Deals of the Day or another section), and when the watcher first saw it.
- **Listing** (as in New listings and Matches today): one product in the panel. It gains which source found it first (the home page or a regular check) and when. Its condition grade and brand may be unknown until a regular check fills them in.
- **Home-page read**: one attempt to read the home page. It has when it started, how long it took, and how it ended (answered, slow, refused, not the shop's page, no Deals of the Day section, or out of date). It also records how many deals it found and how many were new.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: During peak hours, with the home page read every 5 seconds (the default), in at least 9 out of 10 cases a product newly added to Deals of the Day appears in the panel within 10 seconds of first appearing on the shop's home page.
- **SC-002**: On a busy afternoon, the watcher finds new deals sooner than it does today. In at least 90% of the deals found by both sources, the home-page check finds the deal first.
- **SC-003**: For a deal that matches a watch, the alert sound and desktop pop-up start within 1 second of the home-page read that found it. One click on the pop-up or on Buy now opens checkout with the item in the cart.
- **SC-004**: Over a full watch session, no listing raises more than one alert or is auto-carted more than once, whichever source finds it.
- **SC-005**: A user who knew the panel before the change finds no new tab, button or screen, and only one new box, "Home page every … sec". All current features pass the same checks they pass today.
- **SC-006**: When the home page fails for 10 minutes in a row, through refusals, slowness or a changed layout, the panel keeps every listing it had, the regular checks keep running, and home-page reads resume on their own within one minute of the home page answering normally.
- **SC-007**: The watcher never has more home-page reads running at once than the "… at a time" choice (1 by default, 3 at most), and never starts them more often than the Home page delay divided by that number (every 5 s at the defaults).

## Assumptions

- **What the home page contains**: this is based on the page saved on 2026-12-03. Deals of the Day lists about 12 products. Each one shows the shop's product number, name, link, current price, original price, discount, picture and in-stock or out-of-stock state. The products in it are the newest listings on the page. The other sections (Home, Electronics, Groceries and Hot New Arrivals) show 6 to 8 products each. The home page does not show condition grades or brands.
- **Why the home page is faster**: the user observed that the home page loads faster than the regular checks at peak time. This has not been measured yet. Planning should confirm it, and check that the fast copy is also a current one (FR-006), before relying on it.
- **Regular checks stay**: they are still needed for keyword searches, older listings, condition grades and brands, stock refreshes, and any burst of new deals too big for the home page to show.
- **The two delay boxes**: "Check every … sec" keeps controlling the regular quick check, as today (FR-002). The new "Home page every … sec" box controls the home-page check (FR-001).
- **"In stock" on the home page**: a deal the home page shows as in stock is treated as in stock for alerts and auto-cart. The shop confirms stock at checkout, as it does today.
- **Personal use**: one person in one browser, using the userscript or console setup that already works. The Clearance finder page (`index.html`) and the sync script (`bfa-sync.js`) are not changed.
- **Out of scope**: reading individual product pages, changing how the cart and checkout work, adding new panel screens, and anything that gets around the shop's security checks.
