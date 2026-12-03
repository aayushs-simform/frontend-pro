#!/usr/bin/env node
// Tests for the design-first workflow: design.mjs (validator, approval) and the plugin hooks.
//   node scripts/test-design.mjs
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(root, 'plugins/frontend');
const designPath = join(plugin, 'skills/frontend-design/scripts/design.mjs');
const hookPath = join(plugin, 'hooks/frontend-hook.mjs');
const dz = await import(pathToFileURL(designPath).href);
const tmps = [];
let passed = 0, failed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log(`  ok   ${name}`); } catch (e) { failed++; console.error(`  FAIL ${name}\n       ${e.message}`); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m ?? 'expected'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };

const URL_ = 'https://claude.ai/artifact/abc123XYZ';
const board = (inner, w = 390) => `<x-dc data-props='{"$preview":{"width":${w}}}'><helmet><style>body{font-family:"Inter",system-ui,sans-serif}</style></helmet><main style="background:#ffffff;color:#21262e;padding:16px"><h1 style="font-family:Outfit">Entries</h1>${inner}</main></x-dc>\n`;
const GOOD = '<button style="height:44px;background:#2d1d9d;color:#ffffff">Add entry</button><label for="q">Search</label><input id="q" type="search">';
const canvas = (names, extra = {}, pageOf = () => undefined) => { let x = 0; return JSON.stringify({ v: 3, boards: Object.fromEntries(names.map((n) => { const w = n.includes('.mobile') ? 390 : n.includes('.tablet') ? 820 : 1440; const b = { x, y: 0, w, h: 800, ...(pageOf(n) ? { page: pageOf(n) } : {}) }; x += w + 80; return [n, b]; })), order: names, ...extra }); };
const NAMES = ['entries.mobile.dc.html', 'entries.tablet.dc.html', 'entries.desktop.dc.html'];

function project(decisions = null) {
  const dir = mkdtempSync(join(tmpdir(), 'design-')); tmps.push(dir);
  const write = (rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); };
  mkdirSync(join(dir, 'design-system'), { recursive: true });
  cpSync(join(root, 'tests/fixtures/design-system/tokens.json'), join(dir, 'design-system/tokens.json'));
  if (decisions) write('.frontend/decisions.json', JSON.stringify({ version: 1, srcDir: 'src', framework: 'react', architecture: { patterns: ['feature-based'] }, styling: { designSystem: { tokens: 'design-system/tokens.json' } }, ...decisions }));
  return { dir, write, abs: (r) => join(dir, r) };
}
function withDesign(p, { names = NAMES, inner = GOOD, scope = ['src/features/entries/**'], states = [] } = {}) {
  const m = { v: 1, slug: 'entries', title: 'Entries', artifact: URL_, status: 'draft', screens: [{ id: 'entries', title: 'Entries', states }], scope };
  p.write('design/entries/manifest.json', JSON.stringify(m, null, 2));
  p.write('design/entries/project/canvas.json', canvas(names));
  for (const n of names) p.write(`design/entries/project/${n}`, board(inner, n.includes('.mobile') ? 390 : n.includes('.tablet') ? 820 : 1440));
  return p;
}
const run = (p, ...args) => spawnSync(process.execPath, [designPath, ...args], { cwd: p.dir, encoding: 'utf8' });
const rules = (r) => r.errors.map((e) => e.rule);
const hook = (p, input) => spawnSync(process.execPath, [hookPath], { cwd: p.dir, input: JSON.stringify({ cwd: p.dir, ...input }), encoding: 'utf8' });
const approve = (p) => run(p, 'approve', 'entries', '--by', 'Sam', '--quote', 'looks good, build it');

