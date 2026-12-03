# Theme mapping: design tokens to shadcn variables

`scripts/shadcn-bridge.mjs` resolves each design-system **semantic token** to its color per theme and writes the value to the matching shadcn variable. Values are literal colors, so the theme does not depend on Tailwind emitting variables.

| shadcn variable | Design-system token | Why |
| --- | --- | --- |
| `--background`, `--card`, `--popover` | `surface` | page and raised surfaces |
| `--foreground`, `--card-foreground`, `--popover-foreground` | `text` | body text on surface |
| `--primary` / `--primary-foreground` | `action-primary` / `text-on-primary` | primary buttons and selected state |
| `--secondary` / `--secondary-foreground` | `surface-subtle` / `text-strong` | quiet fill |
| `--muted` / `--muted-foreground` | `surface-subtle` / `text-muted` | muted fill and hint text (4.5:1 on surface) |
| `--accent` / `--accent-foreground` | `surface-brand` / `text-strong` | hover and focus tint |
| `--destructive` | `status-error-border` | destructive actions (white text on it passes 4.5:1) |
| `--border` | `border` | decorative dividers |
| `--input` | `border-control` | control borders (3:1) |
| `--ring` | `border-focus` | focus ring (3:1) |
| `--sidebar*` | surface-subtle, text, action-primary, surface-brand, border, border-focus | sidebar parts |
| `--chart-1` to `--chart-5` | primary, success, warning, error, info (500 steps; falls back to `action-primary`) | chart series |
| `--radius` | `radius-md` | base radius |

Radius scale: shadcn `sm`, `md`, `lg`, `xl` map to the design system's `radius-xs`, `radius-sm`, `radius-md`, `radius-lg`; `2xl` to `4xl` are `radius-lg` times 1.4, 1.8 and 2.2. Shadows: `xs` and `sm` use `elevation-1`, `md` uses `elevation-2`, `lg` to `2xl` use `elevation-3`.

## Required tokens

`surface`, `surface-subtle`, `surface-brand`, `text`, `text-strong`, `text-muted`, `text-on-primary`, `action-primary`, `status-error-border`, `border`, `border-control`, `border-focus`, radius `radius-xs` to `radius-lg`, shadow `elevation-1` to `elevation-3`. A generated design system has all of them. `--dry-run` lists what is missing.

## Design systems from Figma or existing styles

Add the missing names as **aliases** in `tokens.json` (`"value": { "light": "{existing-token}" }`), through `design-system-sync`, and mark them in the `usage` note ("alias added for the shadcn theme"). Choose by role and check contrast; the bridge reports every pair. If no existing token gives enough contrast, ask the user; do not invent a color.

| Required token | Usually an alias of |
| --- | --- |
| `surface`, `surface-subtle`, `surface-brand` | white; the lightest gray; the lightest brand tint |
| `text-strong`, `text`, `text-muted` | darkest gray; dark gray; a gray with 4.5:1 on all surfaces |
| `action-primary`, `text-on-primary` | brand 500 (or the darkest brand step that passes with white text); white |
| `status-error-border` | the error 500 (white text on it must pass 4.5:1) |
| `border`, `border-control`, `border-focus` | light gray; a gray with 3:1 on white; brand 500 |
| `radius-xs` to `radius-lg` | the existing radii (about 4, 8, 12, 20 px) |
| `elevation-1` to `elevation-3` | the existing shadows (add three soft shadows if none exist) |

Never rename Figma-sourced primitives; add the aliases beside them.

## Contrast the bridge verifies, per theme

foreground on background, card, popover, primary, secondary, accent, sidebar and its parts (4.5:1); muted foreground on background and muted (4.5:1); ring and input on background (3:1); white on destructive (4.5:1). A failure is printed as a problem; fix the token, not the bridge.
