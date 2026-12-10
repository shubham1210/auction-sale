# Quickstart: Validating Home-Page Reads That Wait

These steps prove the change works, first against a stand-in for a slow shop, then on the live shop at peak. They point to [spec.md](spec.md), [data-model.md](data-model.md) and [contracts/watcher-changes.md](contracts/watcher-changes.md) instead of repeating them.

## Prerequisites

- Desktop Chrome, and Node 18 or later for steps 1–3.
- The changed `flash-sale-capture.js`, and `tests/slow-shop.js` ([research R9](research.md#r9-testing-without-waiting-for-a-busy-afternoon)).
- For steps 4–7: the live shop, logged in, on a working day between 12:00 and 19:00 IST.

## 1. Nothing else changed (offline)

```sh
node tests/read-home-page.test.js
node tests/keywords.test.js
```

**Expected**: `all checks passed` from both, the same as before the change. G7 is still skipped until `tests/fixtures/home-raw.html` exists. This feature doesn't touch the reader or the matching.

## 2. A slow shop, on demand (User Stories 1 and 2)

```sh
node tests/slow-shop.js --wait 40
```

Open `http://localhost:8787/` in Chrome. Open the console (F12), paste the whole of `flash-sale-capture.js`, and press Enter.

**Expected**:

- The status line counts up: `Home page: reading… 1 s`, `2 s`, and so on (FR-007).
- After about 40 s it reads `Home page: nothing new … (answered in 40 s)`. No read ends at 15 s. In DevTools' Network panel, the request for `/` shows status 200 after about 40 s, not `(canceled)` (FR-001, SC-002).
- After 3 answers, the title adds `(a new copy about every 40 s)` or close to it (FR-009).
- `BFA.home().last` has these values (FR-008):
  - `ttfbMs` about 40000;
  - `at` about `started + 40000`;
  - `bytes` about the size of `tests/fixtures/home-saved.html`.

Next, try the runs below. Stop the stand-in with Ctrl+C and start it again with the new options. Leave the tab open: the watcher keeps reading and simply gets no answer while the stand-in restarts.

| Run | Expected |
|---|---|
| `--wait 160` | After 150 s: `no answer within 150 s`. The next read starts straight away, and nothing in the panel changes (FR-004). |
| `--wait 5 --pause 200` | After 150 s: `page incomplete after 150 s (N KB arrived)`, where N is about the size of the part sent before the pause (FR-008). |
| `--wait 100 --status 524` | After about 100 s: `the shop timed out (HTTP 524)`. The pace is kept (FR-004). |
| `--wait 40 --new-every 3`, after typing the keyword `hotwav` in Matches | On the 3rd page, a new Hotwav Tab R9 Pro listing appears at the top of New listings and in Matches, with the sound and the pop-up, within 1 s of the page arriving (FR-002, SC-003). |
| `--wait 40,10 --sold-after 20`, with **… at a time** set to 2 | The read that started second answers first, at about 10 s, with the Hotwav deal in stock. The read that started first answers at about 40 s with it out of stock. The shop built that page later, so it wins: the deal leaves New listings as soon as that answer arrives, not one read later, at about 50 s, as the old code would have done (FR-005). |

Then check the out-of-date check with slow answers. Do these in order, in the same tab, without reloading it (SC-008):

1. `--wait 70`: leave it for 4 reads, about 5 minutes. No "copy looks out of date" note appears.
2. `--wait 1`: still no note. With the old code, the fast pages would now look about 70 s old.
3. `--wait 1 --stale 180`: within 3 reads, the status line says `Home page copy looks about 3 min old` and the note appears.

## 3. A normal page load, timed (FR-010, FR-011)

```sh
node tests/slow-shop.js --nav-wait 30 --wait 30
```

Open `http://localhost:8787/`; the page takes about 30 s to load. Paste the watcher.

**Expected**:

- `BFA.home().normalLoads[0]` has `ttfbMs` about 30000 and `type: 'navigate'`.
- Hovering over the status sub-line shows `normal home page load at …: the shop answered in 30 s, the page in 30 s`.
- After the first reads, the watcher's times are about the same as the normal load's (SC-004 in miniature).
- `await BFA.probeHome({ rounds: 1 })` prints a line for each read as it finishes, and ends with the table of normal loads.

## 4. Live, at peak: reads that wait (User Story 1; SC-001, SC-002)

Install the new version in Tampermonkey, or paste it into the shop tab's console. Build it on the copy you run ([research R8](research.md#r8-which-copy-of-the-script-to-build-on)). Let it run for 30 minutes at peak, then run this in the console:

```js
BFA.home().style
BFA.home().recent.map((r) => [r.outcome, r.why, r.ttfbMs, r.ms, r.bytes])
```

**Expected**:

- No read ends with `no answer within 15 s`.
- Reads the shop doesn't answer end as `the shop timed out (HTTP 524)`, or as `no answer within 150 s`. For a 524, note how long the read took: about 125 s confirms [research R1](research.md#r1-the-time-limit-150-seconds).
- While the home page also opens normally in another tab, at least 95% of reads are `ok` or `noDeals`.
- `style` is `you`. If it isn't, note that ([research R6](research.md#r6-story-3-measure-first-change-only-on-a-measured-gap), Gate B step 1).

If reads ever run past 150 s without a 524, the shop's network has a longer limit; raise `homeTimeoutSec` to match.

## 5. Live, at peak: the probe (FR-011; 001's T011)

```js
await BFA.probeHome({ rounds: 5 })
```

**Expected**: a line for each read as it finishes, the two tables, then the table of normal page loads. Paste the tables into research.md under "Validation notes". For each answered read, note `ms − ttfbMs`; Gate A in step 7 uses it.

## 6. Live, at peak: side by side with a normal page load (User Story 3; SC-004, Gate B)

Do this ten times. When the status line shows `reading… 0 s` or `1 s`, reload the home page in a second shop tab. Afterwards, compare each read's `ms` in `BFA.home().recent` with that tab's load in `BFA.home().normalLoads`, and record the 10 pairs.

**Gate B passes** when at least 9 of the pairs are within 2 s or 20%, whichever is larger. If it doesn't pass, follow research R6, Gate B, steps 1–3, then repeat this step.

## 7. Gate A: does the page arrive in pieces?

Use the numbers from steps 4 and 5.

- If `ms − ttfbMs` is 1 s or less for at least 9 of 10 answered reads, FR-013 needs nothing. Record that.
- If not, build the early-deals path ([research R6](research.md#r6-story-3-measure-first-change-only-on-a-measured-gap)). Then run `node tests/slow-shop.js --wait 5 --pause 20`: the deals reach New listings within 1 s of the first part arriving, about 20 s before the read ends (SC-006).

## 8. Everything else as before (FR-015)

In the shop tab, check that these work as before:

- Matches, New listings and its filters, Big view and Browse store;
- a keyword watch, Test alert, Check now and Clear list;
- the listings checks, which still say `The shop is slow to answer` after 30 s when the shop is slow. Their limit hasn't changed.

If the build is on the copy with the phone layout ([research R8](research.md#r8-which-copy-of-the-script-to-build-on)), also open the shop on a phone: the phone layout should be as before.
