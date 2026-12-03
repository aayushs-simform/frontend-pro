Tooltips name an icon or explain a term on hover and keyboard focus.

## Spec

`black` fill, `white` `caption` text, `radius-xs`, 8px by 12px padding, `elevation-2`, maximum width 240px. Appears after hover or immediately on keyboard focus; hides on Escape or blur. Connect it to its target with `aria-describedby`; the target keeps its own accessible name. Use `z-tooltip` so it sits above everything.

## What you provide

One short phrase. No links, buttons or essential information: touch users cannot hover.
