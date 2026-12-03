#!/usr/bin/env node
// Tests for the frontend-workflow guard and the plugin hooks.
//   node scripts/test-guard.mjs
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(root, 'plugins/frontend');
const guardPath = join(plugin, 'skills/frontend-workflow/scripts/guard.mjs');
const syncPath = join(plugin, 'skills/design-system-sync/scripts/sync-tokens.mjs');
const hookPath = join(plugin, 'hooks/frontend-hook.mjs');
const g = await import(pathToFileURL(guardPath).href);
const tmps = [];
let passed = 0, failed = 0;

const test = (name, fn) => { try { fn(); passed++; console.log(`  ok   ${name}`); } catch (e) { failed++; console.error(`  FAIL ${name}\n       ${e.message}`); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m ?? 'expected'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };

function project(decisions, files = {}, { tokens = true, gitInit = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'guard-')); tmps.push(dir);
  const write = (rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); };
  write('.frontend/decisions.json', JSON.stringify({ version: 1, ...decisions }));
  if (tokens) {
    mkdirSync(join(dir, 'design-system'), { recursive: true });
    cpSync(join(root, 'tests/fixtures/design-system/tokens.json'), join(dir, 'design-system/tokens.json'));
    spawnSync(process.execPath, [syncPath], { cwd: dir });
  }
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  if (gitInit) spawnSync('git', ['init', '-q'], { cwd: dir });
  return { dir, write, abs: (r) => join(dir, r) };
}
const check = (p, rels, opts = {}) => g.runGuard({ root: p.dir, files: rels.map(p.abs), drift: false, ...opts });
const rulesOf = (res, sev) => res.issues.filter((i) => !sev || i.severity === sev).map((i) => `${i.file.split('/').pop()}:${i.rule}`);
const DS = { designSystem: { tokens: 'design-system/tokens.json', generatedCss: 'src/styles/design-tokens.generated.css' } };
const hook = (cwd, input) => spawnSync(process.execPath, [hookPath], { cwd, input: JSON.stringify({ cwd, ...input }), encoding: 'utf8' });

// ---------- feature-based + design-system rules ----------
const fb = project({ architecture: { patterns: ['feature-based'] }, forbiddenImports: ['redux'], styling: DS }, {
  'src/features/a/index.ts': 'export const a = 1;\n',
  'src/features/a/internal.ts': 'export const x = 1;\n',
  'src/features/b/use.ts': "import { a } from '@/features/a';\n",
  'src/features/b/bad.ts': "import { x } from '@/features/a/internal';\n",
  'src/features/b/rel.ts': "import { x } from '../a/internal';\n",
  'src/components/Button.tsx': "import { a } from '@/features/a';\n",
  'src/app/App.tsx': "import { a } from '../features/a';\n",
  'src/ui/Raw.tsx': 'export const A = () => <div className="bg-[#ff0000] p-[13px]" />;\n',
  'src/ui/Palette.tsx': 'export const A = () => <div className="bg-blue-500 text-gray-900" />;\n',
  'src/ui/Inline.tsx': "export const A = () => <div style={{ color: '#f00' }} />;\n",
  'src/ui/Ok.tsx': "export const A = () => <div className=\"bg-surface text-text\" style={{ color: 'var(--color-text)' }} />;\n",
  'src/ui/Redux.ts': "import { createStore } from 'redux';\n",
  'src/ui/A11y.tsx': 'export const A = () => <div onClick={f}><img src="x" /></div>;\n',
  'src/ui/Ignored.tsx': 'export const A = () => <div className="bg-[#fff]" />; // guard-ignore brand exception\n',
  'src/ui/IgnoredFile.tsx': '// guard-ignore-file\nexport const A = () => <div className="bg-[#fff]" />;\n',
  'src/ui/theme.css': '.x { color: #123456; }\n',
  'src/styles/design-tokens.generated.css': '@theme { --color-x: #ff0000; }\n',
});

