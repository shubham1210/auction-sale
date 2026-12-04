# Implementation Plan: Faster Deals of the Day from the Shop's Home Page

**Branch**: `001-homepage-deals-feed` (spec folder; work is currently on `main`) | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-homepage-deals-feed/spec.md`

## Summary

At peak hours the deal watcher's Store API requests (`/wp-json/wc/store/v1/products`) often get no answer within 30 s. Meanwhile the shop's home page already carries the "Deals Of The Day" products in its HTML.

The plan adds a second, independent loop to `flash-sale-capture.js`:

- **Read**: `GET /` every 5 s by default, with the delay set in a new "Home page every … sec" box. One read at a time, with a 15 s limit.
- **Parse**: a pure, Node-testable `readHomePage(html)` turns the WooCommerce loop markup of each home-page section (Martfury widgets) into **Store-API-shaped products**.
- **Ingest**: the products go into a shared ingest path that the existing quick and full checks also use after refactoring.

Alerts, Matches, New listings, Buy now, checkout and auto-cart then work unchanged. Deals of the Day are handled first.

The regular checks keep running at the pace the user sets (FR-002, FR-016). They fill in the details the home page lacks (condition grade, brand).

The stack is WordPress + WooCommerce + the WooCommerce Deals plugin behind Cloudflare Bot Management, and it shapes three design choices:

- **Request styles**: three styles, tried in order and measured at peak by `BFA.probeHome()` (research R1).
- **Freshness**: an out-of-date check based on the Deals countdown's server-rendered `data-expire` (R2).
- **Refusals**: strict detection of Cloudflare refusal and challenge pages, followed by back-off. There is no attempt to get past them (R5).

## Technical Context

**Language/Version**: JavaScript (ES2020: async/await, optional chaining, `AbortController`), in one userscript file, `flash-sale-capture.js` (v2.8.0 → 2.9.0). No build step.

**Primary Dependencies**: none. It uses only browser APIs (fetch, AbortController, localStorage, Notification, Web Audio) and runs through Tampermonkey/Violentmonkey (`@grant none`) or by pasting it into the console.

**Storage**: the browser's `localStorage`, under the existing keys. The new box value goes in `bfaWatcher.v1`; listings, with their new `src` and `pend` fields, go in `bfaWatcher.view.v1` (data-model §3, §5).

**Testing**:

- **Offline**: plain Node (18 or later) through the script's existing `module.exports` test hook. A new `tests/read-home-page.test.js` uses `node:assert` with no dependencies, plus HTML fixtures with personal details removed.
- **Live**: in-browser validation following [quickstart.md](quickstart.md). Outside requests are refused by Cloudflare (research R1), so live checks can't run from a terminal.

**Target Platform**: desktop Chrome or Edge (Firefox should work too), with one buyfromauction.in tab open; a background tab is fine.

**Project Type**: a single-file browser userscript. The panel is a shadow-DOM UI over the shop's page.

**Performance Goals**:

- A new Deal of the Day reaches the panel within 10 s at peak, in at least 90% of cases, at the 5 s pace (SC-001).
- The alert starts within 1 s of the read (SC-003).
- `readHomePage` takes 50 ms or less on a home page of about 300 KB.

**Constraints**:

- **Shop load**: 1–3 home reads in flight ("… at a time", 1 by default), starts at the Home page delay divided by that number (1 s at the fastest delay), HTML only (FR-003, FR-005). Refusal back-off doubles from at least 5 s.
- **Time limit**: 15 s per read (FR-004).
- **Independence**: the home loop must not be blocked by the quick/full check, nor block it (FR-017).
- **Existing rules**: watch hours, one checking tab and "Check now" are shared (FR-018).
- **Cloudflare**: no bypassing it (FR-020).
- **Panel**: unchanged except for the new box and the status text (FR-019).

**Scale/Scope**:

- Each read returns about 12 deals and about 26 other products.
- About 720 reads per hour at 5 s during the 7 watch hours.
- New listings keeps 500 listings.
- One user, one browser.

All "NEEDS CLARIFICATION" items from the first pass (request style and freshness through Cloudflare and the WordPress cache, parsing approach, deal semantics, background-tab timing) are resolved in [research.md](research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template, so there are no ratified principles to gate against. In their place, this plan holds itself to the conventions the project already follows (from `README.md` and the code).

| Working rule (from the existing project) | Pre-design | Post-design |
|---|---|---|
| One self-contained userscript, no dependencies, no build step | ✅ | ✅ All changes stay in `flash-sale-capture.js`. Tests use plain Node. |
| Pure logic stays in section 2 and is testable in Node through `module.exports` | ✅ | ✅ `readHomePage` is pure and exported (contract G1–G8). |
| Plain-language UI text, with the panel's look kept | ✅ | ✅ One new box, plus new status and note wording ([contracts/watcher-interfaces.md](contracts/watcher-interfaces.md)). |
| Polite to the shop: one checking tab, back-off on refusals, no workarounds for its protection | ✅ | ✅ The home loop shares the lock and growing back-off, and does no user-agent spoofing or challenge solving. |
| Nothing personal in the public repo (it is served by GitHub Pages) | ✅ | ✅ Fixtures are trimmed by `BFA.saveHome()` and checked by hand (quickstart step 3). |

Gate result: **PASS**. There are no violations, so Complexity Tracking stays empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-homepage-deals-feed/
├── spec.md              # Feature specification (clarified 2026-12-03)
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R12
├── data-model.md        # Phase 1: home-page product, read, state, settings, listing additions
├── quickstart.md        # Phase 1: validation steps (offline tests, peak probe, user stories)
├── contracts/
│   ├── home-page-reader.md     # readHomePage(html): input, output, recognition rules, guarantees G1–G8
│   └── watcher-interfaces.md   # panel box and status texts, BFA console commands, settings, network behaviour
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
flash-sale-capture.js      # the only runtime file that changes
  ├─ header                # @version 2.9.0, @description mentions the home page
  ├─ 1. SETTINGS           # + homeIntervalSec, homeTimeoutSec, homeStaleSec, homeStyles
  ├─ 2. pure functions     # + readHomePage(html) and its helpers; module.exports gains readHomePage
  └─ 3. browser part
       ├─ home loop        # homeSchedule / homeTick: own timer, lock, watch hours, back-off, freshness
       ├─ ingest()         # shared post-processing pulled out of tick(): match → Matches, feed, alerts, auto-cart
       ├─ tick()           # calls ingest(); the full check keeps matches found after it started
       ├─ panel            # "Home page every … sec" box, status-line home text, two notes
       └─ window.BFA       # + homeInterval, home, probeHome, saveHome, testHome
README.md                  # explains the home-page check, the new box and BFA.probeHome()
tests/
├── read-home-page.test.js # node tests/read-home-page.test.js (node:assert, no packages)
└── fixtures/
    ├── home-saved.html    # trimmed copy of the page saved on 2026-12-03 (sections only, no account or cart)
    ├── cf-403.html        # Cloudflare 403 page seen on 2026-12-03
    └── home-raw.html      # added after the peak probe via BFA.saveHome()
```

