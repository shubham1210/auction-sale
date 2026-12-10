# Contract: Page ↔ Watcher Message Link

The page (`index.html`) and the watcher (`flash-sale-capture.js`) talk through `postMessage`. Every message carries `source` (`'bfa-finder'` from the page, `'bfa-watcher'` from the watcher) and `v: 1`. The page accepts messages only from `https://(www.)buyfromauction.in`. The watcher accepts them only from `FINDER_ORIGINS`. Both rules are unchanged.

## Unchanged messages

| Direction | Message | Meaning |
|---|---|---|
| page → watcher | `hello` | I'm here. The watcher replies `hello { reply: true }`, then `live`. |
| watcher → page | `hello` | Sent when the shop tab was opened by the page. |
| watcher → page | `live { rows, gone }` | After each check that changes Matches or New listings. `rows`: `[{ id, t, s, r, u, img, pub, at }]`. `gone`: `[{ u, at }]`. Same shape as today (`finderSnapshot()`). |

## Changed: `fetch`

| Direction | Message |
|---|---|
| page → watcher | `fetch { id, url }`, unchanged |
| watcher → page | `fetched { id, status, headers, body }` on an answer, or `fetched { id, status: 0, error }` on failure, both unchanged; **new**: `fetched { id, status: 0, paused: true, until }` |

**What changes in the watcher** (research R2):

- **Queued, not sent at once.** Requests go into a one-lane store queue, at most 300 long. When it is full, new requests get `{ status: 0, error: 'busy' }` at once.
- **When one is sent.** One store request at a time, and only when all four of these hold:
  - no listings check is running;
  - at least `requestGapMs` (1.5 s) has passed since the last request, the watcher's own listings request or the store's previous one;
  - the next check isn't due within 2 s, or within a fifth of "Check every" when that is shorter (so at fast speeds the store still gets the moment after a check);
  - the watcher isn't backing off.
- **During back-off.** Every queued request is answered `paused: true` with `until`, the time of the watcher's next try in ms. Nothing is sent to the shop.
- **`lastReq` isn't moved** by store requests.
- **Unchanged.** Allowed paths (`PROXY_PATH`), no cookies (`FETCH_OPTS`), the 30 s limit, and the headers passed back (`content-type`, `x-wp-total`, `x-wp-totalpages`).

## New: `cancel`

| Direction | Message | Meaning |
|---|---|---|
| page → watcher | `cancel { id }` | The page no longer needs request `id`. If it is still queued, it is dropped with no answer. If it has been sent, it finishes and its answer is ignored. |

The page sends `cancel` when `watchFetch`'s abort signal fires, for example when a check is no longer needed.

## New: `shown`

| Direction | Message | Meaning |
|---|---|---|
| watcher → page (store frame only) | `shown { on }` | Whether the Browse store is on screen: its tab is chosen, the panel isn't hidden, and the browser tab is visible. |

**When the watcher sends it** (only when the value changes, and once after the store frame's `hello`):
- `showTab()`;
- `setMin()`;
- the browser tab's `visibilitychange`.

**On the page**: on screen means `document.visibilityState === 'visible'` and the latest `shown.on !== false`. A page that never receives `shown` goes by visibility alone (research R7).

## Page side: `watchFetch(url, opts)`

Same signature as `fetch`, as today. Additions:

- **New option `waitShown`**: the request waits until the page is on screen before it is posted. It is used for the store's own reads, and its 60 s limit starts only when it is posted. Manual Sync doesn't use it.
- **A `paused` answer** rejects with an error carrying `paused: true` and `until`. The live code treats it as a refusal for its back-off, and nothing was sent.
- **On abort**, the page sends `cancel { id }`.
