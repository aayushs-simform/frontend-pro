# React + Vite + TypeScript + Tailwind v4

Best for authenticated apps and dashboards without SEO needs. Apply [tooling-baseline.md](tooling-baseline.md) as well.

## Scaffold
1. `pnpm create vite@latest <name> --template react-ts`, or add to an existing workspace. Remove demo files.
2. Dependencies (check current versions first):
   - runtime: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `zod`, `react-hook-form`, `@hookform/resolvers`, `clsx`, `tailwind-merge`
   - styling: `tailwindcss`, `@tailwindcss/vite`
   - primitives (choose one): `@radix-ui/*` with shadcn-style wrappers, or `react-aria-components`, or `@headlessui/react`
   - dev: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`, `msw`, `@playwright/test`, `eslint` and plugins, `prettier`, `husky`, `lint-staged`, `vite-bundle-visualizer`
   - optional: `zustand` for client state, `@sentry/react`, `web-vitals`, `i18next`/`react-i18next`, `@tanstack/react-table`, `date-fns`
3. `vite.config.ts`: `plugins: [react(), tailwindcss()]`, alias `@` to `src`, `build.sourcemap: true`, `server.port`, `test` block for Vitest (`environment: 'jsdom'`, `setupFiles`, `css: false`, coverage thresholds).
4. `src/index.css`: `@import "tailwindcss";` then the generated design tokens import (see design-system-sync).

## Folder structure (feature-based)

> Default layout (feature-based). If the user chose another pattern in the interview (Atomic Design, Feature-Sliced Design, domain-driven, route-based), keep this framework's tooling and conventions but use that pattern's layout from [architecture-patterns.md](architecture-patterns.md). State management follows [state-management.md](state-management.md).

```
src/
  app/            providers, router, layout shell, error boundary, query client
  features/<name>/  components/, hooks/, api/, schemas/, routes.tsx, index.ts (public API)
  components/     shared UI (ui/ primitives, patterns/ composed)
  lib/            http client, utils, formatters, analytics, logger
  api/generated/  generated clients and types (do not edit)
  styles/         design-tokens.generated.css and global CSS
  env.ts          validated environment
  main.tsx
tests/            e2e and shared test utilities
```
Features import from each other only through their `index.ts`. Shared code never imports from features.

## Conventions
- Router: `react-router` with route-level `lazy()` for code splitting, an `errorElement` per route group, a pending UI via `Suspense` or the router's navigation state.
- Data: queries and mutations in `features/<name>/api`, query keys from a factory, no fetching inside components without a hook.
- Forms: React Hook Form + Zod schema, one `Form` wrapper that wires labels, errors and `aria-*`.
- Components: function components, named exports, props typed as `type XProps`, variants through `cva` or discriminated unions, `forwardRef` only when needed (React 19 passes `ref` as a prop).
- Providers order: `ErrorBoundary > QueryClientProvider > Router > Toaster`.
- Auth: an `AuthProvider` that exposes `user`, `status`, `login`, `logout`; guard routes with a loader or wrapper; refresh handled in the HTTP client, once, with a queue.

## Tests to include in the scaffold
- A utility unit test, a component test with Testing Library (queries by role), an MSW-backed hook test, a Playwright smoke test (home loads, main nav works), and an axe check on one page.

## Scripts
`dev`, `build` (`tsc --noEmit && vite build`), `preview`, `typecheck`, `lint`, `format`, `test`, `test:e2e`, `analyze`.
