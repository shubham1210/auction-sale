---

description: "Task list for home-page reads that wait like a page load, in the deal watcher"
---

# Tasks: Home-Page Reads That Don't Give Up at 15 Seconds

**Input**: Design documents in `specs/002-home-read-timeout/`: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/watcher-changes.md](contracts/watcher-changes.md) and [quickstart.md](quickstart.md).

**Prerequisites**: read the "What changes and what doesn't" section of plan.md first, and **change nothing that it doesn't list**. That is the user's instruction for this feature: "make sure youa re only touching the part which i needed to change rest things are working fine for me." Research R1–R9 explain *why* each choice was made, so the tasks below only say *what* to do.

**Tests**: no new automated tests were asked for. The existing Node tests are the regression check (T002, T009, T032). Behaviour is checked with the slow stand-in from Phase 2, and by hand at peak, because the shop refuses requests from outside a browser (001 research R1).

**Organization**: tasks are grouped by user story. Almost all runtime work is in the single file `flash-sale-capture.js`, so tasks touching it run one after another. Only work in *other* files is marked [P].

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel: a different file, with no dependency on an unfinished task.
- **[Story]**: US1, US2 or US3 from spec.md.
- Paths are relative to the repository root, `/Users/58105/web/auction-sale/auction-sale/`.

## Path Conventions

- **Runtime**: the userscript `flash-sale-capture.js` at the root. Each task names the functions to change. Line numbers are on `main` (713139b) and are hints only; on the phone-layout branch they move down (plan.md).
- **Development tool**: `tests/slow-shop.js` (new).
- **Don't change** `index.html`, `bfa-sync.js`, `data.json`, `tests/read-home-page.test.js`, `tests/keywords.test.js` or `tests/fixtures/`.
- **Don't change** the internal `const VERSION = '2.1.0'` (line 657). Changing it resets the saved request styles (research R7).

---

## Phase 1: Setup

**Purpose**: build on the right copy of the script, and record the baseline.

- [X] T001 Settle which copy of the script to build on, and record the choice under R8 in `specs/002-home-read-timeout/research.md`.
  - **Ask the user** whether they run the phone layout or `main`. The phone layout is on branch `001-homepage-deals-feed` (commit d3f4bf7, not merged into `main`); `main` is commit 713139b. Don't guess:
    - building on `main` drops the phone layout at the next install;
    - building on the 001 branch brings the phone layout into `main` when this feature is merged.
  - **Create the branch** from the chosen commit, either `git switch -c 002-home-read-timeout 001-homepage-deals-feed` or `git switch -c 002-home-read-timeout main`.
  - The untracked `specs/002-home-read-timeout/`, `.specify/` and `.claude/` stay where they are; neither branch tracks them.
  - Don't commit or push until the user asks.
- [X] T002 On the new branch, before changing anything, run `node tests/read-home-page.test.js` and `node tests/keywords.test.js`.
  - Both must end with `all checks passed`, with G7 printing `skip`.
  - Note the result under "Validation notes" in `specs/002-home-read-timeout/research.md`, as the baseline.
  - If either fails, stop and tell the user: the failure doesn't come from this feature.

---

## Phase 2: Foundational (the slow stand-in)

**Purpose**: a local stand-in for a slow shop, so that every story can be checked without waiting for a busy afternoon (research R9).

**⚠️ CRITICAL**: each story's validation task (T010, T021, T028) needs this phase. The code tasks in Phase 3 may run alongside it, because they are in a different file.

