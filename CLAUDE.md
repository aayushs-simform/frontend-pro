# CLAUDE.md

Guidance for Claude Code when working in this repository. Keep this file short and current; update it when a rule here changes.

## What this repo is

A Claude Code **plugin marketplace** (`frontend-pro`) containing one plugin, `frontend`, made of five skills for production-grade frontend work and plugin hooks that enforce the decisions a project records. There is no application code and no build step; the product is Markdown skills, Node scripts, hooks and two JSON manifests.

```
.claude-plugin/marketplace.json     marketplace manifest (lists the plugin and its version)
plugins/frontend/
  .claude-plugin/plugin.json        plugin manifest (source of truth for the version)
  README.md  LICENSE
  hooks/                            hooks.json + frontend-hook.mjs (session briefing, generated-file protection, per-edit and stop checks)
  skills/
    frontend-design/                SKILL.md, scripts/design.mjs, references/ (design-first loop)
    design-system-sync/             SKILL.md, scripts/ (generate-tokens, install-starter, sync-tokens, validate-ds), assets/ (starter components, README template), references/
    frontend-stack-setup/           SKILL.md, references/
    design-system-components/       SKILL.md, scripts/shadcn-bridge.mjs, references/ (shadcn/ui and shadcn-vue setup, theme mapping, dark mode, showcase)
    frontend-quality-gates/         SKILL.md, references/
    frontend-workflow/              SKILL.md, scripts/guard.mjs, references/ (records decisions, installs enforcement)
    frontend-workflow/              SKILL.md, scripts/guard.mjs, references/ (records decisions, installs enforcement)
scripts/                            repo tooling: check-plugin.mjs, bump-version.mjs, test-scripts.mjs, test-guard.mjs, test-design.mjs, test-shadcn.mjs
tests/fixtures/                     sample design-system tokens used by test-scripts.mjs
.github/                            CI, release workflow, templates, dependabot
.githooks/                          commit-msg, pre-commit (enable with the command below)
CHANGELOG.md                        Keep a Changelog format; the release notes come from it
```

## Commands

```bash
git config core.hooksPath .githooks        # once per clone: enables commit-msg and pre-commit hooks
node scripts/check-plugin.mjs              # manifests, versions agree, skill frontmatter, links, script syntax
node scripts/check-plugin.mjs --base origin/main   # also fails if plugins/ changed without a version bump
node scripts/test-scripts.mjs              # runs the design-system scripts against tests/fixtures
node scripts/test-shadcn.mjs react vue next # real shadcn CLIs end to end (needs network, minutes); CI runs it as a separate job
node scripts/test-design.mjs               # tests design.mjs (validator, approval) and the design hooks
node scripts/test-guard.mjs                # tests guard.mjs (every architecture pattern, design-token rules, baseline) and the hooks
claude plugin validate plugins/frontend    # official manifest validation
claude plugin validate .                   # marketplace validation
node scripts/bump-version.mjs patch|minor|major    # bump every place the version lives (see Versioning)
```

Run `check-plugin`, `test-scripts`, `test-guard` and `test-design` before every commit that touches `plugins/` or `scripts/`. Do not claim a change works without running them.

## Authoring rules for skills

- A skill is `plugins/frontend/skills/<name>/SKILL.md` with YAML frontmatter `name` (equal to the folder name, kebab-case) and `description` (one line, at most 1024 characters, says what it does and when to use it). The description is what makes Claude choose the skill, so write triggers, not marketing.
- Keep `SKILL.md` focused (aim for under about 1500 words). Put detail in `references/` and link to it with relative paths; every relative link must resolve (`check-plugin` enforces it).
- Every skill that changes things starts by interviewing the user one question at a time with a recommended answer, and ends by verifying and reporting what was and was not checked. Do not remove that structure.
- Never write package or tool versions from memory into skills or docs. Say "current stable" and tell the skill to look the version up. The only pinned numbers allowed are WCAG levels, budgets and similar standards.
- The enforcement design: `frontend-stack-setup` and `frontend-workflow` write `.frontend/decisions.json` into the user's project; `guard.mjs` and `hooks/frontend-hook.mjs` read it. Hooks must stay silent and harmless in projects without that file, must never throw (exit 0 on internal errors), and may only block (exit 2) for rule violations or generated-file edits. A new rule needs a test in `scripts/test-guard.mjs` and a row in `references/decisions-schema.md`.
- **No skill may require a Figma file, an existing design system or any other input the user may not have.** Every question has a recommended default, "use defaults" and "you decide" must work end to end, and the no-Figma path must stay fully supported (`generate-tokens.mjs` and the starter components; changes to them need tests in `scripts/test-scripts.mjs`).
- **Do not bundle UI component source in this plugin.** Components come from the shadcn CLIs, generated into the user's project at setup time; the plugin ships only the theme bridge (`shadcn-bridge.mjs`) and instructions. If the shadcn CLI output changes, adapt the skill and bridge and update `tests/fixtures/shadcn/*.css` (captured from real `init` runs) and `scripts/test-shadcn.mjs`.
- Scripts in `skills/*/scripts/` are plain Node ESM with no dependencies, run from the user's project root, and must keep working on current Node LTS.
- Do not add secrets, personal data, internal URLs or machine-specific paths.

