# Changelog

All notable changes to the `frontend` plugin are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - 2026-12-03

### Added
- Design-first workflow in `frontend-design`: every design or UI task is created and previewed in Claude Design first (mobile, tablet and desktop artboards for each screen, plus loading, empty and error states), then stops for the user's explicit approval before any implementation. See `references/design-first.md`.
- Designs are stored in the repo: `design/<slug>/manifest.json` plus the artifact's `project/` files, with the approver, their words, the time and a content hash of the design.
- `scripts/design.mjs` (`init`, `status`, `validate`, `approve`, `waive`, `revoke`, `hash`, `mirrored`): validates manifests, responsive artboards (naming and width per breakpoint, every declared state), design-system colors and fonts, spacing and radius, text contrast, accessibility (alt text, labels, icon buttons, clickable divs, touch targets) and placeholder text.
- Design validation hooks: design files are validated after every create or edit; publishing or updating the Claude Design artifact flags the repo copy as stale and drops the approval; code in a design's scope is blocked until the design is approved and unchanged; hand-written approvals are blocked; the session cannot finish with invalid designs. New decisions section `design` (`required`, `paths`, `breakpoints`) blocks UI code that no design covers; `design.mjs waive` records a user's decision to skip.
- Organised canvases: one Claude Design page (tab) per audience or unrelated area, mirrored in the manifest (`pages`, screen `page`, `init --pages`, `screen@page`); validation checks that every page exists on the canvas, boards sit on their screen's page, and frames on a page never overlap.
- `scripts/test-design.mjs` (39 tests), run in CI. Project templates add the design workflow to the CLAUDE.md block, PR template and CI.

## [0.5.0] - 2026-12-03

### Added
- New skill `design-system-components`: implements the design system in the project at creation time with shadcn/ui (React, Next.js) or shadcn-vue (Vue) using the official CLIs, instead of shipping components in the plugin. Verified end to end against the real CLIs for Vite + React, Vue + Vite and Next.js: `init`, `add --all`, type check and production build.
- `shadcn-bridge.mjs`: themes every shadcn component from the design tokens by appending a generated section to the app CSS: shadcn's color variables mapped to the semantic tokens per theme (light and dark), the radius and shadow scales re-pointed at the design-system tokens (the strict theme removes Tailwind's defaults that shadcn components use), the `dark:` variant switched to `data-theme`, design-system fonts restored and the preset font import removed. Idempotent; `--check` for CI and `--dry-run` to validate tokens before a project exists; verifies WCAG contrast for every shadcn foreground and background pair in every theme.
- Starter documentation for 10 more components (Textarea, Select, Checkbox and Radio, Switch, Modal, Tooltip, Table, Avatar, Skeleton, Alert), 16 in total.
- Guard rules for the component library: `kit-component` (hand-rolled native controls in app code, naming the shadcn component), `kit-bridge` (the generated theme must match `tokens.json`) and `kit-tokens` (the design system must keep the tokens the theme needs); the generated `components/ui` folder is exempt from design-token rules. The hook re-runs the bridge when `tokens.json` is edited and tells Claude to use the library.
- `scripts/test-shadcn.mjs`: end-to-end test with the real shadcn CLIs, run as a separate CI job.

### Changed
- `frontend-stack-setup` now runs `design-system-components` as part of the stack (step 5b), so a new project gets the design system as real components, not only tokens and docs. Defaults updated.
- `frontend-design` builds from the project's component library first; `design-system-sync` keeps the bridge in step with token changes.

## [0.4.0] - 2026-12-03

### Added
- `design-system-sync` works without Figma. `generate-tokens.mjs` builds a complete `tokens.json` from a few brand inputs or from recommended defaults (name, brand color, neutral tint, fonts, corner style, light or light and dark themes): primitive scales, semantic tokens, type styles, spacing, radius, shadows, z-index, opacity and breakpoints, with every text, border, focus and status color chosen programmatically to meet WCAG 2.2 AA in each theme.
- `install-starter.mjs` and starter assets: six documented components with live previews (Button, Input, Badge, Card, Toast, Tabs), a cover that sizes itself to the product name, and a README written as usage rules, all filled in from the tokens.
- `design-system-sync` local-only mode for projects that do not want a Claude artifact.
- Reference tables of recommended defaults: `frontend-stack-setup/references/defaults.md` and `design-system-sync/references/brand-inputs.md`.

### Changed
- `design-system-sync` bootstrap offers four sources (generate from defaults, Figma, existing code or brand guide, or none) and no longer assumes a design file.
- `frontend-stack-setup`, `frontend-design` and `frontend-workflow` treat a design file or design system as optional, give every question a default, and accept "use defaults" or "you decide".
- The guard allows raw colors by default when a project has no design system (boundaries and forbidden imports still apply).

## [0.3.0] - 2026-12-03

### Added
- New skill `frontend-workflow`: records a project's decisions in `.frontend/decisions.json` (framework, architecture pattern or hybrid, state tools, forbidden libraries, design-system rules) and installs enforcement: guard script, `CLAUDE.md` block, project settings that prompt teammates to install the plugin, git hook, CI step, PR template and optional ESLint boundaries.
- `guard.mjs`: dependency-free checker for architecture boundaries (feature-based, Atomic Design, Feature-Sliced Design, domain modules, hybrids), forbidden libraries, raw colors, inline style colors, default Tailwind palette classes that are not design-system tokens, arbitrary values, accessibility heuristics and Tailwind drift, with line and file suppression and a baseline for legacy code.
- Plugin hooks (active only in projects with a decisions file): session briefing, protection of generated files, per-edit checks, automatic Tailwind re-sync when `tokens.json` changes, and a stop check that refuses to finish with rule violations in changed files.

### Changed
- `frontend-stack-setup` now ends by running `frontend-workflow`, so a new stack is enforced from the start.
- `frontend-design` reads and follows `.frontend/decisions.json` and runs the guard before finishing.
- `design-system-sync` records the design system paths in the decisions file and uses the guard for drift and token checks.
- `frontend-quality-gates` adds the guard to the CI gates when decisions exist.
- `validate-ds.mjs` reports contrast checks it skipped (tokens the design system does not define) as one summary warning instead of one line per pair.

## [0.2.0] - 2026-12-03

### Added
- `frontend-stack-setup` now asks which architecture pattern to use (feature-based, Atomic Design for the UI layer, Feature-Sliced Design, domain-driven modules, route-based, with monorepo and micro-frontend add-ons) and scaffolds the matching layout with import-boundary lint rules.
- `frontend-stack-setup` now offers state-management choices per category (server, URL, form, local, shared client, flows, persisted, real-time) with a recommended default for each.
- `frontend-design` follows the project's architecture pattern and state-management rules when placing components and state.
- `LICENSE` (MIT).

### Changed
- `design-system-sync` scripts read paths from the current directory and from an optional `design-system.config.json`, so they work in any project.

## [0.1.0] - 2026-12-03

### Added
- Initial release with four skills: `frontend-design`, `design-system-sync`, `frontend-stack-setup` and `frontend-quality-gates`.

[Unreleased]: https://github.com/aayushs-simform/frontend-pro/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/aayushs-simform/frontend-pro/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/aayushs-simform/frontend-pro/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/aayushs-simform/frontend-pro/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/aayushs-simform/frontend-pro/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/aayushs-simform/frontend-pro/releases/tag/v0.2.0
