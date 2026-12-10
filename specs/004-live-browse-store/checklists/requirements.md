# Specification Quality Checklist: A Live Browse Store

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-10
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- Validation pass 1 (2026-12-10): one item open. FR-015 carried one [NEEDS CLARIFICATION]: whether the live list should also bring in the shop's condition grade, with a Condition filter.
- Fixed in pass 1: FR-004 said "about 2 seconds"; it now says "2 seconds", so it can be tested.
- Validation pass 2 (2026-12-10): all items pass. The user answered Q1 with "A": the store stays as it is today, only live, with no condition grade and no new filters. FR-015 now says so, the spec has a Clarifications section, and the Assumptions list the grade and brand names as out of scope.
- **Where implementation names appear**: "GitHub Pages", "Sync", "Full refresh", "Update the list" and "Update data" are things the user sees and clicks today, not design choices. The Assumptions name what the shop's own search can and can't do, to explain why filtering stays on the page. No requirement depends on how the shop is read.
- **Evidence for "What is happening today"**:
  - The built-in list: `data.json` has 6,907 items (7,342 listings with units), dated 2026-10-23, priced ₹100 to ₹45,497.
  - Sync: `bfa-sync.js` `run()`, and `index.html` `startSync()`, `applySync()` and `mergeDelta()`. "Sync new items" only adds; only a full refresh replaces the list.
  - The watcher's banner: `index.html` `liveDiff()` and `applyLive()`, fed by `finderSnapshot()` and `sendLive()` in `flash-sale-capture.js`.
  - The README's note that the watcher rarely learns that a listing sold out.
- Judgement calls made without a marker, recorded for `/speckit-clarify` to revisit:
  - **The approach** (Assumptions): keep a live copy of the whole in-stock list and filter it on the page. Each filter is not sent to the shop, because the shop's search can't do the discount, savings, market, photo, Private Label, units, condition-note or category filtering the user said must not be lost.
  - Three sources of updates: the watcher's checks; checks of what is on screen; a whole-list read when the last complete one is over 30 minutes old. The 30 minutes and the 2-, 5- and 10-second targets are starting values.
  - Updates never move what the user is looking at. Sold listings are marked in place, and new ones arrive behind a bar when the user has scrolled down (FR-006).
  - "Added in the last update" becomes "arrived since your last visit" while live (FR-008).
  - The standalone page is live only while a watcher tab is connected (Story 5, P3).
  - Out of scope: Buy now inside the store, a new look, any server, and refreshing the market checks.
- **Biggest open risk, for planning**: the load of a whole-list read during flash-sale peaks, and keeping the store's reads behind the watcher's. Measure how long a whole-list read takes and how many requests it needs at a busy hour before settling the 30-minute value (SC-007).
- Items marked incomplete require spec updates before `/speckit-clarify` or `/speckit-plan`
