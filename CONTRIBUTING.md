# Contributing

Thanks for helping improve Frontend Pro. This repository ships a Claude Code plugin, so a change is usually a Markdown skill, a reference file or one of the two Node scripts.

## Setup

```bash
git clone https://github.com/aayushs-simform/frontend-pro.git
cd frontend-pro
git config core.hooksPath .githooks     # commit-msg (Conventional Commits) and pre-commit (checks)
```

Requirements: current Node.js LTS and, for manifest validation, the Claude Code CLI. There is nothing to install.

To try your changes: `claude --plugin-dir ./plugins/frontend`, then run the skill against a real project.

## Workflow

1. Branch from `main`: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`.
2. Make a focused change. Keep each `SKILL.md` short and put detail in `references/`.
3. Run the checks:

   ```bash
   node scripts/check-plugin.mjs
   node scripts/test-scripts.mjs
   node scripts/test-guard.mjs
   node scripts/test-shadcn.mjs react    # optional, needs network: runs the real shadcn CLI flow
   claude plugin validate plugins/frontend && claude plugin validate .
   ```
4. **If you changed anything under `plugins/`, bump the version and add a changelog entry** (see below). CI fails otherwise.
5. Open a pull request using the template. Describe what you ran and in which project.

## Branch protection

`main` is protected: the `Plugin checks` workflow must pass and be up to date with `main`, history stays linear (use squash or rebase merge), force-pushes and branch deletion are blocked, and review conversations must be resolved. Open pull requests rather than pushing to `main`.

## Versioning

The plugin follows [semantic versioning](https://semver.org/). The version lives in `plugin.json`, `marketplace.json`, the README badge and `CHANGELOG.md`; never edit it by hand:

```bash
node scripts/bump-version.mjs patch    # wording or bug fixes
node scripts/bump-version.mjs minor    # new skill, reference, option or behavior
node scripts/bump-version.mjs major    # renamed or removed skill, incompatible script change
```

Add your entry under `## [Unreleased]` in `CHANGELOG.md` first (Added, Changed, Fixed, Removed); the script moves it under the new version. Maintainers cut the tag and the GitHub Release (see Releasing).

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`.

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Scopes: a skill name (`frontend-design`, `design-system-sync`, `frontend-stack-setup`, `frontend-quality-gates`), or `repo`, `ci`, `release`.
- Breaking changes: `feat(design-system-sync)!: ...` with a `BREAKING CHANGE:` footer.
- Do not add AI attribution lines (`Co-Authored-By`, "Generated with ...") to commits or pull requests.

## Writing skills

- `skills/<name>/SKILL.md` needs frontmatter `name` (equal to the folder name) and a one-line `description` (at most 1024 characters) that says what the skill does and when to use it.
- Skills that change things start with a short, one-question-at-a-time interview and end with verification and an honest report. Keep that structure.
- Link to references with relative paths; every link must resolve.
- Do not copy package or tool versions from memory. Write "current stable" and have the skill look it up.
- Scripts are plain Node ESM with no dependencies.
- No secrets, personal data or machine-specific paths.

## Releasing (maintainers)

Use the project skill `/release` in Claude Code, or by hand:

```bash
node scripts/bump-version.mjs <patch|minor|major>
git add -A && git commit -m "chore(release): vX.Y.Z"
git tag -a vX.Y.Z -m "frontend plugin vX.Y.Z"
git push origin main && git push origin vX.Y.Z
```

The `release` workflow verifies the tag matches the plugin version, extracts the release notes from the changelog and publishes the GitHub Release with a zip of the repository. Installed copies update with `claude plugin marketplace update frontend-pro` and `claude plugin update frontend@frontend-pro`. The claude.ai organization library copy is republished separately.

## Reporting problems

Open an issue with the skill name, what you asked, what you expected and what happened. For security concerns, do not open a public issue; contact the maintainer directly.