console.log('validator');
test('a complete design validates', () => { const p = withDesign(project()); const r = dz.validateDesign(p.dir, 'entries', { complete: true }); eq(r.errors.length, 0, JSON.stringify(r.errors)); });
test('a missing breakpoint is an error', () => { const p = withDesign(project(), { names: NAMES.slice(0, 2) }); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('breakpoint-missing'), 'not reported'); });
test('a declared state without an artboard is an error', () => { const p = withDesign(project(), { states: ['empty'] }); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('state-missing'), 'not reported'); });
test('a state artboard satisfies a declared state', () => { const names = [...NAMES, 'entries.mobile.empty.dc.html']; const p = withDesign(project(), { names, states: ['empty'] }); eq(dz.validateDesign(p.dir, 'entries', { complete: true }).errors.length, 0); });
test('artboard width must match its breakpoint', () => { const p = withDesign(project()); p.write('design/entries/project/canvas.json', canvas(NAMES).replace('"w":390', '"w":900')); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('board-size'), 'not reported'); });
test('off-system color is an error', () => { const p = withDesign(project(), { inner: '<p style="color:#ff00aa">Hi</p>' }); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('off-system-color'), 'not reported'); });
test('off-system font is an error', () => { const p = withDesign(project(), { inner: '<p style="font-family:Comic Sans MS">Hi</p>' }); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('off-system-font'), 'not reported'); });
test('low contrast text is an error', () => { const p = withDesign(project(), { inner: '<p style="color:#a59ed5;background:#ffffff">Faint</p>' }); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('contrast'), 'not reported'); });
test('accessibility lint: image, icon button, unlabelled input, clickable div', () => {
  const p = withDesign(project(), { inner: '<img src="a.png"><button style="height:44px"></button><input type="text"><div role="button">x</div>' });
  const r = rules(dz.validateDesign(p.dir, 'entries', { complete: true }));
  for (const k of ['a11y-image', 'a11y-button', 'a11y-input', 'a11y-clickable']) ok(r.includes(k), `${k} missing from ${r}`);
});
test('lorem ipsum is an error', () => { const p = withDesign(project(), { inner: '<p>Lorem ipsum dolor sit amet</p>' }); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('placeholder-text'), 'not reported'); });
test('board names must carry a breakpoint', () => { const p = withDesign(project()); p.write('design/entries/project/other.dc.html', board(GOOD)); ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('board-name'), 'not reported'); });
test('a waived design needs no files', () => { const p = project(); p.write('design/x/manifest.json', JSON.stringify({ v: 1, slug: 'x', title: 'X', status: 'waived', scope: ['src/x/**'], waived: { by: 'Sam', at: new Date().toISOString(), quote: 'skip it' } })); eq(dz.validateDesign(p.dir, 'x', { complete: true }).errors.length, 0); });

