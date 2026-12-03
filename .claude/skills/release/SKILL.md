---
name: release
description: Cut a new version of the frontend plugin: choose the semantic version bump from the commits since the last tag, update the version everywhere and the changelog, commit, tag vX.Y.Z, push and confirm the GitHub Release. Use only when the user asks to release, bump the version, tag, or cut or publish a new plugin version.
disable-model-invocation: true
---

# Release

Cuts a release of the `frontend` plugin. Read `CLAUDE.md` first (versioning table, commit rules). Every outward step (push, tag, release) needs the user's yes at the moment you reach it; the user invoking this skill authorizes the preparation steps only.

## 1. Preconditions

```bash
git status --short            # must be clean
git rev-parse --abbrev-ref HEAD   # must be main
git fetch origin --tags && git status -sb   # not behind origin/main
node scripts/check-plugin.mjs && node scripts/test-scripts.mjs && node scripts/test-guard.mjs
```

Stop and report if the tree is dirty, the branch is not `main`, it is behind the remote, or a check fails.

## 2. Decide the bump

1. Find the last tag: `git describe --tags --abbrev=0` (none yet means everything since the first commit).
2. List changes: `git log <last-tag>..HEAD --format='%h %s'` and `git diff --stat <last-tag>..HEAD -- plugins/`.
3. If nothing under `plugins/` changed, tell the user there is nothing to release.
4. Apply the table in `CLAUDE.md`: breaking change or removed or renamed skill is major, new skill or option or reference is minor, fixes and wording are patch. In 0.x a breaking change may be a minor bump; say so.
5. State the proposed version and the reasons, and ask the user to confirm or choose another level.

## 3. Prepare

1. Make sure `CHANGELOG.md` has entries under `## [Unreleased]` grouped as Added, Changed, Fixed, Removed (Keep a Changelog). If it is empty, draft entries from the commits (user-facing wording, no commit hashes, no attribution lines) and ask the user to approve them.
2. Preview: `node scripts/bump-version.mjs <level|x.y.z> --dry-run`.
3. Apply: `node scripts/bump-version.mjs <level|x.y.z>`. It updates `plugin.json`, `marketplace.json`, the README badge and the changelog (heading, date, compare links).
4. Verify: `node scripts/check-plugin.mjs && node scripts/test-scripts.mjs && node scripts/test-guard.mjs && claude plugin validate plugins/frontend && claude plugin validate .` and show the `git diff --stat`.

## 4. Commit and tag (local)

```bash
git add -A
git commit -m "chore(release): vX.Y.Z"      # no Co-Authored-By or generated-by lines
git tag -a vX.Y.Z -m "frontend plugin vX.Y.Z"
```

The tag is annotated, named `v` plus the version, and points at the release commit.

## 5. Push (ask first)

Show what will be pushed (`git log origin/main..HEAD --oneline`, the tag) and get a yes. Then:

```bash
git push origin main
git push origin vX.Y.Z
```

Never force-push.

## 6. Confirm

`gh run list --workflow release --limit 1` and, when it completes, `gh release view vX.Y.Z`. Report the release URL. If the workflow fails, read its log (`gh run view --log-failed`), report the cause and fix forward with a new patch version instead of moving the tag.

## 7. Tell the user what is left

- Installed copies update with `claude plugin marketplace update frontend-pro` then `claude plugin update frontend@frontend-pro`.
- The claude.ai organization library copy is separate: offer to republish it with the PublishPlugin tool (replace needs the user's yes).
