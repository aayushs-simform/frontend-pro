Buttons start an action: create, save, confirm.

## Variants

- **Primary**: `action-primary` fill, `text-on-primary` label. One per view.
- **Secondary**: `action-secondary` fill, `text-on-primary` label.
- **Bordered**: `surface` fill, 1px `action-primary` border, `text-link` label.
- **Text**: no fill, `text` label, for tertiary actions.
- **Icon**: circular `radius-pill`, one icon, needs an accessible name.

## Spec

Height 44px, horizontal padding `space-5`, radius `radius-md`, label in `label`. Hover moves primary to `action-primary-hover`; pressed to `action-primary-pressed`; disabled uses `action-primary-disabled` with `text-disabled`. Focus shows a 2px `border-focus` outline with a 2px offset.

## What you provide

A label of two or three words starting with a verb, and an optional icon. Never place two primary buttons in one view.
