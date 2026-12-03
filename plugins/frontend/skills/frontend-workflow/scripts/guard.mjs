#!/usr/bin/env node
// Frontend guard: checks source files against the project's recorded decisions
// (.frontend/decisions.json). Dependency-free; run from the project root.
//
//   node scripts/guard.mjs                  check files changed in git (default)
//   node scripts/guard.mjs --all            check every source file under srcDir
//   node scripts/guard.mjs --staged         check staged files (pre-commit)
//   node scripts/guard.mjs --files a.tsx b.ts   check specific files
//   --no-drift          skip the design-system Tailwind drift check
//   --strict            treat warnings as errors
//   --json              machine-readable output
//   --baseline <file>   ignore known issues listed in the baseline (default .frontend/baseline.json if present)
//   --update-baseline   write all current issues to the baseline file (ratchet for legacy code)
//   --root <dir>        project root (default: current directory)
//
// Suppress a single line with a comment containing "guard-ignore"; a whole file with
// "guard-ignore-file" in its first five lines. Exit code 1 when errors are found.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { resolve, join, dirname, relative, extname, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DECISIONS_PATH = '.frontend/decisions.json';
export const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.vue', '.svelte', '.css', '.scss']);
const JS_LIKE = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.vue', '.svelte']);
const MARKUP = new Set(['.tsx', '.jsx', '.vue', '.svelte']);
// Theme variables shadcn defines in the app CSS (its own CLI output and the generated bridge): value definitions, not usages.
const SHADCN_VAR = /^\s*--(?:background|foreground|card|popover|primary|secondary|muted|accent|destructive|border|input|ring|radius|sidebar|chart)(?:-[a-z-]+|-\d)?\s*:/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.next', '.nuxt', '.svelte-kit', 'coverage', '.turbo']);

// ---------- decisions ----------
export function findRoot(start) {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, DECISIONS_PATH))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function loadDecisions(root) {
  const p = join(root, DECISIONS_PATH);
  if (!existsSync(p)) return null;
  const raw = JSON.parse(readFileSync(p, 'utf8'));
  const srcDir = (raw.srcDir ?? 'src').replace(/\/$/, '');
  const arch = raw.architecture ?? {};
  const styling = raw.styling ?? {};
  const generatedCss = styling.designSystem?.generatedCss;
  return {
    ...raw,
    srcDir,
    framework: raw.framework ?? 'unknown',
    architecture: {
      patterns: arch.patterns ?? (arch.pattern ? [arch.pattern] : ['feature-based']),
      sharedDirs: arch.sharedDirs ?? ['components', 'lib', 'shared', 'hooks', 'utils', 'styles', 'api'],
      appDirs: arch.appDirs ?? ['app', 'pages', 'routes'],
      alias: arch.alias ?? { '@/': `${srcDir}/` },
    },
    state: raw.state ?? {},
    ui: { kit: raw.ui?.kit?.path ? { path: String(raw.ui.kit.path).replace(/\/$/, ''), framework: raw.ui.kit.framework ?? null, library: raw.ui.kit.library ?? 'shadcn' } : null },
    forbiddenImports: raw.forbiddenImports ?? [],
    protectedPaths: [...(raw.protectedPaths ?? []), ...(generatedCss ? [generatedCss] : [])],
    styling: {
      tailwind: styling.tailwind ?? true,
      designSystem: styling.designSystem ?? null,
      allowRawColors: styling.allowRawColors ?? !styling.designSystem,
      allowArbitraryValues: styling.allowArbitraryValues ?? false,
      ignore: [...(styling.ignore ?? []), ...(generatedCss ? [generatedCss] : [])],
    },
    severity: {
      'raw-color': 'error', 'inline-style-color': 'error', 'palette-class': 'error',
      boundary: 'error', 'forbidden-import': 'error', drift: 'error',
      'arbitrary-value': 'warn', a11y: 'warn', 'kit-component': 'warn', 'kit-tokens': 'error', 'kit-bridge': 'error', ...(raw.severity ?? {}),
    },
  };
}

