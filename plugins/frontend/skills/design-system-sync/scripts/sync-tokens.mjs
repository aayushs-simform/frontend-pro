// Generates Tailwind v4 theme CSS from a design-system tokens.json.
// Run from the project root (the folder that holds design-system/).
//   node scripts/sync-tokens.mjs                 write the generated CSS
//   node scripts/sync-tokens.mjs --check         exit 1 if the generated file is out of date (CI)
//   node scripts/sync-tokens.mjs --watch         regenerate whenever tokens.json changes
// Options (or set them in design-system.config.json: "tokens", "tailwindOut"):
//   --tokens <path>   default design-system/tokens.json
//   --out <path>      default src/styles/design-tokens.generated.css
import { readFileSync, writeFileSync, existsSync, mkdirSync, watch } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const flag = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : undefined; };
const config = (() => {
  try { return JSON.parse(readFileSync(resolve(root, 'design-system.config.json'), 'utf8')); } catch { return {}; }
})();
export const TOKENS_PATH = resolve(root, flag('--tokens') ?? config.tokens ?? 'design-system/tokens.json');
export const OUT_PATH = resolve(root, flag('--out') ?? config.tailwindOut ?? 'src/styles/design-tokens.generated.css');

const cssVarName = (s) => s.replace(/\./g, '\\.');
const pickTheme = (value, theme, first) =>
  typeof value === 'string' ? value : (value[theme] ?? value[first]);
const resolveAlias = (v) => v.replace(/^\{([^}]+)\}$/, 'var(--color-$1)');

export function buildCss(tokens) {
  const out = [];
  const themes = tokens.color?.themes ?? [{ id: 'light' }];
  const first = themes[0].id;
  const colors = tokens.color?.tokens ?? [];
  const theme = []; // @theme block lines

  // Start from a clean slate so only design-system values generate utilities.
  theme.push('--color-*: initial;', '--radius-*: initial;', '--shadow-*: initial;', '--breakpoint-*: initial;');

  for (const t of colors) theme.push(`--color-${cssVarName(t.name)}: ${resolveAlias(pickTheme(t.value, first, first))};`);

  const fam = tokens.type?.families ?? {};
  for (const [key, stack] of Object.entries(fam)) theme.push(`--font-${key}: ${stack};`);

  for (const t of tokens.radius?.tokens ?? []) theme.push(`--${t.name}: ${t.value};`);
  for (const t of tokens.shadow?.tokens ?? []) {
    const name = t.name.startsWith('shadow-') ? t.name.slice(7) : t.name;
    theme.push(`--shadow-${name}: ${pickTheme(t.value, first, first)};`);
  }
  for (const t of tokens.breakpoint?.tokens ?? []) theme.push(`--breakpoint-${t.name.replace(/^bp-/, '')}: ${t.value};`);

  out.push('/* Generated from design-system/tokens.json by scripts/sync-tokens.mjs. Do not edit. */', '', '@theme {', ...theme.map((l) => `  ${l}`), '}', '');

  // Extra themes override the same custom properties.
  for (const th of themes.slice(1)) {
    const lines = colors
      .filter((t) => typeof t.value === 'object' && t.value[th.id] !== undefined)
      .map((t) => `  --color-${cssVarName(t.name)}: ${resolveAlias(t.value[th.id])};`);
    if (lines.length) out.push(`[data-theme="${th.id}"] {`, ...lines, '}', '');
  }

  // Values Tailwind has no theme namespace for: plain custom properties.
  const root = [];
  for (const k of ['spacing', 'zIndex', 'opacity']) for (const t of tokens[k]?.tokens ?? []) root.push(`  --${t.name}: ${t.value};`);
  if (root.length) out.push(':root {', ...root, '}', '');

  // Type styles become utilities: text-h1, text-body, text-label-strong, ...
  for (const g of tokens.type?.groups ?? []) {
    for (const s of g.styles) {
      // The design-system page saves unused fields as "" / null / "0", so treat those as absent.
      const family = s.family || g.family;
      const has = (v) => v !== undefined && v !== null && v !== '' && v !== '0' && v !== 0;
      const decl = [
        `font-family: var(--font-${family});`,
        `font-size: ${s.fontSize};`,
        has(s.lineHeight) && `line-height: ${s.lineHeight};`,
        has(s.fontWeight) && `font-weight: ${s.fontWeight};`,
        has(s.letterSpacing) && `letter-spacing: ${s.letterSpacing};`,
        s.fontStyle && s.fontStyle !== 'normal' && `font-style: ${s.fontStyle};`,
      ].filter(Boolean);
      out.push(`@utility text-${s.name} {`, ...decl.map((d) => `  ${d}`), '}', '');
    }
  }
  return out.join('\n');
}

export function generate() {
  const css = buildCss(JSON.parse(readFileSync(TOKENS_PATH, 'utf8')));
  const prev = existsSync(OUT_PATH) ? readFileSync(OUT_PATH, 'utf8') : null;
  if (prev === css) return { changed: false, css };
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, css);
  return { changed: true, css };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (arg === '--check') {
    const css = buildCss(JSON.parse(readFileSync(TOKENS_PATH, 'utf8')));
    const prev = existsSync(OUT_PATH) ? readFileSync(OUT_PATH, 'utf8') : '';
    if (prev !== css) {
      console.error('design-tokens.generated.css is out of date. Run the sync script again (for example: pnpm ds:sync)');
      process.exit(1);
    }
    console.log('design tokens are in sync');
  } else {
    const r = generate();
    console.log(r.changed ? 'design tokens synced' : 'design tokens already up to date');
    if (arg === '--watch') {
      console.log('watching design-system/tokens.json ...');
      let timer;
      watch(TOKENS_PATH, () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          try { console.log(generate().changed ? 'design tokens synced' : 'no change'); }
          catch (e) { console.error('tokens.json is invalid:', e.message); }
        }, 100);
      });
    }
  }
}