**Structure Decision**: keep the single-file userscript. It is how the user installs and runs the watcher (Tampermonkey, or pasting into the console), so a module split would add a build step for no user benefit. A top-level `tests/` folder is new. It holds only Node-runnable checks and HTML fixtures with personal details removed. `index.html` and `bfa-sync.js` are not touched.

## Design Overview

1. **Two loops, one ingest.**
   - The home loop (`homeTick`) and the existing loop (`tick`) each have their own timer, "in progress" flag and back-off.
   - Both hand their products to `ingest(products, { source, full, … })`. This is the post-request half of today's `tick()`: matching, the Matches merge, `updateFeed`, `tagFeed`, `saveView`, `sendLive`, `alertUser`, `autoCart`.
   - JavaScript runs one thing at a time, so each `ingest` call finishes before the other loop can change the lists.
2. **Home products are shaped like Store API products** (data-model §1). Matching rules, alert text, Buy now (which needs only `id`), and auto-cart's price cap therefore need no changes.
3. **Deals first**: within one read, deals are ingested before other sections, so their alerts and auto-cart come first (FR-009). On this shop the Deals carousel is the WooCommerce Deals / Martfury `deals-sale` type: the 12 newest on-sale products, newest first, with no widget-level cache. In effect, that is the 12 newest listings (research R11).
4. **Merge, never erase**: the merge rule in data-model §5 decides what each read updates.
   - `pend` marks listings whose condition and brand are still unknown; the Condition filter lets them through.
   - The full check's rebuild of Matches keeps matches with `found > tickStarted`.
5. **Starting point**: the first home read after a page load marks unseen listings that aren't deals as `base` (already listed), as today's first check does. Deals newer than the newest listing already known are news (research R8).
6. **Freshness**: `endAt = started + data-expire`. The smallest `endAt` seen in the current deal period is taken as the true end, and the difference is the copy's age. A copy older than `homeStaleSec` (60 s) is "out of date", which shows a note and the status text; deals from it are still used (FR-006, clarification Q3).
7. **Failures**: `refused`/`notShop` → growing back-off. `slow` → normal pace, with a warning after 3 in a row. `offline` → retry at the normal pace and as soon as the `online` event fires. `noDeals` → note once. Lists are never cleared by a failure (FR-020–FR-023).

## Complexity Tracking

No constitution violations to justify.
