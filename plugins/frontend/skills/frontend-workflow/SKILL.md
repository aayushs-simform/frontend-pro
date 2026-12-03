---
name: frontend-workflow
description: Record a frontend project's decisions (framework, architecture pattern, state management, design-system rules) and install the enforcement that keeps every later change in line with them: a decisions file, guard script, Claude hooks, CLAUDE.md rules, git hooks, CI checks and PR template. Use right after frontend-stack-setup, when adopting these skills in an existing project, when someone says "enforce", "guardrails", "make sure the team follows", "lock in the architecture" or "keep future changes consistent", and when architecture, state tools or design rules need to change. Interviews first, never overwrites existing config.
---

# Frontend workflow enforcement

Advice is forgotten; enforcement is not. This skill turns the choices made during setup into a record (`.frontend/decisions.json`) and installs several independent layers that check every later change against it, so a human, another developer or a future Claude session cannot quietly drift.

| Layer | Where it runs | What it enforces |
| --- | --- | --- |
| Plugin hooks (shipped in the plugin) | every Claude session in the project | briefs Claude on the decisions at session start; blocks edits to generated files; checks each edited file; regenerates Tailwind when design tokens change; refuses to finish while changed files break the rules |
| Project `CLAUDE.md` block | every Claude session, with or without the plugin | the required workflow and rules in words |
| Project `.claude/settings.json` | everyone who opens the project in Claude Code | prompts teammates to install and enable this plugin; allows the guard command |
| `scripts/guard.mjs` | terminal, git hook, CI | same rules without Claude: architecture boundaries, forbidden libraries, raw colors, non-token Tailwind classes, Tailwind drift |
| Git hook and CI job | commit and pull request | blocks violating commits and merges |
| ESLint boundaries (optional) | editor and lint | the architecture rules at typing time |

Never overwrite existing project configuration. Merge into it, show the diff of anything you changed, and stop for a decision when something conflicts.

## 1. Look at the project

Read: `package.json`, folder structure under the source dir, `CLAUDE.md`, `.claude/settings.json`, `.frontend/decisions.json` (if present), `design-system/` and `design-system.config.json`, existing hooks (`.husky/`, `.githooks/`, `lint-staged` config), CI files, ESLint config. Decide the mode:

- **New**: no `decisions.json`. Create it (steps 2 and 3).
- **Update**: it exists and the user wants to change a decision. Follow the change procedure in step 6.
- **Audit**: it exists; verify the layers below are installed and passing, install what is missing.

If `frontend-stack-setup` just ran, reuse its interview answers; do not ask again.

## 2. Interview (one question at a time, recommended answer first)

Skip anything the repo or the earlier interview already answers. Use `AskUserQuestion` for choices. Every question has a recommended default; "use defaults" or "you decide" is a valid answer for any or all of them: apply the defaults (see the schema reference) and list what you applied.

1. **Confirm what you detected.** Framework, source directory, the architecture pattern the folders suggest, state libraries in `package.json`. Ask the user to confirm or correct each.
2. **Architecture pattern(s) to enforce.** Feature-based, Atomic Design (UI layer), Feature-Sliced Design, domain-driven modules, route-based, or a hybrid. Explain what the guard will enforce for the choice (see [references/decisions-schema.md](references/decisions-schema.md)).
3. **State tools per category.** Server, URL, forms, shared client, flows. For each chosen tool, ask which alternatives are forbidden (for example Zustand chosen: forbid `redux`, `@reduxjs/toolkit`, `mobx`). Offer the default list and let the user edit it.
4. **Design-system rules.** Does the project have a design system? If not, that is fine: ask whether to create one (recommend yes, via `design-system-sync`, which needs no Figma file) or stay on Tailwind defaults; without one, record `styling.designSystem` as null (raw colors then default to allowed, since there are no tokens to use instead; boundaries and forbidden imports still apply). If it does: where are the tokens and the generated Tailwind CSS? Are raw colors forbidden (default yes)? Are arbitrary Tailwind values forbidden (default warn)? Are default Tailwind palette classes forbidden (default yes)? Which paths are protected as generated?
4b. **Design-first.** Ask whether every UI change must be designed in Claude Design and approved before code (recommended: yes for product work). If yes, record `design: { "required": true }` (optionally `"paths"` to limit which folders need a design, for example `["src/features", "src/app"]`). Designs live in `design/<slug>/` and are validated by `scripts/design.mjs`; the frontend-design skill runs the loop.
5. **Component library.** If the design system is implemented with shadcn/ui or shadcn-vue (`design-system-components`), record its path (the `ui` alias folder, usually `src/components/ui`), library and framework so the guard flags hand-rolled native controls (`kit-component`, warning by default), a stale theme bridge (`kit-bridge`) and missing tokens (`kit-tokens`). If a design system exists but shadcn is not installed yet, recommend running `design-system-components` first.
6. **Strictness and legacy code.** New project: errors for boundaries, forbidden imports and raw colors; warnings for accessibility heuristics and arbitrary values. Existing code with violations: use a baseline so only new violations fail, and shrink it over time. Ask which.
7. **Which layers to install.** Default: all. Ask whether the team uses Husky, a plain `.githooks` folder, or no git hooks; which CI system; whether to add ESLint boundaries.
8. **Who else uses this repo.** Do teammates use Claude Code? (Then the project settings should require the plugin.)