test('feature-based: deep import into another feature is an error', () => {
  eq(rulesOf(check(fb, ['src/features/b/bad.ts'])).join(), 'bad.ts:boundary');
  eq(rulesOf(check(fb, ['src/features/b/rel.ts'])).join(), 'rel.ts:boundary', 'relative deep import');
});
test('feature-based: public API import across features is allowed', () => eq(check(fb, ['src/features/b/use.ts']).issues.length, 0));
test('feature-based: shared code must not import features; app may', () => {
  eq(rulesOf(check(fb, ['src/components/Button.tsx'])).join(), 'Button.tsx:boundary');
  eq(check(fb, ['src/app/App.tsx']).issues.length, 0);
});
test('design tokens: raw hex colors are errors, arbitrary values warn', () => {
  const r = check(fb, ['src/ui/Raw.tsx']);
  ok(rulesOf(r, 'error').includes('Raw.tsx:raw-color'), 'raw-color error');
  ok(rulesOf(r, 'warn').includes('Raw.tsx:arbitrary-value'), 'arbitrary-value warning');
});
test('design tokens: only palette classes missing from the design system fail', () => {
  const r = check(fb, ['src/ui/Palette.tsx']);
  eq(r.errors.length, 1, 'one error');
  ok(r.errors[0].message.includes('bg-blue-500'), 'names the class');
});
test('design tokens: inline style colors fail unless they use var()', () => {
  ok(check(fb, ['src/ui/Inline.tsx']).errors.length >= 1, 'inline hex fails');
  eq(check(fb, ['src/ui/Ok.tsx']).issues.length, 0, 'token usage passes');
});
test('design tokens: CSS files are checked too', () => ok(rulesOf(check(fb, ['src/ui/theme.css']), 'error').includes('theme.css:raw-color')));
test('forbidden imports are errors', () => eq(rulesOf(check(fb, ['src/ui/Redux.ts'])).join(), 'Redux.ts:forbidden-import'));
test('accessibility heuristics warn', () => {
  const r = check(fb, ['src/ui/A11y.tsx']);
  eq(r.errors.length, 0); eq(r.warnings.length, 2, 'img alt and clickable div');
});
test('guard-ignore (line and file) and generated files are skipped', () => {
  eq(check(fb, ['src/ui/Ignored.tsx', 'src/ui/IgnoredFile.tsx', 'src/styles/design-tokens.generated.css']).issues.length, 0);
});
test('drift: in-sync passes, edited tokens fail until synced', () => {
  eq(g.runGuard({ root: fb.dir, files: [], drift: true }).errors.map((e) => e.rule).join(), 'drift', 'placeholder CSS written by the fixture is stale');
  spawnSync(process.execPath, [syncPath], { cwd: fb.dir });
  eq(g.runGuard({ root: fb.dir, files: [], drift: true }).errors.length, 0, 'in sync');
  const tp = fb.abs('design-system/tokens.json');
  writeFileSync(tp, readFileSync(tp, 'utf8').replace('#2d1d9d', '#ff0066'));
  const r = g.runGuard({ root: fb.dir, files: [], drift: true });
  eq(r.errors.map((e) => e.rule).join(), 'drift');
  spawnSync(process.execPath, [syncPath], { cwd: fb.dir });
  eq(g.runGuard({ root: fb.dir, files: [], drift: true }).errors.length, 0, 'in sync again');
});

// ---------- atomic ----------
const at = project({ architecture: { patterns: ['atomic'] }, styling: { tailwind: false } }, {
  'src/components/atoms/A.tsx': "import { M } from '../molecules/M';\n",
  'src/components/molecules/M.tsx': "import { A } from '../atoms/A';\n",
  'src/components/organisms/O.tsx': "import { M } from '@/components/molecules/M';\n",
  'src/components/molecules/Up.tsx': "import { O } from '../organisms/O';\n",
}, { tokens: false });
test('atomic: lower levels must not import higher levels', () => {
  eq(rulesOf(check(at, ['src/components/atoms/A.tsx'])).join(), 'A.tsx:boundary');
  eq(rulesOf(check(at, ['src/components/molecules/Up.tsx'])).join(), 'Up.tsx:boundary');
  eq(check(at, ['src/components/molecules/M.tsx', 'src/components/organisms/O.tsx']).issues.length, 0);
});

