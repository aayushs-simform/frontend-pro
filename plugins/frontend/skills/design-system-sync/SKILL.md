---
name: design-system-sync
description: Create, change and keep in sync a design system across its homes: the Claude design-system artifact (optional), the local design-system folder with component previews, and the Tailwind v4 theme. Works without Figma or any design file: it can generate a complete contrast-safe design system from a few brand inputs or from recommended defaults, or build one from Figma, existing styles or a brand guide. Use when someone wants to create a design system, add, change, rename or remove a color, token, type style, spacing, radius, shadow, component, preview or guideline, pull the latest design system into the repo, or finds Tailwind and the design system disagree. Interviews first, then edits, publishes, mirrors back and verifies.
---

# Design system sync

A design system lives in three places that must never drift:

| Place | What | Edited by |
| --- | --- | --- |
| **Claude artifact** (type: Design System) | The published, browsable source people and agents read | the `Artifact` tool |
| **`design-system/` in the repo** | Full local mirror: `tokens.json`, guideline `.md`, `components/<Name>/{README.md,preview.html}`, `assets/`, generated `api/`, `manifest.json`, `tokens.css` | mirror of the artifact's `project/` folder |
| **Tailwind theme** (default `src/styles/design-tokens.generated.css`) | Tailwind v4 `@theme`, `text-*` utilities, extra theme overrides | generated from `tokens.json`, never hand-edited |

`tokens.json` is the single input to Tailwind. Run commands from the project root (the folder that holds `design-system/`).

Do not skip step 1: a change nobody has examined becomes a token nobody uses.

## 0. Detect the situation

If `.frontend/decisions.json` exists, its `styling.designSystem` block (`tokens`, `generatedCss`) gives the paths and the plugin hooks protect the generated files and re-sync Tailwind when `tokens.json` is edited. Then read `design-system.config.json` in the project root. If it exists it holds (only `tokens` and `tailwindOut` are required; `artifactUrl` and `figmaUrl` are optional):

```json
{
  "artifactUrl": "https://claude.ai/artifact/<id>",
  "figmaUrl": "https://www.figma.com/design/<fileKey>/...",
  "tokens": "design-system/tokens.json",
  "tailwindOut": "src/styles/design-tokens.generated.css",
  "knownContrastExceptions": ["status-warning-border|surface"]
}
```

Then pick the mode:

- **Config present, user wants a change** → steps 1 to 7.
- **Config present, user wants latest** ("pull", "sync") → step 2, then 5 and 6 only (needs an `artifactUrl`).
- **No config** → **bootstrap** (below), then steps 1 to 7 for the first content.
- **No `artifactUrl` in the config → local-only mode.** The `design-system/` folder is the source of truth. Skip steps 2, 4 and 5 (they are about the artifact), edit `design-system/` directly, and run step 6.

Figma is never required. A design file is one possible source, not a prerequisite.

### Bootstrap (no design system yet)

Offer the sources, recommended first, and let the user pick (one question, `AskUserQuestion`):

| Source | When | How |
| --- | --- | --- |
| **No design file: generate it (recommended)** | The user has no design file, or just wants to start | Ask a few brand questions with defaults; the generator builds everything |
| **Figma file** | The user has one and wants it followed exactly | Read it with the Figma tools (below) |
| **Existing code or brand guide** | Tokens already exist in Tailwind config, CSS variables, a style guide or a PDF | Extract the exact values into `tokens.json` using [references/token-format.md](references/token-format.md) |
| **No design system** | The user wants plain Tailwind | Do not install this pipeline; record `styling.designSystem` as none and stop |

#### Generate it (no Figma)

Ask the questions in [references/brand-inputs.md](references/brand-inputs.md) one at a time, each with its recommended default: product name, brand color (a hex, a name, or mood words you turn into three candidates), type feel, corner style, dark mode, whether to also create a Claude design-system artifact, and the Tailwind version. **"Use defaults" or "you decide" is a valid answer for any or all of them**; apply the defaults and list what you applied. Then:

