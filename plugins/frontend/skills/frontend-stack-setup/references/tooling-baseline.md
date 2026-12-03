# Tooling baseline (every stack)

Look up the current stable version of each package before adding it. Pin the package manager and Node in the repo.

## Runtime and package manager
- `.nvmrc` with the active LTS; `"engines": { "node": ">=<LTS>" }`; `"packageManager": "pnpm@<version>"`.
- `.npmrc`: `engine-strict=true`. Commit the lockfile. CI installs with `--frozen-lockfile`.
- Scripts every app has: `dev`, `build`, `preview`, `typecheck`, `lint`, `lint:fix`, `format`, `format:check`, `test`, `test:watch`, `test:e2e`, `analyze` (bundle report).

## TypeScript
`tsconfig.json` with at least:
```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "exactOptionalPropertyTypes": false,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true,
    "paths": { "@/*": ["./src/*"] }
  }
}
```
Use `exactOptionalPropertyTypes` only if the team accepts the friction.

## Lint and format
- ESLint flat config (`eslint.config.js`) with `typescript-eslint` type-aware rules, the framework plugin (`eslint-plugin-react-hooks`, `jsx-a11y`, `eslint-plugin-vue`, or `@next/eslint-plugin-next`), `eslint-plugin-import` or `eslint-plugin-simple-import-sort`, and `eslint-plugin-testing-library`.
- Rules worth turning on: `no-floating-promises`, `no-misused-promises`, `consistent-type-imports`, `no-console` (warn, allow `warn`/`error`), `jsx-a11y` recommended, hook rules as errors.
- Prettier for formatting only (no lint rules overlap); `.editorconfig`; format on save documented.
- `lint-staged` runs ESLint and Prettier on staged files; Husky `pre-commit` runs it; `commit-msg` runs commitlint only if the team uses Conventional Commits.

## Environment
- `src/env.ts` validates `import.meta.env` / `process.env` with Zod at startup and exports a typed object; the app never reads env directly elsewhere.
- Only public values are prefixed (`VITE_`, `NEXT_PUBLIC_`). Anything in the client bundle is public: no secrets, no private keys.
- `.env.example` lists every variable with a harmless sample. `.env*` ignored except the example.

## API layer
- Generate types from the contract (OpenAPI: `openapi-typescript` plus a thin typed fetch client; GraphQL: codegen). Generated files live in `src/api/generated` and are never edited.
- One HTTP client module: base URL from env, timeout, auth header or credentials, retry policy, error normalization to one `ApiError` type (status, code, message, field errors), abort signal support.
- Server state through TanStack Query (or the framework equivalent): query-key factory per feature, sensible `staleTime`, error and retry defaults, mutation helpers that invalidate precisely.
- Validate untrusted responses at the boundary with Zod only where the contract is not generated or not trusted.

## Auth and security
- Prefer httpOnly, Secure, SameSite cookies set by the backend. If tokens must live in JS, keep access tokens in memory and never in `localStorage`.
- Route guards are UX, not security: the API enforces authorization.
- CSP and headers (set at the host or server): `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, frame protection via CSP `frame-ancestors`.
- No `dangerouslySetInnerHTML` / `v-html` with untrusted content; if unavoidable, sanitize with DOMPurify.
- `pnpm audit --prod` in CI; Renovate or Dependabot configured; `pnpm dlx license-checker` if license policy applies.

## Testing
- **Unit and component:** Vitest + Testing Library (+ `@testing-library/user-event`), jsdom or happy-dom, `jest-dom` matchers. Query by role and label.
- **API mocking:** MSW, shared handlers for tests and Storybook.
- **E2E:** Playwright with smoke tests for login and the main flow, run against a preview build in CI; traces on first retry.
- **Accessibility:** `vitest-axe` or `jest-axe` in component tests; `@axe-core/playwright` on key pages.
- **Coverage:** a threshold the team agrees on (start at 70% lines on changed code) enforced in CI, not an aspirational number.
- Optional: Storybook with `@storybook/addon-a11y` and visual regression (Chromatic or Playwright snapshots).

## Observability
- Sentry (or chosen tool) initialized once with release and environment, source maps uploaded in CI, PII scrubbing configured, error boundary reports.
- `web-vitals` reported to analytics or the monitoring tool (LCP, INP, CLS, TTFB).
- Structured client logging wrapper instead of scattered `console`.

## Performance
- Route-level code splitting; lazy-load heavy widgets; image optimization; font `display: swap` with preloaded critical font.
- Bundle budget enforced with `size-limit` or `vite-bundle-visualizer` in CI.
- Lighthouse CI on a preview build with budgets (see frontend-quality-gates).

## CI (GitHub Actions shape; adapt to Azure Pipelines or GitLab)
```yaml
name: ci
on: [pull_request]
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm lint
      - run: pnpm format:check
      - run: pnpm test -- --coverage
      - run: pnpm build
      - run: pnpm audit --prod --audit-level=high
  e2e:
    needs: verify
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec playwright install --with-deps chromium
      - run: pnpm build && pnpm test:e2e
      - uses: actions/upload-artifact@v4
        if: failure()
        with: { name: playwright-report, path: playwright-report }
```
Check action versions against their current releases when writing the file. If the repo has a design system, add `pnpm ds:check` and `pnpm ds:validate` to `verify`.

## Docs the repo must contain
- `README.md`: prerequisites, setup, scripts, folder structure, environment variables, how to run tests, how to release.
- `CLAUDE.md` or `CONTRIBUTING.md`: the conventions an agent or newcomer must follow (naming, where code goes, how to add a feature, what not to do).
- `.github/pull_request_template.md` with the quality checklist.
