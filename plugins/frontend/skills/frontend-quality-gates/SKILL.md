---
name: frontend-quality-gates
description: Review a frontend for production readiness and set up the automated gates that keep it there: accessibility (WCAG 2.2 AA), performance (Core Web Vitals and bundle budgets), security (headers, auth, dependencies, XSS), testing, error monitoring, SEO and release checklist. Use before a release or launch, for "is this production ready", "audit the frontend", "performance review", "accessibility audit", "security review of the UI", or to add Lighthouse CI, axe, bundle-size and audit checks to CI. Reports findings with evidence and severity; fixes only what the user approves.
---

# Frontend quality gates

Two jobs: **audit** the current state with evidence, and **install gates** so regressions fail CI. Never claim something passes without running it or reading the code that proves it.

## 1. Scope the review (ask only what the repo does not answer)

Inspect `package.json` scripts, CI config, framework, hosting, test setup, design system (`design-system/`, `design-system.config.json`). Then confirm with the user in one or two questions (recommend an answer for each):

- Is this a pre-release **audit**, a **gate setup** for CI, or both?
- Targets: accessibility level (default WCAG 2.2 AA), supported browsers/devices, performance budgets (defaults: LCP 2.5s, INP 200ms, CLS 0.1 at the 75th percentile on a mid-range phone; JS per route under 170 KB gzip unless the app has a stated budget), compliance (GDPR/CCPA/HIPAA/PCI) and data sensitivity.
- Which environment can you run against (local build, preview URL, staging)? Never audit production with load-generating tools without explicit permission.

## 2. Run the checks

Work through the five areas below. For each, gather evidence by running tools and reading code. Detailed checklists live in the references.

| Area | Reference | Evidence to collect |
| --- | --- | --- |
| Accessibility | [references/accessibility.md](references/accessibility.md) | axe results per key page, keyboard walkthrough, focus management, contrast of painted colors, form labeling, reduced motion |
| Performance | [references/performance.md](references/performance.md) | production build size per route, Lighthouse run on a preview build, Core Web Vitals, image/font handling, code splitting |
| Security | [references/security.md](references/security.md) | response headers, CSP, auth/token storage, XSS sinks, dependency audit, secrets in bundle, third-party scripts |
| Quality | [references/testing-and-release.md](references/testing-and-release.md) | typecheck, lint, test and coverage results, e2e on the main flow, error boundaries, monitoring wired |
| Release | [references/testing-and-release.md](references/testing-and-release.md) | env config, source maps, rollback plan, SEO/meta, analytics and consent, feature flags |

Useful commands (use the project's package manager and scripts when they exist):

```bash
pnpm typecheck && pnpm lint && pnpm test -- --coverage && pnpm build
pnpm audit --prod --audit-level=high
pnpm dlx lighthouse <preview-url> --only-categories=performance,accessibility,best-practices,seo --output=json --output-path=./lh.json
pnpm dlx @axe-core/cli <url>
pnpm dlx vite-bundle-visualizer   # or the framework's analyzer
curl -sI <url>                    # inspect security headers
```

If the Browser pane or Playwright is available, load the key pages, tab through them, resize to 375px and 200% zoom, and read the console for errors. If a tool cannot run, record it as **not verified**, not as passing.

## 3. Report findings

Write the report to the chat (and to `docs/quality-report.md` only if the user asks). Format:

- **Verdict:** ready / ready with conditions / not ready, in one sentence.
- **Findings table:** `# | Area | Severity | Finding | Evidence (file:line, command output, URL) | Fix`.
- Severity: **Blocker** (data exposure, broken core flow, WCAG A failure on a main flow, build fails), **High** (WCAG AA failure, CWV far over budget, missing auth checks in UI assumptions), **Medium**, **Low**.
- **What was verified** (commands and results) and **what was not** (and why).
- **Top three actions** in order.

Do not pad: only findings you can point to. Do not rate a gap as a pass because the code "probably" handles it.

## 4. Install the gates (when asked, or after the audit with the user's yes)

Propose the set, then add only what the user approves, matching the project's stack and CI platform:

1. **Required checks in CI:** typecheck, lint, format check, unit/component tests with coverage threshold, build, `audit --prod`.
2. **Accessibility:** `jest-axe`/`vitest-axe` in component tests; `@axe-core/playwright` on key routes; ESLint `jsx-a11y` (or Vue equivalent) as errors.
3. **Performance:** Lighthouse CI (`@lhci/cli`) with an `lighthouserc.json` of budgets and assertions on a preview build; `size-limit` or an analyzer budget for JS per route; `web-vitals` reporting in the app.
4. **Security:** security headers set at the host, `pnpm audit` and Renovate/Dependabot, secret scanning (gitleaks) in CI, a CSP in report-only first if the app has inline scripts.
5. **Design system and project rules:** if `design-system/` exists, `ds:check` and `ds:validate` in CI; if `.frontend/decisions.json` exists, `node scripts/guard.mjs --all` in CI (installed by `frontend-workflow`; if it is missing, offer that skill rather than reimplementing it).
6. **Monitoring:** Sentry (or equivalent) with source maps and release tagging; error boundary reporting; web-vitals dashboard.
7. **PR template** with the checklist from [references/testing-and-release.md](references/testing-and-release.md).

Starter configs are in [references/gates-config.md](references/gates-config.md). Run each new gate once locally and confirm it passes on the current code, or record the baseline failures and agree a ratchet (the gate fails only on regressions) with the user.

## Principles

- Evidence over opinion; cite file and line or command output.
- Gates must be fast and deterministic enough that people do not bypass them.
- Start with ratchets on legacy code; never switch a gate on in a way that blocks all work without telling the user.
- Fix only what the user approved; list the rest.
