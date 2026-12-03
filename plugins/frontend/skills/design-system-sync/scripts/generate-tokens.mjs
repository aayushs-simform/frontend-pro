#!/usr/bin/env node
// Generates a complete, contrast-safe design-system tokens.json from a few brand inputs,
// with recommended defaults for every input. No Figma or design file needed.
//
//   node generate-tokens.mjs [--name "Acme"] [--primary "#2563eb"] [--neutral auto|none|#hex]
//        [--fonts system|inter|outfit-inter|manrope-inter|dm-sans|fraunces-inter]
//        [--radius sharp|soft|round] [--themes light|light,dark]
//        [--out design-system/tokens.json] [--force] [--json-summary]
//
// Output follows the design-system token format (see references/token-format.md): primitive
// scales (primary, gray, success, warning, error, info), semantic tokens (surface, text, border,
// action, status) as aliases per theme, type styles, spacing, radius, shadow, z-index, opacity
// and breakpoints. Every text and control pair is picked to meet WCAG 2.2 AA in every theme.
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------- color math ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
function hexToRgb(h) {
  h = String(h).replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`invalid hex color "#${h}"; use a value like #2563eb`);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, s, l];
}
function hslToRgb([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m].map((v) => v * 255);
}
const hsl = (h, s, l) => rgbToHex(hslToRgb([h, clamp(s), clamp(l)]));
const lum = (hex) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Lightness whose color just meets `target` contrast on `bg` (darker than a light bg, lighter than a dark bg).
function colorFor(h, s, target, bg) {
  const light = lum(bg) > 0.4;
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const ok = contrast(hsl(h, s, mid), bg) >= target;
    if (light) ok ? (lo = mid) : (hi = mid); else ok ? (hi = mid) : (lo = mid);
  }
  let L = light ? lo : hi;
  let hex = hsl(h, s, L);
  for (let i = 0; i < 200 && contrast(hex, bg) < target; i++) { L += light ? -0.002 : 0.002; hex = hsl(h, s, L); }
  return hex;
}

// ---------- presets ----------
const SYS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const FONTS = {
  system: { heading: SYS, sans: SYS, google: null, label: 'System fonts (no download, fastest)' },
  inter: { heading: `"Inter", ${SYS}`, sans: `"Inter", ${SYS}`, google: 'family=Inter:wght@400;500;600;700', label: 'Inter for everything (recommended)' },
  'outfit-inter': { heading: `"Outfit", "Inter", ${SYS}`, sans: `"Inter", ${SYS}`, google: 'family=Inter:wght@400;500;600&family=Outfit:wght@600;700', label: 'Outfit headings, Inter text (friendly)' },
  'manrope-inter': { heading: `"Manrope", "Inter", ${SYS}`, sans: `"Inter", ${SYS}`, google: 'family=Inter:wght@400;500;600&family=Manrope:wght@600;700', label: 'Manrope headings, Inter text (modern)' },
  'dm-sans': { heading: `"DM Sans", ${SYS}`, sans: `"DM Sans", ${SYS}`, google: 'family=DM+Sans:wght@400;500;600;700', label: 'DM Sans for everything (geometric)' },
  'fraunces-inter': { heading: `"Fraunces", Georgia, serif`, sans: `"Inter", ${SYS}`, google: 'family=Fraunces:wght@600;700&family=Inter:wght@400;500;600', label: 'Fraunces serif headings, Inter text (editorial)' },
};
export const RADII = { sharp: [2, 4, 6, 10], soft: [4, 8, 12, 20], round: [6, 12, 16, 28] };
export const DEFAULTS = { name: 'My Product', primary: '#2563eb', neutral: 'auto', fonts: 'inter', radius: 'soft', themes: 'light' };

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const GRAY_CONTRAST = { 50: 1.05, 100: 1.14, 200: 1.5, 300: 3.1, 400: 4.6, 500: 6.8, 600: 8.6, 700: 11, 800: 14, 900: 16.5 };

