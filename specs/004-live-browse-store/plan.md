# Implementation Plan: A Live Browse Store

**Branch**: `004-live-browse-store` (spec folder only; git is on `002-home-read-timeout` and no branch has been created; see [research R13](research.md#r13-what-must-not-change-versions-and-which-copy-to-build-on)) | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/004-live-browse-store/spec.md`. The spec's clarifications of 2026-12-10 apply:
- no condition grade;
- tests on a stand-in first, then on the real shop;
- a test profile that is never logged in;
- the real shop only when the user starts the run.

The user's standing instruction is to touch only what needs to change.

## Summary

Clearance finder keeps its look and its filtering. Only the list under it becomes live. The page keeps the shop's whole in-stock list in the browser, filters it locally as today, and keeps it current from three sources, cheapest first:

1. **What the watcher already sees.** The `live` snapshot after each check is applied automatically and in place, instead of through the **Update the list** banner, which reset the filters ([research R6](research.md#r6-applying-changes-without-moving-the-view)).
2. **What the user looks at.** Cards on screen for 2 s, and the item opened, are checked with the shop by ID, at most 6 requests a minute ([R5](research.md#r5-checking-what-is-on-screen-and-the-item-opened)).
3. **A whole-list read** when the last complete one is over 30 minutes old. It reuses Sync's reader and asks for publish dates only for new listings ([R3](research.md#r3-the-whole-list-read)). A listing missing from the read leaves only once the shop confirms it by ID ([R4](research.md#r4-removing-a-listing-only-on-the-shops-word)).

**How the store's reads are kept polite**:
- Every store read goes through the watcher ([R1](research.md#r1-every-store-read-goes-through-the-watcher)). Its new one-lane queue sends them only between its own checks, and never while it backs off ([R2](research.md#r2-keeping-the-stores-reads-behind-the-watchers)).
- The store reads nothing of its own while it isn't on screen ([R7](research.md#r7-knowing-whether-the-store-is-on-screen)).
- Two tabs share one whole-list read ([R8](research.md#r8-one-whole-list-read-across-tabs)).

**What the user sees**:
- The header says how live the list is.
- Sold cards are marked in place.
- New listings come in at the top, or behind a bar, without moving the view.
- **Added in the last update** becomes **New since your last visit** ([R9](research.md#r9-new-since-your-last-visit), [R10](research.md#r10-saying-how-live-the-list-is-and-backing-off)).

**Where the work goes**: mostly into the page (`index.html`); a small, pure part into `bfa-sync.js`; and about 45 lines in four places in the watcher. Tests:
- Node for the pure rules;
- Playwright in the installed Chrome, against a stand-in shop that requests are routed to, with no test hooks in the runtime code;
- the real shop by hand, in a profile that is never logged in ([R12](research.md#r12-testing-playwright-against-a-stand-in-first-the-real-shop-by-hand)).

## Technical Context

**Language/Version**: JavaScript (ES2020 and later). No build step. It is spread over:
- the inline script in `index.html`;
- `bfa-sync.js`, a UMD-style file loaded by the page and by Node;
- the userscript `flash-sale-capture.js` (v2.9.1 → 2.10.0).

The tests use Node 26.5.0.

**Primary Dependencies**: none at runtime. Browser APIs:
- already used: `postMessage`, IndexedDB, `localStorage`, `fetch`;
- newly used by the page: `IntersectionObserver` (feature-checked; without it, no on-screen checks), and the `storage` event.

For development only, `@playwright/test`, in `tests/browser/` with its own `package.json`. It drives the installed Google Chrome (`channel: 'chrome'`), so no browser is downloaded.

**Storage** ([data-model](data-model.md)):
- IndexedDB `bfa-finder` › `dataset`: three trailing fields per row (`ids`, `fs`, `ck`), still readable by the old format.
- New `localStorage` keys in the page's address: `bfa-finder-visit`, `bfa-finder-lease` and `bfa-finder-rev`.
- No new keys in the watcher.

**Testing**:
- **Node** (no packages): the two existing tests unchanged, plus the new `tests/live-list.test.js`.
- **Playwright, stand-in**: T1–T24 ([contracts/browser-tests.md](contracts/browser-tests.md)).
- **Playwright, real shop**: R1–R5, only with `BFA_REAL_SHOP=yes`.
- **Regression**: 002's 37 checks with `tests/slow-shop.js`, which is unchanged.

**Target Platform**: desktop Chrome (Chrome 159 on macOS), through Tampermonkey or a console paste. Phones run the same code.

**Project Type**: a static page on GitHub Pages, plus a single-file browser userscript.

**Performance Goals**: from the spec's success criteria.
- Results show within 2 s (SC-001).
- The list matches the shop within 5 minutes, to within 1% (SC-002).
- A listing the watcher found reaches the store within 5 s (SC-003).
- An opened item shows its check within 5 s, a screen within 10 s (SC-004).
- Filters respond within 0.5 s on the whole list (SC-005).

**Constraints**:
- **Only what is needed**: the touch lists below are the whole change.
- **The internal `VERSION`** (`'2.1.0'`) doesn't change.
- **Polite to the shop**:
  - store reads only between the watcher's checks, one at a time;
  - none while off screen;
  - back-off after any refusal;
  - no cookies;
  - never a way round the security check;
  - on average 10 requests a minute or fewer (SC-007).
- **No test hooks** in the runtime code.
- **`index.html` and `bfa-sync.js` are uploaded together.** The page checks that they match.

**Scale/Scope**: about 9,000 listings in stock in the price range (7,342 in the narrower built-in export), and one user.
- `index.html`: about 300 lines added. It has 1,084 dense lines today.
- `bfa-sync.js`: about 90 lines.
- The watcher: about 45 lines.
- The tests: new files only.

**NEEDS CLARIFICATION**: none left. One measurement (M1, [R11](research.md#r11-the-request-budget-sc-007-and-a-measurement-first)) may move the 30-minute re-read time to 60 minutes. One question goes to the user before implementation, and it changes no design: build on `002-home-read-timeout` or wait for `main` (R13).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template. As in 001 and 002, this plan holds itself to the project's working rules, plus the user's instructions for this feature.

| Working rule | Pre-design | Post-design |
|---|---|---|
| **Change only what this feature needs** (standing instruction) | ✅ | ✅ The touch lists are explicit, and the "Not touched" list names everything else. The watcher change is in four places, and `VERSION` is untouched. `slow-shop.js` and the existing tests are untouched. |
| One self-contained userscript and page, no runtime dependencies, no build step | ✅ | ✅ No runtime packages. Playwright is development-only, in `tests/browser/` with its own `package.json`, and is never loaded by the page or the watcher (see Complexity Tracking). |
| Polite to the shop: one checking tab, back-off on refusals, nothing that gets round its protection | ✅ | ✅ Store reads are queued behind the watcher's checks, one at a time, never during back-off, none while off screen, and one whole-list read across tabs. The request budget is about 9 a minute against a limit of 10 (R11). There are no retries on refusal and no other ways of asking (FR-010). |
| Plain-language UI text, and the page's look kept | ✅ | ✅ Only the header line, the footer's first paragraph, the Sync panel, the check line, the Sold out badge, the arrivals bar and two labels change ([contracts/store-page.md](contracts/store-page.md)). No condition grade, and no new filters (FR-015). |
| Nothing personal in the public repo | ✅ | ✅ The stand-in's catalogue is `data.json`, public product data already in the repo. The real-shop profile, test results and reports are ignored by git. The test profile is never logged in. |
| Pure logic testable in Node | ✅ | ✅ The live rules are in `BFASync.live`, checked by `tests/live-list.test.js` with no packages. |
| **Tests as the user chose** (spec Clarifications) | ✅ | ✅ Stand-in first (step 3 gate), then the real shop only with `BFA_REAL_SHOP=yes`, headed, logged out, stopping at the first refusal. |

Gate result: **PASS**, before and after design. One justified addition, the development-only Playwright package, is under Complexity Tracking.

## What changes and what doesn't

### Touched in `flash-sale-capture.js` (line numbers on 002, a94d818)

| Part (line) | Change | For |
|---|---|---|
| Header `@version` (4) | 2.9.1 → 2.10.0. The `@description` gains "kept live". | Tampermonkey update (R13) |
| `proxyFetch()` (1641–1657) | Requests go into a new one-lane store queue (`storeQueue`, `storeNext()`, about 30 lines next to it). Each is sent only when no check is running, the gap since `lastReq` has passed, the next check isn't within 2 s, and the watcher isn't backing off. During back-off they get `paused` with `until`. `lastReq` isn't moved. The checks, paths, cookies and limit are as today. | FR-010, R2, [contract](contracts/watcher-link.md) |
| Message listener (1659–1668) | Handles `cancel { id }`. After the store frame's `hello`, sends `shown`. | R2, R7 |
| `setMin()` (2314–2320), `showTab()` (2321–2334), visibility listener (2957) | One call each to the new `tellStoreShown()` (about 8 lines), which posts `shown { on }` to the store frame when the value changes. | FR-010, R7 |

### Touched in `index.html`

| Part (line) | Change | For |
|---|---|---|
| CSS (near 65, 126 and 171) | `.b.sold`, `.card.sold` (dimmed picture) and `.chk` (the detail panel's check line). | contract |
| Footer (367) | The first paragraph gets `id="srcNote"`. Its text is set by the live state. | FR-009 |
| `pack`/`unpack` (510–511) | Trailing fields `ids`, `fs` and `ck`. Old rows still unpack. | data-model §2 |
| `setSub()` (532–534) | Live state texts. Off: as today. | FR-009 |
| `buildCats()` (550), `buildPhotoOpts()` (559), `buildFilters()` (567–579), `buildBrandOpts()` (580), `buildRail()` (657), `similar()` (787) | Skip `sold` groups. The `upd` label reads "New since your last visit" while live. | Story 2 (5), FR-008, edge cases |
| `filtered()` (598–602) | Skips `sold` groups. | FR-006 |
| `cardHTML()` (619–631) | `sold` class and **Sold out** badge. The badge wording changes while live. | FR-006, FR-008 |
| `render()` (632–645) | Drops `sold` groups and renumbers before filtering. Observes the new cards for on-screen checks. | R5, R6 |
| `openItem()` (788–818) | Check line, **Sold out** badge, live wording. Queues the item's check first. | FR-004 |
| Pictures (line numbers on this branch): `IMG_REF`, new, next to `PAGE_ORIGIN`/`ON_SHOP` (920); the `<img>` tags in `imgTag()` (543), `buildRail()` (668), `openItem()` (801) and `similar()` (817); `probe()` (848) | Inside Browse store (`ON_SHOP`) pictures go with the browser's normal referrer, and `probe()` sets photos on without a test; a picture that fails affects only its card. On GitHub Pages, as today. Added after the first real-shop tries. | FR-017, T056, T058 |
| `syncInfo()` (908–914), `startSync()` (919–934) | While live: the info text, **Re-read the whole shop now** starting the live read, and **Sync new items** hidden. Otherwise as today. | FR-013 |
| `cleanSyncRows()` (949–955) | Keeps `id`. | data-model §1 |
| Message listener (1004–1015) | `shown`. While live, `live` snapshots are applied (R6) instead of feeding the banner. | FR-003 |
| `watchFetch()` (1016–1030) | `waitShown`, the `paused` answer, `cancel` on abort. | [contract](contracts/watcher-link.md) |
| `liveInfo()` (1044–1047) | While live: the arrivals bar instead of the banner. Otherwise as today. | FR-006, FR-013 |
| **New section** "Live list" (before 1072, about 250 lines) | The live state; the lease and revision; visits; applying snapshots, check answers and reads in place (`replaceCard()`, `addUnits()`, `markSold()`); the check queue and the `IntersectionObserver`; the whole-list read with removal confirmation; back-off; saving to IndexedDB at most every 30 s and when hidden. | FR-001–FR-014 |
| Start-up (1072–1083) | After the list loads, `liveStart()`. | FR-001 |

### Touched in `bfa-sync.js`

| Part | Change | For |
|---|---|---|
| `run()`, the publish-date step (181–201) | Optional `knownDates`: only unknown IDs are looked up. Without the option, it behaves exactly as before. | R3 |
| New `live` object on the API (about 80 lines) | The pure rules in [contracts/bfa-sync.md](contracts/bfa-sync.md). | R4–R10, Node tests |
| `version` (228) | "1.1" → "1.2" | R13 |

### Other files

| File | Change |
|---|---|
| `README.md` | Only these parts:<br>• **Using it with the deal watcher**: the list keeps itself live, with what the header says, Sold out, the arrivals bar and New since your last visit.<br>• One line in **Syncing**: while live, Sync is only for a manual re-read.<br>• One line on running the tests (Node and `tests/browser`). |
| `.gitignore` | Adds `tests/browser/.profile/`, `tests/browser/test-results/` and `tests/browser/playwright-report/`. |
| `tests/live-list.test.js` | **New**: plain Node, no packages. |
| `tests/browser/*` | **New**: development-only Playwright tests and the stand-in ([contract](contracts/browser-tests.md)). |
| `specs/004-live-browse-store/spec.md` | FR-006's first bullet was tightened during planning (R6). |

### Not touched

- **The watcher's checks and pacing**:
  - `tick`, `get`, `fetchT`, `VARIANTS`, `schedule`, `nextDelay` and the back-off;
  - the home-page reads (`homeFetch`, `homeTick`, `takeHomeRead` and the rest);
  - watch hours, the one-checking-tab lock, and the catch-up.
- **What the watcher sends the page**: `finderSnapshot()` and `sendLive()`, unchanged.
- **The watcher's lists, alerts and cart**: Matches, New listings, keyword watches, matching, alerts, Buy now, cart and checkout, and auto-cart (off).
- **The watcher's panel**: its look, Big view, the phone layout, the speed boxes and the status line.
- **The watcher's internal `VERSION`** (`'2.1.0'`), and `PROXY_PATH`.
- **In the page**:
  - the search box, the categories (`catOf`), the filter rules other than skipping `sold`, and the sorts;
  - `specsOf`, market checks (`ENR`), **See it on other sites** and the Claude lookup;
  - CSV import, `mergeDelta`, `applySync` and `applyLive` (both still used when not live), and the bookmark bridge;
  - Saved;
  - the page's look and layout.
- **In `bfa-sync.js`**: `toCSV`, `bridge()`, `getJSON`, `pool`, `decode`, `DEFAULTS`.
- **Other files**: `data.json`, `tests/slow-shop.js`, `tests/read-home-page.test.js`, `tests/keywords.test.js`, and `tests/fixtures/`.

## Project Structure

### Documentation (this feature)

```text
specs/004-live-browse-store/
├── spec.md                  # Feature specification (FR-006 tightened during planning)
├── plan.md                  # This file
├── research.md              # Phase 0: R1–R13, validation notes to fill in
├── data-model.md            # Phase 1: item fields, stored list, live state, check queue, visit, lease, watcher queue
├── quickstart.md            # Phase 1: M1, Node, stand-in, 002 regression, real shop, scope check, everyday use
├── contracts/
│   ├── watcher-link.md      # page ↔ watcher messages: fetch queue, paused, cancel, shown
│   ├── store-page.md        # what the page shows: header, footer, cards, bar, detail panel, Sync panel
│   ├── bfa-sync.md          # run({ knownDates }) and BFASync.live
│   └── browser-tests.md     # Playwright layout, routing, stand-in interface, T1–T24, R1–R5
├── checklists/
│   └── requirements.md      # Spec quality checklist
└── tasks.md                 # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
index.html                   # the page: the touched parts above, plus the new "Live list" section
bfa-sync.js                  # run({ knownDates }) and BFASync.live
flash-sale-capture.js        # four places: @version, proxyFetch + store queue, message listener, shown
README.md                    # three parts listed above
.gitignore                   # three lines
tests/
├── read-home-page.test.js   # unchanged; must still pass
├── keywords.test.js         # unchanged; must still pass
├── live-list.test.js        # NEW: BFASync.live, plain Node
├── slow-shop.js             # unchanged; 002's regression checks
├── fixtures/                # unchanged; the stand-in serves home-saved.html
└── browser/                 # NEW, development-only
    ├── package.json, package-lock.json, playwright.config.js
    ├── shop-stand-in.js, helpers.js
    ├── live-store.spec.js   # T1–T24 against the stand-in
    └── real-shop.spec.js    # R1–R5, only with BFA_REAL_SHOP=yes
```

**Structure Decision**: keep the existing three runtime files and their layout. The new code goes into the page. The pure rules go into `bfa-sync.js`, the page's existing companion file, which Node can load. The browser tests live in their own folder, with their own package, so the repo root and the existing Node tests stay install-free.

## Design Overview

1. **The page owns the list; the watcher only carries requests.** The watcher gains a queue and a `shown` signal, nothing about lists. All live logic is in the page, and its rules are pure functions in `bfa-sync.js`.
2. **In place, never reset.** Live changes edit groups where they are and redraw single cards. Only the user's own actions redraw the results, and that is when sold cards leave. Indices stay stable between redraws, because new groups are appended.
3. **The shop's word decides removals.** Changes are newest-first per listing (`ck`). A missing listing is confirmed by ID before it leaves. A failed or incomplete read changes nothing.
4. **Cheap before dear.** The watcher's snapshots are free, on-screen checks are small, and the whole-list read runs at most every 30 minutes, with dates only for new listings. Everything waits while the store is off screen.
5. **Order of work** for `/speckit-tasks`:
   1. M1 (quickstart step 0).
   2. `BFASync.live`, `knownDates` and `tests/live-list.test.js`.
   3. The watcher's queue, `cancel`, `shown` and `@version`.
   4. The Playwright harness and stand-in. Prove the harness with T1 on the unchanged page first.
   5. P1: live state, whole-list read, snapshots applied in place, Sold out, arrivals bar, header, footer, Sync panel and lease. Then T1–T8, T12, T13, T15, T17–T20 and T23.
   6. P2: on-screen and opened-item checks, and the on-screen rules. Then T9–T11, T14, T16 and T24.
   7. P3: standalone (T21) and "since your last visit" (T22).
   8. README and `.gitignore`.
   9. Regression: Node tests, 002's 37 checks, and the scope check.
   10. The real-shop run, by hand.

## Complexity Tracking

| Addition | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| A development-only package, `@playwright/test`, in `tests/browser/`. Earlier tools were plain Node with no packages. | The user asked for automated browser tests with Playwright. Most of this feature is browser behaviour that Node alone can't check: a page in a frame inside the panel, messages between the page and the watcher, scrolling, timing and request counts. | Pasting the watcher by hand into a `slow-shop.js` tab, as in 002, can't repeat 24 scenarios reliably, and the user asked for automation. The package is kept out of the repo root and is never loaded by the page or the watcher. The existing Node tests stay install-free. |
