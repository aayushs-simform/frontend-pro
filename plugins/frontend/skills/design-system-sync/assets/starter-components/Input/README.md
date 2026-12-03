Input fields collect short text: names, emails, search terms.

## Spec

A `label` above (`text-muted`, 12px, a `text-error` asterisk when required), the field, and a `caption` hint in `text-muted` below. The field is 44px high, `radius-sm`, 1px `border-control` border, `surface` fill, `body` text in `text-strong`; the placeholder is `text-muted`. Focus: `border-focus` border plus a 2px outline. Error: `status-error-border` border and the hint replaced by the error message in `text-error`. Disabled: `surface-subtle` fill with `text-disabled`.

## What you provide

A label, a matching `for` and `id`, and a hint or error. Never use the placeholder as the label.
