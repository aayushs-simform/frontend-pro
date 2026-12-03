# Accessibility audit (WCAG 2.2 AA)

Automated tools find roughly a third of issues. Always add manual checks.

## Automated
- Run axe on each key route and each component state that changes the DOM (dialog open, error shown, menu open). `@axe-core/cli`, `@axe-core/playwright`, or Lighthouse accessibility.
- ESLint `jsx-a11y` (React) or `vuejs-accessibility` must have zero errors.

## Manual, per key flow
1. **Keyboard only.** Tab through every interactive element: order matches visual order, nothing is skipped or trapped, focus is always visible (indicator at least 3:1 against its background), Enter/Space activate buttons, arrows work in tabs, menus, radios and listboxes, Escape closes overlays.
2. **Focus management.** On route change focus moves to the new page heading or main region; opening a dialog moves focus in and traps it; closing returns it to the trigger; after deleting an item focus lands somewhere sensible.
3. **Structure.** One `h1`, headings in order, landmarks (`header`, `nav`, `main`, `footer`), lists as lists, data as `table` with `th scope`, buttons are `button`, links are `a` with `href`. Skip link present.
4. **Names and labels.** Every control has an accessible name that matches its visible label; icon-only buttons have `aria-label`; groups have `legend`/`aria-labelledby`; link text makes sense out of context.
5. **Forms.** Labels visible and associated; required marked in text and `required`; errors linked with `aria-describedby` and `aria-invalid`; error summary or focus to first error; no placeholder-only labels; autocomplete tokens set (WCAG 1.3.5).
6. **Contrast.** Text 4.5:1 (3:1 for 24px or 19px bold); UI components, icons and focus indicators 3:1; check hover, focus, disabled-adjacent and text over images or gradients. Compute with relative luminance.
7. **Color and meaning.** No information by color alone; errors and statuses have text or an icon.
8. **Target size (2.2).** Pointer targets at least 24 by 24 CSS px with spacing (this design standard uses 44px); no drag-only interaction without an alternative; focus not obscured by sticky headers.
9. **Responsive and zoom.** No loss at 320px width and 200% zoom; text can be resized to 200%; no horizontal scrolling for reading content; orientation not locked.
10. **Motion and timing.** `prefers-reduced-motion` honored; no auto-playing content over 5 seconds without a pause control; session timeouts warned.
11. **Dynamic content.** Toasts and async results announced (`role="status"`, `role="alert"`, `aria-live` used sparingly); loading states announced or marked `aria-busy`.
12. **Media.** Informative images have `alt`; decorative `alt=""`; video has captions; no audio autoplay.
13. **Language.** `<html lang>` set; language changes marked.

## Screen reader spot check
Test the main flow with one screen reader and browser pairing (for example NVDA + Firefox or VoiceOver + Safari). Record which was used.

## Evidence format
For each failure: WCAG criterion, element or selector, page, what a user experiences, fix.
