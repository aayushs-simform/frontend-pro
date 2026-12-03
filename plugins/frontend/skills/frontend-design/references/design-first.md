# Design first: Claude Design, repo copy, approval

Every design task (new screen, redesign, flow, component, visible change) is designed and previewed in Claude Design, approved by the user, stored in the repo, and only then built. The hooks enforce the order; this page is the procedure.

## The loop

1. **Brief** (SKILL step 2). Know the screens, their states and the code paths that will implement them.
2. **Create the design in Claude Design.** Call `Artifact` with `action: "quickstart"` and `intent: "design"`, follow what it returns, and build the canvas. Link the project's design system (the design-system artifact, or install `design-system/tokens.json` as the canvas's design system) so every color, font, space and radius comes from it. No design system yet: use the recommended defaults and say so.
3. **Organise the canvas into pages (tabs).** A canvas has `pages` (shown as tabs); each board carries a `page`. One page per audience or unrelated area, never everything on one page:
   - Different personas or roles (admin, customer, driver, support agent) each get their own page, named for the audience ("Admin", "Customer").
   - UI that is not part of the same flow (marketing site vs. app, settings vs. checkout, an unrelated feature) gets its own page too.
   - Screens of one audience and one flow stay together on their page, in rows: one row per screen (mobile, tablet, desktop left to right, its states in the next row), a `title1` note naming the row, 80px between frames in a row and 120 between rows; frames never overlap.
   - The first page is the default. Mirror the organisation in the manifest: `pages` (`id`, `name`, `audience`) and each screen's `page`. When screens belong to different pages, the manifest and canvas must both list them.
   - Ask in the brief if it is unclear whether two things share an audience; the default is to separate them.
4. **Required content of the canvas.**
   - Per screen, three artboards with these names: `<screen>.mobile.dc.html` (320 to 480px wide, use 390), `<screen>.tablet.dc.html` (600 to 1024, use 820), `<screen>.desktop.dc.html` (1100 to 2200, use 1440).
   - Per declared state (loading, empty, error, long content, forbidden, offline), an extra artboard `<screen>.<breakpoint>.<state>.dc.html`; at least mobile and desktop for each state.
   - Real, specific copy (no lorem ipsum), design-system colors and fonts only, one `h1`, labelled inputs, `alt` on images, `aria-label` on icon buttons, real `<button>` and `<a href>` (never a clickable `div`), targets at least 44px high, text contrast 4.5:1 (3:1 large).
   - Each artboard must fit its width: no fixed widths wider than the board.
5. **Preview.** Publish the artifact and give the user the link. Say what is in it: the screens, the three views, the states, which tokens and components were used.
6. **Stop. Ask for approval** (`AskUserQuestion`: "Approve this design?" with "Approve, build it", "Change something"). Do not write implementation code, even "just the scaffolding", before a yes. Changes requested: edit the artifact, republish, show it again, ask again.
7. **Store the design in the repo.**
   ```bash
   node scripts/design.mjs init <slug> --title "<name>" --artifact <link> --pages "admin:Admin,customer:Customer" --screens "<screen>@<page>[:empty+error+loading],..." --scope "src/features/<x>/**,src/app/<x>/**"
   ```
   Then copy the artifact's `project/` folder to `design/<slug>/project/` (`Artifact` `read` with `paths` and `out_dir: "design/<slug>"`, or copy the files you published). `scope` lists the code globs the design governs. The design system copy in `project/ds/` may be left out; it does not count toward the approval.
8. **Validate.** `node scripts/design.mjs validate <slug>`. Fix every error in the artifact (the source), republish, copy again. Warnings are judgment calls: fix them or say why not.
9. **Approve** (only after the user's yes in step 6):
   ```bash
   node scripts/design.mjs approve <slug> --by "<user name>" --quote "<their words approving>"
   ```
   This records the approver, time, quote and a hash of the design files. It refuses an invalid design. Never write this record by hand; the hook blocks it.
10. **Implement** the code in `scope`, matching the design at each breakpoint and in each state. Compare against the artboards when done and report differences.
11. **Changing the design later.** Any edit to the design files, or republishing the artifact, drops the approval; the code in `scope` is blocked until the user approves the new version. Update the artifact, copy it again, `node scripts/design.mjs mirrored <slug>`, show the user, get approval, `approve` again.

## What the hooks and scripts do

| When | What |
|---|---|
| A design file (`design/**`) is created or edited | Validated at once: manifest fields, page (tab) organisation and frame overlap, artboard naming and width per breakpoint, off-system color and font, spacing and radius off the scale, contrast, accessibility lint, placeholder text. Errors block until fixed. An approved design that is edited goes back to draft. |
| The Claude Design artifact is published or updated | The repo copy is flagged stale and the approval is dropped; Claude is told to copy the files, validate, and ask again. |
| Code in a design's `scope` is written | Blocked unless the design is approved and unchanged since. |
| UI code is written and `decisions.design.required` is true | Blocked unless a design covers that path (or the user waived the design step with `design.mjs waive`). |
| The session ends | Changed designs must fully validate (every screen has all three views and each declared state); no code may sit in the scope of an unapproved design. |
| Organisation | Every audience or unrelated area has its own page in the manifest and on the canvas, each screen's boards sit on its page, frames on a page never overlap. |
| CI | `node scripts/design.mjs validate --all` fails the build on any error, including an approval whose design files changed. |

`node scripts/design.mjs status` shows each design and whether its approval holds.

## When there is no Claude Design

If `Artifact` is not available in the session, build the design as the same set of `.dc.html` artboards in `design/<slug>/project/`, preview them in the browser, and continue the loop from step 6. Say that no Claude Design preview was possible.

## The user says to skip the design

Respect it, once, and record it so the hooks allow the code: `node scripts/design.mjs waive <slug> --by "<name>" --quote "<their words>" --scope "<glob>"`. Offer the design afterwards.
