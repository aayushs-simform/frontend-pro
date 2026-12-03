# Vue 3 + Vite + TypeScript + Tailwind v4

For teams already on Vue. Apply [tooling-baseline.md](tooling-baseline.md) as well. If the repo has a `CLAUDE.md` or coding standards, they override anything here.

## Scaffold
1. `pnpm create vue@latest` with TypeScript, Router, Pinia, Vitest, Playwright, ESLint, Prettier; or add to an existing workspace.
2. Add: `@tanstack/vue-query`, `zod`, `vee-validate` with `@vee-validate/zod`, `vue-i18n`, `@vueuse/core`, `tailwindcss`, `@tailwindcss/vite`, `@headlessui/vue` or `reka-ui` for primitives, `@sentry/vue`, `msw`, `@vue/test-utils`, `@testing-library/vue`.
3. `vite.config.ts`: `plugins: [vue(), tailwindcss()]`, alias `@`, Vitest config (`environment: 'jsdom'`).
4. `src/assets/main.css`: `@import "tailwindcss";` then the generated design tokens.

## Folder structure

> Default layout (feature-based). If the user chose another pattern in the interview (Atomic Design, Feature-Sliced Design, domain-driven, route-based), keep this framework's tooling and conventions but use that pattern's layout from [architecture-patterns.md](architecture-patterns.md). State management follows [state-management.md](state-management.md).

```
src/
  app/          App.vue, router, plugins (query, i18n, pinia, sentry)
  features/<name>/ components/, composables/, api/, schemas/, stores/, routes.ts
  components/   shared UI
  lib/          http client, utils, logger
  api/generated/ generated clients and types (do not edit)
  env.ts        validated environment
```

## Conventions
- `<script setup lang="ts">`, typed `defineProps`/`defineEmits`, no Options API in new code.
- Server state through Vue Query composables; Pinia only for client state (UI, wizard, preferences). Stores are setup stores, typed, one per domain.
- Composables (`useX`) hold reusable logic and are unit tested without mounting where possible.
- Router: lazy route components, navigation guards for auth (UX only), `scrollBehavior`, per-route titles.
- Forms: VeeValidate with Zod schemas, accessible error wiring.
- Avoid `v-html` with untrusted content.
- Dynamic classes through a small `cn` helper or `class-variance-authority`; never string-concatenate Tailwind class names that cannot be statically detected.

## Tests
Vitest + Vue Test Utils or Testing Library for components, MSW for API, Playwright smoke test, axe on key pages.
