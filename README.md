<div align="center">

<img src="docs/images/banner.svg" alt="Frontend Pro: tokens.json becomes a Tailwind theme and shadcn/ui components. A Claude Code plugin with production-grade frontend skills." width="100%">

**Production-grade frontend skills for Claude Code.**
Design screens, keep a design system in sync with Tailwind, set up the stack, and gate releases, each skill starting with the right questions.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.6.0-informational.svg)](plugins/frontend/.claude-plugin/plugin.json)
![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-6b4fd3.svg)

[Install](#installation) · [Skills](#skills) · [Usage](#usage) · [How it works](#how-it-works) · [Releases](#versioning-and-releases) · [Contributing](#contributing)

</div>

---

## Overview

Frontend Pro is a Claude Code plugin that packages the practices of a senior frontend team into six skills and a set of hooks that keep a project on the path it chose. Each one interviews you about requirements before it touches code, works inside your existing conventions, and ends by verifying its own work and reporting what was and was not checked.

| You want to | Skill |
| --- | --- |
| Build or polish a screen, form, dashboard or component | [`frontend-design`](#frontend-design) |
| Create, change or sync a design system with Tailwind | [`design-system-sync`](#design-system-sync) |
| Start or harden a frontend project (framework, architecture, state, tooling, CI) | [`frontend-stack-setup`](#frontend-stack-setup) |
| Implement the design system as real components (shadcn/ui, shadcn-vue) | [`design-system-components`](#design-system-components) |
| Check production readiness and add CI gates | [`frontend-quality-gates`](#frontend-quality-gates) |
| Record the project's decisions and enforce them on every later change | [`frontend-workflow`](#frontend-workflow) and the [hooks](#enforcement-hooks) |

### What a new project looks like

<p align="center">
  <img src="docs/images/showcase-light-dark.png" alt="A component showcase page in two themes side by side: the left half is the light theme with buttons and form controls, the right half is the dark theme with a task table and feedback messages. All components use one blue brand color and the Inter font." width="720">
</p>
<p align="center"><sub>The showcase of a project set up with the plugin's defaults and no design file: shadcn/ui components themed from the generated design tokens. Left: light theme. Right: dark theme.</sub></p>

### Principles

- **Decide once, enforce always.** Setup records the architecture, state and design-system decisions; hooks, a guard script, git hooks and CI keep every later change in line.

- **Ask first, with defaults.** Requirements are clarified one question at a time, with a recommended answer for each, before any file is written. "Use defaults" or "you decide" is always a valid answer, and nothing requires a design file.
- **Respect what exists.** Your design system, framework, package manager and conventions win over the plugin's defaults.
- **Evidence over claims.** Skills run type checks, builds, validators and audits, and say plainly what could not be verified.
- **Nothing hidden.** No commits, pushes or publishes without your say.

## Installation

### From GitHub (recommended)

```bash
claude plugin marketplace add aayushs-simform/frontend-pro
claude plugin install frontend@frontend-pro
```

Inside a Claude Code session the same commands are `/plugin marketplace add aayushs-simform/frontend-pro` and `/plugin install frontend@frontend-pro`.

### From a local clone

```bash
git clone https://github.com/aayushs-simform/frontend-pro.git
claude plugin marketplace add ./frontend-pro
claude plugin install frontend@frontend-pro
```

### Try it without installing

```bash
claude --plugin-dir ./frontend-pro/plugins/frontend
```

Start a new session after installing. The skills are namespaced: `/frontend:frontend-design`, `/frontend:design-system-sync`, `/frontend:frontend-stack-setup`, `/frontend:frontend-quality-gates`. Claude also selects them automatically from your request.

### Requirements

| Needed by | Requirement |
| --- | --- |
| All skills | Claude Code with plugin support |
| `frontend-stack-setup`, `frontend-quality-gates` | Node.js (current LTS) and a package manager (pnpm recommended), network access to install tools |
| `design-system-sync` | The `Artifact` tool for the Claude design-system artifact; Figma MCP tools if you bootstrap from Figma; Node.js for the sync scripts |

## Skills

### frontend-design

Designs and builds production-ready UI. It looks for your design system and conventions first, interviews you for the brief (user, job, data, flow, states, constraints), then delivers every state (loading, empty, error, offline, long content), responsive layouts and accessible markup. It places components by your architecture pattern and puts each piece of state in the tool your project assigned to it.

> "Build the entries list page for exhibitors, with filters and a mobile layout."

### design-system-sync

Keeps a design system identical in three places and regenerates Tailwind from it.

```mermaid
flowchart LR
  F[Figma, brand guide,<br/>or a few answers] -->|bootstrap| A[Claude design-system artifact]
  A <-->|read / publish| M[design-system/ in your repo]
  M -->|tokens.json| T[Tailwind v4 theme<br/>design-tokens.generated.css]
  T --> U[bg-*, text-*, rounded-*, shadow-*, text-h1 ...]
```

**No Figma file is needed.** With no design source it asks a few brand questions, each with a recommended default (name, brand color, fonts, corner style, dark mode), or accepts "use defaults", and generates a complete design system: primitive color scales, semantic tokens, type styles, spacing, radius, shadows, breakpoints, six documented starter components with live previews, a cover and a README. Every text, border, focus and status color is chosen programmatically to meet WCAG 2.2 AA in every theme. A Figma file, existing styles or a brand guide are used instead when you have them, and the Claude artifact is optional (the repo folder can be the only home).

It grills each later change first (why, blast radius, naming, values, states, accessibility, responsive), then edits, publishes to the artifact, mirrors the generated files back, regenerates Tailwind and verifies: unique token names, resolving aliases, WCAG contrast pairs and well-formed component previews. Includes dependency-free Node scripts you copy into your project:

| Script | Purpose |
| --- | --- |
| `generate-tokens.mjs` | Builds `tokens.json` from a few brand inputs or defaults, with contrast-safe colors for light and optional dark themes |
| `install-starter.mjs` | Installs the starter components, cover and README, filled from the tokens |
| `sync-tokens.mjs` | Generates Tailwind v4 `@theme`, type utilities and theme overrides from `tokens.json`; `--check` for CI, `--watch` for development |
| `validate-ds.mjs` | Validates names, aliases, contrast and previews; exits non-zero on errors |

> "Change the primary color to #1e40af and update Tailwind."

### design-system-components

Implements the design system **in the project's code, at creation time**, with the third-party [shadcn/ui](https://ui.shadcn.com) (React, Next.js) or [shadcn-vue](https://www.shadcn-vue.com) (Vue). Nothing is bundled in this plugin: the official CLI generates the components into the project, and a generated bridge themes them from your design tokens.

1. Checks the tokens (`shadcn-bridge --dry-run`), then runs `shadcn init` non-interactively for the detected framework.
2. Applies the bridge: shadcn's colors, radius, shadows and fonts come from your design system, in light and dark, with a WCAG contrast check of every pairing.
3. Adds the components (all by default) and verifies the type check and production build.
4. Wires dark mode and a `/design-system` showcase page, and records the library so the guard and hooks keep screens built from it.

Verified against the real CLIs for Vite + React, Vue + Vite and Next.js. A token change regenerates both the Tailwind theme and the shadcn theme.

> "Set up the component library from our design system."

### frontend-stack-setup

Chooses and scaffolds a production foundation by interview. You pick, with a recommendation at each step:

| Decision | Options |
| --- | --- |
| Framework | React + Vite, Next.js (App Router), Vue 3 + Vite |
| Architecture pattern | Feature-based, Atomic Design (UI layer), Feature-Sliced Design, domain-driven modules, route-based; monorepo and micro-frontends as add-ons |
| State management | Per category: server state (TanStack Query, RTK Query, SWR, Apollo), URL state, forms (React Hook Form or VeeValidate with Zod), shared client state (Zustand, Jotai, Redux Toolkit, Context, Pinia), flows (XState) |

Then it wires TypeScript strict mode, ESLint and Prettier, boundary lint rules for the chosen pattern, validated environment variables, a typed API layer, Vitest and Testing Library, MSW, Playwright, axe, Husky, CI, Sentry, security headers and project docs. Package versions are looked up at install time, never copied from memory.

> "Set up a Next.js project with Feature-Sliced Design and Zustand."

### frontend-quality-gates

Audits a frontend for production readiness and installs the gates that keep it there.

| Area | Covers |
| --- | --- |
| Accessibility | WCAG 2.2 AA: axe, keyboard walkthrough, focus management, contrast, forms |
| Performance | Core Web Vitals budgets, bundle size, images, fonts, layout stability |
| Security | Headers and CSP, token storage, XSS sinks, dependency audit, secrets |
| Quality and release | Tests and coverage, error monitoring, SEO, rollback and release checklist |

Findings are reported with severity and evidence (file and line, command output); gates (Lighthouse CI, axe, bundle-size limits, dependency audit, secret scanning) are added only after you approve them, as ratchets on legacy code.

> "Is this production ready? Audit it and add CI gates."

### frontend-workflow

Turns the decisions made during setup into enforcement. It records `.frontend/decisions.json` (framework, architecture pattern or hybrid, state tools per category, forbidden libraries, design-system rules) and installs independent layers so later changes by anyone, including future Claude sessions, follow it:

| Layer | Enforces |
| --- | --- |
| Plugin hooks | Briefs Claude on the decisions every session, blocks edits to generated files, checks each edit, re-syncs Tailwind when tokens change, and refuses to finish while changed files break the rules |
| Project `CLAUDE.md` block and `.claude/settings.json` | The required workflow in words, and a prompt for teammates to install this plugin |
| `scripts/guard.mjs` | Architecture boundaries for the chosen pattern, forbidden libraries, raw colors and non-token Tailwind classes, accessibility heuristics, Tailwind drift; works without Claude |
| `scripts/design.mjs` | Design validation and approval records for `design/<slug>/` |
| Git hook, CI job, PR template | Blocks violating commits and merges |
| Optional ESLint boundaries or Steiger | The same architecture rules at typing time |

Legacy code is handled with a baseline: only new violations fail. Changing a decision goes through the skill, which updates the record, the docs and the code together.

> "Lock in our architecture and state decisions so future changes follow them."

## Design first

Every design task is created and previewed in Claude Design before code. For each screen the design has mobile, tablet and desktop views and its loading, empty and error states. The skill shares the preview link and stops until you approve. The design is then stored in the repo (`design/<slug>/`), validated by `scripts/design.mjs`, and the approval is recorded with your words and a hash of the files. Hooks block code for that screen until the approval exists and again if the design changes. Set `design.required` in `.frontend/decisions.json` to require a design for all UI code.

## Enforcement hooks

The plugin ships hooks that activate only in projects that have a `.frontend/decisions.json`:

| Event | Behavior |
| --- | --- |
| Design files edited, artifact published | Validates the design (responsive views, states, design-system colors and fonts, contrast, accessibility), drops a stale approval, and flags the repo copy when the Claude Design artifact changed |
| Before code in a design's scope | Blocks it until the user has approved the design, and again after any later change to it |
| Session start | Injects the project's decisions and the required workflow; in an ungoverned frontend project, offers to run `frontend-workflow` |
| Before an edit | Blocks hand-edits to generated files (the Tailwind theme, design-system exports) |
| After an edit | Checks the file against the decisions and returns violations to Claude to fix; regenerates Tailwind when `tokens.json` was edited |
| Stop | Checks the files changed in git and asks Claude to fix errors before finishing (never loops) |

Hooks are silent in other projects and never fail the session on internal errors. A deliberate exception is a `guard-ignore` comment with a reason.

## Usage

A typical order for a new product:

1. **`frontend-stack-setup`**: decide and scaffold the foundation, including the design system as shadcn components (it hands off to `frontend-workflow`).
2. **`frontend-workflow`**: record the decisions and install enforcement.
3. **`design-system-sync`**: bootstrap tokens from Figma, a brand guide or just defaults (no design file needed) and generate Tailwind.
4. **`frontend-design`**: build screens from the design system and the decisions.
5. **`frontend-quality-gates`**: audit and install CI gates before release.

Each skill also works on its own in an existing codebase. Example prompts:

```text
Set up a production frontend for a dashboard, I am not sure which architecture to use.
Add a Tooltip component to the design system and sync Tailwind.
Redesign the checkout page for mobile with all states.
Run a security and accessibility review before we release.
```

`design-system-sync` reads an optional `design-system.config.json` at your project root:

```json
{
  "artifactUrl": "https://claude.ai/artifact/<id>",
  "figmaUrl": "https://www.figma.com/design/<fileKey>/<name>",
  "tokens": "design-system/tokens.json",
  "tailwindOut": "src/styles/design-tokens.generated.css",
  "knownContrastExceptions": []
}
```

## How it works

- **Interview, then act.** Every skill starts by reading the repository so it never asks what the code already answers, then asks one question at a time and restates the agreed scope before changing anything.
- **Single source of truth.** In the design system, `tokens.json` is the only input to Tailwind; generated files are never hand-edited.
- **Verified output.** Skills run the project's own checks (type check, lint, tests, build, validators) and report results, including what they could not run.

## Repository layout

```text
CLAUDE.md                              guidance for Claude Code working in this repo
CHANGELOG.md  CONTRIBUTING.md          release notes and contribution guide
scripts/                               check-plugin, bump-version, test-scripts
.github/                               CI, release workflow, templates, dependabot
.claude-plugin/marketplace.json        marketplace manifest (frontend-pro)
plugins/frontend/
  .claude-plugin/plugin.json           plugin manifest
  README.md                            plugin-level docs
  skills/
    frontend-design/                   SKILL.md, references/
    design-system-sync/                SKILL.md, scripts/, references/
    frontend-stack-setup/              SKILL.md, references/
    design-system-components/          SKILL.md, scripts/shadcn-bridge.mjs, references/
    frontend-quality-gates/            SKILL.md, references/
    frontend-workflow/                 SKILL.md, scripts/guard.mjs, references/
  hooks/                               hooks.json, frontend-hook.mjs
```

## FAQ

**Do I need a Figma file or a design system?** No. Say "use defaults" or answer a few brand questions and `design-system-sync` generates a complete, accessible design system; or stay on plain Tailwind. A design file is used only if you have one.

**Does the plugin ship its own components?** No. Components come from the maintained shadcn CLIs, generated into your project when it is set up; the plugin only adds a small, tested bridge that themes them from your design tokens.

**Does it work with my existing project?** Yes. Skills detect your framework, package manager, design system and conventions and follow them; they only fill gaps you approve.

**Which Tailwind version does it target?** Tailwind CSS v4 (CSS-first `@theme`). The bundled script targets v4; for v3 the skill says so and adapts the output by hand until a v3 mode exists (see the roadmap).

**Can I use the design-system scripts without Claude?** Yes. `sync-tokens.mjs` and `validate-ds.mjs` are plain Node scripts with no dependencies.

**Will it commit or deploy for me?** No. It never commits, pushes or publishes unless you ask.

## Versioning and releases

The plugin follows [semantic versioning](https://semver.org/): patch for fixes and wording, minor for new skills, references or options, major for renamed or removed skills and incompatible script changes. Releases are tagged `vX.Y.Z` and published on the [Releases](https://github.com/aayushs-simform/frontend-pro/releases) page with notes from the [changelog](CHANGELOG.md). CI requires a version bump and a changelog entry for any change under `plugins/`.

Update an installed copy:

```bash
claude plugin marketplace update frontend-pro
claude plugin update frontend@frontend-pro
```

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, skill-writing rules, commit conventions (Conventional Commits) and the release process. In short:

1. Fork, branch, and make a focused change under `plugins/frontend/skills/<name>/`.
2. Run `node scripts/check-plugin.mjs`, `node scripts/test-scripts.mjs` and `claude plugin validate plugins/frontend`.
3. Bump the version with `node scripts/bump-version.mjs` and add a changelog entry.
4. Open a pull request using the template.

Please do not add version numbers copied from memory to docs or configs; reference "current stable" and tell the skill to look versions up.

## Roadmap

- Tailwind v3 output mode for `sync-tokens.mjs`
- Guided dark-theme authoring in `design-system-sync` (the generator already emits `[data-theme]` overrides for extra themes)
- Additional framework references (SvelteKit, Angular)
- Guard rules for Vue and Svelte template syntax beyond the current heuristics
- Storybook integration in `design-system-sync`
- Plugin author metadata and icon

## License

Released under the [MIT License](LICENSE).
