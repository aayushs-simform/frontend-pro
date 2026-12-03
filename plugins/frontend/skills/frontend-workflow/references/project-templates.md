# Templates installed into a project

Fill the `<...>` placeholders from `.frontend/decisions.json`. Merge into existing files; never overwrite.

## 1. `CLAUDE.md` managed block

Add at the end of the project's `CLAUDE.md` (create the file if missing). Regenerate only the text between the markers when decisions change.

```markdown
<!-- frontend-pro:begin -->
## Frontend rules (generated from .frontend/decisions.json, do not edit between the markers)

- Framework: <framework>. Source directory: `<srcDir>/`.
- Architecture: <patterns>. <one line per pattern from the schema's rules table, for example "A feature may import another feature only through its public API (`features/<name>`); shared code never imports `features/`.">
- State management: <server tool> for server data, <url tool> for URL state, <forms tool> for forms, <client tool> for shared client state<, flows tool for multi-step flows>. Never copy server data into a client store.
- Do not import: <forbiddenImports>.
- UI components: the design system is implemented with shadcn/ui (shadcn-vue on Vue) in `<ui.kit.path>/`, themed from the tokens by a generated bridge in the app CSS. Build screens from it (Button, Input, Select, Dialog, Table, Tabs, ...); never hand-roll native buttons, inputs, selects, tables or dialogs in app code. Add a missing component with the shadcn CLI (`add <name>`) and re-run `node scripts/shadcn-bridge.mjs`; never hard-code colors in components or copy component code from elsewhere. Theme changes go through `tokens.json`.
- Design system: tokens in `<tokens>`; the Tailwind theme `<generatedCss>` is generated and must never be edited by hand. Use token classes (`bg-surface`, `text-text-muted`, `border-border-control`); never raw colors, hex values or default Tailwind palette classes.

### Required workflow
1. Screens, components and forms: use the `frontend-design` skill (it reads the decisions first).
2. Token, component or guideline changes: use the `design-system-sync` skill (changes the Claude artifact, the local mirror and Tailwind together).
3. Changing architecture, state tools or these rules: use the `frontend-workflow` skill; update the decisions first, then the code.
3b. Design first: any UI or design task is designed in Claude Design (mobile, tablet and desktop views, every state), previewed, and approved by the user before code. The design is stored in `design/<slug>/` (manifest plus the artifact's `project/` files) and checked with `node scripts/design.mjs validate`. Never write code in a design's scope before `design.mjs approve` has recorded the user's approval; never edit the approval record by hand. A change to the design needs approval again.
4. Before finishing any change run `node scripts/guard.mjs` (checks changed files) and the project's typecheck, lint, tests and build. Do not finish with guard errors.
5. A deliberate exception needs a `guard-ignore` comment with the reason and a mention in the PR. Repeated exceptions mean the decision should change.
<!-- frontend-pro:end -->
```

## 2. `.claude/settings.json` (merge keys, keep existing ones)

```json
{
  "extraKnownMarketplaces": {
    "frontend-pro": { "source": { "source": "github", "repo": "aayushs-simform/frontend-pro" } }
  },
  "enabledPlugins": { "frontend@frontend-pro": true },
  "permissions": {
    "allow": ["Bash(node scripts/guard.mjs:*)", "Bash(node scripts/design.mjs:*)", "Bash(node scripts/sync-tokens.mjs:*)", "Bash(node scripts/validate-ds.mjs:*)"]
  }
}
```

If the plugin is distributed from a different marketplace (for example an organization library), use that marketplace's name and source instead and tell the user.

## 3. Package scripts

```json
"guard": "node scripts/guard.mjs",
"guard:all": "node scripts/guard.mjs --all",
"guard:staged": "node scripts/guard.mjs --staged --no-drift"
```

With a design system also add (from the design-system-sync skill): `ds:sync`, `ds:check`, `ds:validate`, and run `ds:sync` in `predev` and `prebuild`.

## 4. Git hook

Husky (`.husky/pre-commit`):

```sh
node scripts/guard.mjs --staged --no-drift || exit 1
```

Or with `lint-staged`, add a task: `"*.{ts,tsx,js,jsx,vue,css}": "node scripts/guard.mjs --no-drift --files"`. For a plain hooks folder use `.githooks/pre-commit` with the same line and `git config core.hooksPath .githooks`.

## 5. CI step (GitHub Actions shape; adapt to Azure Pipelines or GitLab)

```yaml
      - name: Frontend rules (guard)
        run: node scripts/guard.mjs --all
      - name: Designs valid and approved
        run: node scripts/design.mjs validate --all
      - name: Design system in sync
        run: |
          node scripts/sync-tokens.mjs --check
          node scripts/validate-ds.mjs
```

Add this to the existing verify job after install and before build. Use `--baseline .frontend/baseline.json` automatically (the guard picks it up when the file exists).

## 6. Pull request template additions

```markdown
- [ ] UI changes: link to the approved Claude Design preview and `design/<slug>` (mobile, tablet, desktop, states); `node scripts/design.mjs validate --all` passes
- [ ] `node scripts/guard.mjs --all` passes (no new violations or `guard-ignore` without a reason)
- [ ] Follows the architecture and state decisions in `.frontend/decisions.json`
- [ ] Uses design-system tokens and components; no raw colors, default palette classes or hand-edited generated files
- [ ] If a decision changed: `decisions.json`, `docs/frontend-decisions.md` and the CLAUDE.md block were updated in this PR
```

## 7. `docs/frontend-decisions.md`

```markdown
# Frontend decisions

Source of truth: `.frontend/decisions.json`. Change it through the `frontend-workflow` skill.

| Area | Decision | Why | Date |
| --- | --- | --- | --- |
| Framework | <framework> | <reason from interview> | <yyyy-mm-dd> |
| Architecture | <patterns> | <reason> | <date> |
| Server state | <tool> | <reason> | <date> |
| Client state | <tool> | <reason> | <date> |
| Forms | <tool> | <reason> | <date> |
| Styling and design system | Tailwind v4 from `<tokens>` | <reason> | <date> |

## Enforcement
Claude hooks (plugin), `CLAUDE.md` block, `scripts/guard.mjs` in the pre-commit hook and CI.
```
