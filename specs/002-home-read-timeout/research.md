# Research: Home-Page Reads That Don't Give Up at 15 Seconds

**Date**: 2026-12-10 · **Inputs**: [spec.md](spec.md); `flash-sale-capture.js` v2.9.0 on `main` (713139b); the request the user copied from DevTools; [001's research](../001-homepage-deals-feed/research.md); Cloudflare's Error 524 documentation; MDN's Resource and Navigation Timing pages.

**Scope rule for every decision below.** The user asked for changes only where this feature needs them: "make sure youa re only touching the part which i needed to change rest things are working fine for me." Each decision says what it touches. [plan.md](plan.md#what-changes-and-what-doesnt) lists everything else, which stays as it is.

## What the code does today

| Finding | Where (line on `main`) | What it means |
|---|---|---|
| The home-page read has its own 15-second timer that cancels the request. | `SETTINGS.homeTimeoutSec: 15` (186); `setTimeout(() => ctl.abort(), …)` in `homeFetch()` (796) | DevTools shows a request cancelled by the page as `net::ERR_ABORTED`. Every peak answer that takes longer than 15 s is thrown away. |
| The limit covers the whole page, not only the wait for the first byte. | `homeFetch()` awaits `res.text()` inside the limit | A page whose first byte comes at 14 s and last byte at 16 s is thrown away too. |
| A cut-off read already records whether the shop had started answering. | `out.ttfbMs` is set when `fetch()` resolves, before the body is read | Half of FR-008 is there already. How much of the page arrived is not recorded. |
| Overlapping answers are ordered by when each read *started*. | `homeOkAt`, `homeBadAt`, `homeNewest` and `homeLast` in `takeHomeRead()` (1189–1218) | With long waits in the shop's queue, the read that started first can carry the page the shop built last (R3). |
| The out-of-date check dates the Deals countdown from when the read started. | `read.endAt = read.started + read.expireSec * 1000` in `homeFreshness()` (1227) | A current page that queued 60 s looks 60 s old to every later read (R3). |
| The cross-check counts listings found at any time up to the answer. | `read.started - f.t < 15 * 60000` (1239) | During a 40 s read, a listing that arrived after the shop built the page counts against it (R3). |
| The status line already redraws every second. | `setInterval(() => { … renderStatus(); … }, 1000)` (2887) | A "reading… 23 s" count needs no new timer (R5). |
| `homeIngest(page, read.started, …)` hands the start time to `ingest()`, which uses it only for the full check. | `ingest()`: `full ? view.matches.filter((m) => (m.found \|\| 0) > started)` (1055) | Not affected. It stays as it is. |
| Changing the internal `VERSION` (`'2.1.0'`) resets the saved request styles. | 657–658 | This feature must not change it (R7). |
| After a refusal the watcher moves to the next way of asking, and stays on it until the internal version changes or `BFA.reset()` runs. | 1192–1196, 658, 2724 | The copied request had no cookie line. If the watcher is on `plain`, that calls for a measurement, not a code change (R6). |

## R1. The time limit: 150 seconds

- **Decision**: `SETTINGS.homeTimeoutSec` goes from 15 to **150**. As today, it covers the whole read, from sending the request to the last byte.
- **Rationale**:
  - The shop is behind Cloudflare (001 research). Cloudflare's Error 524 page says the error comes when "the origin did not provide an HTTP response before the default 125 seconds [Proxy Read Timeout]". The 524 can arrive about a second after that. Older translated pages still give 100 seconds; the English page is current. Enterprise plans can raise the limit to 6,000 seconds.
  - So at a busy moment a normal page load waits up to about 125 s for the shop. If the watcher waits 150 s, the shop's network ends a hung request first, with its own 524 page, and the watcher can say so ("the shop timed out"). The watcher's own limit then only ends two kinds of read: one that never ends at all, or a page still arriving 25 s after a 125-second wait.
  - 001 research R3 found that the shop sends the page in one go once it is built. 25 s for the rest of the page is plenty.
  - Waiting adds no load. A read the watcher gives up on usually still costs the shop the whole page, and the next read starts the wait again.
- **Cost, accepted in the spec**: with "… at a time" at 1, a read that never ends holds up the home-page check for up to 150 s. Today, at peak, the check gets nothing at all.
- **Alternatives considered**:
  - **15 s** (today): cuts every answer that takes longer, which at peak is every answer.
  - **30–60 s**: still cuts answers that a normal page load gets, because the shop's network waits up to 125 s.
  - **125 s**: ends at the same moment as the shop's 524, so the status couldn't say which side gave up.
  - **No limit**: a read that never ends would hold up the check for good. The catch-up guard in `homeCatchUp()`, `max(60 s, 4 × limit)`, needs a limit to work from.
  - **A limit that adapts to recent answer times**: there is no peak data yet to tune it with. Revisit it if the quickstart's measurements show 150 s is wrong.
- **Background tabs**: Chrome may run the limit's timer late in a hidden tab. That makes the wait longer, never shorter. The catch-up guard becomes 10 minutes (4 × 150 s) and is otherwise left as it is.
- **To confirm on the live shop** ([quickstart](quickstart.md) step 4): a read that ends with HTTP 524 after about 125 s, or reads that finish between 15 and 125 s. If reads ever run past 150 s without a 524, the shop's network has a longer limit (an Enterprise setting); raise `homeTimeoutSec` to match.
- **Source**: Cloudflare, *Error 524*, developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/, read 2026-12-10.

## R2. Seeing how much of the page arrived

- **Decision**: in `homeFetch()`:
  - keep `fetch()` with its `AbortController`;
  - keep `ttfbMs` as the time until `fetch()` resolves, which is when the shop's answer headers arrive;
  - read the body through `res.body.getReader()` with a streaming `TextDecoder`, adding each chunk's `byteLength` to `bytes`;
  - when the limit cuts the read, `bytes` says how much had arrived and `html` stays empty, so nothing ever reads part of a page;
  - when `res.body` is missing, fall back to `res.text()`.
- **Rationale**:
  - `fetch()` resolves once the headers are in, so `ttfbMs` already tells "the shop hadn't started answering" from "the page was still arriving".
  - Reading chunk by chunk is the only way to count what arrived before the cut. `res.text()` gives all or nothing.
  - A streaming UTF-8 `TextDecoder` produces the same text as `res.text()`, which always decodes as UTF-8.
  - It changes one function, and nothing that uses the page.
- **Note**: `bytes` now counts the page's bytes as received (after decompression) instead of characters. `BFA.probeHome()`'s `bytes` column shows the same, more exact figure.
- **Alternatives considered**:
  - **The browser's Resource Timing entry for each read**: the browser keeps 250 entries by default and the watcher makes thousands of requests a day, so entries stop being recorded unless the buffer is managed. That is more change than this needs.
  - **`XMLHttpRequest` progress events**: they would mean rewriting the request code.

## R3. Slow answers: which page is newer, and how old a copy is

- **What happens at peak**: a read waits in the shop's queue, then the shop builds the page and sends it. The Deals countdown (`data-expire`, the seconds to the shop's midnight) is written while the page is being built, at the end of that wait, not at its start.
  - Today `endAt = started + expire`. A read that queued 60 s gets an `endAt` 60 s too early. The smallest `endAt` seen becomes the baseline, so every later current page looks about 60 s old. Past `homeStaleSec` (60 s) that is a false "copy looks out of date" note, and the watcher stops taking stock and price changes from those pages (001's FR-006 handling).
  - Ordering has the same problem. With 2 or 3 at a time, the read that started first may carry the page the shop built last.
- **Decision**:
  - Each read gets `at`: when the shop started answering (`t0 + ttfbMs`). For a read the shop never answered, `at` is when the read started.
  - `takeHomeRead()` compares `at` instead of `started` for `homeOkAt`, `homeBadAt`, `homeNewest`, the slow streak and `homeLast`.
  - `homeFreshness()` works out `endAt = at + expire`.
  - The cross-check counts only listings the listings check found **before the read started** (`f.t < read.started`). A listing that arrived while the shop was building the page no longer counts against it.
- **Rationale**:
  - The page is built just before its first byte is sent, and the shop sends it in one go (001 R3). Between the countdown being written and the first byte there is only the rest of the build, a few seconds rather than the queue. A current page then looks at most a few seconds old, far under 60 s, while a saved copy still shows its full age.
  - Ordering by when the shop answered also suits refusals. If the shop refuses one read and then serves another, the later answer wins and the back-off ends.
  - The change is small and stays in two functions: the same comparisons, with a different time.
- **Alternatives considered**:
  - **Comparing `data-expire` values directly** (a smaller value was built later): exact for ordering, but only for pages with a Deals section, and only to the second.
  - **The `Date` answer header**: it counts in whole seconds, and it too is only the time the headers were sent.
  - **Keeping start times and raising `homeStaleSec`**: that would hide real saved copies.

## R4. Timing a normal page load without making one

- **Decision**: in every tab where the watcher runs, once when the script starts:
  - only if the tab is on the home page (`location.pathname === '/'`);
  - read the browser's own record of how the page loaded, `performance.getEntriesByType('navigation')[0]`;
  - keep it only if it was a load or reload (`type` is `navigate` or `reload`), and only if it came from the shop, not the browser's cache (`transferSize > 0`);
  - save `{ at, ttfbMs, ms, type }` at the front of a short list in `localStorage` (`bfaWatcher.loads.v1`, 10 at most), where:
    - `at` is `performance.timeOrigin + requestStart`;
    - `ttfbMs` runs from `requestStart` to the final page's headers: `finalResponseHeadersStart` where the browser has it and it isn't 0, otherwise `responseStart`;
    - `ms` runs from `requestStart` to `responseEnd`.

  The checking tab reads the list for the status line's tooltip, `BFA.home()` and `BFA.probeHome()`.
- **Rationale**:
  - The browser has already timed the load, so the watcher sends nothing (FR-010).
  - With Tampermonkey the script runs in every shop tab, so opening the home page in any of them adds a comparison. In a pasted tab it records that tab's own load.
  - `finalResponseHeadersStart` matters on sites that send a 103 Early Hints answer first. There, `responseStart` is the time of that early answer, not of the page (MDN, *finalResponseHeadersStart*).
  - `localStorage` is how the tabs already share data (the `bfaWatcher.*` keys), and nothing here needs to arrive instantly.
- **Note**: Tampermonkey's own reload of the watching tab every 4 hours is a real page load, so it is recorded too, as a `reload`.
- **Alternatives considered**:
  - **The watcher loading the page itself to compare**: that is a request of its own, which FR-010 rules out. Loading it in a frame would also run its scripts and fetch its pictures (FR-014).
  - **Messages between tabs (`BroadcastChannel`)**: nothing here needs to be instant.
- **Sources**: MDN, *PerformanceResourceTiming: finalResponseHeadersStart* and *firstInterimResponseStart*; Chromium, *103 Early Hints* (docs/early-hints.md).

## R5. What the status line adds

- **Decision**:
  - **Waiting time**: `homeTick()` notes each read's start while the read is out. `homeTxt()` shows `reading… 23 s`, or `2 reads out, oldest 41 s`. The existing once-a-second redraw keeps the number current.
  - **Real pace**: from the last 60 reads, take the arrival times (`started + ms`) of the answered ones in the last 10 minutes. With at least 3 of them, the median gap between arrivals is "a new copy about every N s". The title shows it when it is more than 25% and more than 2 s longer than the start-to-start delay: `Watching · home page every 5 sec (a new copy about every 32 s) · listings every 10 sec`.
  - **Why a read ended**, set in `takeHomeRead()`:
    - `no answer within 150 s`;
    - `page incomplete after 150 s (180 KB arrived)`;
    - `the shop timed out (HTTP 524)`, for HTTP 504 and 524.

    A good answer keeps today's `(answered in 38 s)`.
  - **Normal page load**: the tooltip on the status sub-line adds `normal home page load at 4:20 PM: the shop answered in 34 s, the page in 35 s`.
- **Rationale**: it is all words, in the places that already show the home page, with no new controls (FR-015). The margin of 25% and 2 s keeps the pace note from flickering when reads take about as long as the delay.
- **Alternatives considered**:
  - **A new status row, box or tab**: it would change the panel, which the user asked to keep.
  - **The normal load in the status text itself**: it would make every status line longer, for a comparison the user only makes now and then. The tooltip and the console are enough.

## R6. Story 3: measure first, change only on a measured gap

- **Decision**: no Story 3 code until the peak measurements in [quickstart.md](quickstart.md) steps 4–7. Two gates decide.
  - **Gate A, "the page arrives in pieces"**: if `ms − ttfbMs` is 1 s or less for at least 9 of 10 answered reads at peak, the page arrives in one go. Deals then already reach the panel within 1 s of their section arriving, so SC-006 holds and FR-013 needs no code. Otherwise, build the early-deals path described below.
  - **Gate B, "the watcher's page arrives later than a normal load's"**: if at least 9 of 10 side-by-side comparisons (SC-004) are within 2 s or 20%, FR-012 needs no change. Otherwise, work through these steps in order:
    1. Check `BFA.home().style`. If it isn't `you` (the watcher stays on whatever way it moved to after a refusal), run `BFA.reset()` to bring it back, and measure again. No code.
    2. The copied request shows `cache-control: no-cache` and `pragma: no-cache`, which the browser adds for `cache: 'no-store'`. A normal reload sends `cache-control: max-age=0`, which is what `cache: 'no-cache'` sends. Try `cache: 'no-cache'` for the `you` way only, and measure again. The out-of-date check still guards the copy.
    3. If neither closes the gap, what is left is that the read is a script's request, not a page load, and the watcher may not change that (FR-014). Record the gap and stop.
  - **The early-deals path, built only if Gate A fails**: in `homeFetch()`'s chunk loop, once the text holds the start of the section after Deals of the Day (or the end of the page), run `readHomePage()` on the text so far. If it is the shop's home page and has deals, pass those deals, and nothing else, through `takeHomeRead()` and the usual ingest, marked as part of a read. The whole page then follows as usual. Points to get right:
    - both halves of one read share its "first read" status (001 research R8) and its out-of-date verdict;
    - a page that never finishes counts as slow, but deals that already arrived stay (FR-013);
    - other sections are never taken from part of a page.
- **Rationale**: the user asked for changes only where needed. Story 3 itself says there is nothing to change if the read keeps up and the page arrives in one piece, which 001 R3 expected.
- **Alternatives considered**:
  - **Building early deals now**: more code in the read path, for a gain that may be zero.
  - **Changing how the watcher asks now**: it would change what the shop sees, without evidence that it helps.

## R7. What must not change, and the version number

- **Decision**:
  - The internal `VERSION` (`'2.1.0'`, line 657) stays as it is. Changing it resets `state.level` and `state.homeStyle`, and the watcher would forget which ways of asking work.
  - The header's `@version` goes from 2.9.0 to 2.9.1, so a Tampermonkey install that checks for updates sees the new copy. Tampermonkey only reads that line; it resets nothing.
  - Everything in plan.md's "Not touched" list stays as it is, including the listings checks and their 30-second limit.
- **Rationale**: the user's instruction. The regular checks' limit is also outside the spec (Assumptions).

## R8. Which copy of the script to build on

- **Facts**:
  - `main` (713139b) is what is checked out.
  - `001-homepage-deals-feed` (d3f4bf7, pushed) is `main` plus "a phone layout, chosen by the device", and is not merged into `main`.
  - That commit changes only the panel layout and the check for whether pop-ups work, none of the parts this feature touches.
- **Decision**: build on the copy the user actually runs.
  - If the phone layout is installed, branch from `001-homepage-deals-feed`. A build on `main` would drop the phone layout at the next install, and Tampermonkey would offer 2.9.1 as an update that removes it.
  - Otherwise, branch from `main`.

  **Decided by the user on 2026-12-10: build on the phone-layout branch.** Branch `002-home-read-timeout` was created from `001-homepage-deals-feed` at d3f4bf7. When this feature is merged into `main`, the phone layout goes in with it.

## R9. Testing without waiting for a busy afternoon

- **Decision**: add `tests/slow-shop.js`, a stand-in for a slow shop. It runs on plain Node with no packages, and it is a development tool only: the watcher never loads it.
  - It serves `tests/fixtures/home-saved.html` at `/`, and answers `[]` to the listings requests.
  - Page loads in the address bar are answered straight away, unless `--nav-wait` says otherwise. It tells them apart by the browser's `sec-fetch-mode: navigate` line. Only the watcher's reads wait.
  - It writes the countdown as the seconds to the next midnight **at the moment it builds the page**, after the wait, as the shop does. The out-of-date check therefore sees a current page.
  - Options:
    - `--wait 40`, or `--wait 40,10` taken in turn per read: seconds before the first byte.
    - `--pause 20`: send the page up to the end of Deals of the Day, then wait before sending the rest.
    - `--status 524`: answer with that status, and a short page, after the wait.
    - `--new-every 3`: every 3rd page lists the Hotwav Tab R9 Pro deal (id 5174425) under a new product number, so a new deal can be seen arriving.
    - `--sold-after 20`: pages built 20 s or more after the first read show that deal out of stock, to check which overlapping answer wins.
    - `--stale 180`: write the countdown as if the page had been built 180 s earlier, like a saved copy.
    - `--nav-wait 30`: make page loads wait too, to time a normal load.
    - `--port 8787`.
  - To use it: open `http://localhost:8787/` in Chrome and paste the watcher into the console. That tab's storage is separate from the shop's, so the real watcher's lists aren't touched.
- **Rationale**: the shop is slow only at peak, and it refuses requests from outside a browser (001 R1). The stand-in makes each slow case happen on demand, through the browser's own fetch code.
- **Alternatives considered**:
  - **A jsdom harness**, as 001 used: it needs packages, and its fetch and streams aren't the browser's.
  - **Testing only on the live shop at peak**: slow to repeat, and a 20-second pause can't be made to order.

## Validation notes

*To fill in during implementation.*

- **Baseline before any change** (T002; 2026-12-10; branch `002-home-read-timeout` at d3f4bf7; Node 26.5.0): `node tests/read-home-page.test.js` and `node tests/keywords.test.js` both print `all checks passed`, with G7 skipped. The script loads in Node.
- **Offline tests after the change** (T009, then T032 on the finished script): the script loads in Node and passes `node --check`. `node tests/read-home-page.test.js` and `node tests/keywords.test.js` both print `all checks passed`, with G7 skipped.
- **Stand-in checked from a terminal** (T004): every check passed with curl:
  - a 2-second read, and a page load answered at once;
  - `[]` for listings requests;
  - a countdown equal to the seconds left to midnight;
  - `--status 524`, `--pause 3`, `--new-every 1` and `--sold-after 0`;
  - an unknown option gives the usage line and exit code 1;
  - a read the client drops during its wait is logged as dropped and never answered.
- **How the browser checks were run**: the watcher, pasted into headless Chrome 159 (a throwaway profile, all `https://` requests blocked so nothing reached the real shop), running against `tests/slow-shop.js`. A scratch driver used the DevTools protocol to read `BFA.home()`, the panel's status line and the stored lists. It is not in the repository.
- **User Story 1 against the stand-in** (T010, quickstart step 2), 2026-12-10, **22 of 22 checks passed**:
  - `--wait 40`: the read waits and the page is used (answered in 40.0 s). Chrome saw no cancelled read, the stand-in saw no read dropped, and no read ended with "no answer within 15 s".
  - `--wait 1,160`: "no answer within 150 s"; the next read started 150.0 s after the slow one started, straight away; the panel kept its 11 listings. The one cancelled request Chrome saw is the watcher's own 150-second limit.
  - `--wait 100 --status 524`: "the shop timed out (HTTP 524)" after 100.0 s, also on the status line; no back-off (streak 0).
  - `--wait 40 --new-every 3`, with a Hotwav watch: the new deal (9000003) was at the top of New listings (from the home page) and reached Matches with its alert 1 ms after the 40-second page arrived.
  - `--wait 40,10 --sold-after 20`, 2 at a time: read 2 answered at +12.5 s with the deal in stock; read 1 answered at +40.0 s with it sold out. The deal left New listings at +40.1 s, before the next answer (+50.0 s). With the old start-time order, read 1's answer would have been treated as older and the deal would have stayed in stock.
  - The out-of-date sequence in one tab: four 70-second pages all aged 0 s; the fast pages after them aged 0 s with no out-of-date text; then a copy written 180 s stale was aged 180 s, flagged out of date, and the status line said "Home page copy looks about 3 min old".
- **User Story 2 against the stand-in** (T021, quickstart steps 2 and 3), 2026-12-10, **15 of 15 checks passed**:
  - `--wait 40`:
    - the status line counted up while the first read was out: `reading… 1 s` → `5 s` → `10 s`;
    - right after the answer it read `Home page: nothing new 0 s ago (answered in 40 s) · reading… 0 s`;
    - `BFA.home().last` had `ttfbMs` 40003, `at − started` 40003, and `bytes` 258649, the fixture's size;
    - after 3 answers the title read `Watching · home page every 5 sec (a new copy about every 40 s) · listings every 10 sec`.
  - `--wait 5 --pause 200`: "page incomplete after 150 s (88 KB arrived)", where 90046 bytes had arrived before the pause and `ttfbMs` was 5005. The status line said so, and nothing reached the lists.
  - `--wait 40` with 2 at a time: `… · 2 reads out, oldest 38 s`; `BFA.home()` had `inFlight` 2 and `outSince` set.
  - `--nav-wait 30 --wait 30`:
    - `BFA.home().normalLoads[0]` was `{ ttfbMs: 30009, ms: 30011, type: 'navigate' }`;
    - the tooltip read `Last check at 17:20:08 · normal home page load at 17:19: the shop answered in 30 s, the page in 30 s`;
    - the watcher's own read took 30.0 s, the same as the normal load;
    - `BFA.probeHome({ rounds: 1 })` printed `probeHome 1 of 3 (you): HTTP 200 in 30.0 s`, then 2 of 3 (fresh) and 3 of 3 (plain), and ended with the table of normal loads.
- **Regression and scope check** (T032), 2026-12-10:
  - All ten stand-in scenarios (US1 and US2) were run again against the finished script, version 2.9.1: **37 of 37 checks passed**, with no page errors. The only cancelled requests were the two cut on purpose by the 150-second limit.
  - `git diff` shows changes only in the places listed in plan.md:
    - in `flash-sale-capture.js`: the `@version` line, `homeTimeoutSec`, the `LOADS` key with `normalLoads()` and `noteNormalLoad()` and its call at start-up, the home-check declarations (`homeOut` and comments), `homeFetch()`, `homeTick()`, `takeHomeRead()`, `homeFreshness()`, `homeTxt()`, `homeCopyEverySec()`, `homeResultTxt()`, `renderStatus()`, one line in `homeCatchUp()`, `BFA.home()` and `BFA.probeHome()`;
    - the README's four home-page bullets, and the two pointer lines in 001's spec and research;
    - the new `tests/slow-shop.js`.
  - `index.html`, `bfa-sync.js`, `data.json`, the existing tests and fixtures, and the internal `VERSION` (`'2.1.0'`) are unchanged.
- **Still to do by the user, in the logged-in shop tab** (they need the live shop):
  - T011, T022–T024: the peak checks and gates (quickstart steps 4–7);
  - T025–T028: only if a gate fails;
  - T033: the unchanged-behaviour pass, including the phone layout on a phone.

  For each: outcomes of the last 60 reads; any HTTP 524, and how long it took; the way of asking in use; Gate A and Gate B results; normal page load times. Paste the `BFA.probeHome({ rounds: 5 })` tables here; 001's T011 can point to them.
- **First live sample** (part of T011): 2026-12-10, 18:09–18:16 IST, the user's shop tab. `homeTimeoutSec` was 150, so 2.9.1 was running, and the alert table came from 2.9.1's line 1572.
  - **8 reads, all `ok`**: first byte after 0.16–2.3 s, whole page after 0.2–2.5 s, 264 KB each. The shop was quick, so no read came near any limit and the 150-second change wasn't exercised. That needs a slow moment.
  - **Way of asking: `plain`** (no login, the plain address). The watcher had moved there after earlier refusals of `you` and `fresh`, and stays until `BFA.reset()`. That is also why the request the user copied had no cookie line.
  - **Saved copies**: ages 0, 33, 93, 20, 80, 140, 200 and 0 s. The shop served the same saved copy for up to about 3 minutes: the reads from 18:12 to 18:15 aged 20 → 80 → 140 → 200 s. Copies over 60 s count as out of date, so deals from them arrive late, and their stock and price changes aren't applied.
  - **One read a minute, not one every 5 s**: the reads were exactly 60 s apart (18:09:22, 18:10:22, …). The most likely cause is Chrome's throttling of timers in a tab that has been in the background for over 5 minutes (at most one wake-up a minute), unless the box was set to 60. 001 research R6 kept a timer in a Web Worker in reserve for this. It is outside this feature.
  - **Gate A, not decided**: `ms − ttfbMs` was 144, 210, 37, 33, 33, 1660, 86 and 89 ms, so 7 of 8 within 1 s. That is too few reads, and none at a slow moment.
  - **Gate B, not compared yet**: the only normal load (17:58:15, with the login) took 0.95 s to the first byte, at a different moment and in a different way from these reads.
  - **Next**: run `BFA.reset()` to return to `you`; keep the shop tab visible; repeat at peak.
