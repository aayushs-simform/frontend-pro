# `.frontend/decisions.json`

The committed record of the project's frontend decisions. The guard script and the plugin hooks read it; the `CLAUDE.md` block and `docs/frontend-decisions.md` are generated from it. Every field is optional except `version`; omitted fields take the defaults shown.

```json
{
  "version": 1,
  "framework": "react-vite",
  "srcDir": "src",
  "architecture": {
    "patterns": ["feature-based", "atomic"],
    "sharedDirs": ["components", "lib", "shared", "hooks", "utils", "styles", "api"],
    "appDirs": ["app", "pages", "routes"],
    "alias": { "@/": "src/" }
  },
  "state": {
    "server": "tanstack-query",
    "url": "router-search-params",
    "forms": "react-hook-form+zod",
    "client": "zustand",
    "flows": "none"
  },
  "forbiddenImports": ["redux", "@reduxjs/toolkit", "mobx", "swr"],
  "styling": {
    "tailwind": true,
    "designSystem": {
      "tokens": "design-system/tokens.json",
      "generatedCss": "src/styles/design-tokens.generated.css"
    },
    "allowRawColors": false,
    "allowArbitraryValues": false,
    "ignore": ["src/**/*.stories.tsx"]
  },
  "protectedPaths": ["design-system/tokens.css", "design-system/api/**", "design-system/manifest.json"],
  "severity": { "a11y": "warn", "arbitrary-value": "warn" }
}
```

## Fields

| Field | Meaning |
| --- | --- |
| `framework` | `react-vite`, `nextjs`, `vue-vite`, or another label. Used in the session briefing. |
| `srcDir` | Root of source code. Only files under it are checked. Default `src`. |
| `architecture.patterns` | One or more of `feature-based`, `atomic`, `fsd`, `domain`, `route-based`. A hybrid lists several; every listed pattern's rules apply. |
| `architecture.sharedDirs` | Top-level dirs treated as shared code (feature-based rule: they must not import from `features/`). |
| `architecture.appDirs` | Top-level dirs allowed to import anything (routing and composition). |
| `architecture.alias` | Import alias to path, so `@/features/a` resolves. Default `@/` to `<srcDir>/`. |
| `state` | The chosen tool per state category; used for the briefing and docs. |
| `forbiddenImports` | Packages that must not be imported (an exact name or a prefix before `/`). Derive from the state choices. |
| `styling.tailwind` | Whether Tailwind class checks apply. |
| `styling.designSystem.tokens` | Path to `tokens.json`. Enables the palette-class check (classes must name a real token) and the drift check. |
| `styling.designSystem.generatedCss` | Path of the generated Tailwind CSS. Automatically protected and ignored by the checks. |
| `styling.allowRawColors` | `false` (default): hex, `rgb()`, `hsl()` and arbitrary color classes are errors. |
| `styling.allowArbitraryValues` | `false` (default): arbitrary spacing and size values like `p-[13px]` produce a warning. |
| `styling.ignore` | Glob patterns of files to skip (stories, tests, vendor code). |
| `protectedPaths` | Globs (relative to the project root) of generated files that edits must not touch. |
| `severity` | Override severity per rule: `error` or `warn`. Rules: `raw-color`, `inline-style-color`, `palette-class`, `boundary`, `forbidden-import`, `drift`, `arbitrary-value`, `a11y`. |

## Pattern rules the guard enforces

| Pattern | Layout it expects under `srcDir` | Rules |
| --- | --- | --- |
| `feature-based` | `features/<name>/…`, shared dirs, app dirs | A feature may import another feature only through its public API (`features/<name>` or its `index`). Shared dirs must not import from `features/`. |
| `atomic` | `components/{atoms,molecules,organisms,templates}/…` | A level may import only from its own or lower levels (atoms < molecules < organisms < templates). |
| `fsd` | `app/ pages/ widgets/ features/ entities/ shared/` | A layer imports only from lower layers; slices on the same layer must not import each other; other slices only through their public API. |
| `domain` | `modules/<domain>/{domain,application,infrastructure,ui}/…` | `domain` imports nothing from the other layers; `application` and `infrastructure` may import `domain` (infrastructure also `application`); `ui` imports `application` and `domain`; modules interact only through their public API. |
| `route-based` | pages or routes first | No boundary rules; design-system and forbidden-import rules still apply. |

## Rules that are always on (when applicable)

| Rule id | Default | What it catches |
| --- | --- | --- |
| `raw-color` | error | Hex, `rgb()`, `hsl()`, `oklch()` or `bg-[#hex]` style colors in source or CSS |
| `inline-style-color` | error | `style={{ color: ... }}` without a `var()` |
| `palette-class` | error | Default Tailwind palette classes (`bg-blue-500`) that are not a token of the design system |
| `forbidden-import` | error | Imports of `forbiddenImports` packages |
| `boundary` | error | Architecture pattern violations |
| `drift` | error | Generated Tailwind CSS differs from `tokens.json` |
| `arbitrary-value` | warn | Arbitrary Tailwind spacing and size values |
| `a11y` | warn | `<img>` without alt, clickable `div` or `span` without role, `outline-none` without a focus style |

## Suppressing

- One line: a comment containing `guard-ignore` on that line (with the reason beside it).
- One file: `guard-ignore-file` in its first five lines.
- Legacy code: `node scripts/guard.mjs --all --update-baseline` writes `.frontend/baseline.json`; later runs fail only on issues not in it. Commit the baseline and shrink it as issues are fixed.

## Examples by stack

React + Vite, feature-based with Atomic UI, Zustand:
`"patterns": ["feature-based", "atomic"]`, `"forbiddenImports": ["redux", "@reduxjs/toolkit", "mobx"]`.

Next.js, Feature-Sliced Design, server actions:
`"srcDir": "src"`, `"patterns": ["fsd"]`, `"alias": { "@/": "src/" }`, `"appDirs": ["app"]` (the Next `app/` router dir is outside FSD layers; keep FSD's `app` layer under another name or set `srcDir` appropriately and mention it in the decisions doc).

Vue 3 + Vite, domain modules, Pinia:
`"patterns": ["domain"]`, `"forbiddenImports": ["vuex"]`, `"state": { "client": "pinia", "server": "vue-query" }`.
