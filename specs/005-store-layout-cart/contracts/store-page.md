# Contract: What the Store Page Shows

The page's visible parts that this feature changes, and the words it uses. Everything not named here is as in [004's contract](../../004-live-browse-store/contracts/store-page.md). The reasons are in research R1–R5, R7, R10 and R11.

## Widths

| Window | Header | Filters | Cards per row | Side padding |
|---|---|---|---|---|
| 960 px and wider | one row: brand, search, **Sync**, **Update data**, **Saved** | a 250 px column on the left, sticky under the header | as many 200–280 px cards as fit | 24 px |
| 481–959 px | two rows: brand and buttons, then the search box | a sheet from the **Filters** button | as many 180 px-plus cards as fit (2–4) | 24 px |
| 480 px and below | two rows. **Saved** shows the heart and count only. At 400 px and below the brand's name is on two lines. | the sheet | 2 | 12 px |

- Nothing is limited to 1,320 px. The header, the results and the footer all use the window's width.
- The page never scrolls sideways at 320 px and wider. The filters never scroll sideways.
- **Below 960 px**:
  - buttons, chips and the sort menu are at least 40 px tall;
  - boxes and menus use 16 px text;
  - no visible text is smaller than 12 px.

## Header

The category row is gone from under the header. Nothing else moves.

## Filters (column or sheet), top to bottom

1. **Category**:
   - **All** and each category, one per row, with its count. The first 8 show; then **Show all 21** (the real number) or **Show fewer**.
   - The chosen category is highlighted and always shown. Choosing one works as the row did.
   - It keeps the markup `#cats` › `button.cat[data-cat]`, with `aria-pressed`.
2. **Condition**: shown only when some item has a grade.
   - A checkbox per level, most common first, each with its count: **Superb** 2,104, **Good** 1,877, …
   - Then **No grade**, with its count, when any item has none.
3. **Discount**, **Price**, **Date added**, **Brand**, **Photo**: as today.
4. **Show**:
   - **Hide sold-out items**: new, the first row, ticked by default;
   - **New since your last visit** / **Added in the last update**, **Market-checked items**, **Several units in stock**, **Hide items with a condition note**: as today.

## Active-filter chips

As today, plus:
- "Condition: Superb, Good" (the levels in the order they are listed). × clears the Condition filter.
- "Sold-out items shown", only while **Hide sold-out items** is unticked. × ticks it again.
- "Clear all" empties the Condition filter and ticks **Hide sold-out items**.

## Result count

"**N** items" counts groups that aren't sold, with or without sold items shown.

## Card

As today, plus:
- **The condition tag**: `<span class="b cond">Good</span>` among the badges when the item has a grade. Long levels end with "…".
- **The cart button**, the last row of the card body, full width:

| State | Label | Opens in a new tab |
|---|---|---|
| In stock, ID known | **Add to cart** | `https://buyfromauction.in/cart/?add-to-cart=<id>` |
| Already sent this visit | **In cart · View cart** | `https://buyfromauction.in/cart/` |
| In stock, ID unknown (built-in list, CSV) | **Open to add** (tooltip: "Opens the listing; add it to the cart there") | the listing's page |
| Sold | no button | — |

- **Sold cards**:
  - With **Hide sold-out items** ticked, a card whose group sells is removed within 5 s of the store learning it. The cards after it move up.
  - Unticked, it is redrawn with **Sold out** and a greyed picture, as in 004.
- **No market row**: the "Checked against the market" section above the results is gone.

## Detail panel

As today, plus:
- **`.dmeta`**: `<span class="b cond">Prime > Good Condition</span>`, the whole grade, when known.
- **`.acts`**: the same cart button as the card, after **Open listing in a new tab**.
- **When the open item sells**: the panel stays open, shows **Sold out** and the check line ("Sold · checked with the shop … ago"), and the cart button goes.

## Messages

| When | Toast |
|---|---|
| The browser blocked the cart tab | "Your browser blocked the new tab. Allow pop-ups for this page and try again." |

## Not changed

The search box, sorts, **Show more**, Saved, **Sync**, **Update data**, the header's live line, the footer, photos and the arrivals bar.
