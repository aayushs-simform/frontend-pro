{{PRODUCT}} is a product with its own design system. The interface is clear and calm so that content stays readable. {{BRAND_SENTENCE}}

## Content fundamentals

- Write plainly for the people who use the product. Use the words they use.
- Address the user as "you". Buttons are verbs of two or three words: "Create project", "Save changes".
- Sentence case everywhere. Names keep their own capitals.
- Show real data in lists: names, dates, numbers. Dates read `Dec 20, 2026`.
- Hint text is one short sentence under the field. Errors reuse the same slot in `text-error` and say how to fix the problem.
- No emoji. Status is a word in a badge: Active, Pending, Failed.

## Visual foundations

- **Color.** `action-primary` is the only strong hue: primary buttons, focus, links, the active tab. Use `surface` for pages and cards, `surface-subtle` behind cards, `surface-brand` for tints. Body text is `text`, headings `text-strong`, hints and placeholders `text-muted`. Build with the semantic tokens (`text-*`, `surface-*`, `border-*`, `action-*`, `status-*`); use the primitive scales only inside tokens or for illustration.
- **Status.** Success, warning, error and info each have a `-bg`, `-border` and `-text` token; use them together and always add a word or icon.
- **Type.** Headings use `h1` to `h5`; everything else uses `body`, `label`, `label-strong` or `caption`. Fonts: {{FONTS_SENTENCE}}.
- **Spacing.** Use the `space-*` scale. Cards pad `space-4`; fields stack at `space-4`; a label sits `space-2` above its field.
- **Radius.** `radius-sm` on inputs, `radius-md` on buttons and cards, `radius-lg` on large panels, `radius-pill` on badges and icon buttons ({{RADIUS_SENTENCE}}).
- **Borders and shadow.** Cards use a 1px `border` and no shadow. Controls use a 1px `border-control` so the edge meets contrast. Menus and tooltips use `elevation-2`; modals and toasts `elevation-3`.
- **Focus.** A focused control shows a 2px `border-focus` outline. Never remove it.
- **Disabled.** Use `text-disabled`; never put required information in a disabled control.
- **Themes.** {{THEMES_SENTENCE}}

## Iconography

Line icons at 20px inside buttons and 16 to 24px elsewhere, 1.5 to 2px stroke, in `text-muted` by default and `text-link` when active. Use one icon set across the product. This system does not include an icon set yet.

## Components

Documented under `components/`: Button, Input, Textarea, Select, Checkbox (with Radio), Switch, Badge, Avatar, Card, Table, Tabs, Alert, Toast, Tooltip, Modal and Skeleton. In code they are implemented with shadcn/ui (shadcn-vue on Vue), themed from these tokens (see the `design-system-components` skill). For anything else, build from the same tokens: `border-control` borders, `action-primary` for the selected state, `label` text.
