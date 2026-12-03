# tokens.json and component format

The design-system page reads `tokens.json` in a strict shape. Anything else silently drops.

## Shape

```json
{
  "name": "Acme", "version": 1,
  "color": {
    "themes": [{ "id": "light", "name": "Light" }],
    "tokens": [
      { "name": "primary-500", "value": { "light": "#2d1d9d" }, "usage": "Primary buttons and focus. White text on it is 11.8:1." },
      { "name": "action-primary", "value": { "light": "{primary-500}" }, "usage": "Fill of the primary button." }
    ]
  },
  "type": {
    "families": { "heading": "\"Outfit\", system-ui, sans-serif", "sans": "\"Inter\", system-ui, sans-serif" },
    "fonts": [],
    "groups": [{ "name": "Text", "family": "sans", "styles": [{ "name": "body", "fontSize": "14px", "lineHeight": "22px", "fontWeight": 400, "usage": "Default copy." }] }]
  },
  "spacing": { "tokens": [{ "name": "space-4", "value": "16px", "usage": "Card padding." }] },
  "radius": { "tokens": [{ "name": "radius-md", "value": "12px", "usage": "Buttons, cards." }] },
  "shadow": { "tokens": [{ "name": "elevation-2", "value": { "light": "0px 4px 12px rgba(0, 0, 0, 0.12)" }, "usage": "Menus." }] },
  "zIndex": { "tokens": [{ "name": "z-modal", "value": "1300", "usage": "Dialogs." }] },
  "opacity": { "tokens": [] },
  "breakpoint": { "tokens": [{ "name": "bp-md", "value": "768px", "usage": "Tablet." }] }
}
```

## Rules

- Every family except `type` is a list `{ "note"?, "tokens": [...] }`. A name-to-value map (DTCG format) is unreadable by the page: convert first.
- Names match `[A-Za-z0-9][A-Za-z0-9_.-]{0,63}` and are unique across color, spacing, radius, shadow, zIndex, opacity and breakpoint.
- Color values: `#rgb`/`#rrggbb`/with alpha, or `rgb()`, `hsl()`, `oklch()` with plain numbers, or an alias `"{other-color}"` of an existing color. No named colors, `var()`, `color-mix()` or `url()`. A plain string is the first theme.
- Put the primary theme first; a token missing a later theme inherits the first.
- Lengths: `px|rem|em|%` or a number. `lineHeight` a length or unitless below 10. `fontWeight` 1 to 1000.
- Hosted fonts (Google Fonts) are named in `type.families` only; self-hosted files go in `type.fonts[]` with `family`, `file` (`fonts/<file>`), `weight`.
- Every token has a `usage` note: where it is used, the grounds a text color sits on, and its contrast ratio.

## Layers

Primitives hold raw values (`primary-500`, `gray-300`). Semantic tokens are aliases that name a role (`text-muted`, `surface`, `border-control`, `action-primary`, `status-error-bg`). Components and screens use semantic tokens only.

## Tailwind mapping (what `sync-tokens.mjs` generates)

| tokens.json | Tailwind v4 |
| --- | --- |
| `color.tokens` | `--color-<name>`: `bg-<name>`, `text-<name>`, `border-<name>`; aliases stay `var()` |
| extra `color.themes` | `[data-theme="<id>"]` overrides of the same variables |
| `type.families.<key>` | `font-<key>` |
| `type.groups[].styles[]` | `@utility text-<style>` (size, line-height, weight, family together) |
| `radius.*` named `radius-x` | `rounded-x` |
| `shadow.*` | `shadow-<name without shadow- prefix>` |
| `breakpoint.*` named `bp-x` | `x:` breakpoint |
| `spacing`, `zIndex`, `opacity` | CSS variables `--space-*`, `--z-*`, `--opacity-*` (Tailwind's 4px scale already matches `space-n`) |

Tailwind's default palette, radii, shadows and breakpoints are reset so only design-system values compile. Utility names follow token names: a token `text-muted` is used as `text-text-muted`.

## Component README

First sentence is the summary. Sections: Spec (exact px, tokens by name, every state), What you provide (props, content, ARIA). No title line. Mark additions beyond the design source as such.

## Component preview.html

Line 1: `<!-- @dsCard group="Forms" height=250 subtitle="Default, focus, error" -->` (height 40 to 4000). Then a small complete document: Google Fonts `<link>`, one `<style>`, markup. Use `var(--token, #fallback)` everywhere. Real content, every agreed state, no iframe/object/embed/noscript, no external assets except Google Fonts. Cover (`components/Cover/preview.html`) has no README.

## Contrast quick reference

Text 4.5:1 (3:1 at 24px or 19px bold), controls, icons and focus rings 3:1. Compute with relative luminance; do not eyeball. Status is never color alone.
