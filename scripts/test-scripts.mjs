#!/usr/bin/env node
// Tests for the design-system scripts shipped in the plugin, run against tests/fixtures.
//   node scripts/test-scripts.mjs
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scriptsDir = join(root, 'plugins/frontend/skills/design-system-sync/scripts');
const fixture = join(root, 'tests/fixtures/design-system');
let failed = 0, passed = 0;

const project = mkdtempSync(join(tmpdir(), 'dscheck-'));
mkdirSync(join(project, 'design-system'), { recursive: true });
cpSync(fixture, join(project, 'design-system'), { recursive: true });
const run = (script, ...a) => spawnSync(process.execPath, [join(scriptsDir, script), ...a], { cwd: project, encoding: 'utf8' });
const out = () => readFileSync(join(project, 'src/styles/design-tokens.generated.css'), 'utf8');
const test = (name, fn) => {
  try { fn(); passed++; console.log(`  ok   ${name}`); } catch (e) { failed++; console.error(`  FAIL ${name}\n       ${e.message}`); }
};
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m ?? 'expected'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
const ok = (c, m) => { if (!c) throw new Error(m ?? 'assertion failed'); };
const has = (s, sub) => { if (!s.includes(sub)) throw new Error(`output is missing: ${sub}`); };

try {
  test('sync-tokens writes the Tailwind CSS', () => {
    const r = run('sync-tokens.mjs'); eq(r.status, 0, `exit (${r.stderr})`);
    const css = out();
    has(css, '@theme {');
    has(css, '--color-primary-500: #2d1d9d;');
    has(css, '--color-action-primary: var(--color-primary-500);');
    has(css, '--font-heading: ');
    has(css, '--radius-md: 12px;');
    has(css, '--shadow-elevation-2: ');
    has(css, '--breakpoint-md: 768px;');
    has(css, '--z-modal: 1300;');
    has(css, '@utility text-body {');
    has(css, 'font-size: 14px;');
  });

  test('sync-tokens emits overrides for a second theme', () => {
    const css = out();
    has(css, '[data-theme="dark"] {');
    has(css, '--color-surface: #131517;');
  });

  test('sync-tokens ignores empty fields the design-system page adds', () => {
    const css = out();
    if (css.includes('var(--font-)')) throw new Error('empty family produced var(--font-)');
    if (css.includes('letter-spacing: 0;')) throw new Error('"0" letter-spacing should be skipped');
  });

  test('sync-tokens --check passes when in sync and fails when stale', () => {
    eq(run('sync-tokens.mjs', '--check').status, 0, 'in sync');
    const p = join(project, 'design-system/tokens.json');
    writeFileSync(p, readFileSync(p, 'utf8').replace('#2d1d9d', '#ff0066'));
    eq(run('sync-tokens.mjs', '--check').status, 1, 'stale');
    eq(run('sync-tokens.mjs').status, 0, 'regenerate');
    has(out(), '--color-primary-500: #ff0066;');
    eq(run('sync-tokens.mjs', '--check').status, 0, 'in sync again');
  });

  test('validate-ds passes on valid tokens', () => {
    const r = run('validate-ds.mjs'); eq(r.status, 0, `exit (${r.stdout}${r.stderr})`);
  });

  test('validate-ds rejects duplicate token names', () => {
    const p = join(project, 'design-system/tokens.json');
    const t = JSON.parse(readFileSync(p, 'utf8'));
    t.spacing.tokens.push({ name: 'primary-500', value: '4px', usage: 'dup' });
    writeFileSync(p, JSON.stringify(t));
    const r = run('validate-ds.mjs'); eq(r.status, 1, 'exit');
    has(r.stderr, 'duplicate token name: primary-500');
  });

  test('validate-ds rejects an alias to a missing token', () => {
    const p = join(project, 'design-system/tokens.json');
    const t = JSON.parse(readFileSync(p, 'utf8'));
    t.spacing.tokens.pop();
    t.color.tokens.push({ name: 'broken', value: { light: '{nope}' }, usage: 'bad alias' });
    writeFileSync(p, JSON.stringify(t));
    const r = run('validate-ds.mjs'); eq(r.status, 1, 'exit');
    has(r.stderr, 'alias of missing token: broken -> nope');
  });

  // ---------- no-Figma design system: generator and starter ----------
  const gen = (...a) => spawnSync(process.execPath, [join(scriptsDir, 'generate-tokens.mjs'), ...a], { cwd: project, encoding: 'utf8' });
  const fresh = (name) => { const d = join(project, name); mkdirSync(d, { recursive: true }); return d; };
  const inDir = (dir, script, ...a) => spawnSync(process.execPath, [join(scriptsDir, script), ...a], { cwd: dir, encoding: 'utf8' });

  test('generate-tokens with no arguments writes a valid, contrast-clean design system', () => {
    const dir = fresh('gen-defaults');
    const r = inDir(dir, 'generate-tokens.mjs'); eq(r.status, 0, `exit (${r.stderr})`);
    has(r.stdout, 'brand #2563eb'); has(r.stdout, 'themes light');
    const v = inDir(dir, 'validate-ds.mjs'); eq(v.status, 0, `validate (${v.stdout}${v.stderr})`);
    has(v.stdout, '0 error(s), 0 warning(s)');
    const t = JSON.parse(readFileSync(join(dir, 'design-system/tokens.json'), 'utf8'));
    eq(t.name, 'My Product', 'default name'); eq(t.color.themes.length, 1, 'light only by default');
    ok(t.color.tokens.some((x) => x.name === 'action-primary') && t.color.tokens.some((x) => x.name === 'status-error-text'), 'semantic tokens present');
  });

  test('generate-tokens output syncs to Tailwind and passes the drift check', () => {
    const dir = join(project, 'gen-defaults');
    eq(inDir(dir, 'sync-tokens.mjs').status, 0, 'sync');
    eq(inDir(dir, 'sync-tokens.mjs', '--check').status, 0, 'check');
    const css = readFileSync(join(dir, 'src/styles/design-tokens.generated.css'), 'utf8');
    has(css, '--color-action-primary: var(--color-primary-');
    has(css, '@utility text-h1 {');
  });

  test('generated palettes meet contrast in light and dark for very different brand colors', () => {
    const brands = ['#facc15', '#ffffff', '#000000', '#e11d48', '#16a34a', '#6b7280', '#7c3aed'];
    for (const [i, brand] of brands.entries()) {
      const dir = fresh(`gen-brand-${i}`);
      const r = inDir(dir, 'generate-tokens.mjs', '--primary', brand, '--themes', 'light,dark', '--neutral', i % 2 ? 'none' : 'auto'); eq(r.status, 0, `${brand} exit (${r.stderr})`);
      const v = inDir(dir, 'validate-ds.mjs'); eq(v.status, 0, `${brand} validate (${v.stdout}${v.stderr})`);
    }
  });

  test('generate-tokens reports a darkened brand color and supports every font and radius preset', () => {
    const dir = fresh('gen-yellow');
    has(inDir(dir, 'generate-tokens.mjs', '--primary', '#facc15').stdout, 'darkened to');
    for (const f of ['system', 'inter', 'outfit-inter', 'manrope-inter', 'dm-sans', 'fraunces-inter']) {
      for (const rad of ['sharp', 'soft', 'round']) {
        const d = fresh(`gen-p-${f}-${rad}`);
        eq(inDir(d, 'generate-tokens.mjs', '--fonts', f, '--radius', rad).status, 0, `${f}/${rad}`);
      }
    }
  });

  test('generate-tokens refuses to overwrite and rejects bad input with a clear message', () => {
    const dir = join(project, 'gen-defaults');
    const again = inDir(dir, 'generate-tokens.mjs'); eq(again.status, 1, 'overwrite refused'); has(again.stderr, '--force');
    eq(inDir(dir, 'generate-tokens.mjs', '--force', '--name', 'Renamed').status, 0, '--force overwrites');
    ok(JSON.parse(readFileSync(join(dir, 'design-system/tokens.json'), 'utf8')).name === 'Renamed', 'name updated');
    const bad = inDir(fresh('gen-bad'), 'generate-tokens.mjs', '--primary', 'blue'); eq(bad.status, 1); has(bad.stderr, 'invalid hex color');
    has(inDir(fresh('gen-bad2'), 'generate-tokens.mjs', '--fonts', 'comic').stderr, 'unknown --fonts');
    has(inDir(fresh('gen-bad3'), 'generate-tokens.mjs', '--themes', 'dark').stderr, '--themes must be');
  });

  test('install-starter installs components, cover and README with no placeholders left', () => {
    const dir = fresh('gen-starter');
    eq(inDir(dir, 'generate-tokens.mjs', '--name', 'Northwind Logistics Portal', '--fonts', 'outfit-inter', '--themes', 'light,dark').status, 0);
    const r = inDir(dir, 'install-starter.mjs'); eq(r.status, 0, `exit (${r.stderr})`);
    for (const c of ['Button', 'Input', 'Badge', 'Card', 'Toast', 'Tabs']) ok(existsSync(join(dir, `design-system/components/${c}/preview.html`)) && existsSync(join(dir, `design-system/components/${c}/README.md`)), `${c} installed`);
    ok(existsSync(join(dir, 'design-system/components/Cover/preview.html')), 'cover installed');
    ok(!existsSync(join(dir, 'design-system/components/Cover/README.md')), 'cover has no README');
    const all = [...['Button', 'Cover'].map((c) => readFileSync(join(dir, `design-system/components/${c}/preview.html`), 'utf8')), readFileSync(join(dir, 'design-system/README.md'), 'utf8')].join('\n');
    ok(!all.includes('{{'), 'no placeholders left');
    has(all, 'fonts.googleapis.com'); has(all, 'Northwind<br>Logistics Portal'); has(all, 'Light and dark themes are defined');
    const v = inDir(dir, 'validate-ds.mjs'); eq(v.status, 0, `validate (${v.stdout}${v.stderr})`);
  });

  test('install-starter keeps existing files unless --force and drops the font link for system fonts', () => {
    const dir = fresh('gen-starter2');
    inDir(dir, 'generate-tokens.mjs', '--fonts', 'system');
    inDir(dir, 'install-starter.mjs');
    ok(!readFileSync(join(dir, 'design-system/components/Button/preview.html'), 'utf8').includes('googleapis'), 'no font link for system fonts');
    const p = join(dir, 'design-system/README.md');
    writeFileSync(p, 'custom readme');
    const r = inDir(dir, 'install-starter.mjs'); has(r.stdout, '0 file(s) written');
    eq(readFileSync(p, 'utf8'), 'custom readme', 'kept');
    inDir(dir, 'install-starter.mjs', '--force');
    ok(readFileSync(p, 'utf8') !== 'custom readme', '--force overwrote');
    eq(inDir(fresh('gen-empty'), 'install-starter.mjs').status, 1, 'needs tokens.json');
  });

  // ---------- shadcn bridge ----------
  const bridgePath = join(scriptsDir, '../../design-system-components/scripts/shadcn-bridge.mjs');
  const bridge = await import(pathToFileURL(bridgePath).href);
  const { generateTokens } = await import(pathToFileURL(join(scriptsDir, 'generate-tokens.mjs')).href);
  const reactCss = readFileSync(join(root, 'tests/fixtures/shadcn/react-init.css'), 'utf8');
  const vueCss = readFileSync(join(root, 'tests/fixtures/shadcn/vue-init.css'), 'utf8');
  const br = (dir, ...a) => spawnSync(process.execPath, [bridgePath, ...a], { cwd: dir, encoding: 'utf8' });
  const shadcnProject = (name, css = reactCss, gen = ['--themes', 'light,dark']) => {
    const d = fresh(name);
    inDir(d, 'generate-tokens.mjs', ...gen);
    writeFileSync(join(d, 'components.json'), JSON.stringify({ tailwind: { css: 'src/index.css' } }));
    mkdirSync(join(d, 'src'), { recursive: true }); writeFileSync(join(d, 'src/index.css'), css);
    return d;
  };
  const varOf = (css, name, scope = ':root') => new RegExp(`${scope.replace(/[[\]"]/g, '\\$&')} \\{[^}]*--${name}: ([^;]+);`).exec(css)?.[1];

  test('bridge: maps shadcn variables to the resolved semantic tokens, per theme', () => {
    const { tokens } = generateTokens({ primary: '#2563eb', themes: 'light,dark' });
    const b = bridge.buildBridge(tokens);
    eq(b.problems.length, 0, b.problems.join('; '));
    const hexOf = (name, theme) => bridge.makeResolver(tokens).color(name, theme);
    eq(varOf(b.css, 'primary'), hexOf('action-primary', 'light'), 'light primary');
    eq(varOf(b.css, 'background', '[data-theme="dark"]'), hexOf('surface', 'dark'), 'dark background');
    eq(varOf(b.css, 'muted-foreground'), hexOf('text-muted', 'light'), 'muted foreground');
    has(b.css, '@custom-variant dark (&:is([data-theme="dark"], [data-theme="dark"] *));');
    ok(varOf(b.css, 'chart-1') && varOf(b.css, 'chart-5'), 'chart colors');
    eq(bridge.buildBridge(generateTokens({ themes: 'light' }).tokens).dark, false, 'no dark block without a dark theme');
  });

  test('bridge: radius and shadow scales follow the design-system tokens', () => {
    const { tokens } = generateTokens({ radius: 'soft' }); // 4, 8, 12, 20
    const css = bridge.buildBridge(tokens).css;
    has(css, '--radius-sm: 4px;'); has(css, '--radius-md: 8px;'); has(css, '--radius-lg: 12px;'); has(css, '--radius-xl: 20px;'); has(css, '--radius-2xl: 28px;');
    has(css, '--radius: 12px;'); has(css, '--shadow-md: 0px 4px 12px'); has(css, '--breakpoint-2xl: 1536px;');
    has(css, `--font-sans: ${tokens.type.families.sans};`);
  });

  test('bridge: every shadcn contrast pair passes for very different brand colors in both themes', () => {
    for (const brand of ['#facc15', '#ffffff', '#000000', '#e11d48', '#16a34a', '#6b7280', '#7c3aed', '#0ea5e9']) {
      const b = bridge.buildBridge(generateTokens({ primary: brand, themes: 'light,dark' }).tokens);
      eq(b.problems.join('; '), '', `${brand} problems`);
      ok(b.report.length >= 24 && b.report.every((r) => r.ok), `${brand}: ${b.report.filter((r) => !r.ok).map((r) => r.pair).join(', ')}`);
    }
  });

  test('bridge: applies after the CLI output without touching it, is idempotent, and strips the preset font', () => {
    const b = bridge.buildBridge(generateTokens({ themes: 'light,dark' }).tokens);
    const tokens = generateTokens({ themes: 'light,dark' }).tokens;
    for (const [name, css, fontLine] of [['react', reactCss, '@fontsource-variable/geist'], ['vue', vueCss, 'fonts.googleapis.com']]) {
      const once = bridge.applyBridge(css, b.css, { fonts: bridge.tokenFonts(tokens) });
      ok(!once.text.includes(fontLine) && once.removed.length === 1, `${name}: preset font import removed`);
      for (const kept of ['@import "tailwindcss";', '@import "tw-animate-css";', '.dark {', '@theme inline {', '@layer base {']) has(once.text, kept);
      ok(once.text.indexOf('ds-shadcn-bridge:begin') > once.text.indexOf('@layer base {'), `${name}: bridge comes after the CLI blocks so it wins`);
      eq(once.text.endsWith(bridge.END + '\n'), true, `${name}: ends with the bridge`);
      const twice = bridge.applyBridge(once.text, b.css, { fonts: bridge.tokenFonts(tokens) });
      eq(twice.text, once.text, `${name}: idempotent`); eq(twice.removed.length, 0, `${name}: nothing more to remove`);
    }
  });

  test('bridge: keeps a preset font import when the design system actually uses that family', () => {
    const { tokens } = generateTokens({});
    tokens.type.families.sans = '"Geist", system-ui, sans-serif';
    const fonts = bridge.tokenFonts(tokens);
    ok(fonts.has('geist'), 'family parsed from the stack');
    eq(bridge.applyBridge(reactCss, 'X', { fonts }).removed.length, 0, 'fontsource import kept');
    eq(bridge.applyBridge(vueCss, 'X', { fonts }).removed.length, 0, 'google fonts import kept');
    ok(bridge.applyBridge(reactCss, 'X', { keepFont: true }).text.includes('@fontsource-variable/geist'), '--keep-font');
    eq(bridge.stripPresetFonts('@import url("https://fonts.googleapis.com/css2?family=DM+Sans:wght@400");\n@import "tailwindcss";\n', new Set(['dm-sans'])).removed.length, 0, 'multi-word family names match');
  });

  test('bridge CLI: dry run needs no project, incomplete tokens exit 2, check flags drift until applied', () => {
    const d = fresh('bridge-cli'); inDir(d, 'generate-tokens.mjs', '--themes', 'light,dark');
    const dry = br(d, '--dry-run'); eq(dry.status, 0, dry.stderr); has(dry.stdout, '--primary'); has(dry.stdout, 'meet WCAG AA');
    eq(br(d, '--check').status, 1, 'no components.json yet'); has(br(d, '').stderr, 'shadcn init');
    writeFileSync(join(d, 'components.json'), JSON.stringify({ tailwind: { css: 'src/app/globals.css' } }));
    mkdirSync(join(d, 'src/app'), { recursive: true }); writeFileSync(join(d, 'src/app/globals.css'), reactCss);
    const chk = br(d, '--check'); eq(chk.status, 1); has(chk.stderr, 'bridge is missing or out of date');
    const run1 = br(d); eq(run1.status, 0, run1.stderr); has(run1.stdout, 'light and dark themes'); has(run1.stdout, 'removed preset font import'); has(run1.stdout, 'shadcn add');
    eq(br(d, '--check').status, 0, 'in sync after applying');
    writeFileSync(join(d, 'src/app/globals.css'), readFileSync(join(d, 'src/app/globals.css'), 'utf8').replace('@import "tw-animate-css";', '@import "tw-animate-css";\n@import "@fontsource-variable/geist";'));
    eq(br(d, '--check').status, 1, 'a re-added preset font import is drift');
    const t = join(d, 'design-system/tokens.json'); const bad = JSON.parse(readFileSync(t, 'utf8')); bad.color.tokens = bad.color.tokens.filter((x) => x.name !== 'border-focus'); writeFileSync(t, JSON.stringify(bad));
    const miss = br(d, '--dry-run'); eq(miss.status, 2); has(miss.stderr, 'border-focus');
    eq(br(d).status, 2, 'applying with missing tokens is refused');
  });

  test('bridge CLI: honors --css, --tokens and design-system.config.json', () => {
    const d = shadcnProject('bridge-config', vueCss);
    writeFileSync(join(d, 'design-system.config.json'), JSON.stringify({ tokens: 'design-system/tokens.json' }));
    rmSync(join(d, 'components.json'));
    eq(br(d).status, 1, 'needs a css file');
    const r = br(d, '--css', 'src/index.css'); eq(r.status, 0, r.stderr);
    has(readFileSync(join(d, 'src/index.css'), 'utf8'), 'ds-shadcn-bridge:begin');
    eq(br(d, '--css', 'src/index.css', '--tokens', 'design-system/tokens.json', '--check').status, 0);
  });
} finally {
  rmSync(project, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
