# Recommended defaults

Every question in the interview has a recommended default. If the user says "use defaults", "you decide", "whatever you recommend" or does not care, apply the default for each remaining question, then show a short table of what was applied and why so they can change anything. Never block on a missing answer, and never require a design file, a Figma link or an existing design system.

| Question | Default | Why |
| --- | --- | --- |
| Product shape | Authenticated web app or dashboard | The most common case; SEO needs flip the framework choice |
| Framework | Public pages that need SEO: Next.js (App Router). Otherwise React + Vite | Vite is lighter for apps behind a login; Next.js handles SEO and SSR |
| Language | TypeScript strict | Catches errors early; the reference configs assume it |
| Package manager | pnpm (keep an existing lockfile's manager) | Fast, strict, workspace-friendly |
| Repo layout | Single app (monorepo only when several apps or shared packages exist) | Avoid structure you do not need yet |
| Architecture pattern | Feature-based (modular) | Easiest to explain and review; add Atomic Design inside `components/` if a design system exists |
| State: server data | TanStack Query | Caching, retries and invalidation without a global store |
| State: URL | Router search params | Shareable, refresh-safe filters and pagination |
| State: forms | React Hook Form + Zod (VeeValidate + Zod on Vue) | Schema validation shared with types |
| State: shared client state | Zustand, only when needed (Pinia on Vue); otherwise none | Small, no boilerplate |
| Forbidden libraries | The alternatives to the chosen state tools (for example `redux`, `@reduxjs/toolkit`, `mobx` when Zustand is chosen) | One way to do each thing |
| Styling | Tailwind CSS v4 | Matches the token pipeline in this plugin |
| Design system | Generate a default one with `design-system-sync` (brand blue `#2563eb`, Inter, soft corners, light theme, six starter components) | Gives tokens, contrast-safe colors and docs without any design file; the user can replace the brand color later. If they decline, use Tailwind defaults and record `styling.designSystem` as none |
| Component library (design system in code) | shadcn/ui for React and Next.js (Radix base, `nova` preset), shadcn-vue for Vue; all components, themed from the design tokens by the bridge, dark mode wired when the design system has a dark theme, showcase at `/design-system` | A maintained, accessible library generated into the project at setup instead of hand-written components; the design system stays the source of every color, radius, shadow and font |
| Design source | None required. Figma, a brand guide or existing styles are used only if the user has them | A design file is optional |
| Component primitives | Radix-based headless primitives styled with tokens (React), Reka UI or Headless UI (Vue) | Accessible behavior without fighting a visual style |
| Testing | Vitest + Testing Library, MSW, Playwright smoke test, axe in component tests | Covers units, integration and one end-to-end path |
| Coverage gate | 70% lines on changed code | A level teams can keep |
| Lint and format | ESLint flat config (type-aware, a11y plugin) and Prettier; Husky + lint-staged | Standard and fast |
| CI | GitHub Actions (match the host the repo already uses) | Most common |
| Hosting | Not decided: static build for Vite, Vercel-style for Next.js, note it as open | Do not guess accounts and credentials |
| Environments | dev and prod, validated env module, `.env.example` | Minimum safe set |
| Monitoring | Sentry wiring prepared, DSN left as an env var | Production readiness without a vendor commitment |
| Accessibility | WCAG 2.2 AA | Industry baseline |
| Performance budget | LCP 2.5 s, INP 200 ms, CLS 0.1; 170 KB gzip JS per route | Core Web Vitals "good" thresholds |
| i18n | Not included; code is i18n-ready (no concatenated strings, `Intl` formatting) | Add a library when a second language is real |
| Dark mode | Not included | Add through `design-system-sync` when needed |
| Enforcement | Install all layers via `frontend-workflow` (decisions file, guard, hooks, CLAUDE.md block, git hook, CI) | Keeps later changes on the chosen path |
| Strictness | Errors for boundaries, forbidden imports and raw colors (when a design system exists); warnings for accessibility heuristics and arbitrary values | Block structural drift, guide the rest |

## What to ask versus decide

Ask only what changes the outcome and cannot be seen in the repo: product shape (SEO or not), whether the team already uses a state library or framework, backend contract and auth, hosting constraints, compliance. Decide everything else by default and report it.
