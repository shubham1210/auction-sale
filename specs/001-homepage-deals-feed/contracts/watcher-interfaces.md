# Contract: What the Watcher Shows and Exposes

This covers three things: the panel (what the user sees), the `window.BFA` console commands (what the user and the tests call), and the settings at the top of the script. Anything not listed here stays exactly as it is in v2.8.0 (FR-019).

## 1. Panel

### 1.1 New box (FR-001)

It goes in `.status .controls .pace`, directly after the existing "Check every … sec" label and before "Read … per request":

```html
<label class="every">Home page every <input data-f="home" type="number" min="1" max="3600" step="1" inputmode="numeric"
  title="Seconds between reads of the shop's home page (1 at the fastest; below 5 the shop's bot check is more likely to block you). Empty it for the default, 5."> sec</label>
```

- **Typing**: the value applies on `change` and briefly shows the same green "saved" flash as "Check every". It takes effect from the next read; a read in progress is not interrupted.
- **Limits**: an empty, zero or invalid value goes back to the default (`SETTINGS.homeIntervalSec`). Values are clamped to 1–3600. "Check every … sec" also goes down to 1. After refusals, both waits double from at least 5 s.
- **Saving**: kept in `state.homeSec` only when it differs from the default.
- **Other boxes**: "Check every … sec" keeps controlling the quick check only (FR-002).

### 1.1b "… at a time" (FR-003)

Right after the Home page box: `<label class="every"><select data-f="homepar">1 2 3</select> at a time</label>`. 1 by default; saved in `state.homePar` only when it differs. With more than 1 the title reads `Watching · home page every 2.5 sec (2 at a time) · listings every 10 sec`, and while reads are out the home part ends `· reading…` or `· 2 reads out`, after the last answer. Console: `BFA.homeParallel(n)`.

### 1.2 Status line (FR-024)

The existing title and sub-line stay. The title becomes:

| Situation | Title |
|---|---|
| watching, both loops fine | `Watching · home page every 5 sec · listings every 10 sec` |
| home page failing, regular checks fine | unchanged title, and the dot tone becomes `warn` |
| standby, asleep, offline, refused (regular checks) | unchanged from today |

A home-page part is added at the **start** of the sub-line, separated by ` · `:

| Last home read | Text |
|---|---|
| `ok`, with new listings | `Home page: 3 new deals 2 s ago (answered in 1.4 s)` |
| `ok`, with nothing new | `Home page: nothing new 2 s ago (answered in 1.4 s)` |
| reading | `Home page: reading…` |
| `slow`, 3 or more in a row | `Home page slow: no answer within 15 s` |
| `refused` / `notShop` | `Home page refused (HTTP 403); next try in 40 s` or `Home page sent a security check page; next try in 40 s` |
| `offline` | `Home page: no connection` |
| copy out of date | `Home page copy looks about 3 min old` |

The existing part, `Next check in 6 s · last check found …`, follows unchanged.

### 1.3 Notes (existing `.note` area)

- `The shop's home page has no Deals of the Day section right now; using its other sections and the regular checks.` This is shown once per page load (FR-022).
- `The home page the watcher gets looks out of date (about 3 min old). Deals from it are still shown and alerted.` This is shown when the copy first becomes out of date and cleared when it is current again (FR-006).

### 1.4 Lists, alerts, Buy now

There are no visual changes.

- Home-page listings use the same New listings row and the same Matches card.
- Alerts, the pop-up, Buy now / Go to checkout and View listing work exactly as in v2.8.0 (FR-011, FR-012).
- Listings with `pend` pass the Condition box (FR-015).

## 2. Console (`window.BFA`)

The existing commands stay. These are added:

| Command | Returns / does |
|---|---|
| `BFA.homeInterval(sec?)` | Gets or sets the Home page box, the same way `BFA.interval()` does for the other box. |
| `BFA.home()` | `{ style, next, running, streak, last: HomeRead, recent: HomeRead[] }`. Read-only. |
| `BFA.probeHome({ rounds = 3 } = {})` | The peak-time measurement (research R1). For each request style in `SETTINGS.homeStyles` it does `rounds` reads, at least 5 s apart and one at a time. It prints a `console.table` with one row per read: style, HTTP status, time to first byte, total time, size, deals, newest id, `expireSec`, estimated age, cache headers, and whether the answer was the shop's home page. It returns the rows. It doesn't touch the panel lists. |
| `BFA.saveHome()` | Reads the home page once, in the current style, and downloads it as `home-raw-<time>.html`, trimmed: everything outside `#content` removed and the header (mini-cart, account name) dropped. This produces the G7 test fixture without personal details. |
| `BFA.testHome(html)` | Runs `readHomePage(html)` and the normal ingest on the given text, with no network, then returns the read. It is for testing alerts and Buy now against a fixture. It is only available in the checking tab. |

## 3. Settings (top of the script)

The new keys are listed in [data-model.md §4](../data-model.md#4-settings-top-of-the-script-settings): `homeIntervalSec`, `homeTimeoutSec`, `homeStaleSec` and `homeStyles`. Existing keys keep their meaning. Of those, `requestTimeoutSec`, `requestGapMs` and `maxBackoffMin` still apply to the regular checks, and `maxBackoffMin` also caps the home-page back-off.

## 4. Network behaviour (what the shop sees)

- At most as many `GET /` in flight as the "… at a time" choice (1–3; one during a refusal back-off), starting no more often than the Home page delay divided by that number (FR-003, SC-007).
- Only the HTML is requested. The response is read as text and never rendered, so no pictures, scripts or styles load (FR-005).
- Request styles (research R1):
  - `you`: `credentials: 'include'`, `cache: 'no-store'`, `Accept: text/html`. The same cookies as the user's own page loads.
  - `fresh`: `credentials: 'omit'`, `cache: 'no-store'`, with a unique `?_bfa=<time>` so saved copies are skipped.
  - `plain`: `credentials: 'omit'`, `cache: 'no-store'`, plain `/`.
- After a home-page read, the next Store API request still waits `requestGapMs`, so the two sources don't burst together (research R9).
- Nothing is changed to look like something else: no user-agent spoofing, and no solving or skipping of Cloudflare's checks (FR-020).
