# Contract: The Watcher's Panel (Computers Only)

What changes in the deal watcher's panel. The reasons are in research R12. On a phone (`.panel.phone`, decided by `isPhone()`) nothing here applies, and the panel is exactly as today.

## Top bar (`header`)

```text
● Deal watcher  <.sum>                           [Controls ▾] [Big view] [Hide]
```

- **Controls ▾ / Controls ▴**: `button.hbtn.foldbtn[data-a="fold"]`, with `aria-expanded` set to `true` when the pane is open. It isn't shown on a phone.
- **`.sum`**, by state:

| Panel state | `.sum` shows |
|---|---|
| Hidden (**Hide** pressed) | as today: "3 matches · 12 new", or the title |
| Folded | the short status line (below) |
| Open | empty, as today |

## The short status line (folded)

| Watcher state | Text | `.sum.warn` |
|---|---|---|
| Watching | "Watching · home 5 s · listings 10 s" | no |
| Watching, home page failing | "Watching · home 5 s · listings 10 s · Home page refused (HTTP 403); next try in 20 s" (the home-page part of the status line) | yes |
| The shop is refusing requests | "The shop is refusing requests" | yes |
| The shop is slow | "The shop is slow to answer" | yes |
| No connection | "No connection to the shop" | yes |
| Another tab checks | "Standing by" | no |
| Outside watch hours | "Asleep until Mon 9:00 am" | no |
| Any of these, with alerts not working | the text above, then " · Desktop alerts off" (or another label below) | yes |

- It updates every second, with the open pane's lines, so a problem shows at the same moment either way.
- It ends with "…" when the bar is too narrow.
- The dot keeps its colours: `live`, `warn`, `bad`, `idle`, and `busy` while checking.

## The pane (`section.status`)

- **Folded**: the panel has the `.fold` class, and `.status` isn't displayed. Its elements stay in the DOM, so their text can still be read (`BFA`, the tests).
- **Open**: as today. On a computer, the alert label and its button are now inside `.controls`, before **Check now**:

```text
Watching · home page every 5 sec · listings every 10 sec          Check every [10] sec  Home page every [5] sec
Home page: nothing new 3 s ago (answered in 1.2 s) · Next …       [1] at a time  Read [20] per request
                                                                   Alerts on [Test alert]  [Check now] [Checkout]
```

There is no separate alert row under the status.

## The alert label

`.alerts .msg`. The full message is its tooltip, and the button's.

| `alertsInfo()` state | Label | Button | Warning pill |
|---|---|---|---|
| on | "Alerts on" | **Test alert** | no |
| `perm` (pop-ups not yet allowed) | "Desktop alerts off" | **Turn on alerts** | yes |
| `sound` (muted until a click) | "Sound muted" | **Turn on sound** | yes |
| denied | "Pop-ups blocked" | **Test sound** | yes |
| switched off in SETTINGS | "Alerts off in SETTINGS" | **Test alert** | no |

## Preference

- `bfaWatcher.ui.v1` › `fold`: `true` (default) or `false`. Set by **Controls**, and kept in this browser.
- The internal `VERSION` doesn't change.

## Unchanged

- The tabs, the lists, Big view, **Hide**/**Show**, the note row (`.note`) and the speed boxes' behaviour.
- **Check now**, **Checkout**, **Buy now**, the alerts themselves, and everything on a phone, including **Settings**.
