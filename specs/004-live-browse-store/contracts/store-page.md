# Contract: What the Store Page Shows

The user-visible behaviour and wording that changes in `index.html`. Everything else on the page is unchanged (spec FR-007, FR-015, FR-016). Times are shown in IST, in the same format as today's Sync line ("10 Dec, 6:42 pm"). "Ago" times show as "12 s", "3 min" or "2 h".

## Header line (`#sub`)

| Live state | Text |
|---|---|
| live | `Live from BuyFromAuction · checked 12 s ago` |
| live, reading in the background | `Live from BuyFromAuction · checked 12 s ago · rechecking the whole shop, 40%` |
| updating | `Updating from BuyFromAuction · 40% of the shop read · showing the list from 10 Dec, 2:02 pm` |
| notlive, refused | `Not live: the shop is refusing requests, trying again at 2:32 pm · showing the list from 10 Dec, 2:02 pm` |
| notlive, challenge | `Not live: the shop asked for a security check, trying again at 2:32 pm · showing the list from …` |
| notlive, offline | `Not live: no connection · showing the list from …` |
| notlive, watcher | `Not live: the Deal watcher tab stopped answering · showing the list from …` |
| notlive, files | `Not live: this page's files are out of step (upload index.html and bfa-sync.js together) · showing the list from …` |
| off | today's text, unchanged |

- "Showing the list from" uses the list's newest news time (`lastNews`). With only the built-in list, it reads `the built-in list of 23 Oct`.
- The page never says `Live` in any other state (FR-009).

## Footer, first paragraph (gains `id="srcNote"`)

- **live or updating**: `Source: BuyFromAuction's in-stock listings priced ₹50 to ₹1,59,300, read live from the shop. Identical listings at the same price are grouped and shown as units. Discounts are measured against the site's own regular price.`
- **off or notlive**: today's paragraph, unchanged.

The second paragraph, about market prices and categories, is unchanged.

## Cards

- **Sold**: a sold group's card gets the class `sold`, which dims the picture, and the badge `Sold out` (class `b sold`). Its price stays as last known. It stays in place until the next redraw the user starts (research R6).
- **Price change**: the card is redrawn in place with the new price, savings and discount sticker.
- **Badge**: while live, `Just added` reads `New since last visit` (research R9).

## Arrivals bar (reuses `#liveBar`)

- **While live**, the old "Your Deal watcher has seen … Update the list" banner never shows (FR-013). The bar shows instead when new listings fit the current filters and aren't on screen:
  - text: `3 new listings fit your filters` (`1 new listing fits your filters`);
  - button: `Show them`, which redraws the results and scrolls to the top.
- **Sorted Newest first and at the top** (within 200 px of the results' start): fitting arrivals go straight to the top of the grid instead, and the bar doesn't show.
- **Off or notlive**: today's banner, unchanged.

## Filters

While live, `Added in the last update` reads `New since your last visit`. Its count follows the visit rule (research R9). When nothing qualifies it is hidden, as today. All counts leave out sold groups right away.

## Detail panel

A check line goes under the badges (`#dCheck`, class `chk`):

| Situation | Text |
|---|---|
| checking | `Checking with the shop…` |
| checked, in stock | `In stock · checked with the shop 3 s ago` |
| price changed by the check | `In stock · price changed to ₹1,299 (was ₹1,499) · checked 3 s ago` |
| sold | badge `Sold out`, line `Sold · checked with the shop 3 s ago` |
| couldn't check | `Couldn't check with the shop just now · last checked 10 Dec, 2:02 pm` (or `· not checked yet`) |
| no ID yet | `Not checked yet: the first read of the shop is under way` |
| off | no line, as today |

- **Badges**: `Added in the last update` reads `New since your last visit` while live.
- **Unchanged**: **Open listing in a new tab** and **Live listing** stay as they are.

## Sync panel (`#syncPop`)

- **While live or updating**:
  - the info line reads: `Live: the list keeps itself up to date with the shop. Last full read 10 Dec, 2:02 pm.`;
  - the **Full refresh** button reads `Re-read the whole shop now`, and starts the live whole-list read;
  - **Sync new items** is hidden;
  - progress shows in the existing bar.
- **Off or notlive**: as today.
- **Update data (CSV)**: unchanged in every state.

## Toasts

- **While live**, routine updates show no toast, to avoid noise.
- **A finished read the user started**: `Whole shop re-read: 8,912 in stock, 41 new, 37 sold, 12 repriced.`
- **Going not live**: one toast with the reason, the first time only.
