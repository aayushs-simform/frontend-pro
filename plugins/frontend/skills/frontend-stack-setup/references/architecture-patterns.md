# Frontend architecture and design pattern options

Present these as a choice, with a recommendation based on the answers (team size, product size, lifespan, number of apps, design system). Whatever is chosen is written into the repo (`CLAUDE.md` or `CONTRIBUTING.md`) and enforced by lint so it survives the team growing.

## Quick chooser

| Situation | Recommend |
| --- | --- |
| Small app or MVP, 1 to 3 developers | **Feature-based (modular)** |
| Medium or large app, many features, several teams | **Feature-Sliced Design** or **Feature-based with enforced boundaries** |
| Strong design system, many reusable UI pieces, design-led team | **Atomic Design for the UI layer** inside feature-based structure |
| Multiple apps sharing UI, API types and config | **Monorepo** (pnpm + Turborepo) with `packages/ui`, `packages/config`, `packages/api-types`; any pattern inside each app |
| Complex business rules, many entities, long-lived product | **Domain-driven modules** (features organized by domain, with a domain layer) |
| Content or marketing site with few interactions | **Route-based** (pages and sections), keep it simple |
| Team new to frontend architecture | **Feature-based**; it is the easiest to explain and review |

State the recommendation and its reason, then let the user pick. Hybrid choices are normal (for example feature-based app plus atomic levels inside `components/ui`).

## 1. Feature-based (modular), the default

Group by feature, not by file type. Each feature owns its components, hooks, API, schemas and routes and exposes a small public API.

```
src/
  app/                 providers, router, layout shell
  features/
    entries/
      components/  hooks/  api/  schemas/  routes.tsx
      index.ts         public API (only this is importable from outside)
  components/          shared UI (design-system based)
  lib/                 http client, utils, logger
```
Rules: features import from `components/` and `lib/`, never from each other except through `index.ts`; shared code never imports from features. Enforce with `eslint-plugin-boundaries` or `no-restricted-imports`.
Choose when: most products. Pros: easy navigation, easy deletion of a feature. Cons: needs discipline to avoid cross-feature imports.

## 2. Atomic Design (UI organization)

Organize shared UI by composition level: **atoms** (button, input, badge, icon), **molecules** (search field, form field with label and hint), **organisms** (data table, navigation bar, entry card list), **templates** (page layouts without data), **pages** (templates with real data and routes).

```
src/components/
  atoms/  molecules/  organisms/  templates/
```
Rules: a level may use only levels below it (organisms use molecules and atoms, never the reverse); atoms have no business logic and no data fetching; organisms may take data by props or via a feature hook at the page level.
Choose when: a design system exists and the team thinks in components. It maps cleanly to design-system documentation: atoms and molecules are the system, organisms and templates are product patterns.
Pros: shared vocabulary with designers, clear reuse. Cons: classification debates (is this a molecule or an organism?), weak for business logic; it organizes UI only, so pair it with feature-based (or FSD) for the rest. Do not use it alone for a large app.
Mapping to a design system: a design-system component README can carry its level (`Level: atom`), and `design-system-sync` can group previews accordingly.

## 3. Feature-Sliced Design (FSD)

Layers from top to bottom, each importing only from layers below: `app`, `pages`, `widgets`, `features`, `entities`, `shared`. Each layer is split into slices, each slice into segments (`ui`, `model`, `api`, `lib`, `config`) with a public API.

```
src/
  app/  pages/  widgets/  features/  entities/  shared/
```
Rules: no imports upward or sideways between slices of the same layer; import slices only through their public API; enforce with `steiger` (the FSD linter) or `eslint-plugin-boundaries`.
Choose when: large products, many developers, a long life, and a team willing to learn a strict convention. Pros: scales, strongest boundaries. Cons: steeper learning curve, more folders, ambiguity between `features` and `entities` early on.

## 4. Domain-driven modules

Modules per business domain with an explicit domain layer (types, rules, mappers) separate from UI and API adapters.

```
src/modules/<domain>/
  domain/        types, pure rules, value objects
  application/   use-cases, query and mutation hooks
  infrastructure/ api clients, storage adapters
  ui/            components and pages
```
Choose when: complex rules that must be shared between screens, or several clients on one domain. Pros: logic testable without UI. Cons: more ceremony; overkill for CRUD-heavy apps.

## 5. Container and presentational (with hooks)

Presentational components receive props; hooks (or thin container components) fetch data and handle logic. This is a component-level convention that works inside any pattern above. Prefer custom hooks over container components in modern React and composables in Vue.

## 6. Route-based (pages first)

Structure follows the URL: `pages/`/`app/` with colocated components per route, shared `components/`. Choose for small sites and prototypes. Move to feature-based when features appear on multiple routes.

## 7. Monorepo layout (combine with any of the above)

```
apps/web  apps/admin
packages/ui  packages/config  packages/api-types  packages/tokens
```
`packages/tokens` can hold the design-system `tokens.json` and the generated Tailwind CSS so every app shares one theme. Use pnpm workspaces and Turborepo task caching; shared packages are built or consumed from source with TypeScript project references or path aliases.

## 8. Micro-frontends (rarely)

Only when independent teams must deploy independently. Options: Module Federation, single-spa, or route-level composition behind a gateway. Heavy cost (shared dependencies, consistency, performance); require a clear organizational reason before recommending.

## Component-level conventions (ask separately)

- **Variants:** `cva` (class-variance-authority) or discriminated union props; avoid boolean-prop explosions.
- **Composition:** compound components (`Tabs`, `Tabs.List`) for complex widgets; slots in Vue.
- **Headless primitives:** Radix, React Aria, Headless UI, Reka UI for behavior and accessibility, styled with design-system tokens.
- **Styling:** Tailwind utilities from design tokens; CSS Modules only where utilities are awkward; no inline styles for themeable values.
- **Public API per folder:** an `index.ts` barrel only at feature or package boundaries (barrels everywhere hurt tree-shaking and cause cycles).

## Enforcement checklist

- [ ] Pattern documented in `CLAUDE.md` or `CONTRIBUTING.md` with the folder map and the import rules
- [ ] Boundaries enforced by lint (`eslint-plugin-boundaries`, `steiger`, `dependency-cruiser`)
- [ ] Circular dependencies fail CI (`madge --circular` or `dependency-cruiser`)
- [ ] Generators or a documented recipe for adding a feature or component
- [ ] Path aliases match the layers (`@/features/*`, `@/shared/*`)
