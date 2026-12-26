# Clearance finder

A shopping-style page for browsing BuyFromAuction’s in-stock listings, with filters, market checks, saved items and a **Sync** button that pulls new products straight from the shop.

## Files

| File | What it is |
|---|---|
| `index.html` | The page. It includes the 23 October 2026 export as its starting list. |
| `bfa-sync.js` | The sync engine. The page uses it for the Sync button, and the “BFA Sync” bookmark loads it on the shop’s tab. Keep it in the same folder as `index.html`. |
| `flash-sale-capture.js` | The deal watcher userscript. Reads the shop's home page every 5 seconds for **Deals of the Day** (change it in the panel's **Home page every … sec** box) and checks newest listings every 10 seconds (its own **Check every … sec** box), all day (set `activeHours` in the script's `SETTINGS` to watch only some hours); full category/search checks run every 10 minutes. See [Reading the home page](#reading-the-home-page). The panel has three screens: **Matches** (watched products in stock, each with a **Buy now** button that puts it in the cart and opens checkout in a new tab; see [Watching for keywords](#watching-for-keywords)), **New listings** (every listing that arrives and is still in stock, newest on top, with a search box, sorting by newest, price or discount, and filters for condition, photos and brand) and **Browse store** (the Clearance finder page itself, see below). Every listing, match and alert shows the shop's condition grade, for example "Prime > Good Condition". **Big view** fills the screen with large pictures; Esc returns to the small panel. On a computer, **Controls** in the panel's top bar folds the status, speed boxes and buttons away (they start folded), and the top bar shows the status, in amber when something is wrong. Alerts beep for 2 seconds and show a desktop pop-up; clicking the pop-up buys the item the same way. |

Keep a buyfromauction.in tab open for the deal watcher to run. Checks do not overlap, so a slow scan can take longer than the interval; blocked requests retain the existing retry backoff.

Each request asks the shop for 20 listings. Change it in the panel's **Read … per request** box (20, 40 or 100). Smaller requests come back faster when the shop is busy. When more listings arrive at once than one request returns, the watcher reads the next page, and the one after, until it reaches listings it has already seen (up to 200 in one check). The status line shows how long the shop took to answer the last check. If the shop doesn't answer within 30 seconds, the panel says **The shop is slow to answer** and tries again. Update or reinstall the userscript to apply schedule changes. Click **Turn on alerts** in the panel once, then **Test alert** to check the sound and the pop-up.

## Reading the home page

The shop's home page carries **Deals of the Day** (its 12 newest listings) and a few category sections inside the page itself, and it often answers faster than the listings requests when the shop is busy. So the watcher reads it on its own pace, every 5 seconds by default (the **Home page every … sec** box), next to the regular checks, which keep their own **Check every … sec** pace. Neither waits for the other.

Both boxes go down to **1 second** for the moments that need it. Below 5 seconds the shop's bot check is more likely to block your session, and that can block checkout too. After a refusal the wait still starts at 10 seconds and doubles (up to a minute for the home page), however fast the box is set.

- **… at a time** (next to the box): how many home-page reads may be out at once, 1 by default, 3 at most. With 2 and 5 seconds, a read starts every 2.5 seconds, so a slow answer at a busy moment doesn't hold up the next one. Each read waits up to 150 seconds for the shop, a little longer than the shop's network itself waits (125 seconds); after a refusal it goes back to one at a time and waits longer, as above. More reads mean more load on the shop at its busiest and a likelier security check on your session, so raise it a step at a time and watch the status line. `BFA.homeParallel(2)` sets it from the console.
- Only the page's text is read, never shown, so none of its pictures, scripts or styles load: the same load on the shop as you pressing reload.
- New deals go into **New listings** and, when they match a watch, into **Matches** with the usual sound, pop-up and **Buy now**. Deals of the Day come before the other sections. A listing found both ways shows once and alerts once.
- The home page shows no condition grade or brand. A listing it found first shows without them until the next regular check reads it, and the **Condition** box doesn't hide it meanwhile.
- The status line starts with the home page: `Home page: 2 new deals 3 s ago (answered in 1.2 s)` or `nothing new …`. When it fails it says why: **refused (HTTP 403)**, **sent a security check page**, **no answer within 150 s**, **page incomplete after 150 s (… KB arrived)**, **the shop timed out (HTTP 524)**, **no connection**, or **copy looks about 3 min old** (the shop served a saved copy; deals from it are still shown). After a refusal the watcher waits longer each time, up to a minute, and goes back to the box's pace once the page answers normally. It never tries to get round the shop's security check. The regular checks carry on throughout. While a read is out the line says `reading… 23 s`. When copies arrive less often than the box asks, the first line adds `(a new copy about every 32 s)`. Hover over the second line to see how long your last normal load of the home page took.
- Keep the shop tab on `buyfromauction.in`, not `www.buyfromauction.in`: the browser can't read the home page across the two addresses.

In the console of the shop tab:

- `await BFA.probeHome({ rounds: 5 })` reads the home page a few times in each of its three ways (with your login, without it on a one-off address, and without it on the plain address), at least 5 seconds apart, and shows how fast each answered and whether the copy looked current. Run `await BFA.probe()` straight after to compare with the listings requests, and put the fastest current way first in `SETTINGS.homeStyles`. It times reads past 15 seconds, prints a line as each read finishes, and ends with the times of your latest normal loads of the home page.
- `await BFA.saveHome()` downloads the page as the server sends it, trimmed of your name, cart and security codes, as `home-raw-<time>.html` (the test page `tests/fixtures/home-raw.html`). Open it and check before sharing it.
- `BFA.home()` shows the last reads, each with `ttfbMs` (when the shop started answering), `at` and `bytes`, and `normalLoads`, the times of your latest normal loads of the home page; `BFA.homeInterval(8)` sets the box.

The reader is checked offline with `node tests/read-home-page.test.js`, keyword matching with `node tests/keywords.test.js`, and the live Browse store's rules with `node tests/live-list.test.js` (Node 18 or later, nothing to install). The browser tests for the live Browse store run in your installed Chrome against a stand-in for the shop: `cd tests/browser && npm ci && npm test` (`npm run test:all` adds the long ones). They try the real shop only when you start them with `BFA_REAL_SHOP=yes npm run test:real`, in a test profile that is never logged in.

## Watching for keywords

Type what you're after in the box above the **Matches** list, for example `air fryer`, and click **Watch**. Separate several keywords with commas (`air fryer, dyson`). A listing matches when its name or brand has a word starting with each word you typed; several words also match written as one, so `air fryer` finds "Airfryer". A word in the middle of another doesn't count: `fryer` doesn't find "Airfryer". Put `-` before a word to skip listings that have it: `samsung -cover -case -glass`.

- Accessories are skipped: a keyword doesn't match covers, cases, screen protectors, tempered glass, "compatible with" parts, replacement parts or listings "for iPhone / Samsung / Moto…", so `samsung` finds Samsung products, not Samsung covers. Put one of those words in the keyword to watch for accessories instead, for example `iphone case`. Add `-private` to skip the shop's Private Label goods too.
- The watcher searches the shop for a new keyword straight away and again in every full check. It also checks every new listing against it.
- Matches and New listings come from the same checks. Every check (every 10 seconds) reads the newest listings, and both tabs update from it. Every full check (every 10 minutes, on **Check now**, and when you add a keyword) also runs each watch's search and checks the watches against everything New listings keeps. The watcher asks the shop for the matching listings by ID, so their stock is up to date; sold ones leave both tabs. A listing tagged **Match:** in New listings is always one that Matches lists.
- What's already in stock when you add a keyword shows under Matches without an alert. Listings that turn up after that alert you like any other match.
- No match goes into your cart on its own, from a keyword or a built-in watch. A new match beeps and pops up; **Buy now** (or clicking the pop-up) puts it in your cart and opens checkout. To have new matches added automatically, set `autoCart.enabled: true` in the script's `SETTINGS`: the built-in watches then add theirs, and a 🛒 appears on each keyword to turn it on for that keyword.
- Click **×** to stop watching a keyword. The watches built into the script (Rosier ghee, Phones, Tablets 13"+) can't be removed here: click one to pause it, and again to resume.
- Keywords are kept in this browser and work from any buyfromauction.in tab.

## Filtering new listings

**New listings** only shows listings that are still in stock. Above the list:

- **Condition**: type the grades you want, separated by commas, for example `good, superb` or `like new`. The box suggests the grades seen so far. Put `-` before one to hide it, for example `-used`.
- **Photo**: **With photo** or **No photo** (listings the shop hasn't added pictures to yet).
- **Brand**: **Private label** (the shop's unbranded goods, including titles spelt "Private Lable") or **Other brands**.

The panel remembers these filters. When nothing matches, **Clear filters** resets them.

**Clear list** empties New listings (click it twice: the first click arms it for 4 seconds). Matches aren't touched. Within a few seconds the list starts again with an **Already listed** group (what the home page and the newest listings show at that moment), and only real arrivals appear above it. `BFA.clearFeed()` in the console does the same.

## On a phone

On a phone the panel switches to a phone layout. Computers and tablets keep the panel as it is above, however small the window. The watcher goes by the device, not the window size: Chrome and Samsung Internet say whether they run on a phone; Safari on iPhone and Firefox on Android are recognised by the browser name they send. A phone set to **Desktop site** gets the computer panel.

- The panel fills the screen and the list gets most of it; swipe the list to scroll. **Hide** leaves a bar at the bottom, and **Show** brings the panel back.
- **Settings**, next to **Check now** and **Checkout**, shows the speed boxes (**Check every**, **Home page every**, **… at a time**, **Read … per request**) and the alert line. Tap it again to put them away.
- The filters above New listings and the keyword chips above Matches are one row each: swipe the row sideways for the rest.
- **Big view** shows pictures two to a row (Matches one to a row).
- With the phone on its side the screen is too short for everything, so the whole panel scrolls: swipe the top part up to give the list more room.
- Phone browsers don't show pop-ups for a page (only installed apps can), so a match alerts you with the sound and the panel. The sound stays muted until you tap the page once.
- Keep the shop tab open in front and the screen on. A phone browser slows down or pauses a page in the background or behind a locked screen, and the checks stop until you come back.
- To start it: in Chrome on Android, open the shop, type the bookmark's name in the address bar and tap the bookmark in the suggestions. In Safari on iPhone, open the shop and tap the bookmark under Bookmarks.
- **Browse store** fits the phone's screen: two items per row, with the categories and filters behind **Filters**. The panel around it is as above, with **Settings**; **Controls** is for computers only.

## Put it on GitHub Pages

1. Create a new repository on GitHub, for example `clearance-finder`. On a free GitHub account it must be **public** for Pages to work; the page only contains public product data.
2. Upload `index.html`, `bfa-sync.js` and this `README.md` to the repository (Add file → Upload files → Commit).
3. Go to **Settings → Pages**. Under “Build and deployment”, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.
4. After a minute or two, the page is live at `https://<your-username>.github.io/clearance-finder/`.

To update the page later, upload a new `index.html` or `bfa-sync.js` over the old one.

## Syncing

Click **Sync** in the header.

In Browse store, or on this page with a Deal watcher tab open, the panel's **Sync the whole shop** reads every in-stock listing, from the most expensive down. It's the only time the store reads the shop, and the list on screen changes once, when the read ends.

- **Full refresh** reads every in-stock product in the shop filter (₹50 to ₹1,59,300), replaces the list, and drops sold-out items. Do this the first time. It takes a few minutes.
- **Sync new items** adds products published since your last sync. Run it after about 6 PM IST, Monday to Saturday, when the day’s batch has finished.

After a sync, the page shows only what changed. Clear the “Added in the last update” filter to see everything.

### If your browser blocks the direct sync

Browsers stop one website from reading another website’s data unless that site allows it. If BuyFromAuction doesn’t allow it, the Sync panel switches to the bookmark method automatically:

1. **One time only:** drag the yellow **BFA Sync** button from the Sync panel to your bookmarks bar.
2. Click **Open the shop tab**.
3. On the shop tab, click the **BFA Sync** bookmark. A small panel shows progress, then the products are sent back to Clearance finder and the list updates.

If the shop blocks the bookmark too, use **copy the console version** in the Sync panel, open DevTools on the shop tab (F12 → Console), paste and press Enter. Chrome may ask you to type `allow pasting` first.

If the shop tab wasn’t opened from Clearance finder, it offers a CSV download instead. Upload that through **Update data → Add new products only**.

## Using it with the deal watcher

With the deal watcher userscript installed, one script runs both. Click **Browse store** in the watcher panel, next to **New listings**:

- The panel switches to Big view and shows Clearance finder: the same page as on GitHub Pages, with all its filters, market checks and saved items.
- It runs as part of the shop's page and reads the shop through the watcher, with no bookmark.
- The list is kept in this browser, so the next time you open **Browse store** it shows at once, as your last Sync left it. The watcher also keeps its last copy of the page, so the tab still opens if GitHub Pages doesn't answer.
- The list changes only when you click **Sync**, then **Sync the whole shop**. The header says when the list was last read, for example `Synced with BuyFromAuction 25 Dec, 12:20 am · changes only when you click Sync`, or why a Sync couldn't run (the shop refusing requests or asking for a security check, no connection, or the watcher tab gone).
  - A Sync reads the whole shop, from the most expensive listing down. Nothing on screen moves while it reads. When it ends, the list updates once, keeping your search, filters, sort and the listing you were looking at. A cancelled, failed or refused Sync changes nothing.
  - What a Sync doesn't return leaves: the latest Sync is the whole truth. **Hide sold-out items** (ticked by default) keeps those listings out of the results; untick it to see the ones that sold during this visit, marked **Sold out**.
  - Nothing else reads the shop: not scrolling, not opening an item, not a timer, and not the watcher's own findings, which wait for your next Sync. The detail panel says when the list last read the listing.
  - **Clear the store**, in the Sync panel, empties the store after you confirm, even after a reload, until your next Sync reads the whole shop again. Your saved items stay.
  - **New since your last visit** (it replaces "Added in the last update") marks what a Sync brought in since your last visit.
  - A Sync waits while the store isn't on screen (another panel tab, the panel hidden, or the browser tab in the background), and its requests wait for gaps between the watcher's checks, so it never slows the deals and alerts.
  - Upload `index.html` and `bfa-sync.js` together. If only one of them is new, the header says `This page's files are out of step` and the page's Sync works as before.

What else the page shows:

- **The whole window**: the page uses the full width, so a large screen shows more items per row. The categories are at the top of the filter column (on a phone, at the top of **Filters**).
- **Condition**: each item shows the shop's condition level (Superb, Good, …), and the **Condition** filter picks one or more levels, or **No grade**. The detail panel shows the whole grade, for example "Prime > Good Condition". The grades come with your next Sync.
- **Add to cart** on each item opens the shop's cart in a new tab, with one unit added; the button then says **In cart · View cart**. It's the same cart as the shop tab's and **Buy now**'s. Items from the built-in list, which has no shop IDs, say **Open to add** and open the listing instead.
- **Controls**: on a computer the watcher's status, speed boxes and buttons start folded. The panel's top bar shows the status, in amber when the shop refuses, the home page fails or alerts are off. **Controls** opens and folds them, and the panel remembers your choice.

The tab loads the page from `finderUrl` in the watcher's SETTINGS. Change it if your GitHub Pages address is different. If the shop's security settings stop the page from running inside its own page, the tab loads it from GitHub Pages instead and syncs through the watcher. If that fails too, the tab offers to open it in a tab of its own.

The list in **Browse store** is stored separately from the one on GitHub Pages: syncing in one doesn't change the other. Clearance finder still works on its own, in any browser, and syncs the way it did before. If you open it there and click **Open the shop tab**, the watcher on that tab runs the sync for it, so you don't need the bookmark there either. While that watcher tab is open, the page there is live too, the same way; when the tab closes it says so and goes back to Sync. The watcher only forwards requests for the shop's public product lists, and sends them without your login cookies.

When the list isn't live, the banner only counts what the watcher saw after your list was made: new listings since your last sync, and price or stock changes since your last full refresh. The watcher only learns an item has sold out if the shop still returns it as out of stock, which it often doesn't, so run a full refresh now and then to clear sold items.

## Where your data lives

Everything stays in your browser: the synced list in IndexedDB, saved items and sync times in local storage. Nothing is sent anywhere except the read-only requests to buyfromauction.in. The watcher tab and Clearance finder exchange messages inside your browser. Another browser or device starts from the built-in list.

## Notes

- The sync reads the same public endpoints as the console scraper: the WooCommerce Store API for products and prices, and the WordPress REST API for publish dates. It never logs in or changes anything on the shop.
- Market-check verdicts are fixed from searches done on 19–20 October 2026 and are not refreshed by syncing.
- When a new `index.html` with a newer built-in list is uploaded, earlier synced data in the browser is cleared so the new list takes over. Run a sync afterwards.
