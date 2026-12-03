# Design brief question bank

Ask only what the repo and the user's message do not already answer. One question at a time, each with a recommended answer.

## Purpose
- Who uses this (role, expertise, frequency)? On what device and where (desk, field, one-handed, gloves, bright sun)?
- What is the single job of the screen? What does the user do next?
- What is the success metric (task time, completion, fewer errors)?

## Content and data
- What fields or items appear? Real examples, including the worst case (longest name, 500 rows, no data).
- Which endpoints supply them? Response time, pagination, filters, sorting, search, real-time updates?
- Currency, units, time zones, locale, number and date formats.
- Roles and permissions: what is hidden, read-only or disabled for each?

## Flow
- Entry points and deep links. What state must survive a refresh or back button (URL params)?
- Happy path, alternative paths, cancel and undo. Which actions are destructive or irreversible?
- Confirmation and success feedback. What happens after submit (navigate, toast, stay)?
- Autosave or explicit save? Unsaved-changes warning?

## States
- First-time/empty, loading (initial and refetch), partial data, stale data, error (network, validation, server, permission), offline, rate limited.
- Concurrency: what if someone else changed the record?

## Layout and responsiveness
- Which existing page pattern fits (list, detail, form, dashboard, wizard)?
- Breakpoints and what changes at each. Table to card? Navigation change?
- Print or export needs?

## Accessibility and inclusion
- Target level (default WCAG 2.2 AA). Screen reader and keyboard-only requirements. Reduced motion. Color-blind safety.
- Languages, RTL, text expansion.

## Brand and visual
- Design system to use, and optionally a Figma frame, screenshot or reference screen (never required). Any new component or token needed?
- If there is no design system and no reference, ask only: tone (default calm and clean), density (default comfortable), brand color (default neutral blue). Offer `design-system-sync` afterwards.
- Tone of copy. Illustrations or imagery rules.

## Technical
- Framework, router, data library, form library, state approach, styling approach (already in the repo?).
- Performance budget (LCP, bundle size), supported browsers and devices.
- Analytics events, feature flags, error reporting hooks.
- Test expectations (unit, component, e2e).

## Acceptance
- "How will you decide this is done?" Turn the answers into 3 to 8 checkable statements.
