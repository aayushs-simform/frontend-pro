Alerts are inline messages that stay in the page until the situation changes.

## Spec

`radius-md`, 16px padding, 1px border. Each status uses its trio: `status-<status>-bg` fill, `status-<status>-border` border, `status-<status>-text` text. A `label-strong` title and an optional `caption` message; add an action link when the user can fix it. Errors use `role="alert"`, others `role="status"`. Use a Toast for something that just happened and an Alert for a state that remains.

## What you provide

A title that states what is wrong or notable, and one sentence of detail.
