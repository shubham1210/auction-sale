# Feature Specification: Home-Page Reads That Don't Give Up at 15 Seconds

**Feature Branch**: `002-home-read-timeout` (spec folder only; no git branch was created)

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "see the below request that we are making from @flash-sale-capture.js but this request is faling at 15 sec. exactly [a copied request: `GET https://buyfromauction.in/` with `accept: text/html`, `cache-control: no-cache`, `pragma: no-cache`, `priority: u=1, i`, `referer: https://buyfromauction.in/`, `sec-fetch-dest: empty`, `sec-fetch-mode: cors`, `sec-fetch-site: same-origin`, Chrome 159 on macOS, and no cookie line] when i debug this in the browser its wotold me this. [DevTools' explanation of `net::ERR_ABORTED`: a navigation or reload that cancels a pending request; a 15-second timeout where 'the browser (or a script) might give up'; a request made by a script rather than a page load (`sec-fetch-mode: cors`, `sec-fetch-dest: empty`), which is aborted if the page unloads; and suggestions to check the Initiator column, tick Disable cache, and check the referer.] i want to solve above problem becuase when i open this as normal hit in th browser i never get this timeput error"

## Terms used in this spec

Terms from [feature 001](../001-homepage-deals-feed/spec.md#terms-used-in-this-spec) mean the same here: deal watcher, regular checks, home-page check, Deals of the Day and peak hours. This spec adds:

- **Home-page read** (or **read**): one request the watcher makes for the shop's home page, as part of the home-page check.
- **Normal page load**: opening or reloading https://buyfromauction.in/ in a browser tab the ordinary way. The browser shows the page as it arrives and waits for as long as the shop takes.
- **Time limit**: how long the watcher waits for one read before giving up on it. Today it is 15 seconds (001 FR-004).
- **Page-load limit**: the longest the shop's network keeps a normal page load waiting before it sends its own timeout page instead. That is 125 seconds by default on this shop's network, which then answers HTTP 524. Planning checked the figure in the network provider's documentation on 2026-12-10 ([research R1](research.md#r1-the-time-limit-150-seconds)); an older 100-second figure is out of date.

## What is happening today

- **The failing request is the watcher's own read.** DevTools sees a request made by a script (`sec-fetch-mode: cors`, `sec-fetch-dest: empty`), not a page load. Its initiator is the watcher.
- **The 15 seconds is the watcher's own time limit** (001 FR-004, research R10). When it runs out, the watcher cancels the request itself, and DevTools records a request cancelled by the page as `net::ERR_ABORTED`. That is why it is always exactly 15 seconds. The shop and the network haven't given up. The panel shows these reads as "slow: no answer within 15 s".
- **A normal page load has no such limit.** At a busy moment the browser waits as long as the shop takes and shows the page as it arrives. The same slow answer is then a slow page, not an error, which is why a normal load "never times out".
- **So at peak the watcher throws away every answer just before it arrives.** The 15 seconds was chosen before 001's peak probe (task T011) had measured anything. When the shop takes longer than that, the home-page check gets nothing at peak, though it was added to get deals faster at peak.
- **Giving up doesn't spare the shop.** It usually goes on building the page after the browser stops waiting. Each abandoned read costs the shop a whole page for nothing, and the next read starts waiting from zero.
- **Not known yet: whether the read is also slower than a normal load, not only less patient.** It asks differently. It says it wants no saved copy (the `cache-control: no-cache` and `pragma: no-cache` lines), its accept line is shorter, and it comes from a script rather than the address bar. The copied request also has no cookie line. Either the cookies were left out when copying, or the watcher had moved to reading without the login after a refusal; it stays on that way of asking until the script is updated or reset from the console. User Story 2 measures this before User Story 3 changes anything.
- **The other causes in the DevTools explanation don't apply.** Nothing navigates away from the tab or reloads it at the 15-second mark, and turning off the browser's cache doesn't change a limit the watcher sets itself.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A slow home page still reaches the panel (Priority: P1)

At a busy moment the shop takes 20, 30 or 40 seconds to send its home page. The watcher waits for it, as a normal page load does, instead of giving up at 15 seconds. When the page arrives, its Deals of the Day reach New listings and Matches exactly as a quick answer's would, with the usual sound, pop-up, Buy now and checkout. The watcher gives up only in these cases: the shop or its network ends the request, the connection fails, or the read reaches the time limit, which is now at least the page-load limit.

**Why this priority**: This is the failure the user sees. At peak every read ends at 15 seconds with nothing, so the check that exists to get deals faster at peak delivers none then. Waiting turns those reads into deals, and costs the shop no more than the abandoned reads did.

**Independent Test**: Run the watcher at peak with the default settings, or against a test copy of the shop that answers after 20 to 60 seconds. Each read waits for its answer. The status line says "answered in 38 s" rather than "slow: no answer within 15 s". A new in-stock deal on that page appears in New listings, and a matching one alerts.

**Acceptance Scenarios**:

1. **Given** the shop takes 40 seconds to send the home page, **When** the watcher reads it, **Then** it waits, uses the page, and the page's new in-stock deals appear in New listings within 1 second of it arriving.
2. **Given** a new deal on a page that took 40 seconds matches a watch, **When** the page arrives, **Then** Matches, the sound, the desktop pop-up and Buy now behave as they do for a quick answer (001 FR-012).
3. **Given** the shop never answers and its network ends the request with its own timeout page, **When** that happens, **Then** the read counts as slow, nothing in the panel changes, the regular checks carry on, and the next read follows the usual pace.
4. **Given** "… at a time" is 1 and the shop takes 30 seconds per page, **When** reads run, **Then** only one is out at a time, the next starts as soon as it ends, and the watcher starts no extra reads on its own.
5. **Given** "… at a time" is 2 and the shop builds the page for the read that started second before the page for the read that started first, **When** both answers arrive, **Then** the page the shop built later decides stock and prices, whichever answer arrived first.
6. **Given** a current page took 60 seconds to arrive, **When** the watcher checks whether it is out of date, **Then** it is not reported as out of date, and it doesn't make the next current pages look out of date either.

---

### User Story 2 - See where the time goes, next to a normal page load (Priority: P2)

The user can see how long the shop is taking. While a read is out, the status line shows how long it has been waiting. For each read, the watcher keeps how long the shop took to start answering and how long the whole page took. For a read that didn't finish, it keeps whether the shop had started answering. The watcher also notes how long the shop took for the latest normal load of the home page in this browser, and shows it next to its own reads. That answers the question "is the shop slow, or is the watcher?"

**Why this priority**: It tells the user whether waiting is enough at their peak. It also shows whether the watcher's way of asking is slower than a normal load, which User Story 3 needs. Without it, the next "it fails at N seconds" is guesswork again.

**Independent Test**: At peak, with the watcher running, reload the home page in a second shop tab. The status line and the console's list of recent reads show the watcher's times and the normal load's time side by side. A read that is out shows its waiting time going up.

**Acceptance Scenarios**:

1. **Given** a read has been out for 23 seconds, **When** the user looks at the status line, **Then** it says the home page is being read, and for how long ("reading… 23 s").
2. **Given** the home page was opened or reloaded normally in a shop tab 2 minutes ago, **When** the user looks at the status line's details or the console, **Then** they see how long the shop took for that load next to how long the watcher's latest reads took.
3. **Given** a read ended without the whole page, **When** the user looks at the recent reads, **Then** they can see whether the shop had started answering, how long it took to start, and how much of the page had arrived.
4. **Given** reads are taking longer than the "Home page every … sec" delay, **When** the user looks at the status line, **Then** it shows both the delay in the box and about how often a new copy is actually arriving (for example "about every 30 s").
5. **Given** the user runs the comparison of ways of reading (001's peak probe) at peak, **When** one way takes more than 15 seconds, **Then** its time is measured rather than cut off, and the latest normal page load time is shown with the results.

---

### User Story 3 - Deals no later than a normal page load shows them (Priority: P3)

A person who opens the home page normally sees Deals of the Day as soon as the top of the page arrives. The watcher should be no later. Its read doesn't arrive later than a normal load started at the same moment. When the page arrives in pieces, the deals are used as soon as their section has arrived, without waiting for the rest. Deals of the Day sit in roughly the first half of the page.

**Why this priority**: Stories 1 and 2 make reads succeed and show their times. This story makes reads as quick as the rules allow, so the watcher is never the slow one. It depends on Story 2's measurements. If the read already keeps up with a normal load and the page always arrives in one piece, there is nothing to change.

**Independent Test**: At peak, start a normal load of the home page in a second tab at the moment a watcher read starts, ten times over, and compare the two each time (SC-004). Then run the watcher against a test copy of the shop that sends the top of the page and holds back the rest for 20 seconds. The deals reach the panel without the 20-second wait.

**Acceptance Scenarios**:

1. **Given** a normal load and a watcher read start at the same moment at peak, **When** both finish, **Then** the watcher's page arrived no later than the normal load's, within the margin in SC-004.
2. **Given** the shop sends the part of the home page holding Deals of the Day, then the rest 20 seconds later, **When** the watcher reads it, **Then** the deals reach New listings and Matches as soon as their section has arrived, and the other sections are used when they arrive.
3. **Given** the only way to keep up with a normal load would be to make the read look like a page load, get around a security check, or download pictures, styles or scripts, **When** that is the case, **Then** the watcher doesn't do it. It keeps to 001's limits, and Story 2's times show the difference.

---

### Edge Cases

- **The shop answers just after 15 seconds**: the page is used. Nothing is cut off at 15 seconds any more.
- **The shop's network gives up first** (its own timeout page, HTTP 524, after about 125 seconds): the read is slow ("the shop timed out"), as other HTTP 5xx answers are today. The pace is kept, and nothing in the panel changes.
- **A read that never ends** (no answer, no error, no timeout page): the time limit ends it, and the next read follows. A read can never hold up the home-page check for longer than the time limit.
- **The page stops arriving partway**: the read ends at the time limit like any other and says how much of the page arrived. With Story 3 in place, deals whose section had fully arrived are used. Nothing is concluded from the part that never came.
- **Reads take longer than the delay, with 1 at a time**: as in 001, reads don't overlap. The next one starts when the current one ends, and the status line shows the real pace (FR-009).
- **Overlapping reads (2 or 3 at a time) answer out of order**: the page the shop built later counts as newer, whatever order the reads started or arrived in (FR-005). A page built earlier can still add listings the panel doesn't have yet.
- **Slow answers and the out-of-date check**: a current page that took long to arrive isn't reported as a saved copy and doesn't make the next pages look old. A saved copy is still caught (FR-006).
- **"Check now" while a read is out**: the full check runs at once. The read that is out is not cancelled, and the next home-page read follows when it ends, as in 001.
- **Watch hours end while a read is out**: the read finishes and is used. No new read starts.
- **Tab in the background**: a read that is already out carries on. The browser may hold back the start of the next one, as today, and 001's catch-up note covers long gaps.
- **Refusals** (a security check page, or HTTP 403, 429 or 503): they arrive quickly whatever the time limit, and are handled as today (back-off, then the next way of asking). This spec doesn't change refusals.
- **Normal loads used for comparison**: only their timing is noted. They are not read for deals, and nothing is requested to measure them. Loads of other shop pages (product, cart, checkout) are not compared, since those pages cost the shop differently.
- **The peak probe at a very slow moment**: it takes longer, because each read can now run up to the time limit. It says how far it has got.

## Requirements *(mandatory)*

### Functional Requirements

**Waiting for the home page**

- **FR-001**: The watcher MUST wait for a home-page read until one of these happens: the shop answers, the shop or its network ends the request, the connection fails, or the read reaches the time limit. The default time limit MUST be at least the page-load limit (125 seconds), so that the watcher waits at least as long as a normal page load would. This replaces 001's 15-second limit (001 FR-004). The limit can still be changed in the script's settings.
- **FR-002**: A home-page answer MUST be used however long it took. Its products go through 001's steps unchanged (001 FR-007 to FR-015) and reach the panel within 1 second of the page arriving.
- **FR-003**: The watcher MUST NOT start extra home-page reads because one is slow. The "… at a time" choice (1 by default, 3 at most) and the Home page delay stay the only things that decide how many reads are out and how often they start (001 FR-003, SC-007).
- **FR-004**: A read that ends without the shop's page MUST be handled as a slow or failed read is today. That covers a read that reaches the time limit, one that ends with the shop's or its network's timeout page, and one that loses its connection. Nothing in the panel changes, the regular checks carry on, and the next read follows the pace (001 FR-021).
- **FR-005**: When reads overlap, the page the shop built later MUST count as the newer one, whichever read started or arrived first. A page built earlier MUST NOT undo a later page's stock or prices, but it can still add listings the panel doesn't have yet. This refines 001 FR-003.
- **FR-006**: The out-of-date check (001 FR-006) MUST stay correct however long the shop takes. A current page that took up to the time limit to arrive MUST NOT be reported as out of date, and MUST NOT make later current pages look out of date. A saved copy older than the out-of-date threshold MUST still be reported.

**Seeing where the time goes**

- **FR-007**: While a home-page read is out, the status line MUST show how long it has been waiting, updated at least once a second while the panel is on screen.
- **FR-008**: For each home-page read, the watcher MUST keep these details in its list of recent reads: when it started, which way of asking it used, how long the shop took to start answering, how long the whole page took, and how it ended. For a read that ended without the whole page, it MUST also keep whether the shop had started answering and how much of the page had arrived. The status line MUST show the last read's total time ("answered in 38 s").
- **FR-009**: When reads take longer than the Home page delay, the status line MUST show both the delay set in the box and about how often a new copy of the home page is actually arriving.
- **FR-010**: When the home page is opened or reloaded normally in a tab where the watcher runs, the watcher MUST note when it happened, how long the shop took to start answering, and how long the page took to arrive. It MUST show the latest such load next to its own read times, in the status line's details and in the console's list of recent reads. It MUST NOT make any request of its own to measure this.
- **FR-011**: The comparison of ways of reading the home page (001's peak probe) MUST measure reads that take longer than 15 seconds, up to the time limit. It MUST show the latest normal page load time with its results, and say how far it has got while it runs.

**Keeping up with a normal page load**

- **FR-012**: At busy times, a home-page read MUST NOT arrive later than a normal load of the home page started at the same moment, within the margin in SC-004. The way the watcher asks for the page may be what makes it later, for example by insisting on a freshly built page where a normal load is given one the shop already has ready. If so, the watcher MUST change how it asks. The copy it gets MUST still be current (001 FR-006), and FR-014 MUST still hold.
- **FR-013**: When the home page arrives in pieces, Deals of the Day MUST reach the panel as soon as their section has arrived and the page has been recognised as the shop's home page, without waiting for the rest. The other sections are used when they arrive. A page that stops arriving partway MUST NOT change anything beyond the sections that fully arrived.
- **FR-014**: Nothing in this feature may add load or break 001's rules. A read downloads only the page itself (001 FR-005), no read is made to look like something it isn't, and nothing gets around the shop's security checks (001 FR-020). If keeping up with a normal page load is possible only by breaking one of these rules, the watcher MUST keep to the rules and show the difference (FR-008, FR-010).

**Unchanged**

- **FR-015**: Everything else in 001 MUST stay as it is:
  - the panel's look: no new box, only new status line text;
  - the regular checks and their 30-second limit;
  - refusals and their back-off;
  - watch hours, one checking tab, and "Check now";
  - the alert-to-checkout flow.

### Key Entities

- **Home-page read** (extends 001): when it started, which way of asking it used, when the shop started answering, when the page finished arriving, and how much of it arrived. It also records how it ended, as one of these:
  - answered;
  - refused;
  - not the shop's page;
  - no Deals section;
  - out of date;
  - the shop's own timeout;
  - the time limit, with whether the shop had started answering;
  - no connection.

  It also records when the shop built the page, as far as the watcher can tell. FR-005 and FR-006 use this.
- **Normal page load**: a load of the home page made the ordinary way in a tab where the watcher runs. It has when it happened, how long the shop took to start answering, and how long the page took. It is kept only for comparison and is never read for deals.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a peak afternoon, at least 95% of home-page reads end with the shop's home page, at times when normal loads of the home page in another tab are also working. Today, at peak, reads end at 15 seconds without a page.
- **SC-002**: Over a peak afternoon, the watcher gives up on no home-page read before the time limit. Every read that ends without a page ended in one of these ways: the shop refused it, the shop or its network timed it out, it lost its connection, or it reached the time limit.
- **SC-003**: A new in-stock deal on a page that took 40 seconds to arrive appears in New listings within 1 second of the page arriving. If it matches a watch, the sound and the pop-up start within that second too.
- **SC-004**: Compare a watcher read with a normal load of the home page started at the same moment, 10 times at peak. In at least 9 of the 10, the watcher's page arrives no more than 2 seconds or 20% later than the normal load's, whichever is larger.
- **SC-005**: For each of the last 60 home-page reads, the user can tell from the console how long the shop took to start answering and to finish. For a read that didn't finish, they can tell whether the shop had started answering. The latest normal page load's time is shown alongside. While a read is out, the status line shows how long it has been waiting.
- **SC-006**: Against a test copy of the shop that sends the part of the page holding Deals of the Day 20 seconds before the rest, the deals reach the panel within 1 second of their section arriving.
- **SC-007**: With the same settings, the shop receives no more home-page requests than before this change, and no other files (001 SC-007, FR-005).
- **SC-008**: A current page that took up to the time limit to arrive is never reported as out of date, and a saved copy 2 minutes old is still reported as out of date.

## Assumptions

- **A normal page load** means the user opening or reloading the home page in Chrome, logged in, in the same browser as the watcher. The browser sets no time limit on it. Only the shop's network does: 125 seconds by default, after which it shows its own timeout page (research R1). The shop's network provider lets a larger plan raise that limit, so the quickstart checks this shop's figure at peak.
- **The shop answers at peak** within the page-load limit, since the user never sees a timeout on normal loads. If at some moment it doesn't, this feature can't help then: neither a normal load nor the watcher gets the page.
- **Waiting costs the shop nothing extra.** A read the watcher gives up on usually still costs the shop the whole page. Waiting for it means fewer requests at busy times, not more.
- **Fewer copies a minute at peak, by default.** With "… at a time" at 1, reads that take 30 seconds bring a new copy about every 30 seconds, instead of none. Getting copies more often means more reads out at once. That is the user's choice: "… at a time" set to 2 or 3, with the extra load and security-check risk the README describes. The watcher doesn't do it on its own (FR-003).
- **Not measured yet**: whether the watcher's read arrives later than a normal load, and whether the page arrives in pieces. 001's research thought the shop probably sends the page in one go once it is built (research R3). If so, FR-013 changes nothing, and that is acceptable. The copied request had no cookie line, so planning also checks which way of asking the watcher was using, since the ways may cost the shop differently.
- **The time limit stays in the script's settings**, as in 001 (FR-004), not in a new panel box.
- **Scope**: the home-page read in `flash-sale-capture.js`. The regular checks' 30-second limit isn't changed here, although the same reasoning may apply to it; that could be a follow-up. The Clearance finder page (`index.html`) and `bfa-sync.js` aren't changed.
- **Out of scope**:
  - loading the home page in a hidden frame, or any other way that runs its scripts or downloads its pictures and styles (001 research R1);
  - anything that disguises the watcher's reads or gets around the shop's security checks.
- **Depends on** feature 001: the home-page check, its ways of asking, the out-of-date check, the "… at a time" choice, the status line and the peak probe. This spec changes 001 only where it says so. 001's peak probe (task T011) still hasn't been run. With this feature it can measure reads longer than 15 seconds.
