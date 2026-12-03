# shadcn setup details (verified against the real CLIs)

CLI commands below use `<runner>` for `pnpm dlx`, `npx` or `bunx`. Versions move quickly: always use `@latest` and read what the CLI prints. Run `<runner> shadcn@latest init --help` if a flag below is rejected.

## Non-interactive init

| Framework | Command | Notes |
| --- | --- | --- |
| React + Vite | `<runner> shadcn@latest init -y -p nova -b radix --no-monorepo --no-rtl` | Writes `components.json` (style `radix-nova`), `src/lib/utils.ts`, edits the CSS file. Adds `radix-ui`, `lucide-react`, `class-variance-authority`, `tw-animate-css`, `shadcn` and a Geist font package |
| Next.js (App Router) | same command | Detected automatically; `rsc` is true; CSS file is usually `src/app/globals.css` |
| Vue + Vite | `<runner> shadcn-vue@latest init -y -p nova -b neutral --no-rtl` | Writes `components.json` (style `reka-nova`), `src/lib/utils.ts`; adds `reka-ui`, `@lucide/vue`, `class-variance-authority`, `tw-animate-css`. Preset names are plain (`nova`), not `reka-nova` |

- `-y` skips confirmation but **does not** skip the preset prompt; without `-p <preset>` the command waits for a keypress.
- `-t <template>` (next, vite, ...) is for creating a new project; omit it in an existing one.
- Presets listed by the CLIs: nova (default here), vega, maia, lyra, mira, luma, sera (React also lists rhea and custom).
- `--base` for React: `radix` (default here), `base` (Base UI), `aria`.

## What init changes in the CSS

It adds, after your existing imports: `@import "tw-animate-css";`, `@import "shadcn/tailwind.css";` (Vue: `shadcn-vue/tailwind.css`), a font import, `@custom-variant dark (&:is(.dark *));`, an `@theme inline` block mapping `--color-<name>: var(--<name>)` and a derived radius scale, `:root` and `.dark` blocks with neutral `oklch` values, and a base layer applying `border-border outline-ring/50` and `bg-background text-foreground`. **The bridge leaves all of that in place and overrides it by coming last.**

## Collisions the bridge resolves (strict design-system theme versus shadcn defaults)

| Area | Problem | Bridge fix |
| --- | --- | --- |
| Radius | design-system theme resets Tailwind's radius scale; shadcn components use `rounded-sm` to `rounded-4xl` | re-declares `--radius-sm` to `--radius-4xl` from the radius tokens (shifted: shadcn `lg` = token `md`) |
| Shadows | the theme resets Tailwind's shadow scale; shadcn uses `shadow-xs` to `shadow-lg` | maps them to the `elevation-*` tokens |
| Fonts | preset sets its own font (Geist) and imports it | sets `--font-sans` and `--font-heading` from the design-system font families; removes the preset import |
| Dark mode | shadcn uses a `.dark` class; the design system uses `data-theme="dark"` | redefines the `dark` custom variant on `data-theme` |
| Colors | shadcn writes a neutral palette | overrides every theme variable from the semantic tokens, per theme |
| Breakpoints | the theme drops `2xl:` | adds `--breakpoint-2xl` |

## Known problems and fixes

- **The CLI re-adds the font import** on `add` (observed with shadcn-vue). Re-run `node scripts/shadcn-bridge.mjs` after every `add`; `--check` and the guard's `kit-bridge` rule catch it if forgotten.
- **Missing packages after `add --all`** (observed: Vue chart needs `@unovis/ts` and `@unovis/vue`). Always type check; install what is reported.
- **TypeScript 7 removed `baseUrl`**; shadcn's docs still show it. Use `paths` only. For Vue, `vue-tsc` needs a TypeScript version it supports (TypeScript 5 at the time of writing).
- **Package manager detection**: the CLI runs its own install step with the manager it detects from the lockfile or environment. If that step fails (for example a broken Corepack shim), fix the environment or use another manager (`npx` worked where a broken `pnpm` shim failed); do not skip dependencies.
- **`components.json` fields** that cannot be changed after init: `style`, `tailwind.baseColor`, `tailwind.cssVariables` (keep it `true`, the bridge needs CSS variables).
- **Registry quirks**: some components are new or experimental (the full list is long). If the user wants a conservative set, pass names to `add` instead of `--all`.

## Component names the guard expects

`Button`, `Input`, `Textarea`, `Select` (or `NativeSelect`), `Checkbox`, `RadioGroup`, `Switch`, `Table`, `Dialog`, plus the rest of the registry. The guard's `kit-component` warning names these when it sees a hand-rolled native element in app code.

## Next.js notes

- Providers go in a client component (`'use client'`) used from `app/layout.tsx`; the CLI prints the `TooltipProvider` snippet after `add`.
- **Replace the starter font.** `create-next-app`'s layout loads Geist with `next/font/google` and `globals.css` sets `body { font-family: Arial, ... }`. Remove both, and load the design-system font instead: the `<link>` from `tokens.json` (`meta.googleFonts`) or `next/font` for the same family. The bridge already points `font-sans` and `font-heading` at the design-system stack, but the starter's `body` rule and extra font download would still be there.
- `rsc: true` in `components.json` makes the CLI add `'use client'` where needed.
