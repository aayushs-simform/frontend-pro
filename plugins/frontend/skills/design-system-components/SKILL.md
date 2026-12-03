---
name: design-system-components
description: Implement the design system in the project's code at creation time with shadcn/ui (React and Next.js) or shadcn-vue (Vue), the third-party component library, themed entirely from the design tokens through a generated bridge: runs the official shadcn CLI, adds the components, maps tokens to shadcn's theme variables (colors, radius, shadows, fonts, light and dark), verifies types, build and contrast, and records it so later work uses it. Use right after the design system exists (stack setup or design-system-sync), when someone asks for a component library, UI kit or "implement the design system", to add a component, or when shadcn and the design tokens disagree. Nothing is bundled in this plugin; the components are generated into the project.
---

# Design system components (shadcn)

A design system that exists only as tokens and docs is not implemented. This skill puts it in the code: it creates the component library **in the project, at setup time**, with the maintained shadcn CLI, and themes every component from the design tokens, so each screen is built from the same accessible, themeable parts.

- **React and Next.js**: shadcn/ui (Radix based). **Vue**: shadcn-vue (Reka UI based). Same model: the CLI copies component source into the project (`components/ui`), you own it.
- **Themed from tokens**: `scripts/shadcn-bridge.mjs` maps the design-system semantic tokens onto shadcn's theme variables and appends the result to the app CSS. Components keep their upstream code; the look comes from the tokens. A token change regenerates the theme.
- **No kit in the plugin**: nothing here is copied from the plugin except the small bridge script. Components always come from the current shadcn CLI.

Verified with the real CLIs (Vite + React, Vue + Vite, Next.js App Router): `init`, `add --all`, bridge, type check, build, and every theme-dependent class compiling under the strict design-system theme.

Run commands from the project root.

## 1. Look before asking

Read `package.json` (React, Next.js or Vue; Tailwind; TypeScript version; package manager), the folder structure, the CSS entry file, `.frontend/decisions.json` (architecture pattern, `ui.kit` if present), `design-system.config.json`, `design-system/tokens.json`, an existing `components.json` (shadcn already initialized?), and any other UI library (MUI, Chakra, Vuetify, Ant). Detect:

- **Framework**: react (Vite or other), nextjs, vue. Angular, Svelte and others are not covered here (shadcn has community ports; say so and offer to adapt the same bridge idea by hand only if the user wants it).
- **Design system**: `tokens.json` must exist. If not, run `design-system-sync` first (it needs no Figma file).
- **shadcn already initialized** (`components.json`): do not re-init. Go to the bridge (step 4) and add what is missing.
- **Another UI library**: ask (step 2) before adding a second one.

## 2. Grill the requirements (every question has a default)

One question at a time with a recommended answer; `AskUserQuestion` for choices. "Use defaults" or "you decide" is valid for any or all; apply the defaults and list them.

| Question | Default |
| --- | --- |
| Library (from the framework) | React and Next.js: shadcn/ui. Vue: shadcn-vue |
| Base (React only) | Radix. Alternatives the CLI offers: Base UI, React Aria |
| Preset | `nova`. Others the CLI lists: vega, maia, lyra, mira, luma, sera. The preset affects layout and density details only: colors, radius, shadows and fonts come from your design system whatever you pick |
| Components | all (`add --all`). Or a named subset; the rest can be added later |
| Existing UI library | none: install. Existing: ask whether to keep both during a gradual migration, replace, or stop |
| Dark mode | wired only if the design system has a dark theme |
| Showcase page | yes, mounted on `/design-system` |

Restate the plan and get a yes before running the CLI.

## 3. Check the tokens before touching the project

```bash
node scripts/shadcn-bridge.mjs --dry-run
```

It prints the mapping and the contrast result and exits 2 if the design system lacks a token the theme needs (a generated design system has them all). For a design system from Figma or existing styles, add the missing semantic tokens as aliases of existing tokens through `design-system-sync` (see [references/theme-mapping.md](references/theme-mapping.md)); never invent a value. Re-run until it passes. The script lives in this skill's `scripts/` folder; copy it to the project's `scripts/` so CI and teammates can run it without the plugin.

## 4. Initialize shadcn

Prerequisites (the stack setup normally did these): Tailwind v4 with the generated theme imported in the CSS entry file, and the `@/*` path alias in `tsconfig.json` and the bundler. With TypeScript 7 or later do not add `baseUrl`; `paths` alone is correct.

Run the CLI with the project's package manager runner (`pnpm dlx`, `npx`, `bunx`). It must be non-interactive, and the preset flag is required or it prompts:

```bash
# React (Vite) or Next.js: the CLI detects the framework and the CSS file
<runner> shadcn@latest init -y -p nova -b radix --no-monorepo --no-rtl

# Vue
<runner> shadcn-vue@latest init -y -p nova -b neutral --no-rtl
```

Details, flags, and known problems: [references/shadcn-setup.md](references/shadcn-setup.md). Check `components.json` afterwards (CSS path, aliases). If the CLI's own dependency install step fails because of package manager detection, install the packages it names and use the lockfile's manager; do not hand-edit the generated files to compensate.

