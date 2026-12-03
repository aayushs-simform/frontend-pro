# Testing, monitoring and release

## Quality checks
- `typecheck`, `lint`, `format:check`, `test` (with coverage), `build` all pass from a clean install with the lockfile frozen.
- Coverage is enforced on changed code or per-package thresholds the team chose; report real numbers.
- Tests query by role and label, avoid implementation details, avoid sleeping; flaky tests are fixed or quarantined with an owner.
- The main user flows have e2e coverage on a production build (auth, the core create/edit/submit flow, a failure path).
- Error boundaries exist at the app root and per major route; they report and offer recovery.
- API errors are normalized and shown; network failure and timeout paths tested.
- Loading, empty, error and forbidden states exist for every data view.
- No `console.log`, `debugger`, `TODO` without owner, commented-out code, or unused dependencies (`knip` or `depcheck`).
- Dead feature flags removed; remaining flags have an owner and removal date.

## Monitoring
- Error monitoring initialized with release and environment; source maps uploaded in CI; PII scrubbed; alerts routed to an owner.
- `web-vitals` sent to the monitoring or analytics tool; a dashboard exists; budgets alert.
- Uptime or synthetic check on the critical page; client log level configurable.

## SEO and sharing (public pages)
Unique `title` and meta description, canonical URL, Open Graph and Twitter tags, `robots.txt`, `sitemap.xml`, semantic headings, structured data where relevant, correct status codes (404 for missing pages), `lang` attribute, no accidental `noindex` in production.

## Analytics and consent
Events documented and named consistently; consent gating where required; no PII in events; opt-out respected.

## Release checklist
- [ ] Environment variables set per environment; a startup check fails fast when one is missing
- [ ] Build is reproducible from the tagged commit; version shown in the UI or console
- [ ] Source maps uploaded; release created in the monitoring tool
- [ ] Database/API changes the UI depends on are deployed first or flag-guarded
- [ ] Feature flags default to safe values; kill switch documented
- [ ] Cache headers correct (hashed assets immutable, HTML not cached long); CDN purge plan
- [ ] Rollback plan: previous artifact kept, steps written, tested once
- [ ] Smoke test on the deployed build (login, main flow, one failure)
- [ ] Accessibility, performance and security gates green or with accepted exceptions recorded
- [ ] Changelog or release notes written for users and support
- [ ] On-call and owners know the release window

## PR template (paste into `.github/pull_request_template.md`)
```markdown
## What and why

## Checklist
- [ ] Typecheck, lint, tests and build pass locally
- [ ] Loading, empty, error and long-content states handled
- [ ] Keyboard and screen reader behavior checked; contrast verified
- [ ] Uses design-system tokens and components; no new raw colors or pixel values
- [ ] No secrets or PII added; new dependencies justified
- [ ] Tests added or updated; screenshots attached for UI changes (mobile and desktop)
```
