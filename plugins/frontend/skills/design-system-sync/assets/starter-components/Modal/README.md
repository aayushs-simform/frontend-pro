Modals interrupt the page to confirm or collect one decision.

## Spec

A dialog on `surface`, `radius-lg`, `elevation-3`, 24px padding, maximum width 448px, over a `black` scrim at `opacity-scrim`. Title in `h3`, body in `body` and `text`, a 44px close button at the end. Actions at the end: the primary action last, a Bordered button for Cancel before it. Build it on the native `dialog` element so the browser handles focus trapping, Escape, inert background and focus return. A destructive confirm uses the primary button and names the action ("Delete project"), not "Yes".

## What you provide

A title that states the decision, one or two sentences of consequence, and two buttons. Do not put forms longer than three fields in a modal.