function primaryScale(hex) {
  const [h, s0] = rgbToHsl(hexToRgb(hex));
  const s = clamp(s0, 0.05, 1);
  const base = contrast(hex, '#ffffff') >= 4.6 ? rgbToHex(hexToRgb(hex)) : colorFor(h, s, 4.6, '#ffffff');
  const L5 = rgbToHsl(hexToRgb(base))[2];
  const L50 = 0.96, L100 = 0.91, L200 = Math.min(0.82, L100 - 0.05);
  const L300 = Math.min(Math.max(0.7, L5 + 0.14), L200 - 0.05);
  const L400 = Math.min(Math.max(0.58, L5 + 0.07), L300 - 0.05);
  const sat = { 50: 0.55, 100: 0.65, 200: 0.8, 300: 0.9, 400: 0.95 };
  const out = {
    50: hsl(h, s * sat[50], L50), 100: hsl(h, s * sat[100], L100), 200: hsl(h, s * sat[200], L200),
    300: hsl(h, s * sat[300], L300), 400: hsl(h, s * sat[400], L400), 500: base,
    600: hsl(h, s, L5 * 0.85), 700: hsl(h, s, L5 * 0.7), 800: hsl(h, s, L5 * 0.55), 900: hsl(h, s, L5 * 0.4),
  };
  return { scale: out, hue: h, adjusted: base.toLowerCase() !== hex.toLowerCase() };
}
function grayScale(h, s) {
  const out = {};
  for (const st of STEPS) out[st] = colorFor(h, s, GRAY_CONTRAST[st], '#ffffff');
  return out;
}
function statusScale(h, s, borderTarget, darkSurface) {
  const bg50 = hsl(h, s * 0.6, 0.95);
  const c900 = colorFor(h, s * 0.9, 9, bg50);
  // 300 is the status text on dark surfaces: readable on the dark page and on the dark status background (900).
  const a = colorFor(h, s, 7, darkSurface), b = colorFor(h, s, 5.5, c900);
  return { 50: bg50, 300: lum(a) >= lum(b) ? a : b, 500: colorFor(h, s, borderTarget, '#ffffff'), 900: c900 };
}

const firstPass = (candidates, bgs, min) => candidates.find(([, hex]) => bgs.every((bg) => contrast(hex, bg) >= min)) ?? null;

