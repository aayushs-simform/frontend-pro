Tables compare many items across the same fields.

## Spec

`surface` fill, 1px `border` outline and row dividers, no vertical lines, `radius-md` on the container. Header row on `surface-subtle`, `caption-medium` text in `text-muted` with `th scope="col"`. Rows are 56px high with `body` text; hover uses `surface-subtle`; selected rows use `surface-brand`. Numbers align right with tabular numerals. The container scrolls horizontally on narrow screens; below the tablet breakpoint consider Cards instead.

## What you provide

Column headings, one row per record, and a caption or `aria-label`. Paginate beyond about 25 rows.
