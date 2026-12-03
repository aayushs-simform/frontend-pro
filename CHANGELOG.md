# Changelog

All notable changes to the `frontend` plugin are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/aayushs-simform/frontend-pro/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/aayushs-simform/frontend-pro/releases/tag/v0.2.0