export function generateTokens(input = {}) {
  const o = { ...DEFAULTS, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined && v !== null && v !== '')) };
  if (!FONTS[o.fonts]) throw new Error(`unknown --fonts "${o.fonts}"; choose one of ${Object.keys(FONTS).join(', ')}`);
  if (!RADII[o.radius]) throw new Error(`unknown --radius "${o.radius}"; choose one of ${Object.keys(RADII).join(', ')}`);
  const themes = String(o.themes).split(',').map((t) => t.trim()).filter(Boolean);
  if (!themes.length || themes.some((t) => !['light', 'dark'].includes(t)) || themes[0] !== 'light') throw new Error('--themes must be "light" or "light,dark"');
  const dark = themes.includes('dark');

  const P = primaryScale(o.primary);
  const nHue = o.neutral === 'none' ? 0 : o.neutral === 'auto' ? P.hue : rgbToHsl(hexToRgb(o.neutral))[0];
  const nSat = o.neutral === 'none' ? 0 : 0.08;
  const G = grayScale(nHue, nSat);
  const darkSurface = G[900];
  const S = { success: statusScale(145, 0.65, 4.6, darkSurface), warning: statusScale(38, 0.92, 3.1, darkSurface), error: statusScale(355, 0.7, 4.6, darkSurface), info: statusScale(212, 0.8, 4.6, darkSurface) };

  const hexOf = {};
  const prim = [];
  const addScale = (name, scale, steps, label) => steps.forEach((st) => { hexOf[`${name}-${st}`] = scale[st]; prim.push({ name: `${name}-${st}`, hex: scale[st], label }); });
  addScale('primary', P.scale, STEPS, 'brand');
  addScale('gray', G, STEPS, 'neutral');
  for (const [k, sc] of Object.entries(S)) addScale(k, sc, [50, 300, 500, 900], k);
  hexOf.white = '#ffffff'; hexOf.black = hsl(nHue, nSat, 0.06);

  const at = (n) => hexOf[n];
  const cr = (a, b) => contrast(at(a), at(b));
  const ratio = (a, b) => `${cr(a, b).toFixed(1)}:1`;

  // ----- semantic selections per theme -----
  const L = {};
  L.surface = 'white'; L['surface-subtle'] = 'gray-50'; L['surface-brand'] = 'primary-50';
  L['text-strong'] = 'gray-900'; L.text = 'gray-700';
  L['text-muted'] = firstPass(['gray-500', 'gray-600', 'gray-700'].map((n) => [n, at(n)]), [at('white'), at('gray-50'), at('primary-50')], 4.5)?.[0] ?? 'gray-700';
  L['text-disabled'] = 'gray-200';
  L['text-link'] = firstPass(['primary-500', 'primary-600', 'primary-700', 'primary-800', 'primary-900'].map((n) => [n, at(n)]), [at('white'), at('primary-50')], 4.5)?.[0] ?? 'primary-900';
  L['text-on-primary'] = 'white';
  L['text-error'] = firstPass(['error-500', 'error-900'].map((n) => [n, at(n)]), [at('white')], 4.5)?.[0] ?? 'error-900';
  L.border = 'gray-100'; L['border-control'] = 'gray-300';
  L['border-focus'] = firstPass(['primary-500', 'primary-600', 'primary-700'].map((n) => [n, at(n)]), [at('white')], 3)?.[0] ?? 'primary-700';
  const ai = ['primary-500', 'primary-600', 'primary-700', 'primary-800', 'primary-900'];
  const start = Math.max(0, ai.findIndex((n) => cr(n, 'white') >= 4.5));
  L['action-primary'] = ai[start]; L['action-primary-hover'] = ai[Math.min(start + 1, 4)]; L['action-primary-pressed'] = ai[Math.min(start + 2, 4)];
  L['action-primary-disabled'] = 'primary-100'; L['action-secondary'] = 'gray-900';
  for (const k of Object.keys(S)) { L[`status-${k}-bg`] = `${k}-50`; L[`status-${k}-text`] = `${k}-900`; L[`status-${k}-border`] = `${k}-500`; }
  L['status-info-text'] = firstPass(['info-500', 'info-900'].map((n) => [n, at(n)]), [at('white')], 4.5)?.[0] ?? 'info-900';

  const D = { ...L };
  if (dark) {
    const bgs = ['gray-900', 'gray-800', 'primary-900'].map(at);
    D.surface = 'gray-900'; D['surface-subtle'] = 'gray-800'; D['surface-brand'] = 'primary-900';
    D['text-strong'] = 'gray-50';
    D.text = firstPass(['gray-100', 'gray-200', 'gray-50'].map((n) => [n, at(n)]), bgs, 7)?.[0] ?? 'gray-50';
    D['text-muted'] = firstPass(['gray-400', 'gray-300', 'gray-200', 'gray-100'].map((n) => [n, at(n)]), bgs, 4.5)?.[0] ?? 'gray-100';
    D['text-disabled'] = 'gray-600';
    D['text-link'] = firstPass(['primary-400', 'primary-300', 'primary-200', 'primary-100'].map((n) => [n, at(n)]), [at('gray-900'), at('primary-900')], 4.5)?.[0] ?? 'primary-100';
    D['text-error'] = 'error-300';
    D.border = 'gray-700';
    D['border-control'] = firstPass(['gray-700', 'gray-600', 'gray-500', 'gray-400'].map((n) => [n, at(n)]), [at('gray-900')], 3)?.[0] ?? 'gray-400';
    D['border-focus'] = firstPass(['primary-500', 'primary-400', 'primary-300', 'primary-200'].map((n) => [n, at(n)]), [at('gray-900')], 3)?.[0] ?? 'primary-200';
    D['action-secondary'] = 'gray-700';
    D['action-primary-disabled'] = 'primary-800';
    for (const k of Object.keys(S)) { D[`status-${k}-bg`] = `${k}-900`; D[`status-${k}-text`] = `${k}-300`; D[`status-${k}-border`] = `${k}-500`; }
    D['status-info-text'] = 'info-300';
  }

  // ----- tokens -----
  const usage = {
    'primary-50': 'Tinted fill behind brand-colored text: selected rows, badges, header bands.',
    'primary-100': 'Soft dividers and selected-row outlines on white. Disabled primary fill. Decorative only.',
    'primary-200': 'Decorative fills and chart bands. Not for text.',
    'primary-300': 'Decorative fills and illustration accents. Not for small text.',
    'primary-400': 'Decorative accents and dark-theme link text.',
    'primary-500': `The brand color. White text on it is ${ratio('white', 'primary-500')}.`,
    'primary-600': 'Hover state of primary actions; link text on white.',
    'primary-700': 'Pressed state of primary actions; wordmark and large display text.',
    'primary-800': 'Dark brand surfaces.',
    'primary-900': 'Deepest brand ink and dark-theme brand surface.',
    'gray-50': 'App background behind white cards; disabled field fill.',
    'gray-100': 'Card borders and row dividers. Decorative; not the only edge of a control.',
    'gray-200': 'Disabled text and icons only.',
    'gray-300': `Control borders and icons (${ratio('white', 'gray-300')} on white, meets 3:1). Not for text.`,
    'gray-400': `Large text and non-text marks (${ratio('white', 'gray-400')} on white).`,
    'gray-500': `Secondary text, hints and placeholders (${ratio('white', 'gray-500')} on white).`,
    'gray-600': `Table headers and form labels (${ratio('white', 'gray-600')} on white).`,
    'gray-700': `Body text on white and gray-50 (${ratio('white', 'gray-700')} on white).`,
    'gray-800': 'Strong text and dark-theme subtle surface.',
    'gray-900': `Headings and primary text (${ratio('white', 'gray-900')} on white); dark-theme page surface.`,
  };
  const colorTokens = [];
  const primLabel = (n) => (n.startsWith('primary') ? usage[n] : n.startsWith('gray') ? usage[n] : null);
  for (const p of prim) {
    let u = primLabel(p.name);
    if (!u) {
      const [k, st] = p.name.split('-');
      u = st === '50' ? `Fill of ${k} badges, toasts and banners. Text on it: ${k}-900.`
        : st === '300' ? `${k} text on dark surfaces (dark theme).`
        : st === '500' ? (k === 'warning' ? `Warning icon and border only (${ratio('white', p.name)} on white, meets 3:1). Never text.` : `${k} border and icon; text on white (${ratio('white', p.name)}).`)
        : `${k} text on ${k}-50 (${ratio(`${k}-50`, p.name)}).`;
    }
    colorTokens.push({ name: p.name, value: { light: p.hex }, usage: u });
  }
  colorTokens.push({ name: 'white', value: { light: '#ffffff' }, usage: 'Page and card surface; text on filled actions.' });
  colorTokens.push({ name: 'black', value: { light: hexOf.black }, usage: 'Maximum-contrast text and ink.' });

  const semUsage = {
    surface: 'Page, card, menu and modal background.', 'surface-subtle': 'App background behind cards; disabled field fill.', 'surface-brand': 'Header bands, selected rows, badges.',
    'text-strong': 'Headings and key values.', text: 'Default body text on surface and surface-subtle.',
    'text-muted': 'Hints, metadata, placeholders and captions on surface, surface-subtle and surface-brand.', 'text-disabled': 'Text of disabled controls only.',
    'text-link': 'Links and text-only buttons on surface and surface-brand.', 'text-on-primary': 'Text and icons on action-primary and its hover and pressed states.',
    'text-error': 'Error messages and required marks on surface.', border: 'Decorative card and table dividers.',
    'border-control': 'Borders of inputs, checkboxes and other controls (3:1 or better).', 'border-focus': 'Border and outline of a focused control (3:1 or better).',
    'action-primary': 'Fill of the primary button and selected controls.', 'action-primary-hover': 'Hover fill of primary controls.', 'action-primary-pressed': 'Pressed fill of primary controls.',
    'action-primary-disabled': 'Disabled primary fill.', 'action-secondary': 'Fill of the secondary button.',
  };
  for (const k of Object.keys(S)) {
    semUsage[`status-${k}-bg`] = `Background of ${k} badges, toasts and banners.`;
    semUsage[`status-${k}-text`] = `Text on status-${k}-bg${k === 'info' ? ' and on surface' : ''}.`;
    semUsage[`status-${k}-border`] = `Border and icon of ${k} states.`;
  }
  for (const [name, target] of Object.entries(L)) {
    const value = { light: `{${target}}` };
    if (dark) value.dark = `{${D[name]}}`;
    colorTokens.push({ name, value, usage: semUsage[name] ?? 'Semantic color.' });
  }

  const r = RADII[o.radius];
  const f = FONTS[o.fonts];
  const style = (name, size, line, weight, family, usage) => ({ name, fontSize: `${size}px`, lineHeight: `${line}px`, fontWeight: weight, ...(family ? { family } : {}), usage });
  const tokens = {
    name: o.name,
    version: 1,
    meta: { source: 'generated by generate-tokens.mjs', inputs: { primary: o.primary, neutral: o.neutral, fonts: o.fonts, radius: o.radius, themes: o.themes }, ...(f.google ? { googleFonts: `https://fonts.googleapis.com/css2?${f.google}&display=swap` } : {}) },
    color: { note: 'Primitive scales first, then semantic tokens (surface, text, border, action, status). Components use the semantic tokens. Contrast pairs were selected programmatically to meet WCAG 2.2 AA in every theme.', themes: themes.map((id) => ({ id, name: id === 'light' ? 'Light' : 'Dark' })), tokens: colorTokens },
    type: {
      families: { heading: f.heading, sans: f.sans },
      fonts: [],
      groups: [
        { name: 'Headings', family: 'heading', styles: [
          style('h1', 40, 48, 700, null, 'Page titles.'), style('h2', 32, 40, 700, null, 'Section titles.'), style('h3', 24, 32, 600, null, 'Panel and modal titles.'),
          style('h4', 20, 28, 600, null, 'Card titles.'), style('h5', 16, 24, 600, null, 'Small headings and table titles.'),
        ] },
        { name: 'Text', family: 'sans', styles: [
          style('body-lg', 16, 24, 400, null, 'Lead paragraphs.'), style('body', 14, 22, 400, null, 'Default body copy and list rows.'), style('label', 14, 20, 500, null, 'Button text, tabs and form labels.'),
          style('label-strong', 14, 20, 600, null, 'Prices, numbers and emphasized values.'), style('caption', 12, 16, 400, null, 'Hints and metadata.'), style('caption-medium', 12, 16, 500, null, 'Badge text and small labels.'),
        ] },
      ],
    },
    spacing: { tokens: [[0, '0', 'No gap.'], [1, '4px', 'Icon-to-text gap; tight stacks.'], [2, '8px', 'Icon-to-label gap; label-to-field gap.'], [3, '12px', 'Button vertical padding; gap between list rows.'], [4, '16px', 'Card padding; gap between fields; mobile gutter.'], [5, '20px', 'Button horizontal padding.'], [6, '24px', 'Gap between card groups; tablet gutter.'], [8, '32px', 'Section gap; desktop gutter.'], [10, '40px', 'Header band padding.'], [12, '48px', 'Gap between page sections.'], [16, '64px', 'Large empty-state and hero spacing.']].map(([n, v, u]) => ({ name: `space-${n}`, value: v, usage: u })) },
    radius: { tokens: [['xs', r[0], 'Tooltips, progress bars, small tags.'], ['sm', r[1], 'Inputs and small chips.'], ['md', r[2], 'Buttons and cards.'], ['lg', r[3], 'Header bands and large panels.']].map(([n, v, u]) => ({ name: `radius-${n}`, value: `${v}px`, usage: u })).concat([{ name: 'radius-pill', value: '999px', usage: 'Badges, icon-only buttons, toggles.' }]) },
    shadow: { tokens: [['elevation-1', '0px 1px 2px rgba(15, 23, 42, 0.08)', 'Sticky bars and pressed-in surfaces.'], ['elevation-2', '0px 4px 12px rgba(15, 23, 42, 0.12)', 'Dropdown menus, popovers and tooltips.'], ['elevation-3', '0px 12px 32px rgba(15, 23, 42, 0.18)', 'Modals and toasts.']].map(([n, v, u]) => ({ name: n, value: { light: v }, usage: u })) },
    zIndex: { note: 'Layer order for overlays. Use these, never raw numbers.', tokens: [['sticky', 1100, 'Sticky headers and table heads.'], ['dropdown', 1200, 'Menus and popovers.'], ['modal', 1300, 'Modal backdrop and dialog.'], ['toast', 1400, 'Toasts above modals.'], ['tooltip', 1500, 'Tooltips, always on top.']].map(([n, v, u]) => ({ name: `z-${n}`, value: String(v), usage: u })) },
    opacity: { tokens: [{ name: 'opacity-disabled', value: '0.5', usage: 'Disabled icons and images.' }, { name: 'opacity-scrim', value: '0.5', usage: 'Modal backdrop over black.' }] },
    breakpoint: { note: 'Common defaults; confirm against the product.', tokens: [['sm', '640px', 'Large phones; one column.'], ['md', '768px', 'Tablet: two columns.'], ['lg', '1024px', 'Desktop: left navigation and content grid.'], ['xl', '1280px', 'Wide desktop.']].map(([n, v, u]) => ({ name: `bp-${n}`, value: v, usage: u })) },
  };

  const summary = {
    inputs: o,
    primaryAdjusted: P.adjusted,
    primary500: at('primary-500'),
    checks: [
      ['text on surface', ratio('white', L.text)],
      ['text-muted on surface', ratio('white', L['text-muted'])],
      ['text on primary action', ratio('white', L['action-primary'])],
      ['control border on surface', ratio('white', L['border-control'])],
    ],
    googleFonts: tokens.meta.googleFonts ?? null,
  };
  return { tokens, summary };
}

