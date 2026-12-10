# Contract: `bfa-sync.js` Additions

`bfa-sync.js` is loaded by the page, by the bookmark and by the Node tests (`require`). Everything existing keeps its behaviour. `BFASync.version` goes from `"1.1"` to `"1.2"`.

## `run(options)`: one new option

| Option | Type | Default | Meaning |
|---|---|---|---|
| `knownDates` | `Map<number, string>` | none | Publish dates the caller already has (`"YYYY-MM-DD…"`). Only IDs not in the map are looked up. Rows for known IDs get their date from the map. |

- Without `knownDates`, `run()` behaves exactly as in 1.1. That covers the bookmark, the console version and manual Sync.
- The return shape is unchanged: `{ rows: [{ id, t, s, r, u, img, pub }], total, syncedAt, warnings, mode }`.
- The live read also passes these existing options: `fetch`, `signal`, `concurrency: 1`, `retries: 0`, `timeoutMs: 600000`, `onProgress`, `minPrice`, `maxPrice`.

## `BFASync.live`: pure rules, no DOM and no network

Every function takes plain data and returns plain data, so `node tests/live-list.test.js` can check them. **Unit** below means one listing: `{ id, u, t, s, r, img, pub, ck, inStock }`, where `ck` is the time in ms the shop last confirmed it.

| Function | Returns | Rule |
|---|---|---|
| `newer(unit, news)` | boolean | `news.at > (unit.ck \|\| 0)`. Older news is ignored. |
| `fromRows(units, rows, at)` | `{ added, priced, back, seen }` | The watcher's `rows`, each with its own `row.at`, or a whole-list read's rows, which have none, with `at` = the read's start. A row's own `at` wins over the argument. `units` holds the listings in the list and also the ones that left (`inStock: false`, `ck` = when they left), so an old row can't bring back a sold listing. `added`: links not in `units`. `priced`: `[{ u, id, s, r, at }]`, a different `s` or `r`, if newer. `back`: listings that left and are in stock again, if newer. `seen`: `[{ u, at }]`, every listing the rows confirm in stock, if newer. Rows outside ₹50–₹1,59,300 are ignored, and so is a link seen twice. |
| `fromGone(units, gone)` | `[{ u, at }]` | A `gone` entry counts if its listing is in the list and the entry is newer than the listing's `ck`. |
| `byIdAnswer(askedIds, answer, at)` | `{ ok: boolean, inStock: Map<id, {s, r}>, sold: number[] }` | `ok` is false when `answer` holds any ID not asked for (the shop ignored the IDs); then nothing is sold. Otherwise, asked IDs missing from the answer are sold. Returned ones that are in stock and purchasable are in stock with their price. Returned ones that aren't are sold. |
| `afterFullRead(units, read, startedAt)` | `{ confirm: number[], drop: string[] }` | `read` is a `Set` of the read's IDs and links. Units in the list that are in neither, and not checked since `startedAt`. With an ID: to `confirm` by ID, at most 1,000. Without an ID: links to `drop`. |
| `backoffMs(streak, watcherUntil, now)` | ms to wait | `max(min(1800000, 10000 × 2^streak), watcherUntil - now, 0)`. |
| `visit(record, now)` | `{ record, cutoff }` | A new visit when `now - record.seen > 600000`: the cutoff becomes the old `seen`. No record: cutoff `now`. Otherwise the record is kept with `seen = now`. |

## Not changed

- `toCSV()`.
- The bookmark bridge (`bridge()`).
- `getJSON()`.
- `pool()`.
- `decode()`.
- `DEFAULTS`.
- The shape of the rows that `run()` returns.
