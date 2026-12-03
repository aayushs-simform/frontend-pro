# ESLint boundaries (optional editor-time enforcement)

The guard already enforces the architecture in the terminal, git hooks, CI and Claude hooks. ESLint adds feedback while typing. Look up the current stable version of each package first.

Packages: `eslint-plugin-boundaries` (all patterns except FSD) or `steiger` (Feature-Sliced Design linter). Both need type or path resolution, so set the import resolver for the project's alias (`eslint-import-resolver-typescript`).

## Feature-based

```js
// eslint.config.js (flat config) excerpt
import boundaries from 'eslint-plugin-boundaries';

export default [
  {
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: { alwaysTryTypes: true } },
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app/*' },
        { type: 'feature', pattern: 'src/features/*', capture: ['name'] },
        { type: 'shared', pattern: ['src/components/*', 'src/lib/*', 'src/hooks/*', 'src/utils/*', 'src/api/*'] },
      ],
    },
    rules: {
      'boundaries/element-types': ['error', {
        default: 'disallow',
        rules: [
          { from: 'app', allow: ['feature', 'shared'] },
          { from: 'feature', allow: ['shared', ['feature', { name: '${from.name}' }]] },
          { from: 'shared', allow: ['shared'] },
        ],
      }],
      'boundaries/entry-point': ['error', { default: 'disallow', rules: [
        { target: 'feature', allow: 'index.(ts|tsx)' },
        { target: 'shared', allow: '**' },
        { target: 'app', allow: '**' },
      ] }],
    },
  },
];
```

## Atomic Design

```js
settings: {
  'boundaries/elements': [
    { type: 'atom', pattern: 'src/components/atoms/*' },
    { type: 'molecule', pattern: 'src/components/molecules/*' },
    { type: 'organism', pattern: 'src/components/organisms/*' },
    { type: 'template', pattern: 'src/components/templates/*' },
  ],
},
rules: {
  'boundaries/element-types': ['error', { default: 'disallow', rules: [
    { from: 'atom', allow: ['atom'] },
    { from: 'molecule', allow: ['atom', 'molecule'] },
    { from: 'organism', allow: ['atom', 'molecule', 'organism'] },
    { from: 'template', allow: ['atom', 'molecule', 'organism', 'template'] },
  ] }],
}
```

For a hybrid, merge the element lists and rules; keep `shared` and `feature` rules.

## Domain-driven modules

```js
'boundaries/elements': [
  { type: 'domain', pattern: 'src/modules/*/domain', capture: ['module'] },
  { type: 'application', pattern: 'src/modules/*/application', capture: ['module'] },
  { type: 'infrastructure', pattern: 'src/modules/*/infrastructure', capture: ['module'] },
  { type: 'ui', pattern: 'src/modules/*/ui', capture: ['module'] },
],
rules: { 'boundaries/element-types': ['error', { default: 'disallow', rules: [
  { from: 'domain', allow: [['domain', { module: '${from.module}' }]] },
  { from: 'application', allow: [['domain', { module: '${from.module}' }], ['application', { module: '${from.module}' }]] },
  { from: 'infrastructure', allow: [['domain', { module: '${from.module}' }], ['application', { module: '${from.module}' }], ['infrastructure', { module: '${from.module}' }]] },
  { from: 'ui', allow: [['domain', { module: '${from.module}' }], ['application', { module: '${from.module}' }], ['ui', { module: '${from.module}' }]] },
] }] }
```

## Feature-Sliced Design

Use Steiger instead of hand-written rules:

```bash
pnpm add -D steiger @feature-sliced/steiger-plugin
```

```ts
// steiger.config.ts
import { defineConfig } from 'steiger';
import fsd from '@feature-sliced/steiger-plugin';

export default defineConfig([...fsd.configs.recommended]);
```

Add `"steiger": "steiger ./src"` to the scripts and to CI.

## Forbidden libraries

```js
'no-restricted-imports': ['error', { patterns: [
  { group: ['redux', '@reduxjs/*', 'mobx*'], message: 'Shared client state uses Zustand (see .frontend/decisions.json).' },
] }]
```

Keep the list identical to `forbiddenImports` in the decisions file.

## Circular dependencies

`pnpm dlx madge --circular --extensions ts,tsx src` in CI, or `import/no-cycle` in ESLint.