## Versioning (semantic, enforced)

The plugin version lives in four places that must always agree: `plugins/frontend/.claude-plugin/plugin.json` (source of truth), `.claude-plugin/marketplace.json` (plugin entry), the version badge in `README.md`, and a `## [x.y.z]` heading in `CHANGELOG.md`. Never edit them by hand; use `node scripts/bump-version.mjs`.

**Any change under `plugins/` requires a version bump and a changelog entry in the same pull request.** CI fails otherwise (`check-plugin --base`). Docs-only changes outside `plugins/` (root README, CONTRIBUTING, workflows) do not.

| Change | Bump |
| --- | --- |
| Wording fix, bug fix in a script, corrected reference | patch |
| New skill, new reference file, new option or behavior, new script flag | minor |
| Skill renamed or removed, script CLI changed incompatibly, manifest `name` changed | major |

While the version is 0.x, a breaking change may bump minor, but say so in the changelog.

## Releasing

Releases are cut with the project skill `/release` (see `.claude/skills/release/SKILL.md`). In short: choose the bump from the commits since the last tag, move the changelog's Unreleased entries under the new version with `bump-version`, commit `chore(release): vX.Y.Z`, create an annotated tag `vX.Y.Z`, push the commit and the tag, and let `.github/workflows/release.yml` publish the GitHub Release from the changelog. Tags are always `v` plus the plugin version. Never create a tag or push without the user asking.

After a release, tell the user that installed copies update with `claude plugin marketplace update frontend-pro` then `claude plugin update frontend@frontend-pro`, and that the claude.ai organization library copy must be republished separately with the PublishPlugin tool.

## Commits and pull requests

- Conventional Commits: `type(scope): summary` with types `feat fix docs style refactor perf test build ci chore revert`. Scopes are skill names or `repo`, `ci`, `release`. Breaking changes use `!` and a `BREAKING CHANGE:` footer. The `commit-msg` hook enforces this.
- **No AI attribution.** Never add `Co-Authored-By: Claude`, `Generated with Claude Code` or similar lines to commit messages, pull request descriptions, issues, changelog entries or release notes. `.claude/settings.json` disables the built-in attribution and the `commit-msg` hook strips it. The author is the user's own git identity.
- `main` is protected on GitHub: the `Plugin checks` CI job must pass, branches must be up to date, history is linear (squash or rebase merges, no merge commits), force-pushes and deletion are blocked, and review conversations must be resolved. The repo owner can bypass for release commits; everyone else works through pull requests.
- Small, focused commits. One logical change per pull request, with the PR template filled in.
- Do not commit, push, tag, create releases, change repository settings or publish the plugin unless the user asks for that step. Never force-push `main`; the one time history was rewritten (to remove attribution) was an explicit user request.
- Do not commit `.claude/settings.local.json`, `.env*`, `node_modules`, or the scratchpad.

## Things to avoid

- Hand-editing generated or derived files (version badges, changelog links): use the scripts.
- Adding dependencies, a `package.json` or a build step without a clear need; the repo is intentionally dependency-free.
- Broad rewrites of a skill when a targeted edit is enough. Preserve the interview, verify and report structure.
- Documenting behavior the skills do not actually have. If a capability is planned, it belongs in the README roadmap, not in a skill.
