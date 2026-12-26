# Data Model: What the Store Holds, and What Is Allowed to Change It

Nothing stored changes shape. One new value of `src.kind` marks an empty store. This feature changes who may write to the list, and when.

The entities are the spec's **kept list**, **a Sync** and **the list's time** ([spec.md](spec.md#key-entities-include-if-feature-involves-data)).

## 1. Stored data

| Where | Holds | Written by | Read by |
|---|---|---|---|
| IndexedDB `bfa-finder` › `dataset` | `{ rows, src, bv }`: the kept list. `rows` has the 16 fields of [005's data model](../005-store-layout-cart/data-model.md) (section 3). `src` describes where the list came from | All of these:<br>• the end of a Sync (once)<br>• **Clear**<br>• a CSV upload<br>• the classic Sync<br>• going back to the built-in list | Opening the store; a tab that takes another tab's read (R9) |
| `src.kind` | `builtin` · `file` · `live` · **`cleared`** (new) | As above | Opening, the header, **Update data** |
| `src.fullAt` | Milliseconds: when the last finished Sync **began**. This is **the list's time** the header and the detail panel show | The end of a Sync | The header, the detail panel's check line, the next opening |
| `src.graded` | `1` once a read has brought in the shop's grades | The end of a Sync | The Condition filter's rules (005 FR-013). **No longer decides whether to read at opening** |
| `src.gone` | Links found sold in the last 24 hours | The end of a Sync | `liveStart()`. Nothing brings old news in any more, so it no longer matters; kept as it is |
| localStorage `bfa-sync` | `{ lastAt, lastMode, fullAt, blocked, bv }` of the classic Sync | The classic Sync; **Clear** empties `lastAt`, `lastMode` and `fullAt`, and keeps `blocked` | `setSub()`, `syncInfo()`, `syncSince()` |
| localStorage `bfa-saved` | The saved items' keys | The hearts | The hearts, **Saved**. **Clear doesn't touch it** (FR-018) |
| localStorage `bfa-finder-lease` | `{ tab, until }`: which tab is reading | A Sync | A Sync |
| localStorage `bfa-finder-rev` | A time stamp: "a tab finished a read" | The end of a Sync | The `storage` listener (R9) |
| localStorage `bfa-finder-visit` | `{ start, seen, cutoff }`: the visit record for **New since your last visit** | `liveVisit()` | `liveVisit()` |

**What changes in storage**:
- The list is saved once, at the end of a Sync, instead of every 30 seconds after any change.
- **Clear** saves an empty list that opening respects (below).
- A list kept by 004 or 005 loads unchanged.

### The empty store (after **Clear**)

```text
dataset = { rows: [], src: { kind: "cleared", name: "Empty store", at: <ms> }, bv: <built-in export date> }
```

**Opening** reads the dataset **before the first draw**, then draws once:

| Dataset | Opening shows |
|---|---|
| `src.kind` is `cleared` | The empty store. A newer built-in export doesn't replace it |
| `rows` not empty, `bv` is an older export than the built-in | The built-in list, and today's message about earlier uploads |
| `rows` not empty | The kept list |
| None, or unreadable | The built-in list |

**The empty store ends** when one of these happens:
- a Sync finishes;
- a CSV upload in **Update data**;
- **Go back to the built-in list**.

A Sync that doesn't finish leaves it empty (FR-021).

**The list's time** is, in this order:
1. none, when the store is empty;
2. else `src.fullAt`;
3. else the classic Sync's `bfa-sync.lastAt`;
4. else (for the built-in list) its `asOf` date.

A CSV upload has no time and shows its file name, as today.

## 2. The `live` object (in memory)

| Field | Before | After |
|---|---|---|
| `mode` | `off` · `live` · `updating` · `notlive` | `off` · `live` · `notlive`. `live` now means "connected, so Sync can read through the watcher". `updating` goes |
| `reason` | `refused` · `challenge` · `offline` · `watcher` · `files` | Same. `files` now also means "`bfa-sync.js` older than 1.4" (R13) |
| `fullAt` | The last complete read's start | Same: the list's time. **Clear** sets it to 0, so the next Sync counts as a first one |
| `reading` | `{ done, total, startedAt }` or `null` | `{ done, total, startedAt, phase, price, paused }` or `null` |
| `backoff`, `refusedAt`, `told`, `goneSince`, `open`, `cutoff`, `readCtl` | | Same |
| `quiet` | | **New.** `true` while a read's results are put into the list: `replaceCard()` and `dropCard()` do nothing, and the one redraw follows |
| `awaitUntil` | | **New.** Milliseconds. Set when the user clicked Sync while another tab was reading: this tab takes that read's result until then |
| `lastNews`, `snapAt`, `want`, `inCheck`, `tokens`, `checking`, `failAt`, `pending`, `countT`, `saveT`, `retryT` | Used by the automatic readers and the re-checks | **Removed** |

## 3. A Sync, step by step

A Sync starts only from the click on **Sync the whole shop** (or its keyboard use). Every step before **Applying** changes nothing the user can see in the results.

```text
click
  └─ Guards ──────────────► turned away, with a message: no watcher tab · already reading ·
        │                    shop refused a moment ago (says when) · another tab holds the lease
        ▼
  Connecting ──► Counting ──► Reading pages, most expensive first ──► Reading publish dates ──► Applying ──► Done
        │                                                                                    (one synchronous
        │                                                                                     step, then one redraw)
        └──── Paused when the store is off screen (resumes on screen) ────┘
        any step: Cancel · connection lost · refusal · security check page · incomplete answer ·
                  no listings at all
                  └──► Ended: nothing applied, a message says why, the list is as it was
```

| Step | What it does | Request kinds (stand-in) | The list |
|---|---|---|---|
| Guards | Checks the watcher tab, the read in progress, the refusal wait and the lease | none | unchanged |
| Connecting | `BFASync.run`: one in-stock listing's prices, for the currency's minor unit | `full-read` | unchanged |
| Counting | `BFASync.run`: the number of in-stock listings in the price range (`x-wp-total`) | `full-read` | unchanged |
| Reading pages | `BFASync.run`: the list sorted by price, cheapest first, read **from the last page to the first**, one at a time. The progress gives the price reached (R13) | `full-read` | unchanged |
| Reading publish dates | `BFASync.run`: dates for listings the list didn't already have. After **Clear**, that is all of them | `dates` | unchanged |
| Applying | Quietly, with no awaits: IDs, grades, new listings, price changes, checked times, and **every listing the read didn't return, marked sold** (R4); then the date range | none | **changed here, and only here** |
| Redraw | `liveRedraw()`: results, count, categories, filters, the open panel | none | the screen follows the list |
| Saving | `liveSaveNow(true)` | none | stored |

**Ended** is the same for every failure: no step after it runs, and `live.reading` is cleared. A refusal or a security check page also sets `backoff`, and mode `notlive` with its reason (R8). A cancel doesn't.

A read that returns **no listings at all** ends the same way, with its own message (R4).

There is no **Confirming** step any more. The read is the only truth (FR-022).

## 4. Clear, step by step

```text
click "Clear the store"
  └─ ask in the panel: "Remove all N listings …? Your saved items stay. …"   [Clear] [Keep]
        ├─ Keep ──► nothing changes
        └─ Clear ─► list emptied · live.fullAt = 0 · bfa-sync lastAt/lastMode/fullAt emptied ·
                    dataset saved as { rows: [], src: { kind: "cleared" } } · message
```

- **Offered** only when the store has listings and no read runs.
- **Sends** nothing to the shop, and starts no Sync.
- **Leaves** `bfa-saved`, the visit record and the lease as they are.

## 5. What may change the list

| Writer | After this feature | Why |
|---|---|---|
| The end of a Sync (**Applying**) | ✅ The one writer of shop data | FR-002, FR-008, FR-022 |
| **Clear** | ✅ Empties it, after the user confirms | FR-018, FR-019 |
| The user's search, filters, categories, sort and **Show more** | ✅ They redraw the same list | FR-002 |
| **Update data** (CSV), back to the built-in list | ✅ `setItems()`, as today | FR-002 |
| The classic Sync (no watcher tab, or files out of step) | ✅ Unchanged, except after **Clear**: it reads the whole shop and marks nothing new | Spec, FR-017, FR-020 |
| Another tab's finished read | ✅ Only in a tab where the user clicked Sync meanwhile (`awaitUntil`) | FR-010 |
| Another tab's **Clear** | ❌ Not until this tab is next opened | FR-004 |
| **Add to cart** | Card state only (the button), never the list | 005 |
| The watcher's snapshots | ❌ Kept for the old banner only in mode `off`, never applied | FR-003 |
| Checks of cards on screen, of the opened item, of listings a read missed | ❌ Gone | FR-001, FR-005, FR-022 |
| The 30-minute read, and the read at opening for grades | ❌ Gone | FR-001, FR-012 |
| The delayed redraw of categories and filters | ❌ Gone | FR-002 |
| A new visit starting (`liveVisit()`) | Flags only; no redraw after opening | FR-002 |

## 6. What the header says is a function of this state

The first row that matches wins.

| Inputs | State shown ([contracts/store-page.md](contracts/store-page.md#header-line-sub)) |
|---|---|
| `reading` is set, `paused` false | Syncing, with phase and progress |
| `reading` is set, `paused` true | Syncing, paused |
| `mode` is `notlive` | The reason, with the list's time ("the empty store" when cleared) and "unchanged" |
| `src.kind` is `cleared` | Empty store (every mode, including `off`) |
| `mode` is `off` | Today's text, unchanged |
| Otherwise, list from the built-in export | Built-in list |
| Otherwise, `src.fullAt` or the classic `lastAt` | Synced at that time |
| Otherwise (a CSV file or older deltas) | Today's text for them |
