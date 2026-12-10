# Data Model: A Live Browse Store

Phase 1 for [plan.md](plan.md). Everything here lives in the user's browser. Nothing is sent anywhere except read-only requests to the shop. Field names are the ones the code uses.

## 1. Item (a group of identical listings), extended

The page's existing item, one card, gains the fields marked **new**. Groups are still formed by title plus price (`gkey`).

| Field | Kind | Meaning | Rule |
|---|---|---|---|
| `t`, `s`, `r`, `c`, `u`, `us`, `img`, `pub`, `e`, `f`, `n`, `disc`, `save`, `gap`, `isNew` | as today | title, price, MRP, category, main link, all links, picture, publish date, market check, condition note, units, derived figures | unchanged |
| `ids` | **new** · number[] parallel to `us`, `0` where unknown | the shop's ID for each link | Filled by any answer that has the ID: a whole-list read, the watcher's snapshot or a check. Built-in and old synced lists start with none (R5). |
| `fs` | **new** · ms | when this browser first had the group, or when it last gained a new listing | Set on arrival. Drives "New since your last visit" (R9). |
| `ck` | **new** · ms | the latest time any of its listings was confirmed by the shop | Shown in the detail panel. Checks newer than 2 min (60 s for an opened item) are skipped (R5). |
| `sold` | **new** · boolean, in memory only | every listing in the group is sold | Set by a check, the watcher's `gone`, or a confirmed absence (R4). The card shows **Sold out**. The group is dropped at the next user-started redraw (R6). |
| `upd` | as today, new source while live | the "New since your last visit" flag | While live: `fs > visit cutoff`. Otherwise, as today. |

**Removal rule** (FR-011, R4): a listing leaves its group only if one of these happens:

- a well-formed by-ID answer leaves it out;
- the watcher's `gone` names it, with an `at` newer than the listing's `ck`;
- a complete whole-list read leaves it out and it has no ID.

A group whose last listing leaves becomes `sold`.

**Which news wins**: for each listing, the change with the newest time applies. A change older than the listing's `ck` is ignored. The time is the watcher row's `at`, the check's answer time, or the read's start time.

## 2. Stored list (IndexedDB `bfa-finder` › `kv` › `dataset`), extended

Same record: `{ rows, src, bv }`. Each packed row gets three trailing fields, so older lists still unpack:

```text
[t, s, r, c, u, img, n, f, pub, e, ex, upd,   ids, fs, ck]
                                                ^new: 12  13  14
```

- An older row without fields 12–14 unpacks with `ids` all `0`, `fs: 0` and `ck: 0`.
- `src` gets `kind: "live"` and `fullAt`, the start time of the last complete whole-list read.
- `bv` (the built-in version) works as today. A newer `data.json` still clears the stored list.

## 3. Live state (in memory)

```text
mode:      off | live | updating | notlive
reason:    '' | refused | challenge | offline | watcher | files   (only when notlive)
fullAt:    ms   start of the last complete whole-list read (from src)
lastNews:  ms   newest of: last check answer, last snapshot applied, fullAt
reading:   { done, total, startedAt } | null
backoff:   { streak, until } (R10: min(30 min, 10 s × 2^streak), and at least the watcher's until)
onScreen:  boolean (R7)
```

**How it changes** ("watcher" means `watchOn()` and `bfa-sync.js` with `live` present):

| From | Event | To |
|---|---|---|
| off | watcher connects and the files are in step | live if `fullAt` < 30 min ago; updating if no `fullAt` or older than 2 h; otherwise live, with a read due |
| live | on screen and `fullAt` > 30 min ago, holding the lease | live (reading in the background) |
| live / updating | whole-list read completes | live (`fullAt` = read start) |
| any | refusal, security check page or `paused` | notlive (refused or challenge); wait for `backoff.until` |
| notlive (refused) | backoff passes and a request succeeds | live / updating, as above |
| any | the watcher doesn't answer for 150 s | notlive (watcher); when no watcher is found again, today's offline behaviour |
| any | connection lost | notlive (offline); resumes when online |
| off | `bfa-sync.js` lacks `live` or `knownDates` | off, with reason files; Sync works as today |

`off` is today's page: built-in list or last sync, banner, Sync and bookmark.

## 4. Check queue (in the page)

```text
want:      Map id -> priority (0 = opened item, 1 = on screen)
tokens:    0–2, refilled at 6 a minute
inFlight:  at most one check request
```

- An ID is queued once it has been on screen 2 s, or when its item opens.
- It is skipped if its group's `ck` is newer than 2 min, or 60 s for an opened item.
- Up to 50 IDs go per request, opened item first.

## 5. Visit (`localStorage` `bfa-finder-visit`)

```json
{ "start": 1765361000000, "seen": 1765361420000, "cutoff": 1765274000000 }
```

- While on screen, `seen` is updated every 60 s.
- If the store comes on screen more than 10 min after `seen`, a new visit starts: `cutoff = seen`, `start = now`.
- With no record, the cutoff is `now`, so nothing is marked on a first run.

## 6. Read lease (`localStorage` `bfa-finder-lease`), and list revision

```json
{ "tab": "k3j9…", "until": 1765361460000 }
```

- A tab must hold the lease to start a whole-list read.
- It renews every 20 s while reading **and on screen**, and the lease is free once `until` has passed. A read paused off screen lets its lease lapse, so the tab in view can read; every request of a read checks the lease again, and a paused read that lost it stops (its tab adopts the other tab's result).
- A tab that adopts a newer list stops its own older read. `fullAt` never goes backwards.
- `bfa-finder-rev` holds a time, written after the list is saved. Other tabs reload and adopt the list (R8).

## 7. Watcher side: store queue (in memory, `flash-sale-capture.js`)

```text
storeQueue: [{ w, origin, id, url }]   at most 300
storeBusy:  boolean                    one store request out at a time
storeLast:  ms                         when the last store request went out
storeShown: boolean | null             last 'shown' value sent to the store frame
```

- A queued request is sent when all four of these hold:
  - `!running`;
  - `Date.now() - max(lastReq, storeLast) >= requestGapMs`, the gap after the watcher's last request or the store's own (`storeLast`, set when a store request goes out);
  - `!nextAt || nextAt - Date.now() > min(2000, intervalMs() / 5)`;
  - `blockedStreak === 0`.
- While `blockedStreak > 0`, queued requests are answered `paused` with `until: nextAt`.
- `cancel { id }` removes a queued request. Requests from closed windows are dropped.
- `lastReq` is never moved by a store request.

No new storage keys in the watcher, and `VERSION`, `bfaWatcher.v1` and `bfaWatcher.view.v1` are unchanged.
