# Changelog

All notable changes to the `frontend` plugin are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/aayushs-simform/frontend-pro/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/aayushs-simform/frontend-pro/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/aayushs-simform/frontend-pro/releases/tag/v0.2.0
