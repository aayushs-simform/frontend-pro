# frontend plugin

Production-grade frontend skills for Claude Code. Each skill starts by interviewing you about requirements, then does the work, then verifies it and reports what was and was not checked.

| Skill | Use it to |
| --- | --- |
| `frontend-design` | Design and build screens and components: brief interview, design-system first, every state, responsive, accessible. |
| `design-system-sync` | Create or change a design system and keep it in sync across the Claude design-system artifact (optional), the local `design-system/` folder with previews, and the Tailwind v4 theme. Figma is optional: it can generate a complete contrast-safe system from a few brand answers or defaults. |
| `frontend-stack-setup` | Choose and scaffold the stack: framework (React + Vite, Next.js, Vue), architecture pattern (feature-based, Atomic Design, Feature-Sliced Design, domain-driven, route-based, monorepo) and state management per category (TanStack Query, Zustand, Jotai, Redux Toolkit, Pinia, XState and more), plus TypeScript, lint, tests, env validation, API layer, CI, monitoring and security. |
| `frontend-workflow` | Record the project's decisions (architecture, state, design-system rules) and install enforcement: guard script, Claude hooks, CLAUDE.md block, git hook, CI. |
| `frontend-quality-gates` | Audit production readiness (accessibility, performance, security, quality, release) and add CI gates (Lighthouse CI, axe, bundle size, audit). |

## Install

From a git repository that contains this plugin and `.claude-plugin/marketplace.json`:

```
/plugin marketplace add <path-or-git-url>
/plugin install frontend@frontend-pro
```

For local development: `claude --plugin-dir ./plugins/frontend`.

Skills are namespaced: `/frontend:frontend-design`, `/frontend:design-system-sync`, `/frontend:frontend-stack-setup`, `/frontend:frontend-quality-gates`. Claude also picks them from your request (for example "set up a Next.js project" or "is this production ready").

## Typical order for a new product

1. `frontend-stack-setup`: decide and scaffold the foundation.
2. `frontend-workflow`: record the decisions and install enforcement (stack setup hands off to it).
3. `design-system-sync`: bootstrap tokens from Figma, a brand guide or just defaults (no design file needed), generate Tailwind.
4. `frontend-design`: build screens from the design system and the decisions.
5. `frontend-quality-gates`: audit and install CI gates before release.

The plugin's hooks (`hooks/hooks.json`) apply in any project with a `.frontend/decisions.json`: they brief Claude on the decisions, block hand-edits to generated files, check each edit and the final result, and re-sync Tailwind when tokens change. They stay silent elsewhere.

## What the skills need

- `design-system-sync` uses the `Artifact` tool and, for Figma sources, the Figma MCP tools. It copies two Node scripts from `skills/design-system-sync/scripts/` into the project (`sync-tokens.mjs`, `validate-ds.mjs`) and reads `design-system.config.json` from the project root.
- `frontend-stack-setup` and `frontend-quality-gates` use Node, a package manager and network access to install tools. They look up current versions instead of pinning from memory.

## Layout

```
.claude-plugin/plugin.json
skills/
  frontend-design/          SKILL.md, references/
  design-system-sync/       SKILL.md, scripts/, references/
  frontend-stack-setup/     SKILL.md, references/ (react-vite, nextjs, vue-vite, tooling-baseline, architecture-patterns, state-management, requirements)
  frontend-quality-gates/   SKILL.md, references/ (accessibility, performance, security, release, configs)
```
