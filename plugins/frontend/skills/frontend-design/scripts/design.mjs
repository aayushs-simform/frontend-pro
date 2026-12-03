#!/usr/bin/env node
// Design workflow tooling: designs live in the repo (design/<slug>/), are validated, and must be approved
// before the code that implements them can be written. Dependency-free; run from the project root.
//
//   node scripts/design.mjs status                      list designs, their state and whether approval still holds
//   node scripts/design.mjs init <slug> --title T --artifact URL [--pages "admin:Admin,guest:Guest"] --screens "a@admin:loading+empty,b@guest" --scope "src/features/a/**"
//   node scripts/design.mjs validate [<slug>|--all]     lint the design files (add --complete for the full check)
//   node scripts/design.mjs approve <slug> --by NAME --quote "the user's words"   record approval (only after the user approved)
//   node scripts/design.mjs waive <slug> --by NAME --quote "..." --scope "glob"   record that the user waived the design step
//   node scripts/design.mjs revoke <slug> [--reason R]  set a design back to draft
//   node scripts/design.mjs hash <slug>                 print the content hash of the design files
//   node scripts/design.mjs mirrored <slug>             clear the "repo copy is stale" flag after re-copying the artifact
//
// Layout: design/<slug>/manifest.json and design/<slug>/project/ (exactly the Claude Design artifact's project/ folder:
// canvas.json plus one <screen>.<mobile|tablet|desktop>[.<state>].dc.html per artboard).
// Exit codes: 0 ok, 1 problems found, 2 usage error.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { resolve, join, dirname, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const DESIGN_DIR = 'design';
export const BREAKPOINTS = { mobile: [320, 480], tablet: [600, 1024], desktop: [1100, 2200] };
export const BP_ORDER = ['mobile', 'tablet', 'desktop'];
const toPosix = (p) => p.split(sep).join('/');
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const ARTIFACT = /^https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9_-]+/;

// ---------- locating designs ----------
export function findDesignRoot(start) {
  let dir = resolve(start);
  for (;;) {
    const d = join(dir, DESIGN_DIR);
    if (existsSync(d) && statSync(d).isDirectory() && readdirSync(d).some((n) => existsSync(join(d, n, 'manifest.json')))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}
export const designPath = (root, slug) => join(root, DESIGN_DIR, slug);
export function listSlugs(root) {
  const d = join(root, DESIGN_DIR);
  return existsSync(d) ? readdirSync(d).filter((n) => existsSync(join(d, n, 'manifest.json'))).sort() : [];
}
export function readManifest(root, slug) {
  try { return JSON.parse(readFileSync(join(designPath(root, slug), 'manifest.json'), 'utf8')); } catch { return null; }
}
export function writeManifest(root, slug, m) {
  mkdirSync(designPath(root, slug), { recursive: true });
  writeFileSync(join(designPath(root, slug), 'manifest.json'), JSON.stringify(m, null, 2) + '\n');
}

// ---------- hashing ----------
function walk(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'ds') walk(p, base, out); } else if (n !== '.DS_Store') out.push(toPosix(relative(base, p)));
  }
  return out;
}
/** Hash of the design files (project/**, except the copied design system in project/ds). Any edit changes it. */
export function designHash(root, slug) {
  const base = join(designPath(root, slug), 'project');
  const h = createHash('sha256');
  for (const f of walk(base)) h.update(`${f}\0${readFileSync(join(base, f), 'utf8').replace(/\r\n/g, '\n')}\n`);
  return h.digest('hex');
}
export const designFiles = (root, slug) => walk(join(designPath(root, slug), 'project'));