Restate the decisions as a short table and get a yes before writing.

## 3. Write the decisions record

Create `.frontend/decisions.json` following [references/decisions-schema.md](references/decisions-schema.md). It is committed to the repo and is the single source the guard, the hooks and the docs read. Also write `docs/frontend-decisions.md`: a short human-readable summary (each decision, the reason, the date) so reviewers and newcomers see why.

## 4. Install the layers

Use the templates in [references/project-templates.md](references/project-templates.md). For each layer: show what you will add, merge it in, then verify it works.

1. **Guard script.** Copy `scripts/guard.mjs` from this skill into the project's `scripts/`. If a design system exists, also copy `sync-tokens.mjs` and `validate-ds.mjs` from the `design-system-sync` skill (the guard runs the drift check through `sync-tokens.mjs`). Add package scripts `guard` (`node scripts/guard.mjs`), `guard:all`, `guard:staged`. Also copy `scripts/design.mjs` from the `frontend-design` skill and add the script `design` (`node scripts/design.mjs status`) and `design:validate` (`node scripts/design.mjs validate --all`).
2. **Project `CLAUDE.md`.** Add or update the managed block (between `<!-- frontend-pro:begin -->` and `<!-- frontend-pro:end -->`), generated from the decisions. Never touch text outside the markers.
3. **Project `.claude/settings.json`.** Merge `extraKnownMarketplaces` and `enabledPlugins` so teammates are prompted to install this plugin, and allow `Bash(node scripts/guard.mjs:*)`. Keep every existing key.
4. **Git hook.** Husky or lint-staged: run `node scripts/guard.mjs --staged --no-drift`; and commit-msg rules if the team has them.
5. **CI.** Add a job step: `node scripts/guard.mjs --all` (plus `--baseline` if used), `node scripts/design.mjs validate --all` when the project has designs, and, with a design system, `node scripts/sync-tokens.mjs --check` and `node scripts/validate-ds.mjs`.
6. **PR template.** Add the checklist from the templates file.
7. **ESLint boundaries (if chosen).** Generate the config for the chosen pattern from [references/eslint-boundaries.md](references/eslint-boundaries.md).

## 5. Prove it works

Do not claim enforcement without testing it:

1. Run `node scripts/guard.mjs --all`. If it reports existing violations, show the count by rule and apply the baseline decision from step 2 (`--update-baseline` only with the user's yes).
2. Create a throwaway violation (for example a file with `bg-[#ff0000]`, or a deep import across features) in a temporary file, run `node scripts/guard.mjs --files <it>`, confirm it fails, then delete the file.
3. If the plugin hooks are active in this session, confirm the session briefing mentions the decisions and that an edit to a generated file is blocked (try it once and report what happened). If hooks are not active until the next session, say so.
4. Run the project's own build and tests to make sure nothing was broken.

## 6. Changing a decision later

Decisions change through this skill, never by silently breaking a rule:

1. Ask why, and what in the codebase must move (list the files affected, using `guard --all` after a trial edit of the decisions).
2. Update `.frontend/decisions.json`, regenerate the `CLAUDE.md` block and `docs/frontend-decisions.md`, and add a line to the project changelog or decision log.
3. Migrate the code or record the remainder in the baseline, with the user's agreement.
4. Re-run step 5.

A one-off exception is a `guard-ignore` comment on the line with a reason, mentioned in the PR; repeated exceptions mean the decision should change.

## 7. How later work is directed

After this skill has run, any change in the project follows this order: UI screens and components through `frontend-design` (it reads the decisions first), token, component and guideline changes through `design-system-sync`, architecture, state or rule changes through this skill, and release readiness through `frontend-quality-gates`. The hooks, CLAUDE.md block and CI make that order the path of least resistance, and the guard makes deviations visible.

## 8. Report

State the decisions recorded, each layer installed (and which were skipped), what the guard found on the existing code and how it was handled (baseline or fixed), what was tested and the result, what could not be tested (for example hooks that activate next session), and what the user must do (commit the files, tell teammates to accept the plugin prompt, protect the branch). Do not commit or push unless asked.

## Principles

- Record decisions before enforcing them; enforce only what the user agreed to.
- Several independent layers: the Claude hooks help while working, the git hook and CI hold the line for everyone.
- Never overwrite user config; merge, show diffs.
- The guard must be fast, dependency-free and explain every failure with how to fix it.
- Warnings guide; errors block. Start strict on new code, ratchet on legacy code.
