// Validates design-system/ before and after a change.
//   node scripts/validate-ds.mjs [--dir design-system]   run from the project root
// Checks: token names unique, aliases resolve, key color pairs meet WCAG contrast,
// every component has README + preview with the @dsCard marker, preview HTML is balanced.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { TOKENS_PATH } from './sync-tokens.mjs';

const root = process.cwd();
const dirFlag = process.argv.indexOf('--dir');
const dsDir = resolve(root, dirFlag > -1 ? process.argv[dirFlag + 1] : 'design-system');
const tokens = JSON.parse(readFileSync(TOKENS_PATH, 'utf8'));
const errors = [];
const warnings = [];

// --- token names and aliases ---
const families = ['color', 'spacing', 'radius', 'shadow', 'zIndex', 'opacity', 'breakpoint'];
const seen = new Map();
for (const f of families) for (const t of tokens[f]?.tokens ?? []) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(t.name)) errors.push(`bad token name: ${t.name}`);
  if (seen.has(t.name)) errors.push(`duplicate token name: ${t.name} (${seen.get(t.name)} and ${f})`);
  seen.set(t.name, f);
  if (!t.usage) warnings.push(`no usage note: ${t.name}`);
}
const color = new Map((tokens.color?.tokens ?? []).map((t) => [t.name, t]));
const themes = (tokens.color?.themes ?? [{ id: 'light' }]).map((t) => t.id);

function resolveColor(name, theme, depth = 0) {
  const t = color.get(name);
  if (!t || depth > 16) return null;
  let v = typeof t.value === 'string' ? t.value : (t.value[theme] ?? t.value[themes[0]]);
  const m = /^\{([^}]+)\}$/.exec(v);
  if (m) return resolveColor(m[1], theme, depth + 1);
  return v;
}
for (const t of color.values()) {
  for (const th of themes) {
    const v = typeof t.value === 'string' ? t.value : t.value[th];
    const m = v && /^\{([^}]+)\}$/.exec(v);
    if (m && !color.has(m[1])) errors.push(`alias of missing token: ${t.name} -> ${m[1]}`);
  }
}

// --- contrast ---
const lum = (hex) => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground, background, minimum]: text 4.5, non-text 3.
const PAIRS = [
  ['text', 'surface', 4.5], ['text', 'surface-subtle', 4.5], ['text-strong', 'surface', 4.5],
  ['text-muted', 'surface', 4.5], ['text-muted', 'surface-subtle', 4.5], ['text-muted', 'surface-brand', 4.5],
  ['text-link', 'surface', 4.5], ['text-error', 'surface', 4.5],
  ['text-on-primary', 'action-primary', 4.5], ['text-on-primary', 'action-primary-hover', 4.5],
  ['text-on-primary', 'action-primary-pressed', 4.5], ['text-on-primary', 'action-secondary', 4.5],
  ['text-link', 'surface-brand', 4.5],
  ['status-success-text', 'status-success-bg', 4.5], ['status-warning-text', 'status-warning-bg', 4.5],
  ['status-error-text', 'status-error-bg', 4.5], ['status-info-text', 'surface', 4.5],
  ['border-control', 'surface', 3], ['border-focus', 'surface', 3], ['status-success-border', 'surface', 3],
  ['status-error-border', 'surface', 3], ['status-info-border', 'surface', 3], ['status-warning-border', 'surface', 3],
];
// Colors that come straight from the Figma file and are known to miss; they must carry a word or icon.
const cfg = (() => { try { return JSON.parse(readFileSync(resolve(root, 'design-system.config.json'), 'utf8')); } catch { return {}; } })();
const KNOWN = new Set(cfg.knownContrastExceptions ?? []); // e.g. ["status-warning-border|surface"]
const skipped = new Set();
for (const th of themes) {
  for (const [fg, bg, min] of PAIRS) {
    const a = resolveColor(fg, th), b = resolveColor(bg, th);
    if (!a || !b) { skipped.add(!a ? fg : bg); continue; }
    const r = ratio(a, b);
    if (r < min) {
      const msg = `[${th}] ${fg} on ${bg} is ${r.toFixed(2)}:1, needs ${min}:1`;
      (KNOWN.has(`${fg}|${bg}`) ? warnings : errors).push(KNOWN.has(`${fg}|${bg}`) ? `${msg} (known Figma color: always pair with text or icon)` : msg);
    }
  }
}

if (skipped.size) warnings.push(`contrast checks skipped for pairs using tokens this design system does not define: ${[...skipped].sort().join(', ')}`);

// --- components ---
const VOID = new Set(['link', 'meta', 'input', 'br', 'img', 'path', 'circle', 'rect', 'use', 'hr']);
function balanced(html) {
  const stack = []; const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g; let m;
  const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<style[\s\S]*?<\/style>/g, '<style></style>').replace(/<script[\s\S]*?<\/script>/g, '<script></script>');
  while ((m = re.exec(body))) {
    const [, close, tag, self] = m; const t = tag.toLowerCase();
    if (VOID.has(t) || self) continue;
    if (!close) stack.push(t); else if (stack.pop() !== t) return false;
  }
  return stack.length === 0;
}
const compDir = join(dsDir, 'components');
if (existsSync(compDir)) {
  for (const name of readdirSync(compDir)) {
    const dir = join(compDir, name);
    if (!statSync(dir).isDirectory() || name === 'lib') continue;
    const preview = join(dir, 'preview.html');
    if (!existsSync(preview)) { errors.push(`${name}: missing preview.html`); continue; }
    const html = readFileSync(preview, 'utf8');
    if (!/^<!-- @dsCard\b/.test(html)) errors.push(`${name}: preview.html line 1 must be the <!-- @dsCard ... --> marker`);
    if (!balanced(html)) errors.push(`${name}: preview.html has unbalanced tags`);
    if (/<(iframe|object|embed|noscript)\b/i.test(html)) errors.push(`${name}: preview.html uses a forbidden tag`);
    if (name !== 'Cover' && !existsSync(join(dir, 'README.md'))) errors.push(`${name}: missing README.md`);
    if (name === 'Cover' && existsSync(join(dir, 'README.md'))) errors.push('Cover must not have a README.md (it would stop being the cover)');
  }
}

for (const w of warnings) console.warn('warn ', w);
for (const e of errors) console.error('error', e);
console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
