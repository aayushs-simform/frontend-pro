# Performance audit

Measure on a production build, throttled (Lighthouse mobile preset or a mid-range phone). Lab data guides; field data (web-vitals, RUM) decides.

## Budgets (defaults; use the project's if stated)
| Metric | Target (75th percentile, mobile) |
| --- | --- |
| LCP | at most 2.5 s |
| INP | at most 200 ms |
| CLS | at most 0.1 |
| TTFB | at most 0.8 s |
| JS per route (gzip) | at most 170 KB initial, no single chunk over 100 KB without a reason |
| Total page weight at load | at most 1 MB for content pages |

## Checks
1. **Bundle.** Run the analyzer. Find large dependencies (date, chart, editor, icon libraries imported wholesale), duplicates, and code that is not route-split. Fix: dynamic `import()`, per-icon imports, lighter alternatives, `sideEffects: false`.
2. **Loading.** Critical CSS small; fonts preloaded with `font-display: swap` and subsetting; no render-blocking third-party scripts; `preconnect` only to origins used early; scripts `defer`/`async`.
3. **Images.** Modern formats (AVIF/WebP), responsive `srcset`/`sizes`, explicit `width`/`height`, `loading="lazy"` below the fold, the LCP image not lazy and given `fetchpriority="high"`. SVG for icons.
4. **Layout stability.** Reserve space for images, ads, embeds, async content; avoid inserting content above existing content; skeletons match final size.
5. **Interaction.** Long tasks over 50 ms in traces; heavy handlers deferred (`startTransition`, `requestIdleCallback`, web worker); large lists virtualized; debounced inputs.
6. **Rendering.** React: avoid state placed too high, unstable props/context values, missing keys; profile before memoizing. Vue: avoid deep reactive watchers on big objects, `shallowRef` for large data.
7. **Network.** HTTP caching headers for hashed assets (`immutable`), compression (brotli), HTTP/2 or 3, API calls deduplicated and cached (stale-while-revalidate), no request waterfalls (parallelize, prefetch on intent).
8. **Third parties.** Inventory every script (analytics, chat, tag manager); measure cost; load after interaction or idle.
9. **SSR/SSG (if used).** Cache strategy, streaming, no blocking data waterfalls on the server.

## Commands
```bash
pnpm build && pnpm preview &            # or the framework's start command
pnpm dlx lighthouse http://localhost:4173 --preset=perf --form-factor=mobile --output=json --output-path=lh.json
pnpm dlx vite-bundle-visualizer          # Vite; use @next/bundle-analyzer for Next.js
```

## Evidence format
Metric, measured value versus budget, the asset or code responsible, fix, expected gain.