1. `node scripts/generate-tokens.mjs --name ... --primary ... --fonts ... --radius ... --themes ...` (copy `generate-tokens.mjs` and `install-starter.mjs` from this skill's `scripts/` into the project first, with the other two scripts). It writes `design-system/tokens.json` with every text, border, focus and status color chosen to meet WCAG 2.2 AA in every theme, and prints the main contrast ratios and any font `<link>` to add. If the brand color was darkened so white text on it passes, say so.
2. `node scripts/install-starter.mjs` installs the six starter components (Button, Input, Badge, Card, Toast, Tabs) with README and preview, a cover, and a README written as usage rules, all filled from the tokens.
3. Review the output with the user briefly (the README, the contrast summary). Edit anything they want changed.
4. Continue at **Wire it up** below.

Recommend adding more components later one at a time through the normal flow; the starter is a base, not a full library.

#### From Figma

Read the Style Guide and component pages with the Figma tools (`get_metadata`, `get_design_context` with `forceCode`, `get_screenshot`); take exact values from code output, never from screenshots; copy logos as files. Build the content following [references/artifact-protocol.md](references/artifact-protocol.md): tokens exact from source, README as usage rules, one preview per component, a cover. Fill gaps the file does not cover with `generate-tokens.mjs` defaults, marked as assumptions in the usage notes.

#### Wire it up (all sources)

1. **Artifact (optional).** If the user wants one (default yes when the Artifact tool is available): `Artifact` action `quickstart` with `intent: "other"` and `design_systems: false`, then publish with the Design System `type_url` it lists, a `title`, `auto_open: "after_first_write"`, no files; record the URL as `artifactUrl` in `design-system.config.json`, then publish the files (step 4). If they decline or the tool is unavailable, work local-only and omit `artifactUrl`.
2. Write `design-system.config.json` (`tokens`, `tailwindOut`, plus `artifactUrl`/`figmaUrl` when they exist).
3. If the project uses `frontend-workflow`, add `styling.designSystem` (`tokens`, `generatedCss`) to `.frontend/decisions.json`; if it does not, offer it so the Tailwind theme becomes write-protected and checked.
4. Copy [scripts/sync-tokens.mjs](scripts/sync-tokens.mjs) and [scripts/validate-ds.mjs](scripts/validate-ds.mjs) into the project's `scripts/`, add the package scripts below, import the generated CSS after `@import "tailwindcss";`, add any font `<link>` the generator printed, and continue at step 6.

```json
"ds:sync": "node scripts/sync-tokens.mjs",
"ds:watch": "node scripts/sync-tokens.mjs --watch",
"ds:check": "node scripts/sync-tokens.mjs --check",
"ds:validate": "node scripts/validate-ds.mjs",
"predev": "node scripts/sync-tokens.mjs",
"prebuild": "node scripts/sync-tokens.mjs"
```

For live regeneration in Vite dev, add a small plugin that watches `tokens.json` and calls `generate()` from `sync-tokens.mjs` (see the example in [references/artifact-protocol.md](references/artifact-protocol.md)).

## 1. Grill the requirements (before touching any file)

Read the current state first (`design-system/README.md`, the affected component README, `tokens.json`, uses in `src/`) so questions are specific; never ask what files already answer. Ask one question at a time with a recommended answer; use `AskUserQuestion` for discrete choices. Cover, only where it applies:

1. **Why.** Which screen, flow or role needs this? What is wrong today? Is there a reference (Figma node, screenshot, existing screen)? Optional.
2. **Blast radius.** What uses the thing now (search `design-system/` and `src/`)? If a design file is the source, does the change alter one of its values (then it may need the same edit)? Skip when there is no design file.
3. **Name and layer.** Primitive or semantic? Components consume semantic tokens. Names are unique across all token families.
4. **Values.** Exact hex, px, weights, line heights, and their source. Mark anything inferred as an assumption in the usage note.
5. **States.** Default, hover, pressed, focus, disabled, error, loading, selected, empty, overflow.
6. **Accessibility.** Contrast on every ground (4.5:1 text, 3:1 controls, icons and focus), 44px targets, keyboard, ARIA, status beyond color, reduced motion.
7. **Responsive.** Behavior below the mobile breakpoint, density.
8. **Components.** Props or content the consumer provides, variants, sizes, do and don't, realistic content for the preview, and whether it belongs in the system or is page code.
9. **Compatibility.** Visual breaking change or addition? Do extra themes need a value?
10. **Done means.** What will the user check to accept it?

Restate the agreed change (what changes, in which files, acceptance checks) and get a clear yes. On "just do it", state your assumptions in one message and continue.

## 2. Pull the live artifact first

People edit the artifact page, so its copy wins over any local copy.

1. `Artifact` action `read` on `artifactUrl` with `paths` for each `project/` file you will change plus `project/design-system.json`. Saved files land under your scratchpad `artifact-files/<id>/project/`.
2. If a live file differs from the mirror, say what differs, then continue from the live one; copy it over the mirror with `cp` (never `rm -rf` a variable path).
3. The live `tokens.json` is normalized by the page (unused fields are `""`, `null`, `"0"`); the sync script already ignores these. Keep it that way.

## 3. Make the change

In local-only mode edit `design-system/` directly. Otherwise edit in a scratch folder shaped like the artifact's `project/`, or in the mirror then copy; files you author must end byte-identical in both. Follow [references/token-format.md](references/token-format.md) for `tokens.json` and component rules, and [references/artifact-protocol.md](references/artifact-protocol.md) for what you may and may not write.

Essentials:
- **Author:** `tokens.json`, `README.md` and other root `*.md`, `components/<Name>/{README.md,preview.html}`, `components/Cover/preview.html`, `assets/<Group>/README.md`, `design-system.json` (last call only).
- **Never write:** generated `tokens.css`, `api/**`, `manifest.json`, anything outside `project/`.
- Every token has a `usage` note naming its grounds and, for text colors, a computed contrast ratio.
- Preview line 1 is `<!-- @dsCard group="..." height=N subtitle="..." -->`; colors use `var(--token, #fallback)`; realistic content; no iframe/object/embed/noscript.
- Change only what was agreed.
- If the project has shadcn set up (`.frontend/decisions.json` has `ui.kit`, or `components.json` exists), a token change must keep the tokens the shadcn theme needs and must regenerate the bridge: run `node scripts/shadcn-bridge.mjs` after `sync-tokens` (the `ds:sync` script should do both; `guard` reports `kit-bridge` and `kit-tokens` otherwise). A component documented in `design-system/components/` is implemented by shadcn, not written by hand; use the `design-system-components` skill to add or update it.

## 4. Publish to the artifact

One `Artifact` publish: `url` = `artifactUrl`, `root` = your folder (holds `project/`), `file_path` = absolute path of one changed file, `files` = `{ "project/<path>": "project/<path>" }` for the rest (max 255 paths per call; `null` removes, only when the user asked). Send `project/design-system.json` in the last call only, re-read right before: keep every key and `createdOnFiles`, update `lastChange` (`by`, `at`, `via`, `note`). Images and logos are asset uploads recorded in the index, not `files`. If refused because someone saved meanwhile, re-read, redo the edit on the fresh files, retry once, then tell the user. The artifact is private; never claim others can open it unless a read shows it is shared.

## 5. Mirror back, including generated files

After publishing, the page regenerates `tokens.css`, `api/**`, `manifest.json`. `read` those plus every changed file (and `project/design-system.json`) and copy them into `design-system/` at the same relative paths (without `project/`). Fetch changed assets by id into `design-system/assets/<Group>/`.

## 6. Sync Tailwind and verify

```bash
node scripts/sync-tokens.mjs     # or pnpm ds:sync: regenerate the Tailwind CSS from tokens.json
node scripts/validate-ds.mjs     # names unique, aliases resolve, contrast pairs, previews well formed
node scripts/sync-tokens.mjs --check
node scripts/guard.mjs            # when the project has frontend-workflow: also checks drift and token use in changed files
<project build command>          # Tailwind accepts the theme and utilities compile
```

Then read the results, do not assume: grep the generated CSS for each new or changed token and `text-<style>` utility; use a new utility once in source and rebuild if it is meant to be used; fix every validator error (a warning is acceptable only for a listed `knownContrastExceptions` color that components pair with text or an icon); check the contrast of anything a changed preview paints; if the Browser pane can open the preview, look once, otherwise say previews were not viewed. If a token or class that is renamed or removed is used in `src/`, update it or list it for the user.

## 7. Report

Say plainly what changed in each of the three places, what was verified and how, what was not (for example previews not viewed in a browser), assumptions made, and follow-ups (other apps still using old values). Do not commit unless asked.

## Never

- Hand-edit the generated Tailwind CSS, `tokens.css`, `api/**` or `manifest.json`.
- Define a Tailwind palette, radius or breakpoint outside `tokens.json`.
- Invent values and present them as coming from a design file, or redraw or approximate a logo. Generated or assumed values are marked as such in usage notes.
- Publish over the artifact without reading its live version first.
- Run `rm -rf` on a shell variable.
