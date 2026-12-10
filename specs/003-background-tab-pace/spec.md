# Feature Specification: Keep the Watcher's Pace in a Background Tab

**Feature Branch**: `003-background-tab-pace` (spec folder only; no git branch was created). It builds on `002-home-read-timeout`, which isn't merged into `main` yet.

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "spec the web worker timer fix". In full: "Keep the deal watcher (flash-sale-capture.js) on pace when its buyfromauction.in tab is in the background, using a Web Worker timer. Evidence from the first live sample on 2026-12-10 (specs/002-home-read-timeout/research.md, "First live sample"): with the shop tab in the background, home-page reads came exactly 60 seconds apart (18:09:22, 18:10:22, 18:11:22, ...) instead of every 5 seconds, because Chrome throttles timers in tabs that have been hidden for more than 5 minutes (chained timers wake at most once a minute). The listings check ("Check every ... sec", 10 s by default) is paced the same way, so it is slowed down too. Feature 001's research R6 kept "a Web Worker timer" in reserve for exactly this. The fix: drive the watcher's pacing (the home-page reads and the listings checks) from a Web Worker timer, which Chrome doesn't throttle this way, so both keep the paces set in the panel ("Home page every ... sec", "Check every ... sec", "... at a time") while the tab is hidden, with the same limits as today (watch hours, one checking tab, back-off after refusals, no more requests than the boxes allow). The user's standing instruction: only touch the part that needs to change; everything else is working fine."

## Terms used in this spec