## 5. Apply the design tokens (the bridge)

```bash
node scripts/shadcn-bridge.mjs
```

It appends a generated section at the end of the CSS file named in `components.json`, between `ds-shadcn-bridge` markers, that:

- maps shadcn's variables (`--background`, `--primary`, `--border`, `--ring`, `--radius`, sidebar and chart variables, ...) to the design-system semantic tokens, per theme;
- re-points shadcn's radius scale at the design system's radius tokens (shadcn's `lg` is your `radius-md`) and adds the shadow scale shadcn components use, because the strict theme removes Tailwind's defaults;
- switches the `dark:` variant to `data-theme="dark"`;
- restores the design-system fonts and removes the preset's font import (and tells you the package to remove).

Re-running replaces the section in place, so it is safe to run on every sync. Wire it into the sync command so tokens and shadcn never drift:

```json
"ds:sync": "node scripts/sync-tokens.mjs && node scripts/shadcn-bridge.mjs",
"ds:check": "node scripts/sync-tokens.mjs --check && node scripts/shadcn-bridge.mjs --check"
```

## 6. Add components, then verify

```bash
<runner> shadcn@latest add --all -y        # or: add button card dialog ...  (shadcn-vue@latest for Vue)
node scripts/shadcn-bridge.mjs             # always re-run: the CLI can re-add the preset font import
<package manager> run typecheck            # tsc --noEmit, or vue-tsc --noEmit
```

If the type check reports a missing package (for example the Vue chart needs `@unovis/ts` and `@unovis/vue`, which the CLI did not install), install it and re-run. A component set is not done until the type check and the build pass.

## 7. Dark mode, showcase, wiring

- **Dark mode** (only if the design system has a dark theme): [references/dark-mode.md](references/dark-mode.md). The theme attribute is `data-theme`, not shadcn's default `.dark` class.
- **Showcase** at `/design-system` built from the installed components: [references/showcase.md](references/showcase.md). It doubles as a manual accessibility check in both themes.
- Mount the providers the CLI tells you about (for example `TooltipProvider`, the `Toaster`), after `init` and `add` print them.
- Next.js: remove the starter's Geist `next/font` import in `layout.tsx` and the `body { font-family: Arial }` rule in `globals.css`, and load the design-system font (see `references/shadcn-setup.md`).

If the project already has screens, migrate the obvious ones to the new components or list them for the user; do not rewrite unrelated code.

## 8. Record it and make it the default

1. In `.frontend/decisions.json` set `"ui": { "kit": { "path": "<the ui alias path, usually src/components/ui>", "library": "shadcn" | "shadcn-vue", "framework": "react" | "vue" } }` (create it through `frontend-workflow` if missing).
2. Run `frontend-workflow`'s update procedure so the `CLAUDE.md` block, docs and hooks mention it. The guard then warns on native `<button>`, `<input>`, `<select>`, `<textarea>`, `<table>` and `<dialog>` in app code (`kit-component`), errors if the design system loses a token the theme needs (`kit-tokens`) or the bridge is stale (`kit-bridge`), and exempts the generated `components/ui` folder from design-token rules.

## 9. Verify (evidence, not assumptions)

```bash
<package manager> run typecheck
<package manager> run build
node scripts/shadcn-bridge.mjs --check
node scripts/guard.mjs --all
```

Then read the results: build output contains the brand color in `--primary`, `rounded-lg` equals the design system's `radius-md`, and the contrast line from the bridge reports every pair passing. Open the showcase in light and (if present) dark mode at 375px and desktop width and tab through it, or say plainly that it was not viewed.

## 10. Changing things later

- **Colors, radius, shadows, fonts**: change `tokens.json` through `design-system-sync`; its sync regenerates the Tailwind theme and the bridge. Never edit colors inside `components/ui`.
- **Add a component**: `shadcn add <name>`, re-run the bridge, type check. Nothing is copied from anywhere else.
- **Different behavior or variants**: wrap the component in an app component outside `components/ui`, or edit the file with a comment saying why; `shadcn add --overwrite` would replace the edit.
- **Update components to a newer shadcn version**: `shadcn add <name> --overwrite` per component (review the diff first, `--diff` is available), then the bridge and type check.
- **Switch preset or base**: needs a fresh `init`, so treat as a migration and ask first.

## 11. Report

State the library and preset chosen, the components installed (count), tokens added or aliased, what the bridge changed (fonts removed, dark mode), what was verified with numbers (type check, build, contrast pairs) and what was not (for example the showcase not viewed), and what is left (screens to migrate). Do not commit unless asked.

## Principles

- Components come from the CLI; the look comes from the tokens. A hard-coded color in a kit component is a bug in the design system, not a shortcut.
- The generated bridge section is never edited by hand; change the tokens.
- Native-element-based, accessible components stay as shipped; do not strip ARIA or focus styles.
- Never overwrite project files without the user's agreement; the CLI's `--overwrite` is explicit.