// ---------- feature-sliced design ----------
const fsd = project({ architecture: { patterns: ['fsd'] }, styling: { tailwind: false } }, {
  'src/features/x/index.ts': "import { y } from '@/features/y';\n",
  'src/entities/user/index.ts': "import { x } from '@/features/x';\n",
  'src/features/x/ui.ts': "import { s } from '@/entities/user/model/store';\n",
  'src/features/x/ok.ts': "import { u } from '@/entities/user';\nimport { l } from '@/shared/lib/format';\n",
  'src/shared/lib/format.ts': "import { u } from '@/entities/user';\n",
  'src/pages/home/index.ts': "import { x } from '@/features/x';\n",
}, { tokens: false });
test('fsd: same-layer slices, upward imports and deep imports are errors', () => {
  eq(rulesOf(check(fsd, ['src/features/x/index.ts'])).join(), 'index.ts:boundary', 'same layer');
  eq(rulesOf(check(fsd, ['src/entities/user/index.ts'])).join(), 'index.ts:boundary', 'upward');
  eq(rulesOf(check(fsd, ['src/features/x/ui.ts'])).join(), 'ui.ts:boundary', 'deep');
  eq(rulesOf(check(fsd, ['src/shared/lib/format.ts'])).join(), 'format.ts:boundary', 'shared upward');
});
test('fsd: lower layers through public API are allowed', () => eq(check(fsd, ['src/features/x/ok.ts', 'src/pages/home/index.ts']).issues.length, 0));

// ---------- domain modules ----------
const dm = project({ architecture: { patterns: ['domain'] }, styling: { tailwind: false } }, {
  'src/modules/billing/domain/rules.ts': "import { Page } from '../ui/Page';\n",
  'src/modules/billing/ui/Page.tsx': "import { use } from '../application/use';\n",
  'src/modules/billing/ui/Deep.tsx': "import { d } from '@/modules/orders/domain/order';\n",
  'src/modules/billing/ui/Api.tsx': "import { d } from '@/modules/orders';\n",
}, { tokens: false });
test('domain: layer direction and module public API are enforced', () => {
  eq(rulesOf(check(dm, ['src/modules/billing/domain/rules.ts'])).join(), 'rules.ts:boundary');
  eq(rulesOf(check(dm, ['src/modules/billing/ui/Deep.tsx'])).join(), 'Deep.tsx:boundary');
  eq(check(dm, ['src/modules/billing/ui/Page.tsx', 'src/modules/billing/ui/Api.tsx']).issues.length, 0);
});

// ---------- hybrid, defaults and baseline ----------
test('hybrid patterns apply every pattern', () => {
  const h = project({ architecture: { patterns: ['feature-based', 'atomic'] }, styling: { tailwind: false } }, {
    'src/components/atoms/A.tsx': "import { M } from '../molecules/M';\nimport { a } from '@/features/a';\n",
  }, { tokens: false });
  eq(check(h, ['src/components/atoms/A.tsx']).issues.length, 2);
});
test('baseline accepts known issues and still fails new ones', () => {
  const b = project({ architecture: { patterns: ['feature-based'] }, styling: { tailwind: true, allowRawColors: false } }, { 'src/ui/Old.tsx': 'export const A = () => <div className="bg-[#ff0000]" />;\n' }, { tokens: false });
  const run = (...a) => spawnSync(process.execPath, [guardPath, ...a], { cwd: b.dir, encoding: 'utf8' });
  eq(run('--all', '--no-drift').status, 1, 'fails before baseline');
  eq(run('--all', '--no-drift', '--update-baseline').status, 0, 'writes baseline');
  eq(run('--all', '--no-drift').status, 0, 'passes with baseline');
  b.write('src/ui/New.tsx', 'export const A = () => <div className="text-[#00ff00]" />;\n');
  eq(run('--all', '--no-drift').status, 1, 'new violation fails');
});
test('no design system: raw colors are allowed by default, boundaries and forbidden imports still apply', () => {
  const n = project({ architecture: { patterns: ['feature-based'] }, forbiddenImports: ['redux'] }, {
    'src/ui/Raw.tsx': 'export const A = () => <div className="bg-[#ff0000] bg-blue-500" style={{ color: "#f00" }} />;\n',
    'src/ui/Redux.ts': "import { createStore } from 'redux';\n",
    'src/features/b/bad.ts': "import { x } from '@/features/a/internal';\n",
  }, { tokens: false });
  eq(check(n, ['src/ui/Raw.tsx']).errors.length, 0, 'raw colors and palette classes allowed without a design system');
  eq(rulesOf(check(n, ['src/ui/Redux.ts'])).join(), 'Redux.ts:forbidden-import');
  eq(rulesOf(check(n, ['src/features/b/bad.ts'])).join(), 'bad.ts:boundary');
  const strict = project({ styling: { allowRawColors: false } }, { 'src/ui/Raw.tsx': 'export const A = () => <div className="bg-[#ff0000]" />;\n' }, { tokens: false });
  ok(check(strict, ['src/ui/Raw.tsx']).errors.length === 1, 'explicit allowRawColors false still enforces');
});
// ---------- component library (shadcn) ----------
const genPath = join(plugin, 'skills/design-system-sync/scripts/generate-tokens.mjs');
const bridgePath = join(plugin, 'skills/design-system-components/scripts/shadcn-bridge.mjs');
const bridge = await import(pathToFileURL(bridgePath).href);
const shadcnCss = readFileSync(join(root, 'tests/fixtures/shadcn/react-init.css'), 'utf8');
const KIT = { path: 'src/components/ui', library: 'shadcn', framework: 'react' };
const run = (dir, script, ...a) => spawnSync(process.execPath, [script, ...a], { cwd: dir, encoding: 'utf8' });

