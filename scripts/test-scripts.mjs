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
} finally {
  rmSync(project, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
