## What and why

<!-- What changed, and the problem it solves. Link an issue if there is one. -->

## Type of change

- [ ] Fix (patch)
- [ ] New skill, reference, option or behavior (minor)
- [ ] Breaking change: renamed or removed skill, incompatible script change (major)
- [ ] Docs, CI or repo tooling only (no plugin version bump)

## Checklist

- [ ] `node scripts/check-plugin.mjs` and `node scripts/test-scripts.mjs` pass
- [ ] `claude plugin validate plugins/frontend` and `claude plugin validate .` pass (if manifests or skills changed)
- [ ] If anything under `plugins/` changed: version bumped with `node scripts/bump-version.mjs` and `CHANGELOG.md` updated under Unreleased
- [ ] Skill changes keep the interview, verify and report structure
- [ ] No package versions copied from memory; no secrets or personal data
- [ ] Commit messages follow Conventional Commits and contain no AI attribution lines

## How I tested

<!-- The project, the prompt, and what the skill did. Paste relevant output. -->
