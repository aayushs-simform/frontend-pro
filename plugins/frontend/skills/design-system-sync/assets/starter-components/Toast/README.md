Toasts confirm something that just happened or report a problem, then leave.

## Spec

`radius-md`, `space-4` padding, 1px border. Each status uses its trio: `status-<status>-bg` fill, `status-<status>-border` border and icon, `status-<status>-text` text. A leading icon and a `label-strong` title carry the status, not color alone. Add a `caption` message and a close button. Success toasts dismiss after five seconds; errors stay until closed. Use `role="status"`, or `role="alert"` for errors.

## What you provide

A title and one sentence ("Project saved. Your changes are live.").