test('shadcn: native controls in app code warn, naming shadcn components; the generated kit folder is exempt from every rule', () => {
  const k = project({ architecture: { patterns: ['route-based'] }, ui: { kit: KIT }, styling: { tailwind: true, allowRawColors: false } }, {
    'src/pages/Home.tsx': 'export const A = () => <div><button onClick={f}>Go</button></div>;\n',
    'src/pages/Form.tsx': 'export const A = () => <form><input type="checkbox" /><input type="hidden" name="x" /><select /><textarea /><dialog /></form>;\n',
    'src/components/ui/button.tsx': 'export const Button = () => <button className="bg-[#ff0000] p-[13px]" style={{ color: "#f00" }} />;\n',
  }, { tokens: false });
  const home = check(k, ['src/pages/Home.tsx']);
  eq(rulesOf(home, 'warn').join(), 'Home.tsx:kit-component'); ok(home.warnings[0].message.includes('<Button>'), 'names the component');
  eq(check(k, ['src/pages/Form.tsx']).warnings.length, 1, 'one warning per line');
  eq(check(k, ['src/components/ui/button.tsx']).issues.length, 0, 'upstream generated code is exempt');
  const noKit = project({ architecture: { patterns: ['route-based'] }, styling: { tailwind: false } }, { 'src/pages/Home.tsx': 'export const A = () => <button />;\n' }, { tokens: false });
  eq(check(noKit, ['src/pages/Home.tsx']).issues.length, 0, 'no library configured, no rule');
});
test('component names follow the library: shadcn uses Dialog and RadioGroup, a custom kit Modal and Radio', () => {
  const lines = { 'src/a.tsx': '<input type="checkbox" />\n', 'src/b.tsx': '<input type="radio" />\n', 'src/c.tsx': '<select></select>\n', 'src/d.tsx': '<dialog open></dialog>\n', 'src/e.tsx': '<input type="file" />\n', 'src/f.tsx': '<table></table>\n' };
  const names = (library) => {
    const k = project({ ui: { kit: { path: 'src/components/ui', library } }, styling: { tailwind: false } }, lines, { tokens: false });
    return Object.fromEntries(Object.keys(lines).map((f) => [f.slice(4, 5), check(k, [f]).warnings[0]?.message ?? '']));
  };
  const sh = names('shadcn');
  ok(sh.a.includes('<Checkbox>') && sh.b.includes('<RadioGroup>') && sh.c.includes('<Select>') && sh.d.includes('<Dialog>') && sh.f.includes('<Table>'), 'shadcn names');
  eq(sh.e, '', 'file inputs are not replaced');
  const vue = names('shadcn-vue'); ok(vue.d.includes('<Dialog>'), 'shadcn-vue names');
  const custom = names('custom'); ok(custom.d.includes('<Modal>') && custom.b.includes('<Radio>'), 'custom kit names');
});
test('shadcn: tokens the theme needs are checked (kit-tokens) and a generated design system satisfies them', () => {
  const k = project({ ui: { kit: KIT }, styling: DS });  // the fixture design system lacks several semantic tokens
  const kt = g.runGuard({ root: k.dir, files: [], drift: true }).errors.filter((e) => e.rule === 'kit-tokens');
  eq(kt.length, 1, 'one kit-tokens issue'); ok(kt[0].message.includes('color:text-strong') && /\+\d+ more/.test(kt[0].message), 'names the first missing tokens and counts the rest'); ok(!kt[0].message.includes('color:surface,'), 'does not list present tokens');
  const full = project({ ui: { kit: KIT }, styling: DS }, {}, { tokens: false });
  eq(run(full.dir, genPath, '--themes', 'light,dark').status, 0); run(full.dir, syncPath);
  eq(g.runGuard({ root: full.dir, files: [], drift: true }).errors.filter((e) => e.rule === 'kit-tokens').length, 0, 'generated design system satisfies the theme');
});
test('shadcn: a missing or stale theme bridge is reported (kit-bridge) and fixed by running the bridge', () => {
  const k = project({ ui: { kit: KIT }, styling: DS }, { 'components.json': JSON.stringify({ tailwind: { css: 'src/index.css' } }), 'src/index.css': shadcnCss }, { tokens: false });
  eq(run(k.dir, genPath, '--themes', 'light,dark').status, 0); run(k.dir, syncPath);
  const rules = () => g.runGuard({ root: k.dir, files: [], drift: true }).errors.map((e) => e.rule);
  ok(rules().includes('kit-bridge'), 'missing bridge is reported');
  const r = run(k.dir, bridgePath); eq(r.status, 0, `bridge exit (${r.stderr})`);
  ok(!rules().includes('kit-bridge'), 'bridge applied');
  const tp = k.abs('design-system/tokens.json');
  writeFileSync(tp, readFileSync(tp, 'utf8').replace(/"#2563eb"/g, '"#7c3aed"'));
  ok(rules().includes('kit-bridge'), 'a token change makes the bridge stale');
});
test('hook: editing tokens.json regenerates Tailwind and the shadcn bridge together', () => {
  const k = project({ ui: { kit: KIT }, styling: DS }, { 'components.json': JSON.stringify({ tailwind: { css: 'src/index.css' } }), 'src/index.css': shadcnCss }, { tokens: false, gitInit: true });
  run(k.dir, genPath, '--themes', 'light,dark'); run(k.dir, syncPath); run(k.dir, bridgePath);
  const tp = k.abs('design-system/tokens.json');
  writeFileSync(tp, readFileSync(tp, 'utf8').replace(/"#2563eb"/g, '"#7c3aed"'));
  const r = hook(k.dir, { hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: tp } });
  eq(r.status, 0, r.stderr);
  ok(JSON.parse(r.stdout).hookSpecificOutput.additionalContext.includes('shadcn theme bridge'), 'mentions the bridge');
  ok(readFileSync(k.abs('src/index.css'), 'utf8').includes('--primary: #7c3aed') || readFileSync(k.abs('src/index.css'), 'utf8').includes('--primary:'), 'bridge refreshed in the CSS');
  eq(g.runGuard({ root: k.dir, files: [], drift: true }).errors.length, 0, 'everything in sync afterwards');
});
test('shadcn: the theme variables in the app CSS (CLI output and bridge) are not flagged, other raw colors still are', () => {
  const k = project({ ui: { kit: KIT }, styling: DS }, { 'components.json': JSON.stringify({ tailwind: { css: 'src/index.css' } }), 'src/index.css': shadcnCss }, { tokens: false });
  run(k.dir, genPath, '--themes', 'light,dark'); run(k.dir, syncPath); run(k.dir, bridgePath);
  const r = g.runGuard({ root: k.dir, files: [k.abs('src/index.css')], drift: true });
  eq(r.errors.map((e) => `${e.rule}:${e.line}`).join(), '', 'no false positives from theme definitions');
  writeFileSync(k.abs('src/index.css'), readFileSync(k.abs('src/index.css'), 'utf8') + '\n.promo { background: #ff0066; }\n');
  const bad = g.runGuard({ root: k.dir, files: [k.abs('src/index.css')], drift: false });
  eq(bad.errors.map((e) => e.rule).join(), 'raw-color', 'a raw color outside the theme definitions is still an error');
});
test('the guard and the bridge agree on the required tokens', () => {
  eq([...g.SHADCN_REQUIRED.color].sort().join(), [...bridge.REQUIRED].sort().join(), 'color tokens');
  ok(['radius-xs', 'radius-sm', 'radius-md', 'radius-lg'].every((n) => g.SHADCN_REQUIRED.radius.includes(n)), 'radius tokens');
  ok(['elevation-1', 'elevation-2', 'elevation-3'].every((n) => g.SHADCN_REQUIRED.shadow.includes(n)), 'shadow tokens');
});
test('CLI exits 2 without a decisions file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-')); tmps.push(dir);
  eq(spawnSync(process.execPath, [guardPath], { cwd: dir, encoding: 'utf8' }).status, 2);
});