- [X] T003 [P] Create `tests/slow-shop.js`. It is for development only: plain Node (`node:http`, `node:fs`, `node:path`), no packages, and never loaded by the watcher. Start the file with a comment that says so and points to `specs/002-home-read-timeout/quickstart.md`.
  - **Command line** (contracts/watcher-changes.md §6): `node tests/slow-shop.js [--wait S[,S…]] [--pause S] [--status N] [--new-every N] [--sold-after S] [--stale S] [--nav-wait S] [--port P]`.
    - Defaults: wait 0, pause 0, status 200, `--new-every` off, `--sold-after` off, stale 0, nav-wait 0, port 8787.
    - Seconds may be decimals.
    - An unknown option prints the usage line and exits with code 1.
  - **Page source**: read `tests/fixtures/home-saved.html` once, at start, from `path.join(__dirname, 'fixtures', 'home-saved.html')`.
  - **`GET /`**, with or without a query string (the watcher's `fresh` way adds `?_bfa=…`). There are two kinds of request:
    - **A page load** (request header `sec-fetch-mode: navigate`): wait `--nav-wait` seconds, then send the whole page with status 200. Page loads never use `--pause` or `--status`, and don't count as reads.
    - **A watcher read** (any other request): number it (n = 1, 2, …). Its wait is the next value in the `--wait` list, taken in turn: `waits[(n − 1) % waits.length]`. Remember when the first read arrived; `--sold-after` counts from then.
  - **Answering a read**, once its wait is over:
    - If `--status` isn't 200, answer with that status, `content-type: text/html`, and the body `<html><head><title>N: A timeout occurred</title></head><body>A timeout occurred</body></html>`, where N is the status.
    - Otherwise build the page (below) and send it with status 200 and `content-type: text/html; charset=UTF-8`.
    - With `--pause`, write the page up to and including the first occurrence of `elementor-widget-martfury-product-tabs-carousel`, wait `--pause` seconds, then write the rest. Without it, write the page in one go.
  - **Building the page**, at the moment it is sent, after the wait, as the shop does:
    - Replace `data-expire="<digits>"` with the whole seconds from now to the computer's next local midnight, plus `--stale`.
    - With `--new-every N`, on every read whose number is a multiple of N, replace every `5174425` with `9000000 + n`. The Hotwav Tab R9 Pro deal then appears under a new product number; all 9 occurrences of its number are inside Deals of the Day.
    - With `--sold-after S`, when the page is built S seconds or more after the first read arrived, replace `instock` with `outofstock` in the class of each `<li>` that has `post-5174425` (the original and its `slick-cloned` copy). For example: `html.replace(/(post-5174425\b[^"]*?)\binstock\b/g, '$1outofstock')`.
  - **`GET /wp-json/…`**: answer straight away with status 200, `content-type: application/json` and the body `[]`, so the listings check finds nothing and doesn't back off.
  - **Anything else**: 404, as plain text.
  - **Several at once**: each request is handled on its own with async waits, so 2 or 3 reads can be out at the same time. If the browser drops a request during a wait (`res.destroyed`), stop working on it quietly. Never crash.
  - **Output**: on start, one line with the address and the options, for example `Slow shop on http://localhost:8787/ · reads wait 40 s`. Then one line per answer, for example `16:20:05 read 3 · waited 40 s · 200 · 258649 bytes · countdown 27595 s`, or `16:20:09 page load · 200`.
- [X] T004 Check `tests/slow-shop.js` from a terminal, before using it with a browser. Start it in a second terminal as `node tests/slow-shop.js --wait 2`, then:
  - `curl -s -o /dev/null -w '%{http_code} %{time_starttransfer}\n' http://localhost:8787/` prints `200` and about `2.0`;
  - the same command with `-H 'sec-fetch-mode: navigate'` prints `200` and well under 1 s;
  - `curl -s http://localhost:8787/wp-json/wc/store/v1/products` prints `[]`;
  - `curl -s http://localhost:8787/ | grep -o 'data-expire="[0-9]*"'` shows about the seconds left until midnight, not `83433`.

  Then restart the stand-in with each of these options:
  - `--status 524`: curl prints `524`;
  - `--pause 3`: `time_starttransfer` is about 0, and `-w '%{time_total}'` is about 3 s;
  - `--new-every 1`: `curl -s http://localhost:8787/ | grep -c 9000001` is not 0.

  Fix `tests/slow-shop.js` until everything passes, then stop it with Ctrl+C.

**Checkpoint**: the stand-in produces a slow shop on demand.

---

## Phase 3: User Story 1 - A slow home page still reaches the panel (Priority: P1) 🎯 MVP

**Goal**: the watcher waits for the home page as a normal page load does, instead of giving up at 15 s. It uses a late answer exactly as it uses a quick one, and it still gets "newer" and "out of date" right.

**Independent Test**: quickstart step 2, against `node tests/slow-shop.js --wait 40`:
- the read waits, and the status says `Home page: nothing new … (answered in 40 s)`;
- DevTools shows the request for `/` as 200 after about 40 s, not as `(canceled)`;
- a new deal on a 40-second page raises an alert.

### Implementation for User Story 1

- [X] T005 [US1] In `SETTINGS` in `flash-sale-capture.js` (line 186), change `homeTimeoutSec: 15,     // give up on a home-page read after this long` to `homeTimeoutSec: 150,    // wait up to this long for a home-page read; the shop's network gives up first, after 125 s (HTTP 524)`.
  - Data model §4: "`homeTimeoutSec` | 15 | **150** | … It still covers the whole read."
  - Change nothing else in `SETTINGS`; `requestTimeoutSec: 30` stays.
- [X] T006 [US1] In `takeHomeRead()` in `flash-sale-capture.js` (line 1173), order answers by when the shop started answering (FR-005, research R3):
  - In the `read` object, add `at: r.ttfbMs != null ? r.t0 + r.ttfbMs : r.t0,` right after `started: r.t0,`. Data model §1: "`started + ttfbMs`, or `started` when the shop never answered"; rule: "`at ≥ started`".
  - In the same function, replace `read.started` with `read.at` in exactly these places:
    - `(test || read.started >= homeOkAt)`;
    - `homeBadAt = Math.max(homeBadAt, read.started)`;
    - `(test || read.started >= homeBadAt)`;
    - `homeOkAt = Math.max(homeOkAt, read.started)`;
    - `o === 'slow' && read.started >= homeOkAt`;
    - `const older = !test && read.started < homeNewest`;
    - `homeNewest = read.started`.
  - In `if (!homeLast || read.started >= homeLast.started || test)`, compare `read.at >= homeLast.at` instead.
  - Leave `homeIngest(page, read.started, …)` as it is: `ingest()` uses `started` only for the full check.
  - Update the comments on the `homeNewest` declaration and on the `homeOkAt, homeBadAt` declaration (lines 1099–1100), so they say these hold when the shop answered, not when the read started.
- [X] T007 [US1] In `homeFreshness()` in `flash-sale-capture.js` (line 1224), keep the out-of-date check right for slow answers (FR-006, research R3):
  - Change `read.endAt = read.started + read.expireSec * 1000;` to `read.endAt = read.at + read.expireSec * 1000;`. Data model §1: "`at + expireSec·1000` (was `started + …`)".
  - In the cross-check loop, add `f.t < read.started &&` before `read.started - f.t < 15 * 60000`. Data model §3: "Counts only listings the listings check found before the read started."
  - Update the comment above that loop to say "found in the 15 minutes before the read started".
  - Leave the rest of the function as it is.
- [X] T008 [US1] In `takeHomeRead()` in `flash-sale-capture.js`, in the `else if (st >= 500)` branch, set `read.why` to `` `the shop timed out (HTTP ${st})` `` when `st` is 504 or 524. Keep `` `the shop answered HTTP ${st}` `` for other statuses.
  - Data model §1: "`the shop timed out (HTTP 524)` | HTTP 504 or 524".
  - The outcome stays `slow`. HTTP 503 stays `refused`, in the earlier branch, which doesn't change.
- [X] T009 [US1] Run `node -e "require('./flash-sale-capture.js')"`, then `node tests/read-home-page.test.js` and `node tests/keywords.test.js`. The script must still load, and both tests must still print `all checks passed`.
- [X] T010 [US1] Check User Story 1 with the stand-in (quickstart step 2). Check only US1 here; the counting, pace and byte checks belong to US2. For each run, start the stand-in with the options shown, open `http://localhost:8787/` in Chrome, and paste the changed `flash-sale-capture.js` into the console. Confirm:
  - **`--wait 40`**: the status says `Home page: nothing new … (answered in 40 s)`. DevTools' Network panel shows `/` as 200 after about 40 s, never `(canceled)` at 15 s (FR-001, SC-002).
  - **`--wait 160`**: after 150 s, `no answer within 150 s`. The next read starts straight away, and the panel is unchanged (FR-004).
  - **`--wait 100 --status 524`**: `the shop timed out (HTTP 524)`, and the pace is kept (FR-004).
  - **`--wait 40 --new-every 3`**, with the keyword `hotwav` typed in Matches: a new Hotwav Tab R9 Pro listing reaches New listings and Matches, with the sound and the pop-up, within 1 s of the page arriving (FR-002, SC-003).
  - **`--wait 40,10 --sold-after 20`**, with **… at a time** set to 2: the deal leaves New listings as soon as the read that started first answers, at about 40 s. It must not wait one more read, until about 50 s (FR-005).
  - **The out-of-date sequence**, in one tab, without reloading it (FR-006, SC-008):
    1. `--wait 70` for 4 reads, then `--wait 1`: no "copy looks out of date" note appears.
    2. Then `--wait 1 --stale 180`: the status says `Home page copy looks about 3 min old`, and the note appears.

  Record the results under "Validation notes" in `specs/002-home-read-timeout/research.md`. Fix the US1 tasks until everything passes.
- [ ] T011 [US1] **Live, at peak** (by hand, 12:00–19:00 IST): run quickstart step 4 with the new `flash-sale-capture.js`, and record the results in `specs/002-home-read-timeout/research.md`.
  - Install the new version (Tampermonkey, or paste it into the shop tab) and let it run for 30 minutes.
  - Then check `BFA.home().recent`:
    - no read ends with `no answer within 15 s`;
    - reads fail only as `the shop timed out (HTTP 524)` or `no answer within 150 s`. For a 524, note how long the read took; about 125 s confirms research R1;
    - at least 95% are `ok` or `noDeals` while the home page also opens normally in another tab (SC-001).
  - Note `BFA.home().style`.
  - Record everything under "Validation notes" in `specs/002-home-read-timeout/research.md`.
  - If reads ever run past 150 s without a 524, raise `homeTimeoutSec` in `flash-sale-capture.js` to match, and update data-model §4, contracts §3 and research R1.

  This can be done on the same afternoon as T022.

**Checkpoint**: User Story 1 works on its own. This is the MVP: the 15-second failure is gone.

---

## Phase 4: User Story 2 - See where the time goes, next to a normal page load (Priority: P2)

**Goal**: the status line and the console show:
- how long the shop is taking;
- why a read ended, and how much of the page arrived;
- how long the latest normal load of the home page took.

**Independent Test**:
- Quickstart step 2 with `--wait 40` shows `reading… N s` counting up, and the copy spacing in the title.
- `--wait 5 --pause 200` ends as `page incomplete after 150 s (N KB arrived)`.
- Quickstart step 3 shows the normal load's time in the tooltip and in `BFA.home().normalLoads`.

### Implementation for User Story 2

- [X] T012 [US2] In `homeFetch()` in `flash-sale-capture.js` (line 787), replace `out.html = await res.text();` and `out.bytes = out.html.length;` with a loop that reads the body chunk by chunk (research R2):
  - When `res.body?.getReader` exists:
    - read with `const reader = res.body.getReader(), dec = new TextDecoder();`;
    - add each chunk's `value.byteLength` to `out.bytes`;
    - decode each chunk with `dec.decode(value, { stream: true })` into a local string;
    - only after the loop has ended, set `out.html` to that string plus `dec.decode()`.
  - When it doesn't exist, keep `out.html = await res.text(); out.bytes = out.html.length;`.
  - Data model §1 rules: "`bytes ≥ 0`" and "Only a read that has the whole page carries its `html`". When the time limit cuts the loop, the existing `catch` sets `aborted`, `out.bytes` keeps its count, and `out.html` stays `''`.
  - Keep `out.ms = Date.now() - t0;` after the body. Change nothing else in the function: not the ways of asking, the redirect check, the headers or the time limit.
- [X] T013 [US2] In `takeHomeRead()` in `flash-sale-capture.js`:
  - add `bytes: r.bytes ?? 0,` to the `read` object;
  - change the time-limit branch, `if (r.aborted) { … }`, so that `read.why` is:
    - `` `page incomplete after ${SETTINGS.homeTimeoutSec} s (${Math.round((r.bytes || 0) / 1024)} KB arrived)` `` when `r.ttfbMs != null`;
    - `` `no answer within ${SETTINGS.homeTimeoutSec} s` `` otherwise.

  Data model §1 table: "`no answer within 150 s` | the time limit, with `ttfbMs` null" and "`page incomplete after 150 s (180 KB arrived)` | the time limit, with `ttfbMs` set".
- [X] T014 [US2] Keep track of the reads in progress in `flash-sale-capture.js` (FR-007; data model §3: "The oldest gives `reading… N s`. Each read's start is removed when it ends."):
  - Next to the home-check `let` declarations (line 1098), add `const homeOut = [];` with the comment `// start times of the home-page reads in progress (the oldest gives "reading… N s")`.
  - In `homeTick()` (line 1148), after `const started = homeLastStart = Date.now(), streak = homeStreak;`, add `homeOut.push(started);`. At the start of its `finally` block, remove it: `const k = homeOut.indexOf(started); if (k >= 0) homeOut.splice(k, 1);`.
  - In `homeCatchUp()` (line 2810), where a read that never finished resets `homeInFlight = 0`, empty the list too: `homeOut.length = 0`. This is the only change to `homeCatchUp()`.
- [X] T015 [US2] Status text for reads in progress, and for how long ago an answer came, in `flash-sale-capture.js` (contracts §1.2):
  - In `homeTxt()` (line 2287), work out `const waited = homeOut.length ? Math.round((Date.now() - Math.min(...homeOut)) / 1000) : 0;` and use it in three cases:
    - the first read, still out: `` `Home page: reading… ${waited} s` ``;
    - one read out after an answer: `` `${t} · reading… ${waited} s` ``;
    - more than one read out: `` `${t} · ${homeInFlight} reads out, oldest ${waited} s` ``.
  - In `homeResultTxt()` (line 2295), in the two lines of the default branch, change `agoTxt(r.started)` to `agoTxt(r.started + (r.ms || 0))`. "2 s ago" then counts from when the page arrived (contract §1.2: `Home page: nothing new 2 s ago (answered in 38 s)`).
  - The status line already redraws every second (line 2887), so don't add a timer.
- [X] T016 [US2] Show the real pace in the status title, in `flash-sale-capture.js` (FR-009, data model §5):
  - Add `function homeCopyEverySec()` next to `homeTxt()`:
    - from `homeRecent`, take the reads whose `outcome` is `ok` or `noDeals`, with `ms != null` and no `test` flag;
    - keep their arrival times, `started + ms`, from the last 10 minutes, and sort them;
    - with fewer than 3, return `null`;
    - otherwise return, in seconds, the median of the gaps between consecutive arrivals. For an even count take the upper middle value, as `probeHome` does.
  - In `renderStatus()` (line 2268), build the bracket after `home page every … sec` from two optional parts, joined by `; `:
    - `` `${homePar()} at a time` `` when `homePar() > 1`, as today;
    - `` `a new copy about every ${Math.round(every)} s` `` when `every` is more than 1.25 × `homeGap() / 1000` and also more than 2 s longer than it. Data model §5: "shown … when it is more than 25% and more than 2 s longer than the start-to-start delay".
  - Expected titles (contracts §1.1): `Watching · home page every 5 sec (a new copy about every 32 s) · listings every 10 sec`, and `Watching · home page every 2.5 sec (2 at a time; a new copy about every 18 s) · listings every 10 sec`. With neither part, the title stays as it is today.
- [X] T017 [US2] Record each normal load of the home page in `flash-sale-capture.js` (FR-010, research R4, data model §2):
  - Next to the other storage keys (line 639), add `const LOADS = 'bfaWatcher.loads.v1';   // normal loads of the home page in this browser, newest first (BFA.home().normalLoads)`.
  - Right after `const store = …` (line 651), add `const normalLoads = () => …`. It returns the saved list from `localStorage` as an array, `[]` when the list is missing or unreadable, and never throws.
  - Add `function noteNormalLoad()`:
    - return unless `location.pathname === '/'`;
    - take `performance.getEntriesByType('navigation')[0]`, and keep it only if:
      - `type` is `navigate` or `reload` ("Other kinds of load (back/forward, prerender) aren't kept");
      - `transferSize > 0` ("only if the page came from the shop rather than the browser's cache");
      - `responseEnd > 0`;
    - build `{ at: Math.round(performance.timeOrigin + e.requestStart), ttfbMs: Math.round(first - e.requestStart), ms: Math.round(e.responseEnd - e.requestStart), type: e.type }`, with `first = e.finalResponseHeadersStart > 0 ? e.finalResponseHeadersStart : e.responseStart`;
    - put it at the front of the saved list, dropping any entry with the same `at` (in case the script is pasted twice), keep 10 at most ("a list, newest first, 10 at most"), and save it with the existing `store()`.
  - In the start-up block, call it once, just before `try { window.BFA.start(); }` (line 2883), as `try { noteNormalLoad(); } catch {}`, so it can never stop the watcher from starting. It makes no request.
- [X] T018 [US2] In `renderStatus()` in `flash-sale-capture.js` (line 2274), extend the tooltip on the sub-line (contracts §1.3). Join the parts that exist with ` · `:
  - keep `` `Last check at ${clock(status.last, true)}` `` when there has been a check;
  - when `normalLoads()[0]` exists, call it `nl` and add `` `normal home page load at ${clock(nl.at)}: the shop answered in ${secsTxt(nl.ttfbMs)}, the page in ${secsTxt(nl.ms)}` ``.

  For example: `Last check at 4:24:05 PM · normal home page load at 4:20 PM: the shop answered in 34 s, the page in 35 s`.
- [X] T019 [US2] In `BFA.home()` in `flash-sale-capture.js` (line 2636), add `normalLoads: normalLoads()` and `outSince: homeOut.length ? Math.min(...homeOut) : null` to the returned object (contracts §2). The reads in `last` and `recent` already carry `at` and `bytes`, from T006 and T013.
- [X] T020 [US2] In `BFA.probeHome()` in `flash-sale-capture.js` (line 2648), following contracts §2:
  - Count the reads (`total = SETTINGS.homeStyles.length * rounds`). After each `homeFetch`, print a line such as `[BFA watcher] probeHome 4 of 15 (you): HTTP 200 in 38.2 s`: the HTTP status, or `no answer`, or the error, with the seconds to one decimal.
  - Change `_endAt` from `r.t0 + page.expireSec * 1000` to `r.t0 + (r.ttfbMs ?? 0) + page.expireSec * 1000`, so `ageSec` counts from when the shop started answering.
  - After the two `console.table` calls, when `normalLoads()` isn't empty, print `[BFA watcher] latest normal loads of the home page in this browser:` followed by a `console.table` of up to 5 of them, with columns `at` (shown as `clock(x.at, true)`), `type`, `ttfbMs` and `ms`.
  - Change nothing else: not the rounds, the 5-second spacing, the columns or the rows it returns.
- [X] T021 [US2] Check User Story 2 against `tests/slow-shop.js` (quickstart steps 2 and 3), and record the results in `specs/002-home-read-timeout/research.md`. Confirm:
  - **`--wait 40`**:
    - the status counts up: `Home page: reading… 1 s`, `2 s`, and so on;
    - after 3 answers, the title adds `(a new copy about every 40 s)`, or a figure close to it;
    - right after an answer it says `nothing new 0 s ago (answered in 40 s)`, not "40 s ago";
    - `BFA.home().last` has `ttfbMs` about 40000, `at` about `started + 40000`, and `bytes` about the size of `tests/fixtures/home-saved.html`.
  - **`--wait 5 --pause 200`**: after 150 s, `page incomplete after 150 s (N KB arrived)`, where N is about the size of the part sent before the pause.
  - **`--wait 40`, with … at a time at 2**: `2 reads out, oldest N s`.
  - **Step 3**: start the stand-in with `--nav-wait 30 --wait 30`, load the page, and paste the script. Then:
    - `BFA.home().normalLoads[0]` has `ttfbMs` about 30000 and `type: 'navigate'`;
    - the tooltip shows the normal load;
    - `await BFA.probeHome({ rounds: 1 })` prints a line for each read and ends with the table of normal loads.

  Record the results under "Validation notes" in `specs/002-home-read-timeout/research.md`, fix the US2 tasks until everything passes, and run the Node tests again (as in T009).
- [ ] T022 [US2] **Live, at peak** (by hand): run quickstart step 5, and record the results in `specs/002-home-read-timeout/research.md`.
  - In the shop tab, run `await BFA.probeHome({ rounds: 5 })`.
  - Paste its tables, including the table of normal loads, under "Validation notes" in `specs/002-home-read-timeout/research.md`. Add `ms − ttfbMs` for each answered read; Gate A (T023) needs it.
  - Reload the home page once in another shop tab, and check that its time shows in the watcher's tooltip.

**Checkpoint**: User Stories 1 and 2 both work, and the user can see whether the shop or the watcher is the slow one.

---

## Phase 5: User Story 3 - Deals no later than a normal page load shows them (Priority: P3)

**Goal**: the watcher's page arrives no later than a normal load's, and deals are used as soon as their section arrives. **Measure first** (research R6): write code only if the measurements show a gap.

**Independent Test**: quickstart step 6, 10 side-by-side comparisons at peak, at least 9 of them within 2 s or 20%. If the early-deals path is built, also `node tests/slow-shop.js --wait 5 --pause 20` (SC-006).

### Gates (by hand, at peak)

- [ ] T023 [US3] **Gate A** (quickstart step 7): decide from the T011 and T022 numbers in `specs/002-home-read-timeout/research.md`.
  - If `ms − ttfbMs` is 1 s or less for at least 9 of 10 answered reads, write "Gate A passed: the page arrives in one go; FR-013 needs no code" under "Validation notes" in `specs/002-home-read-timeout/research.md`, and mark T027 and T028 as not needed.
  - Otherwise, do T027 and T028.
- [ ] T024 [US3] **Gate B** (quickstart step 6): compare ten reads with ten normal page loads at peak, and record the pairs in `specs/002-home-read-timeout/research.md`.
  - Ten times: when the status line shows `reading… 0 s` or `1 s`, reload the home page in a second shop tab.
  - Afterwards, compare each read's `ms` (in `BFA.home().recent`) with its page load (in `BFA.home().normalLoads`), and record the 10 pairs under "Validation notes".
  - If at least 9 pairs are within 2 s or 20%, whichever is larger, write "Gate B passed", and mark T025 and T026 as not needed. Otherwise, do T025.

### Only if Gate B fails

- [ ] T025 [US3] Gate B step 1, with no code; record the outcome in `specs/002-home-read-timeout/research.md`:
  - Run `BFA.home().style` in the shop tab.
  - If it isn't `you`, run `BFA.reset()`, wait for a few reads, and repeat T024.
  - Record the outcome in `specs/002-home-read-timeout/research.md`. If Gate B passes now, T026 is not needed.
- [ ] T026 [US3] Gate B step 2: in `HOME_STYLES` and `homeFetch()` in `flash-sale-capture.js`, ask the shop the way a normal reload does (`cache-control: max-age=0`; research R6).
  - In `HOME_STYLES` in `flash-sale-capture.js` (line 782), give `you` a cache mode: `you: { credentials: 'include', cache: 'no-cache' }`. `fresh` and `plain` keep `no-store`.
  - In `homeFetch()`, use `cache: how.cache || 'no-store'` instead of `cache: 'no-store'`.
  - Repeat T024. Then update §4 of contracts/watcher-changes.md to say this is now in effect, and add it to plan.md's touch list.
  - If Gate B still fails, record the measured gap in `specs/002-home-read-timeout/research.md` and stop. What is left is that the read is a script's request, which the watcher may not change (FR-014; Gate B step 3).

### Only if Gate A fails

- [ ] T027 [US3] Use deals as soon as their section arrives (FR-013, research R6), in `flash-sale-capture.js`:
  - **`homeFetch(style, onPart)`**: in the chunk loop from T012, once the text so far contains `elementor-widget-martfury-product-deals-carousel` followed later by `elementor-widget-martfury-product-tabs-carousel` (or by `</body>`), call `onPart(textSoFar)`. Call it once per read, before the rest of the page arrives.
  - **`homeTick()`**: pass an `onPart` that runs `readHomePage(text)`. If the result is `kind: 'home'` and has deals, it ingests **only the deals** (`others: []`) through `takeHomeRead()` and `homeIngest()`, and marks the read as partial.
  - **One "first read" status per read**: both halves of a read share it (001 research R8). Capture `!homeStarted` once per read and pass it to both ingests. That needs an optional `first` override on `homeIngest()`; it is the only change this path makes to `homeIngest()`.
  - **One out-of-date verdict per read**: call `homeFreshness()` only once, for the first half.
  - **A page that never finishes** still counts as `slow`, but the deals already taken stay. No other section is ever taken from part of a page.
  - Then add this path to plan.md's touch list.
- [ ] T028 [US3] Check T027 with `node tests/slow-shop.js --wait 5 --pause 20` (quickstart step 7, SC-006):
  - the deals reach New listings within 1 s of the first part arriving, about 20 s before the read ends;
  - the other sections are used when the page has finished;
  - on an empty panel, the first read's other sections are still the starting point, not news.

  Record the results under "Validation notes" in `specs/002-home-read-timeout/research.md`, then repeat T010 and T021.

**Checkpoint**: all three stories are done, or Story 3 is recorded as not needed.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T029 [P] Update the "Reading the home page" section of `README.md`, and only these bullets. Find them by their text: the line numbers differ on the phone-layout branch.
  - **The "… at a time" bullet**: replace "Each read still has its 15-second limit;" with "Each read waits up to 150 seconds for the shop, a little longer than the shop's network itself waits (125 seconds);".
  - **The status-line bullet**:
    - in the list of failure texts, replace "**slow: no answer within 15 s**" with "**no answer within 150 s**, **page incomplete after 150 s (… KB arrived)**, **the shop timed out (HTTP 524)**";
    - add: "While a read is out the line says `reading… 23 s`. When copies arrive less often than the box asks, the first line adds `(a new copy about every 32 s)`. Hover over the second line to see how long your last normal load of the home page took."
  - **The `BFA.probeHome` bullet**: add "It times reads past 15 seconds, prints a line as each read finishes, and ends with the times of your latest normal loads of the home page."
  - **The `BFA.home()` bullet**: say that it also shows `normalLoads`, and each read's `ttfbMs`, `at` and `bytes`.
- [X] T030 [P] Add one pointer line each to `specs/001-homepage-deals-feed/spec.md` and `specs/001-homepage-deals-feed/research.md`, and change nothing else in them:
  - under FR-004 in `specs/001-homepage-deals-feed/spec.md`: "*Changed by feature 002 (2026-12-10): the limit is now 150 seconds, longer than the shop's network's own 125 s ([002 FR-001](../002-home-read-timeout/spec.md)).*";
  - under R10 in `specs/001-homepage-deals-feed/research.md`: "- **Replaced** by [002 research R1](../002-home-read-timeout/research.md#r1-the-time-limit-150-seconds) on 2026-12-10: 150 s."
- [X] T031 In `flash-sale-capture.js` (line 4), change the header line `// @version      2.9.0` to `// @version      2.9.1` (research R7). Do **not** change `const VERSION = '2.1.0'` (line 657).
- [X] T032 Check that nothing else broke, and that nothing outside the touch list changed in `flash-sale-capture.js` or the rest of the repository:
  - Run `node -e "require('./flash-sale-capture.js')"`, `node tests/read-home-page.test.js` and `node tests/keywords.test.js`. All must pass, as in T002.
  - Read `git diff --stat` and `git diff -- flash-sale-capture.js`, and confirm that the only changes are these:
    - the `@version` line and `homeTimeoutSec`;
    - the `LOADS` key, `normalLoads()`, and `noteNormalLoad()` with its call at start-up;
    - `homeOut` and the two comments;
    - `homeFetch()`, `homeTick()`, `takeHomeRead()` and `homeFreshness()`;
    - `homeTxt()`, `homeResultTxt()`, `homeCopyEverySec()` and `renderStatus()`;
    - the one line in `homeCatchUp()`;
    - `BFA.home()` and `BFA.probeHome()`;
    - `HOME_STYLES` and `homeIngest()`, but only if T026 or T027 were done;
    - `README.md`, the new `tests/slow-shop.js`, and the two pointer lines in `specs/001-homepage-deals-feed/`.
  - Revert anything else. Note the check under "Validation notes" in `specs/002-home-read-timeout/research.md`.
- [ ] T033 Check that everything else works as before (quickstart step 8, by hand in the shop tab), and note the result in `specs/002-home-read-timeout/research.md`:
  - Matches, New listings and its filters, Big view and Browse store;
  - a keyword watch, Test alert, Check now and Clear list;
  - the listings checks, which still say `The shop is slow to answer` after 30 s;
  - the phone layout, as before, if the build is on the phone-layout copy.

  Note the result under "Validation notes" in `specs/002-home-read-timeout/research.md`.
- [X] T034 Fill in the rest of "Validation notes" in `specs/002-home-read-timeout/research.md` from tasks T010–T033. Leave the user a short summary: what changed, the peak numbers, and the results of Gates A and B. Don't commit or push unless the user asks.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 first, because it picks the branch that every later task works on. Then T002.
- **Foundational (Phase 2)**: T003 → T004. It is needed before each story's validation task (T010, T021 and T028). The code tasks of Phase 3 may run alongside it.
- **User Story 1 (Phase 3)**: after Phase 1. T005 → T006 → T007 → T008 → T009 → T010 (which also needs T004) → T011 (at peak).
- **User Story 2 (Phase 4)**: after T006 (`at`) and T008, since it changes the same functions. T012 → T013 → T014 → T015 → T016 → T017 → T018 → T019 → T020 → T021 (which needs T004) → T022 (at peak).
- **User Story 3 (Phase 5)**:
  - T023 needs T011 and T022. T024 needs US2's normal-load timing (T017–T019).
  - T025 → T026 only if Gate B fails. T027 → T028 only if Gate A fails.
- **Polish (Phase 6)**:
  - T029 and T030 any time after T020, once the final texts exist.
  - T031 any time.
  - T032 after all code tasks, T033 after T032, and T034 last.

### User Story Dependencies

- **US1 (P1)**: needs only Setup, plus Phase 2 for its validation. It is the MVP.
- **US2 (P2)**: builds on US1's `at` (T006) and the 504/524 text (T008) in `takeHomeRead()`. It can be tested on its own once US1 exists.
- **US3 (P3)**: needs the measurements from US1 and US2. Its code exists only if a gate fails.

### Within Each User Story

- Every task in `flash-sale-capture.js` runs in order, because it is one file.
- Each story ends with its check against the stand-in, then its live check at peak.

### Parallel Opportunities

- T003 (`tests/slow-shop.js`) can run alongside T005–T008 (`flash-sale-capture.js`).
- T029 (`README.md`) and T030 (`specs/001-homepage-deals-feed/`) can run alongside each other and any later task.
- The live tasks (T011, T022, T023, T024 and, if needed, T025–T026) need peak hours and the user's logged-in tab. Batch them into one afternoon.

---

## Parallel Example: Phase 2 alongside User Story 1

```bash
# Different files, together:
Task: "T003 [P] Create tests/slow-shop.js (a slow stand-in for the shop)"
Task: "T005 [US1] homeTimeoutSec 15 → 150 in flash-sale-capture.js"
# then, in flash-sale-capture.js, in order: T006 → T007 → T008 → T009

# Polish, different files, together:
Task: "T029 [P] The home-page bullets in README.md"
Task: "T030 [P] Pointer lines in specs/001-homepage-deals-feed/spec.md and research.md"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: pick the branch (T001) and record the baseline (T002).
2. Phase 2: the slow stand-in (T003–T004).
3. Phase 3: User Story 1 (T005–T010). **Stop and check** it against the stand-in.
4. T011, at peak. The 15-second failure is gone, and deals from slow pages reach the panel.

### Incremental Delivery

1. **The MVP (US1)**: if the user wants it before US2, do T031 early and ship it as 2.9.1.
2. **US2**: status texts, bytes, normal loads and the probe. Ship.
3. **US3**: run the gates at peak. Usually there is nothing to build; otherwise do T025–T028. Ship.
4. **Polish**: the README, the 001 pointers, the scope check and the unchanged-behaviour pass.

### Notes

- Change only what the tasks name. That follows the user's instruction, and plan.md's "Not touched" list.
- [P] tasks touch different files and have no unfinished dependency.
- Commit only when the user asks.
- Stop at any checkpoint to check a story on its own.
