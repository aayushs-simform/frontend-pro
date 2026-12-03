# Stack requirements question bank

Ask only what the repo does not answer. One at a time, with a recommended answer.

## Product
- Who are the users and how many? Internal tool, B2B app, consumer product, content site?
- Which pages must be indexable (SEO) or shareable with rich previews? Any server-rendered need?
- Real-time features (websockets, SSE, polling)? Offline or PWA?
- Roles and permissions model; multi-tenant?

## Architecture
- Single repository app or monorepo? Which apps and shared packages?
- Is there a backend in this workspace (path, language)? Is an OpenAPI/GraphQL schema available to generate types from?
- Authentication: session cookie, OAuth/OIDC, JWT? Refresh flow? Where is the token stored? SSO providers?
- File uploads, maps, charts, rich text, payments, i18n?

## Tooling
- Node version policy and package manager (recommend pnpm with a pinned `packageManager`).
- TypeScript strictness (recommend strict plus `noUncheckedIndexedAccess`).
- Component primitives and styling approach. Existing design system or Figma?
- Test strategy: unit/component runner, e2e tool, coverage thresholds, visual regression?
- Storybook or an equivalent component workshop?

## Delivery
- Hosting and environments. Preview deployments per pull request?
- CI platform and required checks. Branch protection, code owners, release cadence, versioning, changelog?
- Docker needed? CDN and caching policy?

## Operations
- Error monitoring, logging, analytics, session replay (privacy implications)?
- Performance budgets (LCP, INP, CLS, bundle size), supported browsers and devices.
- Compliance: GDPR/CCPA consent, HIPAA/PCI scope, data residency.
- Security: CSP expectations, third-party scripts, secret management.

## Team
- Commit convention, PR template, review rules, documentation expectations.
- Who owns the design system, and how do design changes reach code?

## Decision output

Produce a table:

| Area | Choice | Reason |
| --- | --- | --- |
| Framework | | |
| Package manager / repo | | |
| Styling / design system | | |
| Server state | | |
| Forms and validation | | |
| Testing | | |
| CI / hosting | | |
| Monitoring | | |
