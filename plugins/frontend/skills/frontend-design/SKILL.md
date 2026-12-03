---
name: frontend-design
description: Design and build production-grade UI screens and components, design first: interview for the brief, create and preview the design in Claude Design (mobile, tablet and desktop views, every state), keep it in the repo, validate it, get the user's approval, and only then implement it with accessible, responsive code. Use when asked to design, build, redesign or polish a page, screen, flow, form, dashboard or component, or to turn a Figma frame or mockup into code. Not for changing the design system's tokens (use design-system-sync) or scaffolding a project (use frontend-stack-setup).
---

# Frontend design

Produce UI that a team can ship: correct in every state, on every viewport, for every user, and consistent with the product's design system. Visual flair is secondary to those.

## 1. Find what already exists

Before asking or designing, look (do not ask what the repo answers):

- **`.frontend/decisions.json`**: if present it is binding. It records the framework, architecture pattern, state tools, forbidden libraries and design-system rules, and the plugin hooks and `scripts/guard.mjs` enforce it. Read it first and follow it. If the project is a frontend project without it, tell the user and offer `frontend-workflow` before building.
- Design system: `design-system/` (tokens, component READMEs and previews), `design-system.config.json`, Tailwind theme or CSS variables, a component library (`packages/ui`, `components/`), Storybook.
- Project rules: `CLAUDE.md`, coding standards, lint config, i18n setup, routing and data-fetching conventions.
- Stack: framework, styling approach, form and state libraries (`package.json`).
- Architecture pattern and state-management rules (documented in `CLAUDE.md`/`CONTRIBUTING.md`, or visible in the folder structure: `features/`, `atoms/ molecules/ organisms/`, FSD layers `entities/ widgets/`, `modules/`). Put new code where that pattern says and respect its import rules; if none is documented or visible, ask which pattern to follow (feature-based, Atomic Design for UI, Feature-Sliced Design, domain modules) before creating files, and suggest `frontend-stack-setup` to decide it properly.
- Existing screens similar to the request, to copy their patterns.

Precedence is always: the user's words, then the project's design system and conventions, then your choices. If a needed token or component is missing, do not invent a one-off: propose it and hand off to `design-system-sync`.

## 2. Grill the brief

Interview the user one question at a time. Give a recommended answer with each so they can reply "yes". Use `AskUserQuestion` for discrete choices. Skip what step 1 answered. Stop when you can state the screen's job and acceptance checks in a few lines. The full question bank is in [references/brief-questions.md](references/brief-questions.md); the core is:

1. **Who and why.** Which user role, on which device, in what situation (at a desk, in the field, one-handed)? What is the one job of this screen, and what does success look like?
2. **Content and data.** What real data appears (fields, counts, longest names, currency, dates, locale)? Where does it come from (endpoints, loading time, failure modes)? What permissions change what is shown?
3. **Flow.** Entry points, the happy path, exits, destructive actions, what happens after submit.
4. **States.** Loading, empty, partial, error, offline, no permission, long text, many rows, first-time use.
5. **Constraints.** Browsers and devices, performance budget, accessibility level (default WCAG 2.2 AA), i18n and RTL, brand rules, deadline.
6. **Reference (optional).** A Figma frame, screenshot or an existing screen to match. If one is given, read it (for Figma, the frame and its variables) before designing. If there is none, that is fine: design from the brief, the design system's tokens and the project's existing screens. Never ask the user to produce a design file.

Restate the brief and acceptance checks, and get a yes before building. If the user says "just build it" or "use defaults", state your assumptions in one message and proceed. Every question above has a sensible default: user is the project's main role, layout pattern is the closest existing page, states are the full list in step 4, accessibility is WCAG 2.2 AA, viewports are 375 to 1440.

**No design system and no reference?** Ask at most three visual questions, each with a default: tone (calm and clean by default; or bold, playful, serious), density (comfortable by default; or compact), and whether a brand color exists (default: a neutral blue). Build with Tailwind defaults and keep colors, radius and spacing consistent through a few named values; then offer `design-system-sync` to turn them into a real design system.

## 2b. Design first, in Claude Design (mandatory)

No design or UI task goes straight to code. Once the brief is agreed:

