#!/usr/bin/env node
// Installs the neutral starter components and a README into a design-system folder,
// filled in from its tokens.json. Used when a design system is built without Figma.
//
//   node install-starter.mjs [--to design-system] [--force]
//
// Copies assets/starter-components/<Name>/{README.md,preview.html} to <to>/components/<Name>/
// and writes <to>/README.md from README.template.md (only if missing, unless --force).
// Never overwrites existing files without --force. Run from the project root.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const assets = resolve(here, '../assets');
const argv = process.argv.slice(2);
const val = (k) => { const i = argv.indexOf(`--${k}`); return i > -1 ? argv[i + 1] : undefined; };
const force = argv.includes('--force');
const to = resolve(process.cwd(), val('to') ?? 'design-system');
const tokensPath = join(to, 'tokens.json');
if (!existsSync(tokensPath)) { console.error(`error: ${tokensPath} not found. Generate or add tokens.json first.`); process.exit(1); }
const tokens = JSON.parse(readFileSync(tokensPath, 'utf8'));
const meta = tokens.meta ?? {};
const inputs = meta.inputs ?? {};
const fonts = tokens.type?.families ?? {};

const themes = (tokens.color?.themes ?? []).map((t) => t.id);

// Cover name: break only at spaces (at most two lines), size so the longest line fits in 420px.
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const words = String(tokens.name ?? 'Design system').split(/\s+/).filter(Boolean);
let nameLines = [words.join(' ')];
if (nameLines[0].length > 12 && words.length > 1) {
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const w = Math.max(a.length, b.length);
    if (!best || w < best.w) best = { w, lines: [a, b] };
  }
  nameLines = best.lines;
}
const longest = Math.max(...nameLines.map((l) => l.length));
const nameSize = Math.max(40, Math.min(96, Math.floor(420 / (longest * 0.62))));
nameLines = nameLines.map(esc);
const fill = (text) => text
  .replaceAll('{{PRODUCT}}', tokens.name ?? 'This product')
  .replaceAll('{{BRAND_SENTENCE}}', inputs.primary ? `The brand color is ${inputs.primary} (the token \`primary-500\` may be slightly darker so text on it stays readable); everything else is neutral.` : 'One brand color carries the identity; everything else is neutral.')
  .replaceAll('{{FONTS_SENTENCE}}', fonts.heading && fonts.heading === fonts.sans ? `${fonts.sans.split(',')[0].replace(/"/g, '')} for everything` : `${(fonts.heading ?? '').split(',')[0].replace(/"/g, '')} for headings and ${(fonts.sans ?? '').split(',')[0].replace(/"/g, '')} for text`)
  .replaceAll('{{RADIUS_SENTENCE}}', inputs.radius ? `${inputs.radius} corners` : 'rounded corners')
  .replaceAll('{{THEMES_SENTENCE}}', themes.includes('dark') ? 'Light and dark themes are defined; use semantic tokens so both work, and never hard-code a color.' : 'Only a light theme is defined. Do not invent a dark theme by inverting values; add one through the design-system skill.')
  .replaceAll('{{NAME_HTML}}', nameLines.join('<br>'))
  .replaceAll('{{NAME_SIZE}}', String(nameSize))
  .replaceAll(/^<link rel="stylesheet" href="\{\{GOOGLE_FONTS_URL\}\}">\n/gm, meta.googleFonts ? `<link rel="stylesheet" href="${meta.googleFonts}">\n` : '');

const written = [], skipped = [];
const put = (dest, text) => {
  if (existsSync(dest) && !force) { skipped.push(dest.replace(to + '/', '')); return; }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, text);
  written.push(dest.replace(to + '/', ''));
};

const starter = join(assets, 'starter-components');
for (const name of readdirSync(starter)) {
  const dir = join(starter, name);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir)) put(join(to, 'components', name, f), fill(readFileSync(join(dir, f), 'utf8')));
}
put(join(to, 'README.md'), fill(readFileSync(join(assets, 'README.template.md'), 'utf8')));

console.log(`Installed into ${to}: ${written.length} file(s) written, ${skipped.length} skipped (already exist).`);
for (const w of written) console.log(`  + ${w}`);
for (const s of skipped) console.log(`  = ${s} (kept; use --force to overwrite)`);
console.log('\nNext: write components/Cover/preview.html (see the artifact protocol), review the README, then publish.');
