# Contract: `bfa-sync.js` 1.3

Additions to [004's contract](../../004-live-browse-store/contracts/bfa-sync.md). Everything there still holds. A page needs `BFASync.version >= 1.3` to go live (research R9).

## `BFASync.version`

`"1.3"`

## `BFASync.run(options)`

As in 004, with two changes:
- It asks the shop for `_fields: "id,name,permalink,prices,images,attributes"`.
- Each row gains `g: gradeOf(product)`, always a string.

The CSV export (`toCSV`) is unchanged and has no grade column.

## `BFASync.gradeOf(product) → string`

The shop's condition grade, the same as the watcher's `conditionOf()`:
1. Find the attribute whose `taxonomy` is `pa_condition`, or whose `name` is "Condition" (any case).
2. Join its terms' names with ", ", and decode the HTML entities.
3. Keep what follows the last "Condition:" (any case).
4. Squeeze the spaces and trim.

It returns `""` when there is no such attribute.

| Product's attribute | Result |
|---|---|
| `{ taxonomy: 'pa_condition', terms: [{ name: 'Prime &gt; Good Condition' }] }` | `"Prime > Good Condition"` |
| `{ taxonomy: 'pa_condition', terms: [{ name: 'Brand:Interio By GodrejCondition:Prime > Good Condition' }] }` | `"Prime > Good Condition"` |
| no attributes | `""` |

## `BFASync.levelOf(grade) → string`

The level the Condition filter uses:
1. Take the last part after `>`.
2. Drop a trailing word "Condition".
3. Trim, and capitalise the first letter.

| Grade | Level |
|---|---|
| `"Prime > Good Condition"` | `"Good"` |
| `"Prime > Superb Condition"` | `"Superb"` |
| `"Good Condition"` | `"Good"` |
| `"like new"` | `"Like new"` |
| `""` | `""` |

## `BFASync.live.fromRows(units, rows, at)`

As in 004, plus:
- Units may carry `g`.
- The result gains `graded: [{ u, g }]`: each listing in both `units` and `rows` whose row has a string `g` that differs from the unit's `g`.

A row with no `g` (unknown) is never listed.

## `BFASync.live.byIdAnswer(askedIds, answer, at)`

As in 004. Each `inStock` entry gains `g`:
- `gradeOf(product)` when the answer has an `attributes` array for that product;
- left out otherwise, which means unknown.
