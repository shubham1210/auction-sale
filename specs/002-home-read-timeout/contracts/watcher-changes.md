# Contract Changes: What the Watcher Shows and Exposes

This file lists only what changes from [001's contract](../../001-homepage-deals-feed/contracts/watcher-interfaces.md). Everything not listed here stays exactly as it is in v2.9.0:

- the panel's boxes, lists, notes, alerts and Buy now;
- [`readHomePage(html)`](../../001-homepage-deals-feed/contracts/home-page-reader.md) and its guarantees G1–G8.

## 1. Status line (001 §1.2)

### 1.1 Title

| Situation | Title |
|---|---|
| copies arrive at about the box's pace | unchanged: `Watching · home page every 5 sec · listings every 10 sec` |
| copies arrive less often ([research R5](../research.md#r5-what-the-status-line-adds)) | `Watching · home page every 5 sec (a new copy about every 32 s) · listings every 10 sec` |
| the same, with 2 at a time | `Watching · home page every 2.5 sec (2 at a time; a new copy about every 18 s) · listings every 10 sec` |

### 1.2 Home part of the sub-line

These rows change. The others (refused, security check page, no connection, out of date) stay as in 001.

| Home read | Text |
|---|---|
| the first read, still out | `Home page: reading… 23 s` |
| a read is out | `<the last answer's text> · reading… 23 s` |
| 2 or 3 reads out | `<the last answer's text> · 2 reads out, oldest 41 s` |
| `ok` | unchanged: `Home page: nothing new 2 s ago (answered in 38 s)`, or `Home page: 2 new deals 2 s ago (answered in 38 s)` |
| `slow`: the time limit, and nothing arrived | `Home page: no answer within 150 s; next read in 5 s`. After 3 or more in a row: `Home page slow: no answer within 150 s` |
| `slow`: the time limit, after part of the page arrived | `Home page: page incomplete after 150 s (180 KB arrived); next read in 5 s` |
| `slow`: HTTP 504 or 524 | `Home page: the shop timed out (HTTP 524); next read in 5 s` |

The seconds count up with the status line's existing once-a-second redraw.

### 1.3 Tooltip of the sub-line

`Last check at 4:24:05 PM` stays. When a normal load is recorded, it is followed by ` · normal home page load at 4:20 PM: the shop answered in 34 s, the page in 35 s`.

## 2. Console (`window.BFA`)

| Command | Change |
|---|---|
| `BFA.home()` | Adds `normalLoads`: newest first, up to 10 ([data-model §2](../data-model.md#2-normal-page-load-new)). Adds `outSince`: the start of the oldest read in progress, or `null`. Each read in `last` and `recent` adds `at` and `bytes`. |
| `BFA.probeHome({ rounds })` | Each read can now run up to 150 s. A line is printed for each read as it finishes, for example `[BFA watcher] probeHome 4 of 15 (you): HTTP 200 in 38.2 s`. `ageSec` is measured from when the shop started answering. After the two tables comes a table of the latest normal page loads. At worst a run takes 3 ways × `rounds` × 150 s. |
| `BFA.saveHome()` | Waits up to 150 s. No other change. |

## 3. Settings

`homeTimeoutSec: 150` (was 15). No other setting changes.

## 4. What the shop sees (001 §4)

Unchanged:

- the same requests, with the same headers;
- the same number of reads, one at a time by default;
- only the page itself is downloaded.

The one difference: a read stays open until the shop answers, instead of being dropped after 15 s.

Story 3's Gate B step 2 might change one more thing, but only if the measurements call for it ([research R6](../research.md#r6-story-3-measure-first-change-only-on-a-measured-gap)). The `you` way would then send `cache-control: max-age=0`, as a normal reload does, instead of `cache-control: no-cache` with `pragma: no-cache`.

## 5. Storage

One new key, `bfaWatcher.loads.v1` ([data-model §2](../data-model.md#2-normal-page-load-new)). All other keys are unchanged.

## 6. Development tool (not part of the watcher)

```sh
node tests/slow-shop.js [--wait S[,S…]] [--pause S] [--status N] [--new-every N] [--sold-after S] [--stale S] [--nav-wait S] [--port P]
```

See [research R9](../research.md#r9-testing-without-waiting-for-a-busy-afternoon). It prints the address to open, and one line for each request it answers.
