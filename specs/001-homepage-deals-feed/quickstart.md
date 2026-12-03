# Quickstart: Validating the Home-Page Deals Feed

These steps prove the feature works from start to finish. The scenarios refer to the spec ([spec.md](spec.md)), the contracts ([contracts/](contracts/)) and the data model ([data-model.md](data-model.md)) rather than repeating them.

## Prerequisites

- Chrome (or Edge) with Tampermonkey, and the updated `flash-sale-capture.js` installed. Its `@version` must be 2.9.0 or later.
- One buyfromauction.in tab open and logged in. Desktop alerts must be turned on in the panel ("Turn on alerts", then "Test alert").
- Node 18 or later for the offline checks. Nothing else needs installing.
- For steps 2 and 4: a time inside watch hours, ideally 12:00–19:00 IST on a working day, when listings arrive in bursts.

Requests from outside a browser get Cloudflare's 403 page (research R1). Every live step therefore runs in the browser tab, not from a terminal.

## 1. Offline checks of the reader (no network)

```bash
node tests/read-home-page.test.js
```

**Expected**: guarantees G1–G6 and G8 from [contracts/home-page-reader.md](contracts/home-page-reader.md) pass, and so do the existing pure-function checks. G7 is skipped until `tests/fixtures/home-raw.html` exists (step 3).

## 2. Peak-time probe: choose the request style (do this before relying on the feature)

In the shop tab's console:

```js
await BFA.probeHome({ rounds: 5 })
```

The table has one row per read (see [contracts/watcher-interfaces.md §2](contracts/watcher-interfaces.md#2-console-windowbfa)).

**Decide**:

- Pick the fastest style that answers `200`, is the shop's home page, and shows an estimated age of 10 s or less.
- If that isn't the first entry in `SETTINGS.homeStyles`, reorder the list.
- Record the numbers in research.md under R1.

**Compare** with the Store API at the same moment: `BFA.probe()` (existing). The feature is worth it only if the chosen style answers clearly faster than the Store API at peak. If it doesn't, stop and revisit the spec's assumption ("Why the home page is faster").

## 3. Capture a raw fixture

```js
await BFA.saveHome()
```

1. Move the downloaded file to `tests/fixtures/home-raw.html`.
2. Open it and confirm that it doesn't contain your name, cart or e-mail address. `saveHome()` trims those, but check anyway.
3. Re-run step 1. G7 now runs.

## 4. User Story 1: a new deal reaches the panel within seconds

1. Leave "Home page every" at 5 and "Check every" at 10.
2. In a second tab, keep https://buyfromauction.in/ open and refresh it by hand now and then.
3. When a new product appears at the start of Deals of the Day:
   - **Expected**: it is already at the top of New listings, or arrives within 10 s (SC-001). It has a picture, price, original price, discount, Buy now and View.
   - **Expected**: the status line starts with `Home page: … new deals … (answered in …)`.
4. Add a keyword watch that fits an upcoming deal (for example the brand of the newest phones). When one appears:
   - **Expected**: the NEW card in Matches, 2 s of sound, the flashing title, the panel opening on Matches, and a desktop pop-up, all within 1 s of the read (SC-003).
   - **Expected**: clicking the pop-up opens checkout in a new tab with the item in the cart.
5. Run `BFA.home().recent` and check that no two reads overlap and that the gap from one start to the next is never under 5 s (SC-007).

## 5. User Story 2: everything else unchanged

1. Compare the panel with v2.8.0. **Expected**: the only new control is "Home page every … sec" (SC-005).
2. Set "Home page every" to 8 and reload the tab. **Expected**: 8 is kept, and "Check every" still shows its own value and controls the quick check (FR-001, FR-002).
3. Wait for a full check (or press Check now) after a home-found listing arrives. **Expected**: its condition tag appears, and the Condition box filters it like any other listing (FR-015).
4. Dedupe: pick a listing found by both sources. Run `BFA.matches()` and check `state.alerted` in the console. **Expected**: one card, one alert, at most one auto-cart attempt (FR-013, SC-004).

## 6. User Story 3: failures and recovery

Run these with `BFA.testHome(html)` and the fixtures:

| Run | Expected |
|---|---|
| `BFA.testHome(<contents of tests/fixtures/cf-403.html>)` | The status shows the security-check text, the next read is backed off, and no listing is removed (FR-020, FR-021). |
| `BFA.testHome(<home-saved.html with the Deals widget removed>)` | The "no Deals of the Day section" note shows once, and the other sections are still used (FR-022). |

For a live refusal, go to DevTools → Network → right-click the `/` request → **Block request URL**, then unblock it:

- **Expected**: the status line shows `Home page: no connection` while it's blocked.
- **Expected**: within one minute of unblocking, the normal pace resumes (FR-023, SC-006).
- **Expected**: the quick and full checks continue the whole time (FR-017).

## 7. Background tab

Switch to another tab for 10 minutes during watch hours, then come back and run `BFA.home().recent`.

- **Expected**: reads kept close to their pace.
- **Expected**: if the browser held them back, the existing "Watcher was paused …" note explains the gap and a catch-up read ran at once (research R6).

## 8. Out-of-date copy

If the probe in step 2 showed a style whose estimated age is above 60 s (often `plain`), put that style first in `SETTINGS.homeStyles` for a few minutes.

- **Expected**: the status line and the note say the copy looks out of date, and new deals from it are still listed and alerted (FR-006).
- Afterwards, restore the order.
