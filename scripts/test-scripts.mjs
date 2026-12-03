#!/usr/bin/env node
// Tests for the design-system scripts shipped in the plugin, run against tests/fixtures.
//   node scripts/test-scripts.mjs
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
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
} finally {
  rmSync(project, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
