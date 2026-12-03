# Frontend security audit

The browser is untrusted: anything shipped to the client is public and any client check can be bypassed. Authorization lives on the server.

## Checks
1. **Secrets.** Search the repo and the built bundle for keys, tokens, private URLs: `gitleaks detect`, `grep -r "sk_\|AKIA\|BEGIN PRIVATE"` over `dist/`. Only public identifiers may be in client env vars. History is checked too, not only HEAD.
2. **Auth and tokens.** Prefer httpOnly, Secure, SameSite cookies. Tokens must not be in `localStorage`/`sessionStorage` or URLs; if JS must hold an access token, keep it in memory and short-lived. Logout clears client state and revokes server-side. CSRF protection exists for cookie auth (SameSite plus token or custom header). OAuth uses PKCE and validates `state`.
3. **Authorization assumptions.** UI hiding a button is not security; confirm each privileged API enforces permissions. Note any place the UI trusts client-supplied role or id.
4. **XSS.** Search sinks: `dangerouslySetInnerHTML`, `v-html`, `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function`, `setTimeout(string)`, unsanitized markdown rendering, `href`/`src` built from user input (`javascript:` URLs). Untrusted HTML must pass DOMPurify with a strict config. Check `target="_blank"` has `rel="noopener noreferrer"`.
5. **Headers** (check with `curl -sI`): `Content-Security-Policy` (no `unsafe-inline`/`unsafe-eval` unless justified; use nonces or hashes; `frame-ancestors`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, cookie flags. Roll a new CSP out in report-only first.
6. **Dependencies.** `pnpm audit --prod`, review high and critical; lockfile committed; automated updates (Renovate/Dependabot); no unmaintained or typosquat-risk packages; postinstall scripts reviewed; `pnpm dlx` of unknown packages avoided.
7. **Third-party scripts.** Inventory, load from known origins, Subresource Integrity where static, no tag manager with unrestricted custom HTML on sensitive pages.
8. **Input and output.** Validate on the client for UX and on the server for safety; file uploads restrict type and size client-side and are re-validated server-side; no sensitive data in logs, analytics events, error reports or URLs; Sentry PII scrubbing enabled.
9. **Postmessage and iframes.** `postMessage` origin checks; embedded frames sandboxed; clickjacking blocked.
10. **Source maps.** Public source maps are a deliberate choice; otherwise upload to the monitoring tool and do not serve them.
11. **Privacy.** Consent before non-essential cookies and analytics; data minimization; retention in line with policy.

## Evidence format
Finding, location (file:line, header, bundle string), exploit scenario in one sentence, severity, fix. Never include real secrets in the report; redact them.
