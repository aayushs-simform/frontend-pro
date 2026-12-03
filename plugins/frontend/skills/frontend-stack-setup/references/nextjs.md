# Next.js (App Router) + TypeScript + Tailwind v4

Best when SEO, SSR/SSG, public marketing pages or server-side data access matter. Apply [tooling-baseline.md](tooling-baseline.md) as well.

## Scaffold
1. `pnpm create next-app@latest <name> --ts --tailwind --eslint --app --src-dir --import-alias "@/*"`; confirm Tailwind v4 and the flat ESLint config in the result.
2. Add: `zod`, `@tanstack/react-query` (client islands that need it), `react-hook-form`, `@hookform/resolvers`, `clsx`, `tailwind-merge`, `server-only`, `@t3-oss/env-nextjs` (or a hand-written Zod env module), `@sentry/nextjs`, `vitest` and Testing Library, `@playwright/test`, `msw`.
3. `next.config.ts`: `reactStrictMode`, `poweredByHeader: false`, `images` remote patterns (explicit allow-list), security `headers()` (CSP with nonces via middleware when inline scripts exist, HSTS, Referrer-Policy, Permissions-Policy, X-Content-Type-Options), `output: 'standalone'` for container deploys.
4. `src/app/globals.css`: `@import "tailwindcss";` then the generated design tokens.

## Folder structure

> Default layout (feature-based). If the user chose another pattern in the interview (Atomic Design, Feature-Sliced Design, domain-driven, route-based), keep this framework's tooling and conventions but use that pattern's layout from [architecture-patterns.md](architecture-patterns.md). State management follows [state-management.md](state-management.md).

```
src/
  app/
    (public)/…        marketing routes, static or ISR
    (app)/…           authenticated routes
    api/…             route handlers (BFF only; keep thin)
    layout.tsx, error.tsx, not-found.tsx, loading.tsx, global-error.tsx
  features/<name>/    components/, actions/, queries/, schemas/, index.ts
  components/         shared UI
  lib/                http, auth, utils, logger, env.ts
  middleware.ts       auth redirect, CSP nonce, locale
```

## Conventions
- **Server Components by default.** Add `"use client"` only for interactivity, effects or browser APIs, and push it to the smallest leaf.
- **Data:** fetch in Server Components with explicit caching (`revalidate`, tags); mutations via Server Actions validated with Zod; revalidate with `revalidateTag`/`revalidatePath`. Use TanStack Query only for client-side live data.
- **Secrets and server code** live behind `import 'server-only'`; never pass secrets to client components; only `NEXT_PUBLIC_` variables reach the browser.
- **Auth:** session cookie (httpOnly, Secure, SameSite) verified in a server-side helper used by layouts and actions; middleware only for fast redirects, never as the sole authorization.
- **Metadata and SEO:** `generateMetadata`, canonical URLs, `robots.ts`, `sitemap.ts`, Open Graph images, structured data where relevant.
- **Images and fonts:** `next/image` with width and height, `next/font` with `display: swap`.
- **Errors:** `error.tsx` per segment, `global-error.tsx`, `not-found.tsx`; report to Sentry.
- **Performance:** streaming with `loading.tsx` and `Suspense`, partial prerendering where available, dynamic imports for heavy client widgets, `@next/bundle-analyzer`.

## Tests
Vitest for pure functions and client components, Testing Library, MSW; Server Components and actions tested through Playwright against a production build; axe on key routes.

## Deploy notes
Verify the target (Vercel, container with `output: 'standalone'`, Azure, AWS) supports the features used (middleware runtime, ISR, image optimization). Set environment variables per environment and a build-time check that fails if a required one is missing.
