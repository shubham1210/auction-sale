# Data Model: Browse Store Fills the Screen, Filters by Condition, Hides Sold Items and Adds to Cart; the Watcher's Controls Fold Away

Phase 1 of [plan.md](plan.md). It adds to [004's data model](../004-live-browse-store/data-model.md); everything not named here is unchanged.

## 1. Row (from the shop)

What `BFASync.run()` returns per listing, `cleanSyncRows()` keeps, and the watcher's snapshot sends.

| Field | Type | Change |
|---|---|---|
| `id, t, s, r, u, img, pub` | as in 004 | none |
| `g` | string, optional | **New.** The shop's condition grade, for example `"Prime > Good Condition"`. `""` means the shop gives none. Missing (`undefined`) means unknown. |

The rows carry `g` as follows:
- `run()` rows always do, from `gradeOf(p)`.
- `byIdAnswer()` entries do, beside `s` and `r`.
- Watcher snapshot rows do only when the listing isn't pending (`!x.pend`). A listing the home page found first has no `g`.
- `cleanSyncRows()` keeps `g` when it is a string, cut to 120 characters with spaces squeezed, and leaves it out otherwise.

## 2. Item (a group)

As in 004, plus:

| Field | Type | Meaning |
|---|---|---|
| `g` | string | The grade every unit in the group shares. `""` means none, or not known yet. Part of the group key. |
| `lv` | string | Not a field: `lvOf(x)` gives `BFASync.levelOf(x.g)`, for example `"Good"`; `""` means **No grade**. Computed when needed, never stored. |
| `merged` | boolean | Set with `sold` when the group was emptied by regrouping (§5). Never shown, even with sold items shown. Not stored. |

**Group key** (`gkey`): `normalised title | rounded price | g`.

**Validation**:
- Listings with different `g` never share a group (FR-015).
- A unit with an unknown grade joins or starts a group with `g: ""`. It moves when its grade becomes known (§5).

## 3. Stored list (IndexedDB `bfa-finder` › `dataset`)

- **Rows**: `pack()` appends a 16th field, `g` (string, `""` when none): `[t, s, r, c, u, img, n, f, pub, e, ex, upd, ids, fs, ck, g]`. `unpack()` reads a missing 16th field as `""`, so a 004 list still loads.
- **`src.graded`**: `1` once a complete whole-list read was made with `bfa-sync.js` 1.3 or later. A missing value makes the store read at once when it opens (FR-014, research R9).
- **What isn't stored**: sold groups (as in 004), so "sold this visit" ends with the visit.

## 4. Page state (`st`) and visit memory

| Field | Type | Default | Reset by **Clear all filters** |
|---|---|---|---|
| `conds` | `Set` of levels (`""` = No grade) | empty (all) | emptied |
| `hideSold` | boolean | `true` each time the page starts | set to `true` |

`cartSent` is a `Map` from the item's key (`keyOf(x)`, its main link) to the shop ID sent to the cart during this visit. It isn't stored. It makes the item's button read **In cart · View cart** (FR-025).

`catAll` is a boolean, `false` at the start: whether the category list shows every row or the first 8 (research R4). It isn't stored.

## 5. Regrouping when a grade arrives

Input: `graded`, a list of `{ u, g }` from `fromRows()` (whole-list read, another tab's read) or `byIdAnswer()` (checks). Only units whose known grade differs from their group's `g` are listed.

For each `{ u, g }`, the unit's group is `G`, and the key `K = gkey({ t: G.t, s: G.s, g })`:
1. **`G` has 1 unit and no other unsold group has `K`**: set `G.g = g`, re-derive it, and redraw its card in place.
2. **Otherwise**: remove `u` (and its ID) from `G`, then `liveAdd()` it with `g`. It joins the group with key `K`, or starts a group at the end of `items`.
3. **If `G` is now empty**: set `G.sold = true` and `G.merged = true`, and drop its card (§6).

Then `liveAfter([])` rebuilds the indexes and counts, and saves. Regrouping never counts as an arrival, so it doesn't feed the arrivals bar.

## 6. A group's life on screen

```text
in stock ──(store learns every unit is sold)──▶ sold
   │                                             ├─ hideSold on : card removed at once; not in cur; not counted
   │                                             └─ hideSold off: card redrawn "Sold out", greyed; not counted
   └─(regrouping empties it)──▶ sold + merged ──▶ card removed at once, whatever hideSold says
sold/merged ──(next visit)──▶ gone (never stored)
sold ──(a unit comes back in stock)──▶ a new group (004 behaviour: sold groups aren't in the key map)
```

## 7. The watcher's panel preference

`bfaWatcher.ui.v1` (`prefs`) gains `fold: boolean`, default `true` through `load()`'s merge. It means:
- `true`: on a computer, the status, speed boxes and buttons are folded, and the top bar shows the short status line;
- `false`: they show.

It is ignored on a phone.

## 8. Shop requests

The request counts and types are unchanged from 004. Two requests ask for one more field:

| Request | `_fields` before | `_fields` after |
|---|---|---|
| Whole-list read pages (`run()`) | `id,name,permalink,prices,images` | `id,name,permalink,prices,images,attributes` |
| Checks by ID (`liveById()`) | `id,prices,is_in_stock,is_purchasable` | `id,prices,is_in_stock,is_purchasable,attributes` |

**Add to cart** is not a store request. It opens a browser tab at `https://buyfromauction.in/cart/?add-to-cart=<id>`, or `/cart/` for **View cart**, or the listing's own page when its ID isn't known.
