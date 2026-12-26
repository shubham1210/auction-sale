# Contract: What the Store Page Shows and Does

The wording and behaviour that change in `index.html`. Everything else on the page is unchanged (spec FR-016).

**Formats**:
- Times are in IST, in the format the page already uses: `25 Dec, 12:20 am` for a date and time, `12:31 am` for a clock time.
- Numbers use Indian grouping: `6,123`, `₹1,59,300`.
- `{from}` stands for the list's time, as in [data-model §1](../data-model.md#1-stored-data). It is one of:
  - `25 Dec, 12:20 am`;
  - `the built-in list of 23 Oct`, when the list has never been synced;
  - `the empty store`, after **Clear**.

**The rules for every text below**:
- **Never** the words **Live** or **Updating** (any case, as whole words), except that **Syncing** may show while the user's own Sync runs (FR-013).
- **Never** "checked … ago", "Checking with the shop…", "keeps itself up to date" or "read live".
- When the page is in mode `off` (the standalone page without a watcher tab), the sections marked *store only* don't apply and today's texts stay. **Clear** and the empty store apply everywhere (FR-017).

## Header line (`#sub`)

| State | Text |
|---|---|
| Empty store (every mode) | `The store is empty · click Sync to read the whole shop` |
| Built-in list, never synced *(store only)* | `BuyFromAuction in-stock list, updated 23 Oct 2026 · changes only when you click Sync` |
| Synced *(store only)* | `Synced with BuyFromAuction 25 Dec, 12:20 am · changes only when you click Sync` |
| A CSV file, or older deltas *(store only)* | Today's text (`From your file …`, `Your list, last updated … with …`) followed by ` · changes only when you click Sync` |
| A Sync is reading | `Syncing with BuyFromAuction · Reading from the most expensive (12 of 70) · showing {from}` |
| The same, store off screen | `Syncing with BuyFromAuction · paused until this tab is showing · showing {from}` |
| Refused | `Couldn’t sync: the shop is refusing requests · try Sync again after 12:31 am · showing {from}, unchanged` |
| Security check page | `Couldn’t sync: the shop asked for a security check · try Sync again after 12:31 am · showing {from}, unchanged` |
| Offline | `No connection, so Sync can’t reach the shop · showing {from}` |
| Watcher tab gone (under 150 s) | `The Deal watcher tab stopped answering, so Sync can’t reach the shop · showing {from}` |
| `bfa-sync.js` older than 1.4 | `This page’s files are out of step (upload index.html and bfa-sync.js together) · showing {from}` |

- `showing {from}` reads as `showing the list from 25 Dec, 12:20 am`, `showing the built-in list of 23 Oct` or `showing the empty store`.
- **While reading**, the phase is one of those `BFASync` reports: `Connecting to the shop`, `Reading from the most expensive` or `Reading publish dates`. `(n of N)` shows only when `N` is more than 1. The header doesn't show the price; the panel does.
- **The header never ticks.** It changes when the state changes or the read reports progress, not on a timer.
- **After a Sync that ended in an error**, `{from}` is still the time of the list on screen.

## Sync panel (`#syncPop`)

### When the store can sync through the watcher *(store only)*

| Element | Text or state |
|---|---|
| `#syncInfo` | `Reads the whole shop, from the most expensive listing down, which takes a few minutes. This is the only time the store reads the shop: the list changes only when you click it.`<br>Then one of: `Last Sync 25 Dec, 12:20 am.`, `Not synced yet: the list is the built-in one.` or `The store is empty.`<br>Then, only during a refusal wait: `The shop refused a moment ago. You can try again after 12:31 am.` |
| `#syncFull` | `Sync the whole shop`. Primary style. Disabled while a read runs |
| `#syncNew` | Hidden, as today when the store is live |
| `#syncProg` | The bar, then `{phase} ({n} of {N}) · now at ₹2,450…`, with **Cancel**. The price shows once the first page is read |

When the page can't sync through the store's own read (mode `off`, or `notlive` with the reason `files`), the panel is today's: **Sync new items** and **Full refresh**. While the store is empty, **Sync new items** reads the whole shop too (FR-020), and its progress also shows the price.

### Clear (every mode)

Below the read action, separated by the panel's thin rule (as `.resetw` is in **Update data**):

| Element | Text or state |
|---|---|
| `#clearBtn` | `Clear the store`. A link-style button. Shown only when the store has listings and no read runs |
| `#clearAsk` | Shown on `#clearBtn`'s click, in place of the button, until answered. `role="group"`, labelled `Clear the store?`. Focus moves to **Keep** |
| `#clearMsg` | `Remove all 6,123 listings from the store? Your saved items stay. Sync reads them back from the shop, which takes a few minutes.` The count is the listings in stock, as in the Sync message |
| `#clearYes` | `Clear` |
| `#clearNo` | `Keep`. Hides the question and shows `#clearBtn` again. Nothing changes |

Closing the panel, or a read starting, answers **Keep**.

## The empty store (every mode)

