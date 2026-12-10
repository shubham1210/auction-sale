# Data Model: Home-Page Reads That Don't Give Up at 15 Seconds

This feature changes a few fields of feature 001's model and adds one small saved list. Anything not mentioned here is as in [001's data model](../001-homepage-deals-feed/data-model.md). All of it lives in the browser running `flash-sale-capture.js`.

## 1. Home-page read (001 §2): changed and added fields

| Field | Type | Change | Notes |
|---|---|---|---|
| `started` | ms timestamp | unchanged | When the read was sent. Pacing still counts from one start to the next. |
| `ttfbMs` | number \| null | unchanged, now relied on | Time until the shop started answering, meaning its answer headers arrived. `null` if it never did. |
| `at` | ms timestamp | **new** | `started + ttfbMs`, or `started` when the shop never answered. When the shop started answering; it stands in for when the shop built the page ([research R3](research.md#r3-slow-answers-which-page-is-newer-and-how-old-a-copy-is)). |
| `ms` | number \| null | unchanged | Time until the whole page had arrived. `null` when it didn't. |
| `bytes` | number | **new in the read** | Bytes of the page received. For a read that didn't finish, how much had arrived ([research R2](research.md#r2-seeing-how-much-of-the-page-arrived)). `homeFetch()` already had the field, but counted characters. |
| `outcome` | enum | values unchanged | `slow` now covers three endings, told apart by `why`. |
| `why` | string | **new wording** | One of the texts below, or one of 001's texts for the other outcomes. |
| `endAt` | ms \| null | **changed** | `at + expireSec·1000` (was `started + …`). |
| `ageSec` | number \| null | formula unchanged | Follows the new `endAt`. |

The new `why` texts for a `slow` read:

| `why` | When |
|---|---|
| `no answer within 150 s` | the time limit, with `ttfbMs` null |
| `page incomplete after 150 s (180 KB arrived)` | the time limit, with `ttfbMs` set |
| `the shop timed out (HTTP 524)` | HTTP 504 or 524 |

**Rules**:

- `at ≥ started`.
- When both are set, `ttfbMs ≤ ms`.
- `bytes ≥ 0`.
- Only a read that has the whole page carries its `html`. A read that ends early never passes part of a page on, unless Story 3's early-deals path is built ([research R6](research.md#r6-story-3-measure-first-change-only-on-a-measured-gap)).

**How a read ends**:

```text
 sent ─▶ waiting for the shop ─(answer headers: ttfbMs)─▶ page arriving ─(last byte: ms)─▶ answered
  │             │                                              │                             │
  │             └─(time limit)─▶ slow: no answer within 150 s   └─(time limit)─▶ slow: page   ├─▶ ok / noDeals
  │                                                                              incomplete   ├─▶ refused / notShop
  └─(no connection)─▶ offline                                                    (bytes)      └─▶ slow: the shop timed out (504/524),
                                                                                                    or another HTTP 5xx, as in 001
```

## 2. Normal page load (new)

The browser's own record of a load of the home page, in a tab where the watcher runs ([research R4](research.md#r4-timing-a-normal-page-load-without-making-one)). It is kept for comparison only and is never read for deals.

| Field | Type | Notes |
|---|---|---|
| `at` | ms timestamp | When the request for the page was sent (`timeOrigin + requestStart`). |
| `ttfbMs` | number | From then until the final page's headers: `finalResponseHeadersStart` when present and not 0, otherwise `responseStart`. |
| `ms` | number | From then until the last byte (`responseEnd`). |
| `type` | `'navigate'` \| `'reload'` | Other kinds of load (back/forward, prerender) aren't kept. |

**Saved** in `localStorage` as `bfaWatcher.loads.v1`: a list, newest first, 10 at most (about 1 KB).

- **Who writes it**: any tab, once, when the script starts there. Only if the tab is on the home page, and only if the page came from the shop rather than the browser's cache.
- **Who reads it**: the checking tab.
- Nothing else in storage changes.

## 3. Home-check state (001 §3): changed and added

| Field | Change | Notes |
|---|---|---|
| `homeNewest`, `homeOkAt`, `homeBadAt` | now hold `at` values | "Which answer is newer" now means "which one the shop answered later" (FR-005). |
| `homeLast` | chosen by `at` | The read the status line shows. |
| reads in progress | **new**: their start times | The oldest gives `reading… N s`. Each read's start is removed when it ends. |
| out-of-date cross-check (`behind`) | narrower | Counts only listings the listings check found before the read started. |

## 4. Settings (001 §4): changed

| Key | Was | Now | Notes |
|---|---|---|---|
| `homeTimeoutSec` | 15 | **150** | Longer than the shop network's 125 s, after which it answers HTTP 524, so the shop's own timeout page comes first ([research R1](research.md#r1-the-time-limit-150-seconds)). It still covers the whole read. |

The other keys keep their values. That includes `requestTimeoutSec: 30` for the listings checks, which this feature doesn't touch.

## 5. Shown, not stored

| Value | Worked out as | Shown as |
|---|---|---|
| Waiting time | now − the oldest start among the reads in progress | `reading… 23 s` |
| Copy spacing | the median gap between arrival times (`started + ms`) of answered reads (`ok`, `noDeals`) in the last 10 minutes, taken from the last 60 reads; needs at least 3 | `(a new copy about every 32 s)` in the title, when it is more than 25% and more than 2 s longer than the start-to-start delay |