1. **Create the design in Claude Design**, organised: one page (tab) per audience or unrelated area (admin and customer personas, or an unrelated feature, are never combined on one page), screens of one flow together in rows. Responsive views: for every screen, a mobile (390), tablet (820) and desktop (1440) artboard, plus an artboard for each state in the brief (loading, empty, error, long content). Use the design system's tokens and components only.
2. **Preview**: publish it and give the user the link.
3. **Stop and ask for approval** (`AskUserQuestion`). Write no implementation code until they say yes. If they ask for changes, edit, republish, ask again.
4. **Keep it in the repo**: `design/<slug>/manifest.json` and `design/<slug>/project/` (the artifact's files), with `node scripts/design.mjs init`, then validate with `node scripts/design.mjs validate <slug>`. Only then record the approval with `design.mjs approve`, quoting the user.
5. Then implement (steps 3 to 6 below), matching the approved design at each breakpoint and in each state.

The plugin's hooks validate the design after every create or edit, block code in the design's `scope` until the approval is recorded (and again after any later change), and, when the project sets `design.required`, block UI code that no design covers. If the user explicitly says to skip the design, record it with `design.mjs waive`. The full procedure, naming rules and checks are in [references/design-first.md](references/design-first.md); read it before creating the first design.

The design steps below (3 and following) describe both the design you create here and the code you build from it.

## 3. Design decisions, in this order

1. **Structure first.** Page purpose, content hierarchy and the primary action. Decide the layout pattern (list, detail, form, dashboard, wizard, empty state) using the design system's layout guidance.
2. **Tokens, not values.** Colors, type, spacing, radius, shadow, breakpoints come from the design system. Use semantic tokens (text, surface, border, action, status). No raw hex, no arbitrary pixel values unless the system defines no equivalent, in which case flag it.
3. **Components.** Reuse the project's component library first (`ui.kit` in the decisions: shadcn/ui or shadcn-vue, usually in `src/components/ui`), themed by the design tokens: build from its Button, Input, Select, Checkbox, Switch, Tabs, Dialog, Table and the rest, never hand-roll native controls. If a needed component is not installed, add it with the shadcn CLI through `design-system-components` rather than writing a one-off. Compose existing components before creating a new one; a new shared component needs at least two uses, otherwise keep it local.
3a. **State.** Put each piece of state in the tool the project assigned to its category: server data in the query library, filters and pagination in the URL, form fields in the form library, shared UI state in the client store, local-only state in the component. Do not copy server data into a client store.
4. **Typography and rhythm.** Use the defined type styles. Keep line length near 65 characters for reading text. Consistent spacing scale; align on one grid.
5. **Color and emphasis.** One primary action per view. Status is never color alone. Check contrast of anything you paint (4.5:1 text, 3:1 controls and icons).
6. **Responsive.** Design mobile-first, then enlarge. Define what each breakpoint changes (navigation, columns, table to cards). Touch targets at least 44px. Test the longest content and the smallest width.
7. **Motion.** Only to explain change; short, honoring `prefers-reduced-motion`. No motion that carries meaning alone.
8. **Copy.** Real, specific, user-vocabulary text. Buttons are verbs. Errors say what happened and what to do. No lorem ipsum. No emoji decoration unless the brand uses it.

Anti-patterns to avoid unless the design system says otherwise: purple-blue gradient heroes, uniform rounded cards with colored left borders, centered everything, decorative icons as section markers, stock illustration filler, hard-coded pixel layouts.

## 4. Build to production standards

Only after the design is approved (step 2b). Build what was approved; if something must differ, update the design and get approval again rather than drifting. Every screen ships with all of these (see [references/ui-checklist.md](references/ui-checklist.md)):

- **States:** loading (skeleton matching layout, not a spinner over a blank page), empty (explains and offers the next action), error (recoverable, with retry), partial/stale data, offline, forbidden, long text (truncate or wrap deliberately), many items (pagination or virtualization).
- **Forms:** visible labels, inline validation on blur and on submit, error summary for long forms, disabled states explained, submit in-flight state, prevent double submit, preserve input on error, autocomplete attributes, correct input types and `inputmode`.
- **Accessibility:** semantic HTML first, one `h1`, landmarks, keyboard order and visible focus, focus management on route change, dialogs and menus, ARIA only when HTML cannot express it, labels for every control, `alt` text decisions, status announcements (`role="status"` / `alert`).
- **Responsive and robust:** fluid layout, no horizontal scroll, safe-area insets on mobile, images with dimensions and `loading`, text that survives 200% zoom.
- **Performance:** no layout shift (reserve space), lazy-load below the fold and heavy widgets, avoid re-renders of large lists, memoize only measured hot paths.
- **Testability:** stable roles and labels (query by role), `data-testid` only as a last resort, components pure where possible, data fetching behind a hook or boundary.
- **Types:** strict TypeScript, no `any` in props, discriminated unions for variants and states.
- **i18n readiness:** no concatenated sentences, dates, numbers and currency through `Intl`, room for 30% longer text, logical CSS properties where RTL matters.

## 5. Verify before you say done

Run what the project provides: type check, lint, unit/component tests, build, and `node scripts/guard.mjs` when the project has it (it checks architecture boundaries, forbidden libraries and design-token use in the files you changed; fix every error rather than suppressing it). Then check the UI itself:

- Compare it with the approved design artboards (mobile, tablet, desktop, and each state) and report any difference.
- Open it (dev server or preview) and look at it at 375px, 768px and desktop widths, with long and empty content, keyboard-only, and with the browser zoomed to 200%.
- Run an accessibility check (axe or the project's tooling) and fix findings.
- Check the states list item by item; say which were exercised and which were not.
- If you could not run or view something, say so plainly instead of implying it works.

Hand off to `frontend-quality-gates` for a full pre-release review of accessibility, performance and security.

## 6. Report

State the design (preview link, `design/<slug>`, approval) and what was built (files), which design-system tokens and components were used, what was missing and proposed for the system, assumptions made, what was verified and how, and what was not verified.
