# Starter gate configs

Adapt paths, ports and thresholds. Run each gate once on current code before enabling it as required. Check the current versions of the tools and Actions when writing files.

## Lighthouse CI (`lighthouserc.json`)
```json
{
  "ci": {
    "collect": {
      "startServerCommand": "pnpm preview --port 4173",
      "startServerReadyPattern": "4173",
      "url": ["http://localhost:4173/"],
      "numberOfRuns": 3,
      "settings": { "preset": "desktop" }
    },
    "assert": {
      "assertions": {
        "categories:performance": ["error", { "minScore": 0.9 }],
        "categories:accessibility": ["error", { "minScore": 0.95 }],
        "categories:best-practices": ["error", { "minScore": 0.95 }],
        "categories:seo": ["warn", { "minScore": 0.9 }],
        "largest-contentful-paint": ["error", { "maxNumericValue": 2500 }],
        "cumulative-layout-shift": ["error", { "maxNumericValue": 0.1 }],
        "total-blocking-time": ["warn", { "maxNumericValue": 300 }]
      }
    },
    "upload": { "target": "temporary-public-storage" }
  }
}
```
Run: `pnpm dlx @lhci/cli autorun`. Use the mobile preset for mobile-first products.

## Bundle size (`size-limit`)
```json
// package.json
"size-limit": [
  { "path": "dist/assets/index-*.js", "limit": "170 KB", "gzip": true }
]
```
Run `pnpm dlx size-limit` after `pnpm build`.

## Axe in Playwright
```ts
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const path of ['/', '/login']) {
  test(`a11y ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
    expect(results.violations).toEqual([]);
  });
}
```

## Axe in component tests (Vitest)
```ts
import { axe } from 'vitest-axe';
import { render } from '@testing-library/react';

it('has no a11y violations', async () => {
  const { container } = render(<MyComponent />);
  expect(await axe(container)).toHaveNoViolations();
});
```

## Security headers (static host example, `_headers` or server config)
```
/*
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://<api-origin>; frame-ancestors 'none'
```
Tune `connect-src`, `img-src` and fonts to the real origins, watch the reports, then switch to enforcing.

## Secret scanning in CI
```yaml
- uses: gitleaks/gitleaks-action@v2
  env: { GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }} }
```

## Dependency updates
Renovate (`renovate.json`) with grouped minor/patch updates, weekly schedule, and automerge for patch updates that pass CI; or Dependabot `version-updates` for `npm` weekly.

## Ratchet pattern for legacy code
Record today's numbers (violations, bundle size, coverage), set the gate at today's value, and lower the ceiling as work lands; tell the user which baseline you recorded.