// ---------- CLI ----------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const val = (k) => { const i = argv.indexOf(`--${k}`); return i > -1 ? argv[i + 1] : undefined; };
  const outPath = resolve(process.cwd(), val('out') ?? 'design-system/tokens.json');
  try {
    const { tokens, summary } = generateTokens({ name: val('name'), primary: val('primary'), neutral: val('neutral'), fonts: val('fonts'), radius: val('radius'), themes: val('themes') });
    if (existsSync(outPath) && !argv.includes('--force')) { console.error(`error: ${outPath} already exists. Pass --force to overwrite it.`); process.exit(1); }
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(tokens, null, 2) + '\n');
    console.log(`Wrote ${outPath}`);
    console.log(`  brand ${summary.inputs.primary}${summary.primaryAdjusted ? ` (darkened to ${summary.primary500} so white text on it meets 4.5:1)` : ''}, fonts ${summary.inputs.fonts}, radius ${summary.inputs.radius}, themes ${summary.inputs.themes}`);
    for (const [n, v] of summary.checks) console.log(`  ${n}: ${v}`);
    if (summary.googleFonts) console.log(`  add to your HTML head: <link rel="stylesheet" href="${summary.googleFonts}">`);
    if (argv.includes('--json-summary')) console.log(JSON.stringify(summary));
  } catch (e) { console.error(`error: ${e.message}`); process.exit(1); }
}