// ---------- helpers ----------
const globToRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + '$');
const toPosix = (p) => p.split(sep).join('/');
const isIndex = (s) => /^index(\..+)?$/.test(s ?? '');
export const isProtected = (root, d, abs) => {
  const rel = toPosix(relative(root, abs));
  return d.protectedPaths.some((g) => globToRe(g).test(rel));
};

function tokenNames(root, d) {
  const p = d.styling.designSystem?.tokens;
  if (!p || !existsSync(join(root, p))) return new Set();
  try { return new Set(JSON.parse(readFileSync(join(root, p), 'utf8')).color.tokens.map((t) => t.name)); } catch { return new Set(); }
}

// ---------- architecture rules ----------
// Each rule gets path segments relative to srcDir for the importing file (f) and the target (t).
const rules = {
  'feature-based'(f, t, cfg) {
    const toFeature = t[0] === 'features' ? t[1] : null;
    const inFeature = f[0] === 'features' ? f[1] : null;
    if (!toFeature || toFeature === inFeature) return null;
    if (cfg.sharedDirs.includes(f[0])) return `shared code (${f[0]}/) must not import from features/${toFeature}; move the shared part down or pass it in`;
    if (t.length > 3 || (t.length === 3 && !isIndex(t[2]))) return `deep import into feature "${toFeature}"; import from its public API (features/${toFeature})`;
    return null;
  },
  atomic(f, t) {
    const L = ['atoms', 'molecules', 'organisms', 'templates'];
    if (f[0] !== 'components' || t[0] !== 'components') return null;
    const fi = L.indexOf(f[1]), ti = L.indexOf(t[1]);
    if (fi < 0 || ti < 0 || ti <= fi) return null;
    return `${f[1]} must not import from ${t[1]} (atoms < molecules < organisms < templates)`;
  },
  fsd(f, t) {
    const order = { shared: 1, entities: 2, features: 3, widgets: 4, pages: 5, app: 6 };
    const fl = order[f[0]], tl = order[t[0]];
    if (!fl || !tl) return null;
    if (tl > fl) return `layer "${f[0]}" may only import from lower layers; "${t[0]}" is above it`;
    const sliced = !['shared', 'app'].includes(t[0]);
    const otherSlice = f[0] !== t[0] || f[1] !== t[1];
    if (tl === fl && sliced && otherSlice) return `slices on layer "${f[0]}" must not import each other ("${f[1]}" -> "${t[1]}")`;
    if (sliced && otherSlice && (t.length > 3 || (t.length === 3 && !isIndex(t[2])))) return `deep import into slice "${t[0]}/${t[1]}"; import from its public API (index)`;
    return null;
  },
  domain(f, t) {
    if (f[0] !== 'modules' || t[0] !== 'modules') return null;
    const allowed = { domain: [], application: ['domain'], infrastructure: ['domain', 'application'], ui: ['domain', 'application'] };
    if (f[1] === t[1]) {
      const fs = f[2], ts = t[2];
      if (allowed[fs] && ts && ts !== fs && !isIndex(ts) && !allowed[fs].includes(ts)) return `${fs} layer must not import from the ${ts} layer of the same module`;
      return null;
    }
    if (t.length > 3 || (t.length === 3 && !isIndex(t[2]))) return `deep import into module "${t[1]}"; import from its public API (modules/${t[1]})`;
    return null;
  },
  'route-based'() { return null; },
};