Terms from [feature 001](../001-homepage-deals-feed/spec.md#terms-used-in-this-spec) and [feature 002](../002-home-read-timeout/spec.md#terms-used-in-this-spec) mean the same here. This spec adds:

- **Background tab** (or **hidden tab**): a shop tab that isn't on screen. Another tab is in front of it, its window is minimised, or the window is covered by other windows.
- **Pace**: how often the watcher reads the home page ("Home page every … sec" and "… at a time") and runs the listings check ("Check every … sec"). It also covers the short pause, about 1.5 seconds, that the watcher keeps between the requests inside one listings check.
- **Background timer**: a way of keeping time that the browser doesn't slow down in a background tab. The user chose a Web Worker timer, which feature 001's research R6 kept in reserve for this. Planning confirms that it works.

## What is happening today

- **The evidence**: in the first live sample (2026-12-10, 18:09–18:16 IST; see "First live sample" in 002's research), the shop tab was in the background. Home-page reads came exactly 60 seconds apart (18:09:22, 18:10:22, …), although the box said every 5 seconds.
- **The cause**: that is Chrome's rule for background tabs. Once a tab has been hidden for 5 minutes, a page's repeating timers run at most once a minute. The watcher paces both of its checks with such timers, so in a background tab:
  - the home page is read about once a minute instead of every 5 seconds;
  - the listings check runs about once a minute instead of every 10 seconds;
  - a check that needs several requests spreads them a minute apart, so it can take several minutes. That happens when a burst of listings arrives, and on every full check, every 10 minutes.
- **Only the timers are slowed**: the network requests themselves aren't slowed, only the timers that start them.
- **The status line already shows it**: with 002, the title says "(a new copy about every 60 s)".
- **Why it matters**: the watcher is meant to run in a background tab ("a background tab is fine", say the script's own instructions). So this costs most of its speed exactly when the user isn't looking, which is when its alerts matter most.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Deals keep arriving at the set pace while the shop tab is in the background (Priority: P1)

The user leaves the shop tab in the background, behind another tab or another window, and works on something else. The watcher keeps reading the home page at the pace the box says, every 5 seconds by default. A new Deal of the Day reaches the panel, and a matching one beeps and pops up, just as quickly as when the tab is in front.

**Why this priority**: the watcher is meant to run unattended in a background tab. Today, after 5 minutes hidden, it slows to one read a minute, which can make every deal up to a minute late.

**Independent Test**: hide the shop tab for 30 minutes during watch hours, while the shop answers quickly. Then `BFA.home().recent` shows reads about 5 seconds apart, not 60, and the title doesn't say "(a new copy about every 60 s)".

**Acceptance Scenarios**:

1. **Given** the shop tab has been in the background for 10 minutes and the box says every 5 sec, **When** the shop answers in under 5 seconds, **Then** home-page reads start about every 5 seconds, each within 1 second of its planned time.
2. **Given** "… at a time" is 2, **When** the tab is in the background, **Then** reads start every 2.5 seconds, as they do with the tab in front.
3. **Given** a new deal that matches a watch appears while the tab is in the background, **When** the next read finds it, **Then** the sound and the pop-up come within 1 second of that read, as they do today.
4. **Given** the shop refuses a read while the tab is in the background, **When** the watcher backs off, **Then** the waits are the same as with the tab in front: 10, 20, 40 s and so on, up to a minute.

---

### User Story 2 - Listings checks keep their pace too (Priority: P2)

The same goes for the listings check. It runs at the "Check every … sec" pace, 10 seconds by default. The short pause between the requests inside one check stays short. The full check, every 10 minutes, takes no longer than it does with the tab in front.

**Why this priority**: the listings check fills in condition grades and brands, runs keyword searches, refreshes stock, and catches more new listings than the home page's 12 deals can show. Slowed to a minute per request, a full check can take many minutes in the background.

**Independent Test**: hide the shop tab for 30 minutes during watch hours, then count the listings requests. Checks should start about every 10 seconds, and a full check's requests should go out about 1.5 seconds apart.

**Acceptance Scenarios**:

1. **Given** the tab has been in the background for 10 minutes and "Check every" is 10 sec, **When** the shop answers quickly, **Then** listings checks start about every 10 seconds.
2. **Given** a check needs several requests, **When** the tab is in the background, **Then** the requests go out about 1.5 seconds apart, as they do with the tab in front, not a minute apart.

---

### User Story 3 - If the browser won't allow it, nothing breaks, and the watcher says so (Priority: P3)

Sometimes the browser, or the shop's page, doesn't allow the background timer. Then the watcher works exactly as it does today, and shows a note once: checks may slow to about once a minute while this tab is in the background, and keeping the tab visible avoids that.

**Why this priority**: the fix depends on the browser, so the user should know when it isn't working instead of having to guess.

**Independent Test**: run the watcher with the background timer made unavailable. The watcher checks as it does today, and the note appears once.

**Acceptance Scenarios**:

1. **Given** the background timer can't start, **When** the watcher starts, **Then** it checks exactly as it does today and shows the note once.
2. **Given** the background timer is working, **When** the watcher runs, **Then** the note never appears.

---

### Edge Cases

- **Hidden for less than 5 minutes**: the same pace as in front. Chrome's milder slowing in the first minutes doesn't matter either.
- **Window minimised or covered by another window**: the same as a background tab.
- **Computer asleep or lid closed**: nothing runs, as today. When it wakes, the existing catch-up note explains the gap and the checks resume.
- **Chrome freezes or unloads the tab** (Memory Saver, Energy Saver): nothing runs, as today, and that includes the background timer. The existing notes still apply, as does the advice to add buyfromauction.in to "Always keep these sites active".
- **Several shop tabs**: only the checking tab keeps the pace. It keeps its turn while in the background, and the other tabs stay on standby and show its results.
- **The background timer stops working while the watcher runs**: the watcher carries on with today's timing, with no gap longer than one planned interval, and shows the note (FR-006).
- **Watch hours end while the tab is hidden**: checks stop at the end of watch hours and start again at the next window, as today.
- **Back-off after refusals while hidden**: the same waits as with the tab in front.
- **The watcher is pasted again, stopped or reloaded**: the old copy's pacing stops completely. One tab never runs two sets of checks.
- **The tab comes back to the front**: nothing changes. There is no burst of catch-up checks and no "Watcher was paused" note, unless the computer slept or Chrome froze the tab.
- **Phones**: phone browsers suspend background tabs completely. This feature changes nothing on phones, and the phone layout is unaffected.
- **Power use**: keeping the pace in a background tab uses about as much power as keeping the tab in front.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: While its tab is in the background, the checking tab MUST start home-page reads at the pace set by "Home page every … sec" and "… at a time". The pace MUST be the same as with the tab in front, however long the tab has been hidden.
- **FR-002**: While its tab is in the background, the checking tab MUST run listings checks at the "Check every … sec" pace, and the full check every 10 minutes. It MUST keep the usual pause of about 1.5 seconds between the requests inside one check, as with the tab in front.
- **FR-003**: Being in the background MUST NOT change anything else about the checks:
  - the same requests;
  - the same limits: "… at a time", the time limits, watch hours, and the back-off after refusals with its cap;
  - never more requests than the boxes allow with the tab in front.
- **FR-004**: The checking tab MUST keep its turn while in the background. Another shop tab MUST NOT take over the checking only because the checking tab is hidden.
- **FR-005**: Stopping the watcher MUST stop its background pacing as well, so one tab never runs two sets of checks. That applies to `BFA.stop()`, to pasting the watcher again, and to reloading the tab.
- **FR-006**: If the browser or the shop's page doesn't allow the background timer, or it stops working, the watcher MUST carry on with today's timing, with no gap longer than one planned interval. It MUST then show a note once, saying that checks may slow to about once a minute while this tab is in the background, and that keeping the tab visible avoids that.
- **FR-007**: Nothing else changes:
  - the panel's look and its boxes, and the status texts;
  - the lists, matching, alerts, Buy now and the cart;
  - the catch-up after sleep or freezing, and Tampermonkey's 4-hourly reload;
  - timers that only animate the panel or wait for the user, which stay as they are.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With the shop tab in the background for 30 minutes during watch hours, at the default settings and while the shop answers in under 5 seconds, the home page is read at least 10 times a minute. The live sample showed once a minute.
- **SC-002**: In the same conditions, at least 5 listings checks start each minute. A check that needs several requests sends them no more than 2 seconds apart.
- **SC-003**: Over the same 30 minutes, the shop receives no more requests than it would with the tab in front at the same settings.
- **SC-004**: After 30 minutes in the background, with the computer awake and the tab not frozen:
  - the title doesn't show "(a new copy about every 60 s)" while the shop is quick;
  - bringing the tab to the front shows no "Watcher was paused" note.
- **SC-005**: When the background timer can't run, the watcher checks exactly as it does today, and the note appears once. When the timer is running, the note never appears.
- **SC-006**: Everything that passes today still passes: both offline test files, and the 37 stand-in checks from feature 002.

## Assumptions

- **Browser**: Chrome on a desktop computer, which is the user's setup (Chrome 159 on macOS). Other browsers slow background tabs in their own ways. If the background timer doesn't help in one of them, it keeps today's behaviour there.
- **The approach**: Chrome slows a page's timers in the background, but lets a page's background helper (a Web Worker) keep time normally. That is the approach the user chose, and the one 001's research R6 kept in reserve. Planning confirms it on Chrome 159 before anything is built.
- **The shop's page**: it lets the watcher start such a helper. Planning checks the page's security rules, and FR-006 covers the case where it doesn't.
- **The network**: requests aren't slowed in background tabs, only the timers that start them. A request that is already out finishes normally, as today.
- **Load on the shop**: a background tab now sends what the user already accepts with the tab in front. At the defaults that is about 12 home-page reads and 6 listings checks a minute, instead of 1–2 a minute in a slowed background tab. The boxes still control it, and the risk of the shop's bot check is the same as with the tab in front.
- **Out of scope**:
  - tabs that Chrome freezes or unloads, and a sleeping computer;
  - phones, which suspend background tabs;
  - the `plain` way of asking and the shop's saved copies (002's notes: `BFA.reset()`);
  - anything about what the checks request.
- **Depends on**: features 001 and 002. This feature builds on branch `002-home-read-timeout`, which is pushed but not yet merged into `main`, and which also carries the phone layout.
- **The user's standing instruction**: only touch the part that needs to change; everything else is working fine.