console.log('organisation (pages as tabs)');
const PAGES = [{ id: 'admin', name: 'Admin', audience: 'Admin' }, { id: 'guest', name: 'Guest', audience: 'Guest' }];
const MNAMES = ['users.mobile.dc.html', 'users.tablet.dc.html', 'users.desktop.dc.html', 'menu.mobile.dc.html', 'menu.tablet.dc.html', 'menu.desktop.dc.html'];
function multi(p, { manifestPages = PAGES, canvasPages = PAGES, pageOf = (n) => (n.startsWith('users') ? 'admin' : 'guest'), screens } = {}) {
  const sc = screens ?? [{ id: 'users', title: 'Users', page: 'admin', states: [] }, { id: 'menu', title: 'Menu', page: 'guest', states: [] }];
  const m = { v: 1, slug: 'entries', title: 'Entries', artifact: URL_, status: 'draft', ...(manifestPages ? { pages: manifestPages } : {}), screens: sc, scope: ['src/features/entries/**'] };
  p.write('design/entries/manifest.json', JSON.stringify(m, null, 2));
  p.write('design/entries/project/canvas.json', canvas(MNAMES, canvasPages ? { pages: canvasPages.map(({ id, name }) => ({ id, name })) } : {}, pageOf));
  for (const n of MNAMES) p.write(`design/entries/project/${n}`, board(GOOD, n.includes('.mobile') ? 390 : n.includes('.tablet') ? 820 : 1440));
  return p;
}
test('two audiences on their own pages validate', () => { const r = dz.validateDesign(multi(project()).dir, 'entries', { complete: true }); eq(r.errors.length, 0, JSON.stringify(r.errors)); });
test('screens of different audiences need pages in the manifest', () => { const r = dz.validateDesign(multi(project(), { manifestPages: null }).dir, 'entries', { complete: true }); ok(rules(r).includes('manifest'), JSON.stringify(rules(r))); });
test('every screen must name its page', () => { const sc = [{ id: 'users', title: 'Users', states: [] }, { id: 'menu', title: 'Menu', page: 'guest', states: [] }]; ok(dz.validateDesign(multi(project(), { screens: sc }).dir, 'entries', { complete: true }).errors.some((e) => /needs a "page"/.test(e.message)), 'not reported'); });
test('the canvas must have a tab for each page', () => { ok(rules(dz.validateDesign(multi(project(), { canvasPages: [PAGES[0]] }).dir, 'entries', { complete: true })).includes('page-missing'), 'not reported'); });
test('boards must sit on their screen\'s page', () => { ok(rules(dz.validateDesign(multi(project(), { pageOf: () => 'admin' }).dir, 'entries', { complete: true })).includes('wrong-page'), 'not reported'); });
test('overlapping frames on a page are an error, other pages are not', () => {
  const p = project(); withDesign(p); const c = JSON.parse(readFileSync(p.abs('design/entries/project/canvas.json'), 'utf8'));
  c.boards['entries.tablet.dc.html'].x = 10; p.write('design/entries/project/canvas.json', JSON.stringify(c));
  ok(rules(dz.validateDesign(p.dir, 'entries', { complete: true })).includes('board-overlap'), 'not reported');
});
test('init accepts pages and screen@page', () => { const p = project(); eq(run(p, 'init', 'x', '--artifact', URL_, '--pages', 'admin:Admin,guest:Guest', '--screens', 'users@admin,menu@guest:empty', '--scope', 'src/x/**').status, 0); const m = dz.readManifest(p.dir, 'x'); eq(m.pages.length, 2); eq(m.screens[1].page, 'guest'); eq(m.screens[1].states[0], 'empty'); });

console.log('approval');
test('approve records a hash and the design is ready', () => { const p = withDesign(project()); eq(approve(p).status, 0); ok(dz.approvalState(p.dir, 'entries').ok, 'should hold'); });
test('approve refuses an invalid design', () => { const p = withDesign(project(), { names: NAMES.slice(0, 1) }); eq(approve(p).status, 1); });
test('approve needs the user\'s words', () => { const p = withDesign(project()); eq(run(p, 'approve', 'entries', '--by', 'Sam').status, 2); });
test('editing a design file invalidates the approval', () => { const p = withDesign(project()); approve(p); p.write('design/entries/project/entries.mobile.dc.html', board(GOOD + '<p>changed</p>')); ok(!dz.approvalState(p.dir, 'entries').ok, 'still approved'); });
test('the copied design system does not affect the hash', () => { const p = withDesign(project()); const h = dz.designHash(p.dir, 'entries'); p.write('design/entries/project/ds/x/tokens.json', '{}'); eq(dz.designHash(p.dir, 'entries'), h); });
test('revoke sets a draft', () => { const p = withDesign(project()); approve(p); run(p, 'revoke', 'entries'); eq(dz.readManifest(p.dir, 'entries').status, 'draft'); });
test('status lists designs', () => { const p = withDesign(project()); ok(/entries\s+draft\s+NOT ready/.test(run(p, 'status').stdout), run(p, 'status').stdout); });
test('init scaffolds a manifest', () => { const p = project(); eq(run(p, 'init', 'cart', '--title', 'Cart', '--artifact', URL_, '--screens', 'cart:empty+error', '--scope', 'src/features/cart/**').status, 0); eq(dz.readManifest(p.dir, 'cart').screens[0].states.length, 2); });