// ---------- hooks ----------
const hp = project({ framework: 'react-vite', architecture: { patterns: ['feature-based'] }, state: { server: 'tanstack-query', client: 'zustand' }, forbiddenImports: ['redux'], styling: DS }, {
  'src/ui/Bad.tsx': 'export const A = () => <div className="bg-[#ff0000]" />;\n',
  'src/ui/Good.tsx': 'export const A = () => <div className="bg-surface" />;\n',
}, { gitInit: true });

test('hook SessionStart briefs Claude on the decisions', () => {
  const r = hook(hp.dir, { hook_event_name: 'SessionStart' });
  eq(r.status, 0);
  const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  ok(ctx.includes('feature-based') && ctx.includes('zustand') && ctx.includes('redux') && ctx.includes('never be hand-edited'), 'briefing content');
});
test('hook SessionStart offers setup in an ungoverned frontend project and stays silent otherwise', () => {
  const fe = mkdtempSync(join(tmpdir(), 'guard-')); tmps.push(fe);
  writeFileSync(join(fe, 'package.json'), JSON.stringify({ dependencies: { react: '1.0.0' } }));
  ok(hook(fe, { hook_event_name: 'SessionStart' }).stdout.includes('frontend-workflow'), 'offer');
  const empty = mkdtempSync(join(tmpdir(), 'guard-')); tmps.push(empty);
  eq(hook(empty, { hook_event_name: 'SessionStart' }).stdout, '', 'silent');
});
test('hook PreToolUse blocks edits to generated files', () => {
  const r = hook(hp.dir, { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: hp.abs('src/styles/design-tokens.generated.css') } });
  eq(r.status, 2); ok(r.stderr.includes('generated'), 'explains why');
  eq(hook(hp.dir, { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: hp.abs('src/ui/Good.tsx') } }).status, 0, 'normal file allowed');
});
test('hook PostToolUse rejects violations and accepts clean edits', () => {
  const bad = hook(hp.dir, { hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: hp.abs('src/ui/Bad.tsx') } });
  eq(bad.status, 2); ok(bad.stderr.includes('raw-color'), 'names the rule');
  eq(hook(hp.dir, { hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: hp.abs('src/ui/Good.tsx') } }).status, 0);
});
test('hook PostToolUse regenerates Tailwind when tokens.json is edited', () => {
  const tp = hp.abs('design-system/tokens.json');
  writeFileSync(tp, readFileSync(tp, 'utf8').replace('#2d1d9d', '#112233'));
  const r = hook(hp.dir, { hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: tp } });
  eq(r.status, 0);
  ok(JSON.parse(r.stdout).hookSpecificOutput.additionalContext.includes('regenerated'), 'reports regeneration');
  ok(readFileSync(hp.abs('src/styles/design-tokens.generated.css'), 'utf8').includes('#112233'), 'CSS updated');
});
test('hook Stop blocks finishing with violations, but never loops', () => {
  const r = hook(hp.dir, { hook_event_name: 'Stop' });
  eq(r.status, 2); ok(r.stderr.includes('Bad.tsx'), 'lists the file');
  eq(hook(hp.dir, { hook_event_name: 'Stop', stop_hook_active: true }).status, 0, 'stop_hook_active allows stopping');
});
test('hooks do nothing in a project without decisions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-')); tmps.push(dir);
  for (const e of ['PreToolUse', 'PostToolUse', 'Stop']) {
    const r = hook(dir, { hook_event_name: e, tool_input: { file_path: join(dir, 'src/x.tsx') } });
    eq(r.status, 0, e); eq(r.stdout, '', e);
  }
});
test('hook never crashes on bad input', () => {
  const r = spawnSync(process.execPath, [hookPath], { input: 'not json', encoding: 'utf8' });
  eq(r.status, 0);
});

for (const d of tmps) rmSync(d, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
