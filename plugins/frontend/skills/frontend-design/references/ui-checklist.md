# Production UI checklist

Use per screen before calling it done. Mark each item done, not applicable (with a reason), or not verified.

## States
- [ ] Initial loading shows a skeleton that matches the final layout
- [ ] Refetch/background loading does not blank the content
- [ ] Empty state explains why and offers the next action
- [ ] Error state names the problem, offers retry, and keeps user input
- [ ] Offline or slow network handled (message, retry, queue if needed)
- [ ] Forbidden / not found views exist
- [ ] Long strings wrap or truncate with a title/tooltip; numbers do not overflow
- [ ] Large lists paginate or virtualize
- [ ] Success feedback after mutations (toast or inline) and optimistic UI only where safe

## Forms
- [ ] Every control has a visible label (placeholder is not a label)
- [ ] Correct `type`, `inputmode`, `autocomplete`, `name`, `required`
- [ ] Validation on blur and submit, messages tied with `aria-describedby`, `aria-invalid` set
- [ ] Focus moves to the first error on failed submit
- [ ] Submit shows in-flight state and prevents double submission
- [ ] Destructive actions confirm and name the thing being destroyed
- [ ] Unsaved changes warning where data loss is possible

## Accessibility
- [ ] Semantic elements (`button`, `a`, `nav`, `main`, `ul`, `table`) instead of clickable `div`s
- [ ] One `h1`, logical heading order, landmarks present
- [ ] Full keyboard operation, logical tab order, visible focus (3:1)
- [ ] Focus management: route change, dialog open/close, menu open/close, toast
- [ ] Contrast: text 4.5:1, large text and UI parts 3:1, state never by color alone
- [ ] Touch targets at least 44px, 8px apart
- [ ] Images have `alt` (empty when decorative); icons have labels or `aria-hidden`
- [ ] Announcements for async changes (`role="status"`, `role="alert"`)
- [ ] Reduced motion respected; no content that flashes more than 3 times a second
- [ ] Works at 200% zoom and 320px width without two-direction scroll

## Responsive
- [ ] Verified at 375, 768, 1024 and 1440 widths
- [ ] Table or complex layout has a mobile alternative
- [ ] Safe-area insets handled for fixed bars
- [ ] No fixed pixel widths that break at narrow sizes

## Performance
- [ ] Images sized, modern format, `width`/`height` set, lazy below the fold
- [ ] No layout shift from fonts, images or async content
- [ ] Heavy components and routes code-split
- [ ] No needless re-render of large lists; expensive work memoized only where measured

## Code quality
- [ ] Uses design-system tokens and components; no raw hex or magic numbers
- [ ] Strict types, no `any` in public props, variants as unions
- [ ] Data access behind hooks/services; components stay presentational where possible
- [ ] Strings through the i18n layer if the project has one
- [ ] Query by role/label in tests; critical flows covered
- [ ] No `console.log`, commented-out code or dead styles