// ---------- file checks ----------
const KEYWORDS = /\b(?:color|colour|background|bg|border|fill|stroke|shadow|ring|outline|gradient|accent|caret|text-|from-|to-|via-)/i;
const HEX = /(?<![\w/&-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/;
const COLOR_FN = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(\s*[\d.]/;
const ARB_COLOR = /\b(?:bg|text|border|fill|stroke|ring|from|to|via|outline|decoration|accent|caret|shadow)-\[(?:#|rgb|hsl|oklch)/;
const ARB_SPACE = /\b(?:p|m|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|gap|w|h|min-w|max-w|min-h|max-h|text|rounded|top|left|right|bottom|space-x|space-y|size|leading|tracking)-\[\d+(?:\.\d+)?(?:px|rem|em)\]/;
const PALETTE = /\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|accent|caret|divide|placeholder|shadow)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(\d{2,3})\b/g;
const IMPORT_RES = [/\bfrom\s+['"]([^'"]+)['"]/, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/, /\brequire\(\s*['"]([^'"]+)['"]\s*\)/, /^\s*import\s+['"]([^'"]+)['"]/];

export function checkFile(root, abs, d, ctx = {}) {
  const issues = [];
  const rel = toPosix(relative(root, abs));
  const ext = extname(abs);
  if (!CODE_EXT.has(ext) || !existsSync(abs)) return issues;
  if (!rel.startsWith(d.srcDir + '/')) return issues;
  if (d.styling.ignore.some((g) => globToRe(g).test(rel))) return issues;
  const text = readFileSync(abs, 'utf8');
  const lines = text.split('\n');
  if (lines.slice(0, 5).some((l) => l.includes('guard-ignore-file'))) return issues;

  const add = (line, rule, message) => issues.push({ file: rel, line, rule, severity: d.severity[rule] ?? 'error', message });
  const fromParts = rel.slice(d.srcDir.length + 1).split('/');
  const patterns = d.architecture.patterns.filter((p) => rules[p]);
  const names = ctx.tokenNames ?? tokenNames(root, d);
  const isCss = ext === '.css' || ext === '.scss';
  const kitPath = d.ui.kit?.path;
  const inKit = kitPath && (rel === kitPath || rel.startsWith(kitPath + '/'));

  let inBridge = false;
  lines.forEach((line, i) => {
    const n = i + 1;
    if (isCss) { if (line.includes('ds-shadcn-bridge:begin')) inBridge = true; if (inBridge) { if (line.includes('ds-shadcn-bridge:end')) inBridge = false; return; } }
    if (line.includes('guard-ignore')) return;
    const t = line.trim();
    const comment = t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('<!--');

    // --- imports: forbidden libraries and architecture boundaries ---
    if (JS_LIKE.has(ext) && !comment) {
      for (const re of IMPORT_RES) {
        const m = re.exec(line);
        if (!m) continue;
        const spec = m[1];
        const bad = d.forbiddenImports.find((p) => spec === p || spec.startsWith(p + '/'));
        if (bad) add(n, 'forbidden-import', `"${bad}" is not allowed in this project (decision: ${describeState(d)}). Use the approved tool instead`);
        let target = null;
        if (spec.startsWith('./') || spec.startsWith('../')) target = posix.normalize(posix.join(posix.dirname(rel), spec));
        else for (const [k, v] of Object.entries(d.architecture.alias)) if (spec.startsWith(k)) { target = posix.normalize(v + spec.slice(k.length)); break; }
        if (target && target.startsWith(d.srcDir + '/')) {
          const toParts = target.slice(d.srcDir.length + 1).split('/');
          for (const p of patterns) {
            const msg = rules[p](fromParts, toParts, d.architecture);
            if (msg) add(n, 'boundary', `${msg} [${p}]`);
          }
        }
        break;
      }
    }
    if (comment) return;
    if (inKit) return; // the UI kit is upstream generated code themed through variables: no token or accessibility rules
    if (isCss && d.ui.kit && SHADCN_VAR.test(line)) return; // shadcn theme variable definitions in the app CSS

    // --- design tokens ---
    if (!d.styling.allowRawColors) {
      const inString = /['"`][^'"`]*#(?:[0-9a-fA-F]{3,8})\b/.test(line) || /\[#[0-9a-fA-F]{3,8}\]/.test(line);
      const rawHex = HEX.test(line) && (isCss ? /:\s*[^;]*#/.test(line) : inString && KEYWORDS.test(line));
      const rawFn = COLOR_FN.test(line) && (isCss ? true : KEYWORDS.test(line));
      if (rawHex || rawFn || ARB_COLOR.test(line)) add(n, 'raw-color', 'raw color value; use a design-system token (for example bg-surface, text-text-muted or var(--color-...))');
      const style = /style=\{\{([^}]*)\}\}/.exec(line);
      if (style && /\b(?:color|background(?:Color)?|borderColor|fill|stroke|boxShadow)\s*:/.test(style[1]) && !/var\(/.test(style[1])) add(n, 'inline-style-color', 'inline style sets a color without a design-system variable; use a token class');
    }
    if (d.styling.tailwind && names.size && JS_LIKE.has(ext)) {
      for (const m of line.matchAll(PALETTE)) {
        if (!names.has(`${m[1]}-${m[2]}`)) add(n, 'palette-class', `"${m[0]}" is not a design-system color; use a semantic token such as bg-surface, text-text, border-border-control`);
      }
    }
    if (d.styling.tailwind && !d.styling.allowArbitraryValues && ARB_SPACE.test(line)) add(n, 'arbitrary-value', 'arbitrary Tailwind value; prefer the spacing, radius or type scale from the design system');

    // --- use the UI kit instead of hand-rolled native controls ---
    if (kitPath && !inKit && MARKUP.has(ext)) {
      const hit = /<(button|select|textarea|table|dialog)\b/.exec(line) ?? (/<input\b/.test(line) && !/<input\b[^>]*\btype=["'](?:hidden|file|range|color|image)["']/.test(line) ? ['<input', 'input'] : null);
      if (hit) {
        const tag = hit[1];
        const type = /\btype=["'](checkbox|radio)["']/.exec(line)?.[1];
        const names = d.ui.kit.library === 'shadcn-vue' || d.ui.kit.library === 'shadcn'
          ? { button: 'Button', input: type === 'checkbox' ? 'Checkbox' : type === 'radio' ? 'RadioGroup' : 'Input', select: 'Select', textarea: 'Textarea', table: 'Table', dialog: 'Dialog' }
          : { button: 'Button', input: type === 'checkbox' ? 'Checkbox' : type === 'radio' ? 'Radio' : 'Input', select: 'Select', textarea: 'Textarea', table: 'Table', dialog: 'Modal' };
        const use = names[tag];
        add(n, 'kit-component', `native <${tag}> in app code; use <${use}> from the UI kit (${kitPath}) so the design system applies`);
      }
    }

    // --- accessibility quick checks ---
    if (MARKUP.has(ext)) {
      const img = /<img\b[^>]*>/.exec(line);
      if (img && !/\balt\b/.test(img[0]) && !/\{\.\.\./.test(img[0])) add(n, 'a11y', '<img> without alt text (use alt="" if decorative)');
      if (/<(?:div|span)\b[^>]*\b(?:onClick|@click)=/.test(line) && !/\brole=/.test(line)) add(n, 'a11y', 'clickable <div>/<span> without a role; use <button> or <a>');
      if (/\boutline-none\b/.test(line) && !/focus(?:-visible|-within)?:/.test(line)) add(n, 'a11y', 'outline-none without a focus style removes the keyboard focus indicator');
    }
  });
  return issues;
}

function describeState(d) {
  const s = d.state ?? {};
  const parts = Object.entries(s).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  return parts.length ? parts.join(', ') : 'see .frontend/decisions.json';
}

// ---------- design-system drift ----------
export function findSyncScript(root) {
  for (const c of [join(HERE, 'sync-tokens.mjs'), join(HERE, '../../design-system-sync/scripts/sync-tokens.mjs'), join(root, 'scripts/sync-tokens.mjs')]) if (existsSync(c)) return c;
  return null;
}

// Semantic tokens the shadcn bridge maps onto shadcn's theme variables (kept in sync with shadcn-bridge.mjs by a test).
export const SHADCN_REQUIRED = {
  color: ['surface', 'text', 'action-primary', 'text-on-primary', 'surface-subtle', 'text-strong', 'text-muted', 'surface-brand', 'status-error-border', 'border', 'border-control', 'border-focus'],
  radius: ['radius-xs', 'radius-sm', 'radius-md', 'radius-lg'],
  shadow: ['elevation-1', 'elevation-2', 'elevation-3'],
};

export function checkKitTokens(root, d) {
  const kit = d.ui.kit, ds = d.styling.designSystem;
  if (!kit || !ds?.tokens || !existsSync(join(root, ds.tokens))) return [];
  let req = kit.library?.startsWith('shadcn') ? SHADCN_REQUIRED : null;
  const marker = join(root, kit.path, '.kit.json');
  if (!req && existsSync(marker)) { try { req = JSON.parse(readFileSync(marker, 'utf8')).requiredTokens; } catch { /* ignore */ } }
  let t;
  try { t = JSON.parse(readFileSync(join(root, ds.tokens), 'utf8')); } catch { return []; }
  if (!req) return [];
  const have = {
    color: new Set((t.color?.tokens ?? []).map((x) => x.name)), radius: new Set((t.radius?.tokens ?? []).map((x) => x.name)),
    shadow: new Set((t.shadow?.tokens ?? []).map((x) => x.name)), zIndex: new Set((t.zIndex?.tokens ?? []).map((x) => x.name)),
    textStyles: new Set((t.type?.groups ?? []).flatMap((g) => g.styles.map((s) => s.name))),
  };
  const missing = Object.entries(req).flatMap(([k, names]) => names.filter((n) => !have[k]?.has(n)).map((n) => `${k}:${n}`));
  if (!missing.length) return [];
  const shown = missing.slice(0, 6).join(', ') + (missing.length > 6 ? `, +${missing.length - 6} more` : '');
  return [{ file: ds.tokens, line: 0, rule: 'kit-tokens', severity: d.severity['kit-tokens'], message: `the UI kit theme needs ${missing.length} token(s) the design system no longer defines (${shown}); restore them or update the theme mapping` }];
}

export function findBridgeScript(root) {
  for (const c of [join(HERE, 'shadcn-bridge.mjs'), join(HERE, '../../design-system-components/scripts/shadcn-bridge.mjs'), join(root, 'scripts/shadcn-bridge.mjs')]) if (existsSync(c)) return c;
  return null;
}

/** The shadcn theme section in the app CSS must match tokens.json (it is generated from it). */
export function checkBridge(root, d) {
  const kit = d.ui.kit, ds = d.styling.designSystem;
  if (!kit?.library?.startsWith('shadcn') || !ds?.tokens || !existsSync(join(root, 'components.json'))) return [];
  const script = findBridgeScript(root);
  if (!script) return [];
  const r = spawnSync(process.execPath, [script, '--check', '--tokens', ds.tokens], { cwd: root, encoding: 'utf8' });
  if (r.status === 0 || !/bridge/i.test(r.stderr)) return [];
  return [{ file: 'components.json', line: 0, rule: 'kit-bridge', severity: d.severity['kit-bridge'], message: 'the shadcn theme (generated from tokens.json) is missing or out of date; run node scripts/shadcn-bridge.mjs' }];
}

export function checkDrift(root, d) {
  const ds = d.styling.designSystem;
  if (!ds?.tokens) return [];
  if (!existsSync(join(root, ds.tokens))) return [{ file: ds.tokens, line: 0, rule: 'drift', severity: d.severity.drift, message: 'design-system tokens file is missing' }];
  const script = findSyncScript(root);
  if (!script) return [];
  const args = [script, '--check', '--tokens', ds.tokens, ...(ds.generatedCss ? ['--out', ds.generatedCss] : [])];
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  if (r.status === 0) return [];
  return [{ file: ds.generatedCss ?? ds.tokens, line: 0, rule: 'drift', severity: d.severity.drift, message: 'Tailwind theme is out of date with tokens.json; run the design-system sync (for example pnpm ds:sync)' }];
}

export function syncTokens(root, d) {
  const ds = d.styling.designSystem;
  const script = ds?.tokens && findSyncScript(root);
  if (!script) return null;
  const args = [script, '--tokens', ds.tokens, ...(ds.generatedCss ? ['--out', ds.generatedCss] : [])];
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) return r;
  const bridge = d.ui.kit?.library?.startsWith('shadcn') && existsSync(join(root, 'components.json')) ? findBridgeScript(root) : null;
  if (bridge) {
    const b = spawnSync(process.execPath, [bridge, '--tokens', ds.tokens], { cwd: root, encoding: 'utf8' });
    if (b.status !== 0) return b;
    r.bridged = true;
  }
  return r;
}

// ---------- file selection ----------
export function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    if (SKIP_DIRS.has(n)) continue;
    const p = join(dir, n);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}
const git = (root, args) => { const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' }); return r.status === 0 ? r.stdout : ''; };
export const stagedFiles = (root) => git(root, ['diff', '--cached', '--name-only', '--diff-filter=ACMR']).split('\n').filter(Boolean).map((f) => resolve(root, f));
export function changedFiles(root) {
  const set = new Set();
  for (const l of git(root, ['status', '--porcelain', '-uall']).split('\n')) { const f = l.slice(3).trim().replace(/^"|"$/g, '').replace(/.* -> /, ''); if (f) set.add(resolve(root, f)); }
  return [...set];
}

// ---------- baseline ----------
const fingerprint = (i) => `${i.file}|${i.rule}|${i.message}`;
export const loadBaseline = (p) => { try { return new Set(JSON.parse(readFileSync(p, 'utf8')).issues ?? []); } catch { return new Set(); } };

// ---------- run ----------
export function runGuard({ root, files, drift = true, baseline = null, strict = false }) {
  const d = loadDecisions(root);
  if (!d) return { decisions: null, issues: [], errors: [], warnings: [] };
  const ctx = { tokenNames: tokenNames(root, d) };
  let issues = [];
  for (const f of files) issues.push(...checkFile(root, f, d, ctx));
  if (drift) issues.push(...checkDrift(root, d), ...checkKitTokens(root, d), ...checkBridge(root, d));
  const known = baseline ? loadBaseline(baseline) : new Set();
  const all = issues;
  issues = issues.filter((i) => !known.has(fingerprint(i)));
  if (strict) issues = issues.map((i) => ({ ...i, severity: 'error' }));
  return { decisions: d, all, issues, errors: issues.filter((i) => i.severity === 'error'), warnings: issues.filter((i) => i.severity !== 'error') };
}

export function formatIssues(list) {
  return list.map((i) => `  ${i.severity === 'error' ? 'error' : 'warn '} ${i.file}${i.line ? ':' + i.line : ''}  [${i.rule}] ${i.message}`).join('\n');
}

// ---------- CLI ----------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const flag = (n) => argv.includes(n);
  const val = (n) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : undefined; };
  const root = resolve(val('--root') ?? process.cwd());
  const d = loadDecisions(root);
  if (!d) { console.error(`guard: ${DECISIONS_PATH} not found in ${root}. Run the frontend-workflow skill to create it.`); process.exit(2); }
  let files;
  if (flag('--all')) files = existsSync(join(root, d.srcDir)) ? walk(join(root, d.srcDir)) : [];
  else if (flag('--staged')) files = stagedFiles(root);
  else if (flag('--files')) files = argv.slice(argv.indexOf('--files') + 1).filter((a) => !a.startsWith('--')).map((f) => resolve(root, f));
  else files = changedFiles(root);
  const baselinePath = resolve(root, val('--baseline') ?? '.frontend/baseline.json');
  const res = runGuard({ root, files, drift: !flag('--no-drift'), baseline: flag('--update-baseline') ? null : (existsSync(baselinePath) ? baselinePath : null), strict: flag('--strict') });
  if (flag('--update-baseline')) {
    mkdirSync(dirname(baselinePath), { recursive: true });
    writeFileSync(baselinePath, JSON.stringify({ note: 'Known issues accepted as the starting point. Only new issues fail. Shrink this file as they are fixed.', issues: [...new Set(res.all.map(fingerprint))].sort() }, null, 2) + '\n');
    console.log(`guard: baseline written with ${new Set(res.all.map(fingerprint)).size} issue(s) to ${relative(root, baselinePath)}`);
    process.exit(0);
  }
  if (flag('--json')) console.log(JSON.stringify({ errors: res.errors, warnings: res.warnings }, null, 2));
  else {
    if (res.issues.length) console.log(formatIssues([...res.errors, ...res.warnings]));
    console.log(`guard: ${files.length} file(s) checked, ${res.errors.length} error(s), ${res.warnings.length} warning(s)`);
  }
  process.exit(res.errors.length ? 1 : 0);
}
