---
name: frontend-stack-setup
description: Set up or audit the tech stack of a production-grade frontend: choose the framework and tooling by interview, scaffold the project, and wire TypeScript, lint, format, tests, env validation, API layer, error monitoring, git hooks, CI and a Tailwind plus design-system pipeline (Figma optional), then hands off to frontend-workflow to enforce the decisions. Use when starting a new frontend, adding a missing foundation to an existing one (tests, CI, lint, env, monitoring), choosing React vs Next.js vs Vue, setting up a pnpm or Turborepo workspace, or when asked for a "production setup" or "boilerplate". Not for building screens (frontend-design).
---

# Frontend stack setup

Deliver a foundation a team can build on for years: strict, tested, linted, observable, reproducible in CI. Choose by evidence from the project and the user, not by habit.

## 1. Look before asking

Inspect the current folder: `package.json`, lockfiles (`pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`), `pnpm-workspace.yaml`, `turbo.json`, `tsconfig*`, ESLint/Prettier config, `vite.config.*`/`next.config.*`, `.github/` or pipeline YAML, `CLAUDE.md`, `.nvmrc`/`engines`, a sibling backend or API spec. Decide whether this is **greenfield**, **adding to an existing app**, or an **audit**. For existing projects keep their choices (package manager, framework, conventions) unless the user asks to change them; fill gaps only.

## 2. Grill the requirements

One question at a time with a recommended answer (use `AskUserQuestion` for choices). Skip what step 1 answered. Full bank in [references/requirements.md](references/requirements.md). **Every question has a default** in [references/defaults.md](references/defaults.md): if the user says "use defaults" or "you decide", apply the defaults for everything remaining and show what you applied. No design file, Figma link or existing design system is required for anything below. Cover:

1. **Product shape.** Authenticated app or dashboard, marketing/content site, e-commerce, or hybrid? SEO or SSR needed? Public pages versus behind a login?
2. **Framework.** Recommend from the answer above:
   - Dashboard/internal app, no SEO: **React + Vite** ([references/react-vite.md](references/react-vite.md)).
   - SEO, SSR/SSG, mixed public and app: **Next.js App Router** ([references/nextjs.md](references/nextjs.md)).
   - Team already on Vue: **Vue 3 + Vite + Pinia** ([references/vue-vite.md](references/vue-vite.md)).
   Respect an existing choice.
3. **Repo layout.** Single app, or monorepo (apps and shared `packages/ui`, `packages/config`, `packages/api-types`) with pnpm workspaces and Turborepo?
4. **Architecture and design pattern.** Present the options from [references/architecture-patterns.md](references/architecture-patterns.md) as a choice (use `AskUserQuestion`, at most four options at a time, with the recommended one first): **feature-based (modular)**, **Atomic Design for the UI layer**, **Feature-Sliced Design**, **domain-driven modules**, **route-based**, and the add-ons (container/presentational via hooks, monorepo, micro-frontends only with a real organizational reason). Base the recommendation on team size, product size, lifespan and whether a design system exists, say why, and allow a hybrid (for example feature-based with atomic levels in `components/`). Also ask the component-level conventions: variants approach (`cva` or unions), headless primitives, and whether to enforce boundaries by lint.
5. **State management.** Classify the state first (server, URL, form, local, shared client, complex flows, persisted, real-time) using [references/state-management.md](references/state-management.md), then offer the choice for each category that applies, recommended first. Typical set: TanStack Query (or RTK Query, SWR, Apollo) for server state, router search params for URL state, React Hook Form or VeeValidate with Zod for forms, and one shared client store: **Zustand** (default), **Jotai**, **Redux Toolkit**, **Context**, **Pinia** (Vue), **XState** for flows. Ask whether the team already uses one; follow it unless it is being retired.
6. **Backend contract.** REST with OpenAPI, GraphQL, tRPC? Is a spec available to generate types from? Auth method (cookie session, OAuth/OIDC, JWT) and where tokens live.
7. **Styling and design system.** Tailwind v4 (default)? Design source: an existing design system, a Figma file, a brand guide or colors, or **none (fine)**. With none, offer to generate a complete default design system with `design-system-sync` (recommended: tokens, contrast-safe colors, six documented components, no design file needed) or to stay on plain Tailwind defaults. Component primitives (Radix/shadcn, Headless UI, MUI, in-house)? Dark mode, i18n, RTL (all off by default)?
8. **Quality bar.** Test levels (unit, component, e2e), coverage expectation, accessibility level, performance budget, browsers, analytics, feature flags.
9. **Delivery.** Hosting (Vercel, Netlify, Azure Static Web Apps, S3/CloudFront, containers), environments (dev, stage, prod), CI system (GitHub Actions, Azure Pipelines, GitLab), preview deployments, release process.
10. **Observability and compliance.** Error monitoring (Sentry), logging, analytics, privacy/consent, CSP, secrets handling.
11. **Team conventions.** Node version, package manager, commit convention, branch rules, code owners.

