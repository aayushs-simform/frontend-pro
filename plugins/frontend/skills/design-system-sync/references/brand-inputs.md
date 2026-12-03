# Brand inputs and defaults (no Figma needed)

A design system can be created from a few answers, or from none. Ask one question at a time, recommend the default, and accept "use defaults", "you decide" or silence as a yes. After deciding, list every default that was applied so the user can change any of them.

| Input | Ask | Recommended default | Options and how to map them |
| --- | --- | --- | --- |
| Product name | "What is the product called?" | `My Product` (the repo or folder name if there is one) | Used for the README and cover. |
| Brand color | "Do you have a brand color? A hex value, a color name, or words like calm, bold, playful." | `#2563eb` (a trustworthy blue) | A hex is used as given (the generator darkens it only if white text on it would fail 4.5:1 and says so). For words, propose three candidates and let the user pick: calm → `#0f766e` teal, `#2563eb` blue; bold → `#7c3aed` violet, `#e11d48` rose; warm → `#ea580c` orange, `#b45309` amber; natural → `#16a34a` green; serious → `#1e3a8a` navy, `#111827` ink. |
| Neutral tint | Usually not asked | `auto` (grays tinted with the brand hue) | `none` pure grays, or a hex whose hue tints the grays. |
| Fonts | "Which type feel?" | `inter` (one family, simplest, very readable) | `system` fastest, no download; `inter`; `outfit-inter` friendly; `manrope-inter` modern; `dm-sans` geometric; `fraunces-inter` editorial serif headings. If the user names a Google font not listed, edit `type.families` by hand and add its `<link>`. |
| Corner style | "Sharp, soft or round corners?" | `soft` (4, 8, 12, 20 px) | `sharp` (2, 4, 6, 10), `round` (6, 12, 16, 28). Pills are always `999px`. |
| Themes | "Do you need dark mode?" | light only for the first release (recommend; add dark later through this skill) | `light,dark` generates a dark theme with contrast checked per pair. |
| Where to keep it | "Create a Claude design-system artifact to browse and share it, or keep it in the repo only?" | Artifact, if the Artifact tool is available | Repo only: skip publishing; the `design-system/` folder is the source. |
| Tailwind | Detect from `package.json` | Tailwind v4 | v3 or none: say what this skill generates (v4 `@theme`) and what must be adapted by hand. |

## Generating

```bash
node scripts/generate-tokens.mjs --name "Acme" --primary "#2563eb" --fonts inter --radius soft --themes light
node scripts/install-starter.mjs        # starter components, cover and README
node scripts/validate-ds.mjs            # contrast, names, aliases, previews
node scripts/sync-tokens.mjs            # Tailwind theme
```

Every flag is optional; with none the defaults above are used. The generator picks every text, border, focus and status color programmatically so each pair meets WCAG 2.2 AA (text 4.5:1, controls and focus 3:1) in every theme, and it prints the main ratios. If the user later wants a different brand color, re-run with `--force` and the new inputs rather than editing 40 tokens by hand; edit `tokens.json` directly for small tweaks.

## What the starter contains

Tokens (primitive scales, semantic tokens, type styles, spacing, radius, shadow, z-index, opacity, breakpoints), six components with README and live preview (Button, Input, Badge, Card, Toast, Tabs), a cover, and a README written as usage rules. It is a solid base, not a full library: add more components (Select, Checkbox, Modal, Table and others) one at a time through the normal change flow with the requirements interview.

## Fonts

If `tokens.json` has `meta.googleFonts`, add that `<link rel="stylesheet" href="...">` to the app's HTML head (the starter previews already include it). For `system` nothing is needed.