console.log('hooks');
const edit = (p, rel, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: p.abs(rel), content: 'x', ...extra } });
test('code in scope is blocked while the design is a draft', () => { const p = withDesign(project()); const r = hook(p, edit(p, 'src/features/entries/List.tsx')); eq(r.status, 2, r.stderr); ok(/approval|draft/.test(r.stderr), r.stderr); });
test('code in scope is allowed after approval', () => { const p = withDesign(project()); approve(p); eq(hook(p, edit(p, 'src/features/entries/List.tsx')).status, 0); });
test('code is blocked again once the design changes', () => { const p = withDesign(project()); approve(p); p.write('design/entries/project/entries.desktop.dc.html', board(GOOD + '<p>new</p>', 1440)); eq(hook(p, edit(p, 'src/features/entries/List.tsx')).status, 2); });
test('code outside every scope is allowed (without required)', () => { const p = withDesign(project()); eq(hook(p, edit(p, 'src/lib/util.ts')).status, 0); });
test('hand-written approval is blocked', () => {
  const p = withDesign(project()); const m = dz.readManifest(p.dir, 'entries'); m.status = 'approved'; m.approved = { by: 'x', at: new Date().toISOString(), hash: 'a'.repeat(64), quote: 'x' };
  const r = hook(p, edit(p, 'design/entries/manifest.json', { content: JSON.stringify(m) })); eq(r.status, 2, r.stderr);
});
test('required: UI code with no design is blocked, non-UI is not', () => {
  const p = project({ design: { required: true } });
  eq(hook(p, edit(p, 'src/features/cart/Cart.tsx')).status, 2);
  eq(hook(p, edit(p, 'src/features/cart/cart.ts')).status, 0);
  eq(hook(p, edit(p, 'src/features/cart/Cart.test.tsx')).status, 0);
});
test('required: a waiver unblocks its scope', () => {
  const p = project({ design: { required: true } });
  eq(run(p, 'waive', 'cart', '--by', 'Sam', '--quote', 'no design needed', '--scope', 'src/features/cart/**').status, 0);
  eq(hook(p, edit(p, 'src/features/cart/Cart.tsx')).status, 0);
});
test('editing a design board validates it and blocks on errors', () => {
  const p = withDesign(project()); p.write('design/entries/project/entries.mobile.dc.html', board('<img src="a.png">'));
  const r = hook(p, { hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: p.abs('design/entries/project/entries.mobile.dc.html') } });
  eq(r.status, 2, r.stderr); ok(/a11y-image/.test(r.stderr), r.stderr);
});
test('editing an approved design board returns it to draft', () => {
  const p = withDesign(project()); approve(p); p.write('design/entries/project/entries.mobile.dc.html', board(GOOD + '<p>edit</p>'));
  const r = hook(p, { hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: p.abs('design/entries/project/entries.mobile.dc.html') } });
  eq(r.status, 0, r.stderr); eq(dz.readManifest(p.dir, 'entries').status, 'draft'); ok(/approval again|draft again/.test(r.stdout), r.stdout);
});
test('publishing the artifact flags the repo copy as stale', () => {
  const p = withDesign(project());
  const r = hook(p, { hook_event_name: 'PostToolUse', tool_name: 'Artifact', tool_input: { url: URL_, file_path: '/x/canvas.json' } });
  eq(r.status, 0, r.stderr); ok(dz.readManifest(p.dir, 'entries').needsMirror, 'not flagged'); ok(/Copy its project/.test(r.stdout), r.stdout);
  ok(!dz.approvalState(p.dir, 'entries').ok, 'must not be ready');
});
test('SessionStart briefs the workflow', () => { const p = withDesign(project()); const r = hook(p, { hook_event_name: 'SessionStart' }); ok(/Design-first workflow/.test(r.stdout), r.stdout); });
test('no designs and no decisions: hook stays silent', () => { const p = project(); const r = hook(p, edit(p, 'src/a.tsx')); eq(r.status, 0); eq(r.stdout, ''); });

for (const d of tmps) rmSync(d, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