Summarize the decisions as a short stack table (choice, reason), including the architecture pattern and the state-management choice per category, and get a yes before writing files. On "just do it", state defaults in one message and proceed.

## 3. Scaffold (greenfield) or fill gaps (existing)

Follow the chosen reference file, plus the baseline in [references/tooling-baseline.md](references/tooling-baseline.md) which applies to every stack. Before pinning any version run `pnpm view <pkg> version` (or the project's manager) and use the current stable release; never copy versions from memory or from these docs. Order:

1. Runtime and package manager: `.nvmrc`/`engines`, `packageManager` field, `.npmrc`, lockfile committed.
2. Project skeleton and folder structure **for the chosen architecture pattern** (use its layout from `architecture-patterns.md`, adapted to the framework file in `react-vite.md`, `nextjs.md` or `vue-vite.md`), with the import-boundary lint rules for it (`eslint-plugin-boundaries`, `steiger` for FSD, or `no-restricted-imports`) and a circular-dependency check.
3. TypeScript `strict` plus the extra strict flags in the baseline; path alias.
4. ESLint (flat config, type-aware), Prettier, EditorConfig.
5. Styling: Tailwind v4, then the design-system pipeline (`design-system-sync` bootstrap) when the user wants a design system: from Figma or a brand guide if they have one, otherwise generated from defaults and a few brand inputs.
5b. **Implement the design system in code with shadcn.** Run the `design-system-components` skill: it initializes shadcn/ui (React, Next.js) or shadcn-vue (Vue) with the official CLI in this new project, themes every component from the design tokens through a generated bridge, adds the components (all by default), wires dark mode and a `/design-system` showcase, and verifies types, build and contrast. Nothing is bundled in this plugin: the components are generated into the project at setup time. A design system that exists only as tokens and docs is not finished; this step is part of the stack, not an extra. Skip it only if the user chose plain Tailwind with no design system or another UI library, and say so in the report.
6. Environment: validated env module (Zod), `.env.example`, no secrets in the client bundle.
7. API layer: typed client generated from the contract, query setup, error normalization, auth interceptor.
8. State management scaffolding for each chosen category (query client and key factories, one example store, URL-state helper, form wrapper, a state-machine example only if chosen), plus routing, layout shell, error boundaries, 404, suspense/loading conventions.
9. Testing: Vitest + Testing Library, MSW, Playwright, a11y checks (`axe`), first real tests of each kind.
10. Git hooks: Husky + lint-staged, commit message lint if the team uses it.
11. CI: install with frozen lockfile, typecheck, lint, test, build, e2e, bundle size, audit; cache; preview deploy.
12. Observability: Sentry (or the chosen tool) with source maps, web-vitals reporting.
13. Security: CSP and security headers, dependency audit, no `dangerouslySetInnerHTML` without sanitizing, token storage decision.
14. Docs: `README.md` (setup, scripts, structure, conventions, release), `CONTRIBUTING.md` or `CLAUDE.md` with the rules an agent must follow, including the chosen architecture pattern (folder map and import rules) and the state-management rules (which tool owns which category, where server data may not be copied).

15. **Install enforcement.** Run the `frontend-workflow` skill, reusing the interview answers (framework, architecture pattern, state tools, design-system rules, and the shadcn setup from step 5b). It records `.frontend/decisions.json` and installs the guard script, Claude hooks, `CLAUDE.md` rules, git hook and CI check so every later change follows what was decided here. A stack is not finished until this is done or the user declines it.

Create files with Write/Edit, install with the project's package manager, and keep every config small and commented where a choice is non-obvious. Do not leave placeholder values that look real.

## 4. Verify the foundation

Run and read the output:

```bash
pnpm install --frozen-lockfile   # or the project's manager
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Also start the dev server and load the app once if you can (Browser pane or `curl`), run the e2e smoke test, and confirm the CI file parses. State exactly what ran and what did not. If something could not run (no network, missing credentials), say so rather than implying success.

## 5. Report

Give the stack table (final, with architecture pattern and state choices), the folder map, scripts available, what was verified, what is left for the team (secrets, hosting accounts, DNS, Sentry DSN, branch protection), and risks or assumptions. Do not commit or push unless asked. Say whether the design system was implemented in code (kit location, component count, tests passing) and whether enforcement was installed (and what is left for the team). Offer `frontend-quality-gates` for a release readiness review and `design-system-sync` if a design source exists.

## Principles

- Strict by default; loosen deliberately with a comment.
- One way to do each thing (one data-fetching library, one form library, one test runner per level).
- Generated code is never hand-edited and is marked as such.
- Everything the CI checks must be runnable locally with one command.
- Secrets never enter the client bundle or the repo.
