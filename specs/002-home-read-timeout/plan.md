# Implementation Plan: Home-Page Reads That Don't Give Up at 15 Seconds

**Branch**: `002-home-read-timeout` (spec folder only; git is on `main` and no branch has been created; see [research R8](research.md#r8-which-copy-of-the-script-to-build-on)) | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-home-read-timeout/spec.md`, and the user's instruction for this plan: "make sure youa re only touching the part which i needed to change rest things are working fine for me."

## Summary

The home-page read fails at exactly 15 s because the watcher's own timer cancels it (`SETTINGS.homeTimeoutSec: 15`). A normal page load has no such timer, which is why opening the page by hand always works. The plan changes only the home-page read and the status text about it:

1. **Wait like a page load.** The limit goes from 15 s to 150 s. The shop's network gives up after 125 s with its own HTTP 524 page, so that page arrives before the watcher's limit does ([research R1](research.md#r1-the-time-limit-150-seconds)).
2. **Keep "newer" and "out of date" right when answers are slow.** Order answers, and date the Deals countdown, by when the shop started answering rather than by when the read started ([R3](research.md#r3-slow-answers-which-page-is-newer-and-how-old-a-copy-is)).
3. **Show where the time goes.** The status line gets a waiting count, the real pace, and why a read ended, including how much of the page arrived. It also shows the latest normal load of the home page, taken from the browser's own record of that load, with no request ([R2](research.md#r2-seeing-how-much-of-the-page-arrived), [R4](research.md#r4-timing-a-normal-page-load-without-making-one), [R5](research.md#r5-what-the-status-line-adds)).
4. **Story 3 is measured before anything is built.** Changing how the watcher asks, or using deals before the page has finished arriving, happens only if the peak measurements show a gap ([R6](research.md#r6-story-3-measure-first-change-only-on-a-measured-gap)).

One runtime file changes, `flash-sale-capture.js`, by about 60–80 lines in ten places, all listed below. Everything else in it stays as it is.

## Technical Context

**Language/Version**: JavaScript (ES2020 and later), in the single userscript `flash-sale-capture.js` (v2.9.0 → 2.9.1). No build step.

**Primary Dependencies**: none. Browser APIs only:

- already used: `fetch`, `AbortController`, `localStorage`;
- newly used: the response body's stream reader with `TextDecoder`, and the browser's record of the page load (`performance.getEntriesByType('navigation')`).

**Storage**: one new `localStorage` key, `bfaWatcher.loads.v1`: the last 10 normal loads of the home page, about 1 KB ([data-model §2](data-model.md#2-normal-page-load-new)). `bfaWatcher.v1`, `bfaWatcher.view.v1` and the other keys are unchanged.

**Testing**:

- **Regression**: the existing Node tests must pass unchanged: `node tests/read-home-page.test.js` and `node tests/keywords.test.js`. Both passed before the change, on Node 26.5.0, with G7 skipped.
- **Slow shop on demand**: `tests/slow-shop.js`, a new development-only stand-in on plain Node with no packages. The watcher is pasted into a `localhost` tab and run against it ([R9](research.md#r9-testing-without-waiting-for-a-busy-afternoon)).
- **Live**: in the shop tab at peak, following [quickstart.md](quickstart.md). The shop refuses requests from outside a browser (001 research R1).

**Target Platform**: desktop Chrome, which the user runs (Chrome 159 on macOS), as in 001. Tampermonkey or console paste.

**Project Type**: a single-file browser userscript.

**Performance Goals**:

- No home-page read is given up before the time limit (SC-002).
- A slow answer's deals reach the panel within 1 s of the page arriving (SC-003).
- The watcher's page arrives no more than 2 s or 20% later than a normal load's (SC-004).

**Constraints**:

- **Only what is needed** (the user's instruction): the touch list below is the whole change.
- **The internal `VERSION`** (`'2.1.0'`) must not change, because that resets the saved request styles ([R7](research.md#r7-what-must-not-change-and-the-version-number)).
- **Load on the shop**: no extra requests or downloads, no disguise, and nothing that gets around the shop's checks (FR-014).
- **Reads out at once**: still at most "… at a time" (FR-003).
- **The listings checks** keep their 30-second limit (FR-015).

**Scale/Scope**: ten places in one file, the README's home-page bullets, and one new development tool. One user, one browser.

**NEEDS CLARIFICATION**: none left after research. One question goes to the user before implementation, and it changes no design decision: build on `main` or on the phone-layout branch ([R8](research.md#r8-which-copy-of-the-script-to-build-on)).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template, so there are no ratified principles to check against. As in 001, this plan holds itself to the project's working rules. The user's instruction for this plan is one more gate.

| Working rule | Pre-design | Post-design |
|---|---|---|
| **Change only what this feature needs** (the user's instruction, 2026-12-10) | ✅ | ✅ The touch list is explicit and the "Not touched" list names everything else. No refactors. The internal `VERSION` is untouched. Story 3 waits for measurements. |
| One self-contained userscript, no dependencies, no build step | ✅ | ✅ The changes are in `flash-sale-capture.js`. `tests/slow-shop.js` is development-only, plain Node, with no packages, and is never loaded by the watcher. |
| Polite to the shop: one checking tab, back-off on refusals, nothing that gets around its protection | ✅ | ✅ Same requests, same pacing, same back-off. Waiting means fewer requests at peak, not more. Nothing is disguised (FR-014). |
| Plain-language UI text, and the panel's look kept | ✅ | ✅ Only status-line words and a tooltip change ([contracts](contracts/watcher-changes.md)). |
| Nothing personal in the public repo (it is served by GitHub Pages) | ✅ | ✅ Normal-load timings stay in the browser's `localStorage`. The stand-in serves the existing trimmed fixture. No new fixtures. |
| Pure logic testable in Node | ✅ | ✅ Nothing pure changes, so the reader and matching tests must still pass as they are. The changed code was already in the browser part, and it is checked with the stand-in. |

Gate result: **PASS**, before and after design. There are no violations, so Complexity Tracking is empty.

## What changes and what doesn't

### Touched in `flash-sale-capture.js`

Line numbers are on `main` (713139b). On `001-homepage-deals-feed` they move down by about 4 lines up to line 1519, and by up to about 70 lines after it.

| Part (line) | Change | For |
|---|---|---|
| Header `@version` (4) | 2.9.0 → 2.9.1 | So Tampermonkey sees an update ([R7](research.md#r7-what-must-not-change-and-the-version-number)) |
| `SETTINGS.homeTimeoutSec` (186) | 15 → 150; the comment says why | FR-001 |
| `homeFetch()` (787–813) | Reads the body chunk by chunk, counting bytes. When the limit is hit, it keeps the count and never a part of the page. | FR-008 |
| `homeTick()` (1148–1169) | Notes the read's start while the read is out, and removes it when the read ends. | FR-007 |
| `takeHomeRead()` (1173–1222) | Adds `at`, when the shop started answering. The streak, `homeNewest` and `homeLast` compare `at`. Keeps `bytes`. New `why` texts: no answer, incomplete, the shop timed out (504/524). | FR-004, FR-005, FR-008 |
| `homeFreshness()` (1224–1244) | `endAt` counts from `at`. The cross-check counts only listings found before the read started. | FR-006 |
| `renderStatus()` (2246–2278) | The title adds the copy spacing. The sub-line's tooltip adds the latest normal load. | FR-009, FR-010 |
| `homeTxt()` (2287–2294) | `reading… 23 s`, `2 reads out, oldest 41 s` | FR-007 |
| `BFA.home()` (2636) and `BFA.probeHome()` (2648–2689) | `home()` adds `normalLoads` and `outSince`. `probeHome()` prints a line per read, measures age from the first byte, and prints a table of normal loads. | FR-008, FR-010, FR-011 |
| Start-up (2864–2887) | Records this tab's own load of the home page in `bfaWatcher.loads.v1`. | FR-010 |

**Only if Story 3's gates fail** ([R6](research.md#r6-story-3-measure-first-change-only-on-a-measured-gap)):

- **Gate B, step 2**: `HOME_STYLES.you` (783) asks with `cache: 'no-cache'` instead of `cache: 'no-store'`.
- **Gate A**: an early-deals path in `homeFetch()` and `takeHomeRead()`.

### Other files

| File | Change |
|---|---|
| `README.md` | Only the home-page bullets that mention the 15-second limit, the "slow" texts and the probe (lines 23, 27, 32) get the new numbers and texts. |
| `tests/slow-shop.js` | **New**, development-only: the slow stand-in ([R9](research.md#r9-testing-without-waiting-for-a-busy-afternoon)). |
| `specs/001-homepage-deals-feed/spec.md`, `research.md` | One pointer line each: under FR-004 and R10, "changed by feature 002". Nothing else in 001's documents changes. |

### Not touched

- **The listings checks**: `fetchT`, `get`, `fetchProducts`, `VARIANTS`, `tick`, `requestTimeoutSec` (30 s), and the per-request page size.
- **What is done with a page**: `readHomePage`, `trimHomePage`, `homeIngest`, `ingest`, the matching rules and keyword watches.
- **Pacing and back-off**: `homeSchedule`, `homeNow`, `homeDelay`, `homeGap`, `homePar`, the refusal back-off, and the switch between ways of asking (`HOME_STYLES` too, unless Gate B calls for it).
- **The lists, the panel and alerts**: New listings, Matches, the filters and sorting, Big view, Browse store, Clear list, sound and pop-ups, Buy now, cart and checkout, and auto-cart (off).
- **Running in the background**: watch hours, the one-checking-tab lock, catch-up after a paused tab, Tampermonkey's 4-hourly reload, and sharing between tabs.
- **The internal `VERSION` (`'2.1.0'`)**.
- **The panel's look and layout**, including the phone layout on the 001 branch.
- **Other files**: `index.html`, `bfa-sync.js`, `data.json`, and the existing tests and fixtures.

## Project Structure

### Documentation (this feature)

```text
specs/002-home-read-timeout/
├── spec.md                  # Feature specification (page-load limit corrected to 125 s during planning)
├── plan.md                  # This file
├── research.md              # Phase 0: R1–R9, plus validation notes to fill in
├── data-model.md            # Phase 1: changed read fields, normal page load, state, settings
├── quickstart.md            # Phase 1: offline, slow stand-in, then live at peak
├── contracts/
│   └── watcher-changes.md   # Phase 1: status texts, BFA console changes, settings, storage, the stand-in's options
├── checklists/
│   └── requirements.md      # Spec quality checklist
└── tasks.md                 # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
flash-sale-capture.js        # the only runtime file that changes: the ten places listed above
README.md                    # the home-page bullets only
tests/
├── read-home-page.test.js   # unchanged; must still pass
├── keywords.test.js         # unchanged; must still pass
├── slow-shop.js             # NEW, development-only: a slow stand-in for the shop (node:http, no packages)
└── fixtures/                # unchanged; slow-shop.js serves home-saved.html
```

**Structure Decision**: keep the single-file userscript and its existing layout. The only new file is the development tool in `tests/`, next to the existing Node checks. `index.html` and `bfa-sync.js` are not touched.

## Design Overview

1. **One number fixes the failure; the rest keeps it honest.** Raising `homeTimeoutSec` alone stops the 15-second cut. But with slow answers, ordering and the out-of-date check measured from the read's start would go wrong, and the user would have no way to see where the time goes. The other changes cover exactly that, and nothing more.
2. **"When the shop started answering" replaces "when the read started"** wherever the watcher decides which page is newer or how old a copy is. Pacing still runs from start to start, as before.
3. **A read never passes on part of a page.** A read that hits the limit reports how much arrived and changes nothing in the panel. Story 3's early deals would be the only exception, and only if built.
4. **No new requests.** The normal-load comparison uses what the browser already measured when the page was opened.
5. **Order of work** for `/speckit-tasks`:
   - P1: the limit, `at`, and the out-of-date check, then quickstart step 2.
   - P2: status texts, bytes, normal loads and the probe, then step 3.
   - The slow stand-in comes first, because both depend on it.
   - Then the live steps 4–7 at peak.
   - Then Story 3, only if a gate fails.
   - README and the 001 pointer lines last.

## Complexity Tracking

No constitution violations to justify.