// ---------- design system tokens ----------
export function loadTokenSet(root) {
  const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
  const decisions = readJson(join(root, '.frontend/decisions.json'));
  const config = readJson(join(root, 'design-system.config.json'));
  const rel = decisions?.styling?.designSystem?.tokens ?? config?.tokens ?? 'design-system/tokens.json';
  const t = readJson(join(root, rel));
  if (!t) return null;
  const themes = (t.color?.themes ?? [{ id: 'light' }]).map((x) => x.id);
  const byName = new Map((t.color?.tokens ?? []).map((x) => [x.name, x]));
  const resolveColor = (name, theme, depth = 0) => {
    const tok = byName.get(name);
    if (!tok || depth > 16) return null;
    const v = typeof tok.value === 'string' ? tok.value : (tok.value[theme] ?? tok.value[themes[0]]);
    const m = /^\{([^}]+)\}$/.exec(v ?? '');
    return m ? resolveColor(m[1], theme, depth + 1) : v;
  };
  const colors = new Set();
  for (const name of byName.keys()) for (const th of themes) { const v = resolveColor(name, th); const n = normHex(v); if (n) colors.add(n); }
  const vars = new Set([...byName.keys(), ...(t.spacing?.tokens ?? []).map((x) => x.name), ...(t.radius?.tokens ?? []).map((x) => x.name), ...(t.shadow?.tokens ?? []).map((x) => x.name)]);
  const fonts = new Set();
  for (const stack of Object.values(t.type?.families ?? {})) for (const f of String(stack).split(',')) fonts.add(f.trim().replace(/^["']|["']$/g, '').toLowerCase());
  const px = (list) => new Set((list ?? []).map((x) => parseFloat(x.value)).filter((n) => Number.isFinite(n)));
  return { colors, vars, fonts, spacing: px(t.spacing?.tokens), radius: px(t.radius?.tokens), path: rel };
}

// ---------- colors ----------
function normHex(v) {
  const m = /^#([0-9a-f]{3,8})$/i.exec(String(v ?? '').trim());
  if (!m) return null;
  let h = m[1].toLowerCase();
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  if (h.length === 4) h = [...h].map((c) => c + c).join('');
  return h.length === 6 || h.length === 8 ? `#${h.slice(0, 6)}${h.length === 8 ? h.slice(6) : ''}` : null;
}
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// ---------- a small, tolerant HTML reader for .dc.html ----------
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'col', 'area', 'base', 'embed', 'track', 'wbr']);
const TAG = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
const ATTR = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const parseAttrs = (s) => { const o = {}; for (const m of s.matchAll(ATTR)) o[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''; return o; };
const parseStyle = (s) => { const o = {}; for (const d of String(s ?? '').split(';')) { const i = d.indexOf(':'); if (i > 0) o[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim(); } return o; };
const firstColor = (v) => { const m = /#[0-9a-fA-F]{3,8}\b/.exec(v ?? ''); return m ? normHex(m[0]) : null; };
const px = (v) => { const m = /^(-?[\d.]+)px$/.exec(String(v ?? '').trim()); return m ? parseFloat(m[1]) : null; };

export function readBoard(text) {
  const preview = /data-props\s*=\s*'([^']*)'/.exec(text) ?? /data-props\s*=\s*"([^"]*)"/.exec(text);
  let previewW = null;
  try { previewW = JSON.parse(preview?.[1].replace(/&quot;/g, '"') ?? 'null')?.$preview?.width ?? null; } catch { /* ignore */ }
  const helmet = [...text.matchAll(/<helmet>([\s\S]*?)<\/helmet>/g)].map((m) => m[1]).join('\n');
  const body = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<helmet>[\s\S]*?<\/helmet>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  const els = []; const stack = []; let last = 0; let m;
  const addText = (t) => { const s = t.replace(/\{\{[^}]*\}\}/g, 'x').trim(); if (s && stack.length) { stack[stack.length - 1].ownText += ` ${s}`; for (const e of stack) e.text += ` ${s}`; } };
  TAG.lastIndex = 0;
  while ((m = TAG.exec(body))) {
    addText(body.slice(last, m.index)); last = TAG.lastIndex;
    const [, close, tagRaw, attrStr, selfClose] = m; const tag = tagRaw.toLowerCase();
    if (close) { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag === tag) { stack.length = i; break; } continue; }
    const attrs = parseAttrs(attrStr); const style = parseStyle(attrs.style);
    const parent = stack[stack.length - 1];
    const el = { tag, attrs, style, text: '', ownText: '', children: 0, parent,
      color: firstColor(style.color) ?? parent?.color ?? null,
      bg: firstColor(style.background ?? style['background-color']) ?? parent?.bg ?? null,
      fontSize: px(style['font-size']) ?? parent?.fontSize ?? null,
      bold: /^(bold|[6-9]00)$/.test(style['font-weight'] ?? '') || (parent?.bold ?? false) && !style['font-weight'] };
    if (parent) parent.children++;
    els.push(el);
    if (!VOID.has(tag) && !selfClose) stack.push(el);
  }
  addText(body.slice(last));
  return { els, helmet, previewW, text, body };
}

