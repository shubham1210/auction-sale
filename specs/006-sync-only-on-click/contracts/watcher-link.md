# Contract: Page ↔ Watcher Message Link, and What the Store May Ask the Shop

**No message changes, and the watcher isn't touched.** [Feature 004's contract](../../004-live-browse-store/contracts/watcher-link.md) still describes every message and the watcher's queue. What changes is which of them the page uses, and when, and the requests a Sync makes. This file says so, and gives the allow-list the tests check.

## Messages: who uses what

| Direction | Message | Feature 004 | This feature |
|---|---|---|---|
| page → watcher | `hello` | The page says it is here | Unchanged |
| watcher → page | `hello` (reply) | Starts the page's live mode | Unchanged: the page goes to mode `live`, meaning "Sync can read through the watcher". It starts no read |
| page → watcher | `fetch { id, url }` | Every read the store made | **Only during the steps of a Sync the user started** |
| watcher → page | `fetched { id, status, headers, body }` | The answer. `headers` carries `content-type`, `x-wp-total` and `x-wp-totalpages` (`flash-sale-capture.js` 1680–1682) | Unchanged. The Sync's count needs `x-wp-total` (R13) |
| page → watcher | `cancel { id }` | A check no longer needed | Unchanged. Sent when a Sync is cancelled |
| watcher → page | `shown { on }` | Whether the store is on screen | Unchanged. A Sync pauses while `on` is false (R10) |
| watcher → page | `live { rows, gone }` | Applied to the list within 5 s | **Ignored.** In mode `off` the page keeps it for the old banner, as before; in every other mode it is dropped |

The watcher keeps sending `live` after each of its checks, as it always has. Making it stop would mean changing the watcher, which this feature doesn't. The cost is one message per check, which the page ignores.

## What the store may ask the shop

The only requests the store sends for listing data. They all go through `fetch`, and only between the click on Sync and the end of the read. Every one asks about listings in stock only (FR-022).

| Step | Request | Stand-in `kind` |
|---|---|---|
| Connecting | `GET /wp-json/wc/store/v1/products?per_page=1&_fields=prices&stock_status=instock` | `full-read` |
| Counting (new) | `GET /wp-json/wc/store/v1/products?stock_status=instock&min_price=…&max_price=…&per_page=1&orderby=price&order=asc&before=…&date_column=date&_fields=id` | `full-read` |
| Reading pages | `GET /wp-json/wc/store/v1/products?stock_status=instock&min_price=…&max_price=…&per_page=100&orderby=price&order=asc&before=…&date_column=date&_fields=id,name,permalink,prices,images,attributes&page=n`, for `n` = the last page down to 1, one at a time | `full-read` |
| Reading publish dates | `GET /wp-json/wp/v2/product?include=…&per_page=…&orderby=include&_fields=id,date_gmt`, only for listings the read just returned whose date the list doesn't know | `dates` |

- **Gone**: the confirm step's `GET /wp-json/wc/store/v1/products?include=…&_fields=id,prices,is_in_stock,is_purchasable,attributes` (kind `store-check`). It never appears again (R4). `store-check` stays in `STORE_KINDS`, so the tests catch it if it does.
- **Before the click and after the end**: none of these. Tests count the kinds in `STORE_KINDS` in the stand-in's log and expect 0.
- **The shapes**: 100 per page as today. The changes are `orderby=price&order=asc` instead of `orderby=id&order=asc`, the descending page order, the one-at-a-time pacing, `stock_status=instock` on the connecting request, and the counting request.
- **Not store requests**, and unchanged:
  - the watcher's own `home`, `newest` and `watch-byid`;
  - the pictures on the cards;
  - the shop's own pages that open in a new tab (**Add to cart**, **View cart**, **Open listing in a new tab**).
- **Clear sends nothing.**

## Guards, in the order a click meets them

| # | Condition | Result | Request sent? |
|---|---|---|---|
| 1 | The watcher tab isn't answering (`liveOn()` is false) | The "Sync needs your Deal watcher tab" message | No |
| 2 | A read is already running in this tab | "A Sync is already running." | No |
| 3 | The back-off hasn't ended (`Date.now() < live.backoff.until`) | The wait message, with the clock time | No |
| 4 | Another tab holds the lease | "Another tab … will take its result"; `awaitUntil` is set | No |
| 5 | None of the above | The read starts | Yes |

Guard 3 keeps 004's rule that nothing is sent during a back-off (FR-010). Today it fails without a word.

## Refusals

| Answer | The page |
|---|---|
| 403, 429 or 503 | Sets the back-off (10 s doubling to 30 min, never sooner than the watcher's next try), and mode `notlive` with `refused`. The read ends with nothing applied. **No retry timer** |
| The same with the security check page's body | The same, with `challenge` |
| Success afterwards | Clears the back-off and returns to mode `live` |

The page still never tries to get round a security check (004 FR-010).