| Where | Shows |
|---|---|
| Results (`#grid`) | `The store is empty. Click Sync to read the whole shop.`, with no **Clear all filters** button. The same with **Saved** shown |
| Count (`#count`) | `0 items` |
| Categories, filters | None |
| **Saved** button | Its count, unchanged |
| **Update data** (`#srcInfo`) | `The store is empty.` **Go back to the built-in list** shows |
| Footer note | `Source: BuyFromAuction’s in-stock listings priced ₹50 to ₹1,59,300. The store is empty until your next Sync.` |

## Footer note (`#srcNote`)

| List | Text |
|---|---|
| Read from the shop by a Sync (`src.fullAt` is set) *(store only)* | `Source: BuyFromAuction’s in-stock listings priced ₹50 to ₹1,59,300, as read from the shop at your last Sync. Identical listings at the same price are grouped and shown as units. Discounts are measured against the site’s own regular price.` |
| Empty store | Above |
| Any other | The page's own text, as today |

## Detail panel check line (`#dCheck`) *(store only)*

It says when the list last read the listing, never that it checks it now.

| The listing | Text |
|---|---|
| In stock, list synced | `In stock when last read from the shop · 25 Dec, 12:20 am` |
| In stock, its price changed at the last Sync | `In stock · price changed to ₹1,200 (was ₹1,500) at the last Sync · 25 Dec, 12:20 am` |
| Found sold at a Sync this visit | `Sold out · found at the Sync of 25 Dec, 12:20 am` |
| In stock, built-in list | `From the built-in list of 23 Oct 2026 · click Sync to read the shop` |
| In stock, a CSV file | `From your own file · click Sync to read the shop` |

A sold listing's panel still says **Sold out** and offers no **Add to cart** (005 FR-018). Opening the panel sends nothing.

## Messages (toasts and the panel's status line)

| When | Text | Kind |
|---|---|---|
| A Sync ends well | `Synced: 1,980 in stock, 50 new, 40 sold, 20 repriced.` | notice |
| A Sync from the empty store ends well | `Synced: 6,123 in stock.` | notice |
| The classic **Full refresh** from the empty store ends well | `Full refresh done: 6,123 items in stock.` | notice |
| The shop returns no listings at all | `The shop returned no listings, so nothing was changed.` | error |
| The user cancels, or the tab is closed | `Stopped. Nothing was changed.` | notice |
| The read fails for another reason | `The read didn’t finish, so nothing was changed.` | notice |
| The shop refuses | `The shop is refusing requests, so nothing was changed. Try Sync again after 12:31 am.` | error, once per refusal |
| The shop sends its security check page | `The shop asked for a security check, so nothing was changed. Try Sync again after 12:31 am.` | error, once per refusal |
| Sync clicked during the wait | `The shop refused a moment ago. You can try Sync again after 12:31 am.` | error |
| Sync clicked while one runs here | `A Sync is already running.` | notice |
| Sync clicked while another tab reads | `Another tab with this list is reading the shop. This tab will take its result.` | notice |
| Sync clicked with no watcher tab answering | `Sync needs your Deal watcher tab, and it has stopped answering. Keep it open and try again.` | error |
| **Clear** done | `The store is empty. Click Sync to read the whole shop.` | notice |

**Which texts these replace**:
- The first row replaces today's `Whole shop re-read: …`. "Sold" counts every listing the read didn't return (R4).
- The two refusal rows replace today's `… so the list isn’t live for now. It will try again on its own.` The store still never tries to get round a security check (004 FR-010). It just no longer retries by itself either.

## What is gone

| Today | After |
|---|---|
| The bar `N new listing(s) fit your filters` with **Show them** | Never shown while the page is not in mode `off` |
| `Live from BuyFromAuction · checked 12 s ago`, `Updating from BuyFromAuction · 36% of the shop read …`, `Not live: …` | The header states above |
| `Live: the list keeps itself up to date with the shop.` in the Sync panel | The Sync panel text above |
| `Checking with the shop…`, `Couldn’t check with the shop just now`, `Not checked yet`, `checked 12 s ago` in the detail panel | The check lines above |
| The phase `Checking listings the read missed` | Gone, with the re-checks (R4) |
| `Source: … read live from the shop.` | The footer note above |
| The toast `It will try again on its own.` | The messages above |
| The classic warning `N product(s) changed while syncing and may be missing …` | Gone (R13) |

## What the page does at each moment

| Moment | The page |
|---|---|
| Opens | Reads the kept list, then draws once: the kept list, the built-in list or the empty store, within 2 s. Updates the **New since your last visit** flags and draws the categories and filters once. Sends nothing |
| Scrolls, searches, filters, sorts, opens an item, adds to cart | Draws what the user asked for. Sends nothing to the shop for listing data |
| Idle, or open for hours | Nothing |
| A watcher snapshot arrives | Nothing |
| A picture fails to load | Its card shows "No photo" in place; the **With a photo** counts follow (spec FR-002). Nothing else changes |
| The user clicks **Sync the whole shop** | The guards (R8), then the steps of [data-model §3](../data-model.md#3-a-sync-step-by-step). The results stay as they are until the end |
| A Sync ends well | One update; the search, filters and sort stay; the listing in view stays in view unless it left; the message; the header's new time |
| A Sync ends any other way | Nothing in the list changes (an empty store stays empty); the message says why |
| The user clicks **Clear the store**, then **Clear** | The list empties in one step; the empty store shows; the message. Sends nothing |
