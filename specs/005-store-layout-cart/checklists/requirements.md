# Specification Quality Checklist: Browse Store Fills the Screen, Filters by Condition, Hides Sold Items and Adds to Cart

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-12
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

- Validation pass 1 (2026-12-12): two items failed "testable and unambiguous". FR-002 said cards stay "about the size they are on a laptop today"; it now says 200 to 280 px wide on a computer, which also makes SC-001's "at least 8 per row at 2,560 px" follow from it. FR-005 said "text reads without zooming"; it now says no text smaller than 12 px.
- Validation pass 2 (2026-12-12): all items pass. No [NEEDS CLARIFICATION] markers were needed.
- **Where implementation names appear**: `index.html`, `bfa-sync.js`, Playwright and Chrome appear only in the Assumptions (dependencies and testing), as in feature 004. "GitHub Pages", "Sync", "Update data", "Buy now" and "Browse store" are things the user sees and clicks today. Widths in px are window sizes the user can set, not design choices.
- **Evidence for "What is happening today"** (2026-12-12): the standalone page served locally, with every request to the shop blocked, screenshotted in headless Chrome at 375 (phone), 700, 1,000 and 2,560 px:
  - The page's width is fixed at 1,320 px (`.bar`, `.cats`, `.page` and `footer` all have `max-width:1320px` in `index.html`). At 2,560 px: 4 cards per row, about 640 px empty each side.
  - At 375 px the page measured 383 px wide (8 px sideways scroll); **Saved** is cut off at the right edge.
  - The filter column's content is 3 px wider than the column at 1,000 and 2,560 px (the date boxes), so it gets a sideways scrollbar; the user's first screenshot shows it too.
  - At 700 px: 2 cards per row, about 330 px each.
  - The market row: about 270 px tall at the top of the page.
  - Sold items: `fits()` already leaves out sold groups, but `render()` keeps them on screen until the next redraw the user starts (004 FR-006).
  - Grades: the watcher reads them with `conditionOf()` from the shop's `pa_condition` attribute; the sync engine doesn't ask the shop for attributes today (`_fields: "id,name,permalink,prices,images"`).
  - Cart: the watcher's **Buy now** opens `/checkout/?add-to-cart=ID` in a new tab. The store knows the shop's ID for listings from live reads; the built-in list and CSV uploads have none (`idsOf()`), hence FR-026.
- Judgement calls made without a marker, recorded for `/speckit-clarify` to revisit:
  - **Add to cart goes to the cart page, not checkout** (Assumptions). The user said "adding to cart". The watcher's **Buy now** still goes to checkout.
  - **A listing that sells leaves the results at once, even on screen** (FR-017), and the cards after it move up. This reverses 004 FR-006's "nothing moves while you read". The user asked not to see sold items at all.
  - **Unticking Hide sold-out items shows only what sold during this visit** (FR-019), because the list keeps no sold items between visits (004 FR-011).
  - **Only the market row goes** (FR-008). The badges, filter, sort and detail-panel market check stay.
  - **The Condition filter is by level** (Superb, Good…), not by the whole grade, with a **No grade** option, most common first (FR-011).
  - **Listings with different grades aren't grouped** (FR-015).
  - **The card shows the level; the detail panel shows the whole grade** (FR-010).
- **Biggest open risks, for planning**:
  - The shop's actual set of grades and how each one reads; confirm from a real read before fixing how the level is taken from a grade.
  - Whether the reads the store already makes can carry the grade without extra requests or a slower whole-list read (SC-008).
  - The first opening after the update starts a whole-list read at once (FR-014); check that it stays within 004's load limits at a busy hour.
- Items marked incomplete require spec updates before `/speckit-clarify` or `/speckit-plan`