// ---------- validating one board ----------
const GENERIC_FONTS = new Set(['system-ui', 'sans-serif', 'serif', 'monospace', 'inherit', 'initial', 'ui-sans-serif', 'ui-monospace', '-apple-system', 'blinkmacsystemfont', 'segoe ui', 'roboto', 'helvetica', 'arial']);

export function lintBoard(file, text, { tokens, width, breakpoint }) {
  const issues = []; const add = (rule, severity, message) => issues.push({ file, rule, severity, message });
  const b = readBoard(text);
  const css = `${b.helmet}\n${b.els.map((e) => (e.attrs.style ?? '') + ';').join('\n')}`;

  if (/lorem ipsum|dolor sit amet/i.test(text)) add('placeholder-text', 'error', 'lorem ipsum placeholder text; use real, specific content (or a [PLACEHOLDER] for facts you do not have)');
  if (/\p{Extended_Pictographic}/u.test(b.body)) add('emoji', 'warn', 'emoji in the design; use an icon from the design system or inline stroke SVG');

  if (tokens) {
    const seen = new Set();
    for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
      const n = normHex(m[0]);
      if (!n || seen.has(n)) continue; seen.add(n);
      if (!tokens.colors.has(n)) add('off-system-color', 'error', `${m[0]} is not a design-system color; use a token value from ${tokens.path}`);
    }
    for (const m of css.matchAll(/\b(?:rgba?|hsla?|oklch)\(\s*[\d.]/g)) { add('off-system-color', 'warn', `${m[0]}...) color function; use the hex of a design-system token`); break; }
    for (const m of css.matchAll(/var\(\s*--([\w-]+)/g)) if (!tokens.vars.has(m[1]) && !seen.has(`v-${m[1]}`)) { seen.add(`v-${m[1]}`); add('unknown-token', 'warn', `var(--${m[1]}) is not a design-system token`); }
    const fams = new Set();
    for (const m of css.matchAll(/font-family\s*:\s*([^;}"]+)/gi)) for (const f of m[1].split(',')) fams.add(f.trim().replace(/^["']|["']$/g, '').toLowerCase());
    for (const f of fams) if (f && !tokens.fonts.has(f) && !GENERIC_FONTS.has(f) && !f.startsWith('{{')) add('off-system-font', 'error', `font "${f}" is not a design-system font (${[...tokens.fonts].slice(0, 3).join(', ')})`);
    const bad = new Set();
    for (const m of css.matchAll(/(?:padding|margin|gap)[\w-]*\s*:\s*([^;}"]+)/gi)) for (const v of m[1].match(/-?[\d.]+px/g) ?? []) { const n = parseFloat(v); if (n && !tokens.spacing.has(Math.abs(n)) && n % 4 !== 0 && Math.abs(n) > 2) bad.add(v); }
    if (bad.size) add('spacing-scale', 'warn', `spacing off the scale: ${[...bad].slice(0, 6).join(', ')} (use the design system's space-* values)`);
    const badR = new Set();
    for (const m of css.matchAll(/border-radius\s*:\s*([^;}"]+)/gi)) for (const v of m[1].match(/[\d.]+px/g) ?? []) { const n = parseFloat(v); if (n && n < 500 && !tokens.radius.has(n)) badR.add(v); }
    if (badR.size) add('radius-scale', 'warn', `radius off the scale: ${[...badR].join(', ')}`);
  }

  let h1 = 0;
  for (const e of b.els) {
    const a = e.attrs;
    if (e.tag === 'h1') h1++;
    if (e.tag === 'img' && !('alt' in a)) add('a11y-image', 'error', '<img> without alt text (alt="" if decorative)');
    if (e.tag === 'button' && !e.text.trim() && !a['aria-label'] && !a['aria-labelledby'] && !a.title) add('a11y-button', 'error', '<button> with no text and no aria-label (icon-only buttons need aria-label)');
    if (e.tag === 'a' && !('href' in a)) add('a11y-link', 'error', '<a> without href; use a real link (or a <button> for an action)');
    if (e.tag === 'input' && !/^(hidden|submit|button|reset|image)$/i.test(a.type ?? '') && !a['aria-label'] && !a['aria-labelledby'] && !(a.id && new RegExp(`<label[^>]*for=["']${a.id}["']`).test(b.body))) add('a11y-input', 'error', '<input> without a label (use <label for>, or aria-label)');
    if ((e.tag === 'textarea' || e.tag === 'select') && !a['aria-label'] && !a['aria-labelledby'] && !(a.id && new RegExp(`<label[^>]*for=["']${a.id}["']`).test(b.body))) add('a11y-input', 'error', `<${e.tag}> without a label`);
    if ((e.tag === 'div' || e.tag === 'span') && (/^(button|link)$/.test(a.role ?? '') || 'onclick' in a)) add('a11y-clickable', 'error', `<${e.tag}> used as a ${a.role ?? 'button'}; use a real <button> or <a href> (a div is skipped by Tab)`);
    if (e.tag === 'svg' && !('aria-hidden' in a) && !a.role && !a['aria-label']) add('a11y-svg', 'warn', '<svg> neither aria-hidden nor labelled');
    if (/^(button|a|input|select)$/.test(e.tag)) {
      const hgt = px(e.style.height) ?? px(e.style['min-height']);
      if (hgt !== null && hgt < 44 && !(e.tag === 'a' && e.parent && /^(p|span|li)$/.test(e.parent.tag))) add('touch-target', 'warn', `<${e.tag}> is ${hgt}px high; targets should be at least 44px`);
    }
    if (e.ownText && e.color && e.bg) {
      const large = (e.fontSize ?? 16) >= 24 || ((e.fontSize ?? 16) >= 18.66 && e.bold);
      if (!e.color.includes('#') || e.color.length > 7 || e.bg.length > 7) continue;
      const r = contrast(e.color, e.bg); const min = large ? 3 : 4.5;
      if (r < min) add('contrast', 'error', `text ${e.color} on ${e.bg} is ${r.toFixed(2)}:1, needs ${min}:1 ("${e.ownText.trim().slice(0, 30)}")`);
    }
    if (breakpoint && width) for (const k of ['width', 'min-width']) { const w = px(e.style[k]); if (w && w > width + 1 && !/^(svg|img)$/.test(e.tag)) { add('overflow', 'warn', `<${e.tag}> is ${w}px wide inside a ${width}px ${breakpoint} artboard (horizontal overflow)`); break; } }
  }
  if (h1 > 1) add('heading', 'warn', `${h1} <h1> elements; use one per screen`);
  const seenMsg = new Set();
  return issues.filter((i) => { const k = `${i.rule}|${i.message}`; if (seenMsg.has(k)) return false; seenMsg.add(k); return true; });
}

// ---------- manifest and whole-design validation ----------
export function parseBoardName(file) {
  const m = /^([a-z0-9][a-z0-9_-]*)\.(mobile|tablet|desktop)(?:\.([a-z0-9-]+))?\.dc\.html$/.exec(file);
  return m ? { screen: m[1], breakpoint: m[2], state: m[3] ?? 'default' } : null;
}

export function checkManifest(m, slug) {
  const errs = []; const e = (msg) => errs.push(msg);
  if (!m || typeof m !== 'object') return ['manifest.json is missing or not valid JSON'];
  if (m.v !== 1) e('"v" must be 1');
  if (m.slug !== slug) e(`"slug" must equal the folder name "${slug}"`);
  if (!SLUG.test(slug)) e('the folder name must be kebab-case');
  if (!m.title || typeof m.title !== 'string') e('"title" is required');
  if (!['draft', 'approved', 'waived', 'superseded'].includes(m.status)) e('"status" must be draft, approved, waived or superseded');
  if (m.pages !== undefined) {
    if (!Array.isArray(m.pages) || m.pages.some((x) => !x || !/^[A-Za-z0-9_-]{1,40}$/.test(x.id ?? '') || !x.name)) e('"pages" must be a list of {id, name, audience} (ids use letters, digits, - and _)');
    else if (new Set(m.pages.map((x) => x.id)).size !== m.pages.length) e('"pages" ids must be unique');
  }
  if (m.status !== 'waived') {
    const pageIds = new Set((m.pages ?? []).map((x) => x.id));
    const used = new Set((m.screens ?? []).map((x) => x?.page).filter(Boolean));
    if (pageIds.size > 1 || used.size > 1) {
      if (!m.pages || m.pages.length < 2) e('screens belong to different pages, so "pages" must list each one (a page, shown as a tab, per audience or unrelated area)');
      for (const sc of m.screens ?? []) if (!sc?.page || !pageIds.has(sc.page)) e(`screen "${sc?.id}" needs a "page" that is one of: ${[...pageIds].join(', ') || '(none)'}`);
    }
    if (!ARTIFACT.test(m.artifact ?? '')) e('"artifact" must be the claude.ai link of the Claude Design artifact');
    if (!Array.isArray(m.screens) || !m.screens.length) e('"screens" must list at least one screen');
    for (const s of m.screens ?? []) {
      if (!s || !SLUG.test(s.id ?? '')) e(`screen id "${s?.id}" must be kebab-case`);
      if (!s?.title) e(`screen "${s?.id}" needs a title`);
      if (s?.states !== undefined && (!Array.isArray(s.states) || s.states.some((x) => !SLUG.test(x) || x === 'default'))) e(`screen "${s?.id}" states must be kebab-case names other than "default"`);
    }
  }
  if (!Array.isArray(m.scope) || !m.scope.length || m.scope.some((g) => typeof g !== 'string' || !g || g.startsWith('/') || g.includes('..'))) e('"scope" must list the relative globs of the code this design covers (for example "src/features/entries/**")');
  const rec = (name, need) => { const r = m[name]; if (!r || typeof r !== 'object') return e(`"${name}" record is missing`); for (const k of need) if (!r[k] || typeof r[k] !== 'string') e(`"${name}.${k}" is required`); if (r.at && Number.isNaN(Date.parse(r.at))) e(`"${name}.at" must be an ISO date`); };
  if (m.status === 'approved') { rec('approved', ['by', 'at', 'hash', 'quote']); if (m.approved?.hash && !/^[0-9a-f]{64}$/.test(m.approved.hash)) e('"approved.hash" must be a sha256 hex string'); }
  if (m.status === 'waived') rec('waived', ['by', 'at', 'quote']);
  return errs;
}

export function approvalState(root, slug, m = readManifest(root, slug)) {
  if (!m) return { ok: false, reason: 'no manifest' };
  if (m.status === 'waived') return { ok: true, waived: true };
  if (m.status !== 'approved') return { ok: false, reason: m.status === 'superseded' ? 'the design is superseded' : 'the design is a draft and has not been approved' };
  if (m.needsMirror) return { ok: false, reason: 'the Claude Design artifact was updated outside the repo; re-copy it and run "mirrored"' };
  if (m.approved?.hash !== designHash(root, slug)) return { ok: false, reason: 'the design files changed after the approval' };
  return { ok: true };
}

/**
 * Validate a design. `files` limits the board lint to those files (project/ paths); `complete` adds the
 * completeness checks (every breakpoint and declared state present, canvas index consistent).
 */
export function validateDesign(root, slug, { complete = false, files = null, config = {} } = {}) {
  const errors = []; const warnings = [];
  const push = (i) => (i.severity === 'error' ? errors : warnings).push({ design: slug, ...i });
  const m = readManifest(root, slug);
  for (const msg of checkManifest(m, slug)) push({ file: `design/${slug}/manifest.json`, rule: 'manifest', severity: 'error', message: msg });
  if (!m) return { errors, warnings, manifest: null };
  if (m.status === 'waived') return { errors, warnings, manifest: m };

  const bps = config.breakpoints ?? BP_ORDER;
  const tokens = loadTokenSet(root);
  if (!tokens) push({ file: 'design-system', rule: 'tokens', severity: 'warn', message: 'no design-system tokens found; color and font checks were skipped' });
  const proj = join(designPath(root, slug), 'project');
  const present = designFiles(root, slug).filter((f) => f.endsWith('.dc.html') && !f.includes('/'));
  const canvasPath = join(proj, 'canvas.json');
  let canvas = null;
  if (existsSync(canvasPath)) { try { canvas = JSON.parse(readFileSync(canvasPath, 'utf8')); } catch { push({ file: `design/${slug}/project/canvas.json`, rule: 'canvas', severity: 'error', message: 'canvas.json is not valid JSON' }); } }
  else if (complete) push({ file: `design/${slug}/project/canvas.json`, rule: 'canvas', severity: 'error', message: 'project/canvas.json is missing (the design must be the artifact\'s project/ folder)' });

  const lintFiles = (files ?? present.map((f) => `project/${f}`)).map((f) => f.replace(/^project\//, '')).filter((f) => f.endsWith('.dc.html'));
  for (const f of lintFiles) {
    const p = join(proj, f); if (!existsSync(p)) continue;
    const parsed = parseBoardName(f);
    if (!parsed) { push({ file: `design/${slug}/project/${f}`, rule: 'board-name', severity: 'error', message: 'artboard names must be <screen>.<mobile|tablet|desktop>[.<state>].dc.html (lower case)' }); continue; }
    const w = canvas?.boards?.[f]?.w;
    if (w) { const [lo, hi] = BREAKPOINTS[parsed.breakpoint]; if (w < lo || w > hi) push({ file: `design/${slug}/project/${f}`, rule: 'board-size', severity: 'error', message: `a ${parsed.breakpoint} artboard must be ${lo} to ${hi}px wide, this one is ${w}px` }); }
    if (!(m.screens ?? []).some((s) => s.id === parsed.screen) && complete) push({ file: `design/${slug}/project/${f}`, rule: 'orphan-board', severity: 'error', message: `screen "${parsed.screen}" is not listed in the manifest` });
    const text = readFileSync(p, 'utf8');
    for (const i of lintBoard(`design/${slug}/project/${f}`, text, { tokens, width: w ?? readBoard(text).previewW, breakpoint: parsed.breakpoint })) push(i);
  }

  if (complete) {
    const have = new Set(present.map(parseBoardName).filter(Boolean).map((x) => `${x.screen}|${x.breakpoint}|${x.state}`));
    for (const s of m.screens ?? []) {
      for (const bp of bps) if (!have.has(`${s.id}|${bp}|default`)) push({ file: `design/${slug}`, rule: 'breakpoint-missing', severity: 'error', message: `screen "${s.id}" has no ${bp} artboard (${s.id}.${bp}.dc.html); every screen needs ${bps.join(', ')} views` });
      for (const st of s.states ?? []) if (![...have].some((k) => k.startsWith(`${s.id}|`) && k.endsWith(`|${st}`))) push({ file: `design/${slug}`, rule: 'state-missing', severity: 'error', message: `screen "${s.id}" declares the "${st}" state but has no ${s.id}.<breakpoint>.${st}.dc.html artboard` });
    }
    if (canvas) {
      for (const f of present) if (!canvas.boards?.[f]) push({ file: `design/${slug}/project/canvas.json`, rule: 'canvas', severity: 'error', message: `${f} is not listed in canvas.json "boards"` });
      for (const f of Object.keys(canvas.boards ?? {})) if (!existsSync(join(proj, f))) push({ file: `design/${slug}/project/canvas.json`, rule: 'canvas', severity: 'error', message: `canvas.json lists ${f} but the file is missing` });
      if (!(canvas.order ?? []).length) push({ file: `design/${slug}/project/canvas.json`, rule: 'canvas', severity: 'error', message: 'canvas.json "order" is empty' });
    }
    // organisation: one tab (page) per audience or unrelated area; nothing combined, nothing overlapping
    const pages = m.pages ?? [];
    if (pages.length) {
      const first = pages[0].id;
      const cpages = new Map((canvas?.pages ?? []).map((x) => [x.id, x]));
      if (canvas) for (const pg of pages) if (!cpages.has(pg.id)) push({ file: `design/${slug}/project/canvas.json`, rule: 'page-missing', severity: 'error', message: `canvas.json "pages" has no tab "${pg.id}" (${pg.name}); each audience or unrelated area gets its own page` });
      const pageOf = (f) => canvas?.boards?.[f]?.page ?? first;
      for (const f of present) {
        const pb = parseBoardName(f); if (!pb || !canvas?.boards?.[f]) continue;
        const sc = (m.screens ?? []).find((x) => x.id === pb.screen); if (!sc) continue;
        const want = sc.page ?? first;
        if (pageOf(f) !== want) push({ file: `design/${slug}/project/canvas.json`, rule: 'wrong-page', severity: 'error', message: `${f} is on page "${pageOf(f)}" but screen "${sc.id}" belongs to page "${want}" (${pages.find((x) => x.id === want)?.name})` });
      }
    }
    if (canvas?.boards) {
      const bs = Object.entries(canvas.boards).filter(([, b]) => b && Number.isFinite(b.x) && Number.isFinite(b.y) && b.w && b.h);
      const pg = (b) => b.page ?? m.pages?.[0]?.id ?? '';
      outer: for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
        const [fa, a] = bs[i]; const [fb, b] = bs[j];
        if (pg(a) === pg(b) && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) { push({ file: `design/${slug}/project/canvas.json`, rule: 'board-overlap', severity: 'error', message: `${fa} and ${fb} overlap on the canvas; give each frame its own space (80px between frames in a row, 120 between rows)` }); break outer; }
      }
    }
    if (!present.length) push({ file: `design/${slug}/project`, rule: 'canvas', severity: 'error', message: 'no artboards (*.dc.html) found in project/' });
  }

  if (m.status === 'approved' && !m.needsMirror && m.approved?.hash && m.approved.hash !== designHash(root, slug)) push({ file: `design/${slug}/manifest.json`, rule: 'approval', severity: 'error', message: 'the design files changed after the approval; get the user\'s approval again (design.mjs approve) before implementing' });
  if (m.needsMirror) push({ file: `design/${slug}/manifest.json`, rule: 'mirror', severity: 'error', message: 'the Claude Design artifact was updated outside the repo; re-copy its project/ files here, then run: node scripts/design.mjs mirrored ' + slug });
  return { errors, warnings, manifest: m };
}

// ---------- enforcement helpers used by the hooks ----------
const globRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0001/g, '(?:.*/)?').replace(/\u0000/g, '.*') + '$');
/** Is writing this file blocked because it belongs to a design that is not approved (or changed since)? */
export function gateFor(root, absFile) {
  const rel = toPosix(relative(root, absFile));
  if (rel.startsWith(`${DESIGN_DIR}/`) || rel.startsWith('..')) return null;
  for (const slug of listSlugs(root)) {
    const m = readManifest(root, slug);
    if (!m || !Array.isArray(m.scope) || !m.scope.some((g) => globRe(g).test(rel))) continue;
    const a = approvalState(root, slug, m);
    if (!a.ok) return { slug, title: m.title, reason: a.reason };
  }
  return null;
}
/** Slugs of the designs whose scope covers this file (waived designs count). */
export function coveringDesigns(root, absFile) {
  const rel = toPosix(relative(root, absFile));
  return listSlugs(root).filter((slug) => { const m = readManifest(root, slug); return m && Array.isArray(m.scope) && m.scope.some((g) => globRe(g).test(rel)); });
}
/** The record of an approval can change only through the approve command. Returns a reason when a prospective manifest edit would. */
export function manifestEditViolation(currentText, nextText) {
  let cur = null, next = null;
  try { cur = currentText ? JSON.parse(currentText) : null; } catch { /* new or broken */ }
  try { next = JSON.parse(nextText); } catch { return null; }
  const guard = (m) => (m ? JSON.stringify({ s: m.status, a: m.approved, w: m.waived }) : null);
  if (next.status !== 'approved' && next.status !== 'waived') return null;
  if (guard(cur) === guard(next)) return null;
  return `the ${next.status === 'waived' ? 'waiver' : 'approval'} record can only be written by "node scripts/design.mjs ${next.status === 'waived' ? 'waive' : 'approve'}", after the user has said so`;
}
export function slugForArtifact(root, url) {
  const id = /artifact\/([A-Za-z0-9_-]+)/.exec(url ?? '')?.[1];
  if (!id) return null;
  return listSlugs(root).find((s) => (readManifest(root, s)?.artifact ?? '').includes(id)) ?? null;
}
export function formatIssues(list) {
  return list.map((i) => `  ${i.severity === 'error' ? 'error' : 'warn '} ${i.file}  [${i.rule}] ${i.message}`).join('\n');
}

// ---------- CLI ----------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const val = (k) => { const i = argv.indexOf(`--${k}`); return i > -1 ? argv[i + 1] : undefined; };
  const flag = (k) => argv.includes(`--${k}`);
  const arg = argv[1] && !argv[1].startsWith('--') ? argv[1] : undefined;
  const root = resolve(val('root') ?? process.cwd());
  const usage = (m) => { console.error(`error: ${m}`); process.exit(2); };
  const need = (slug) => { if (!slug) usage('missing <slug>'); if (!SLUG.test(slug)) usage('slug must be kebab-case'); return slug; };
  const configFrom = () => { try { return JSON.parse(readFileSync(join(root, '.frontend/decisions.json'), 'utf8')).design ?? {}; } catch { return {}; } };

  if (cmd === 'init') {
    const slug = need(arg);
    if (readManifest(root, slug) && !flag('force')) usage(`design/${slug}/manifest.json already exists (use --force)`);
    const screens = (val('screens') ?? slug).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [head, st] = s.split(':'); const [id, page] = head.split('@'); return { id, title: id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), ...(page ? { page } : {}), states: st ? st.split('+').filter(Boolean) : [] }; });
    const pages = (val('pages') ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [id, name] = s.split(':'); return { id, name: name ?? id, audience: name ?? id }; });
    const m = { v: 1, slug, title: val('title') ?? slug, artifact: val('artifact') ?? '', status: 'draft', ...(pages.length ? { pages } : {}), screens, scope: (val('scope') ?? '').split(',').map((s) => s.trim()).filter(Boolean) };
    mkdirSync(join(designPath(root, slug), 'project'), { recursive: true });
    writeManifest(root, slug, m);
    console.log(`created design/${slug}/manifest.json (draft). Put the Claude Design artifact's project/ files in design/${slug}/project/.`);
    for (const e of checkManifest(m, slug)) console.log(`  to fix: ${e}`);
    process.exit(0);
  }
  if (cmd === 'status' || !cmd) {
    const slugs = listSlugs(root);
    if (!slugs.length) { console.log('no designs yet (design/<slug>/manifest.json)'); process.exit(0); }
    for (const s of slugs) { const m = readManifest(root, s); const a = approvalState(root, s, m); console.log(`${s.padEnd(28)} ${String(m?.status).padEnd(10)} ${a.ok ? (a.waived ? 'waived' : 'approval holds') : `NOT ready: ${a.reason}`}`); }
    process.exit(0);
  }
  if (cmd === 'hash') { console.log(designHash(root, need(arg))); process.exit(0); }
  if (cmd === 'validate') {
    const slugs = flag('all') || !arg ? listSlugs(root) : [need(arg)];
    if (!slugs.length) { console.log('no designs to validate'); process.exit(0); }
    let bad = 0;
    for (const s of slugs) {
      const r = validateDesign(root, s, { complete: true, config: configFrom() });
      const issues = [...r.errors, ...(flag('strict') ? r.warnings.map((w) => ({ ...w, severity: 'error' })) : r.warnings)];
      if (flag('json')) console.log(JSON.stringify({ design: s, errors: r.errors, warnings: r.warnings }, null, 2));
      else { console.log(`design/${s}: ${r.errors.length} error(s), ${r.warnings.length} warning(s)`); if (issues.length) console.log(formatIssues(issues)); }
      if (r.errors.length || (flag('strict') && r.warnings.length)) bad++;
    }
    process.exit(bad ? 1 : 0);
  }
  if (cmd === 'approve') {
    const slug = need(arg); const by = val('by'); const quote = val('quote');
    if (!by || !quote) usage('approve needs --by "<name>" and --quote "<the user\'s words approving the design>"');
    const m = readManifest(root, slug) ?? usage(`design/${slug}/manifest.json not found`);
    const r = validateDesign(root, slug, { complete: true, config: configFrom() });
    if (r.errors.length) { console.error(`cannot approve: the design has ${r.errors.length} error(s)\n${formatIssues(r.errors)}`); process.exit(1); }
    m.status = 'approved'; delete m.needsMirror; delete m.waived;
    m.approved = { by, at: new Date().toISOString(), hash: designHash(root, slug), quote };
    writeManifest(root, slug, m);
    console.log(`approved design/${slug} by ${by}; hash ${m.approved.hash.slice(0, 12)}. Any later change to its files revokes this.`);
    process.exit(0);
  }
  if (cmd === 'waive') {
    const slug = need(arg); const by = val('by'); const quote = val('quote'); const scope = (val('scope') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!by || !quote || !scope.length) usage('waive needs --by, --quote (the user\'s words) and --scope "<glob>[,<glob>]"');
    const m = readManifest(root, slug) ?? { v: 1, slug, title: val('title') ?? slug };
    Object.assign(m, { v: 1, slug, title: m.title ?? slug, status: 'waived', scope, waived: { by, at: new Date().toISOString(), quote } });
    writeManifest(root, slug, m);
    console.log(`design step waived for ${scope.join(', ')} (recorded in design/${slug}/manifest.json)`);
    process.exit(0);
  }
  if (cmd === 'revoke') {
    const slug = need(arg); const m = readManifest(root, slug) ?? usage('manifest not found');
    if (m.approved) m.previousApproval = m.approved;
    m.status = 'draft'; delete m.approved; if (val('reason')) m.revokedReason = val('reason');
    writeManifest(root, slug, m); console.log(`design/${slug} is a draft again`); process.exit(0);
  }
  if (cmd === 'mirrored') {
    const slug = need(arg); const m = readManifest(root, slug) ?? usage('manifest not found');
    delete m.needsMirror; m.mirroredAt = new Date().toISOString(); writeManifest(root, slug, m); console.log(`cleared the stale-copy flag on design/${slug}`); process.exit(0);
  }
  usage(`unknown command "${cmd}". Commands: status, init, validate, approve, waive, revoke, hash, mirrored`);
}
