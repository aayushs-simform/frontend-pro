#!/usr/bin/env node
// Claude Code hook for the frontend plugin. One script handles four events and does
// nothing in projects that have no .frontend/decisions.json (except a one-line offer
// on SessionStart in frontend projects). Never throws: on an internal error it exits 0.
//
//   SessionStart  brief Claude on the project's recorded decisions and required workflow
//   PreToolUse    block edits to generated files (Tailwind theme, design-system exports)
//   PostToolUse   check the edited file against the decisions; regenerate Tailwind when
//                 the design-system tokens file was edited
//   Stop          check files changed in git; ask Claude to fix errors before finishing
import { readFileSync, existsSync } from 'node:fs';
import { resolve, join, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const guardUrl = pathToFileURL(resolve(here, '../skills/frontend-workflow/scripts/guard.mjs')).href;

const out = (obj) => process.stdout.write(JSON.stringify(obj) + '\n');
const context = (event, text) => out({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
const block = (text) => { process.stderr.write(text + '\n'); process.exitCode = 2; };

async function main() {
  let input = {};
  try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { /* no stdin */ }
  const event = input.hook_event_name ?? process.argv[2];
  const cwd = input.cwd ?? process.cwd();
  const g = await import(guardUrl);
  const root = g.findRoot(cwd);
  const d = root ? g.loadDecisions(root) : null;

  if (event === 'SessionStart') {
    if (d) return context('SessionStart', briefing(d));
    if (isFrontendProject(cwd)) {
      return context('SessionStart', 'This looks like a frontend project with no recorded decisions (.frontend/decisions.json). Before making UI, architecture or design-system changes, offer to run the frontend-workflow skill so architecture, state management and design-system rules are recorded and enforced. Do not run it without the user agreeing.');
    }
    return;
  }
  if (!d) return;

  const file = input.tool_input?.file_path ? resolve(cwd, input.tool_input.file_path) : null;

  if (event === 'PreToolUse' && file && g.isProtected(root, d, file)) {
    return block(`Blocked: ${relative(root, file)} is generated and must not be edited by hand. Change the source (for the Tailwind theme that is ${d.styling.designSystem?.tokens ?? 'the design-system tokens'}) and re-run the sync, or use the design-system-sync skill.`);
  }

  if (event === 'PostToolUse' && file) {
    const notes = [];
    const tokensPath = d.styling.designSystem?.tokens && resolve(root, d.styling.designSystem.tokens);
    if (tokensPath && file === tokensPath) {
      const r = g.syncTokens(root, d);
      if (r?.status === 0) notes.push(`Tailwind theme${r.bridged ? ' and the shadcn theme bridge were' : ' was'} regenerated from ${d.styling.designSystem.tokens}. Run the design-system validator and review the diff of ${d.styling.designSystem.generatedCss ?? 'the generated CSS'}.`);
      else if (r) return block(`tokens file changed but the Tailwind sync failed:\n${(r.stderr || r.stdout || '').trim()}`);
    }
    const issues = g.checkFile(root, file, d);
    const errors = issues.filter((i) => i.severity === 'error');
    const warns = issues.filter((i) => i.severity !== 'error');
    if (errors.length) return block(`Fix before continuing (project decisions in .frontend/decisions.json):\n${g.formatIssues([...errors, ...warns])}\nSuppress a deliberate exception with a "guard-ignore" comment on the line, and tell the user.`);
    if (warns.length) notes.push(`Guard warnings:\n${g.formatIssues(warns)}`);
    if (notes.length) context('PostToolUse', notes.join('\n\n'));
    return;
  }

  if (event === 'Stop') {
    if (input.stop_hook_active) return;
    const baseline = join(root, '.frontend/baseline.json');
    const res = g.runGuard({ root, files: g.changedFiles(root), drift: true, baseline: existsSync(baseline) ? baseline : null });
    if (res.errors.length) return block(`Not finished: the project's frontend rules are violated in the files you changed.\n${g.formatIssues(res.errors)}\nFix these (or, for a deliberate exception, add a "guard-ignore" comment and tell the user), then finish.`);
  }
}

function briefing(d) {
  const s = d.state ?? {};
  const state = Object.entries(s).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ');
  const ds = d.styling.designSystem;
  const lines = [
    'Frontend governance is active for this project (.frontend/decisions.json). Follow it for every change:',
    `- Framework: ${d.framework}. Source dir: ${d.srcDir}/.`,
    `- Architecture: ${d.architecture.patterns.join(' + ')}. Put code where the pattern says and respect its import boundaries (features expose a public API; shared code never imports features; lower layers never import higher ones).`,
    state ? `- State management: ${state}. Use these tools for their category; do not copy server data into client stores.` : null,
    d.forbiddenImports.length ? `- Do not import: ${d.forbiddenImports.join(', ')}.` : null,
    ds ? `- Design system: tokens in ${ds.tokens}; Tailwind theme is generated${ds.generatedCss ? ` into ${ds.generatedCss}` : ''} and must never be hand-edited. Use token classes (bg-surface, text-text-muted, ...), never raw colors, hex values or default Tailwind palette classes.` : null,
    d.ui.kit ? `- UI components: the design system is implemented with ${d.ui.kit.library === 'shadcn-vue' ? 'shadcn-vue' : 'shadcn/ui'} in ${d.ui.kit.path}/, themed from the design tokens through a generated bridge in the app CSS. Build screens from its components (Button, Input, Select, Dialog, Table, ...); never hand-roll native buttons, inputs, selects, tables or dialogs in app code. Add a missing component with the shadcn CLI (add <name>), never by copying code from elsewhere; do not hard-code colors in kit components. Theme changes go through tokens.json, then the bridge is regenerated.` : null,
    '- Workflow: UI screens and components go through the frontend-design skill; token, component or guideline changes go through design-system-sync; changes to architecture, state tools or these rules go through frontend-workflow (update the decisions first, then the code).',
    '- Enforcement: edits are checked after each change, generated files are write-protected, and the session cannot finish with rule violations in changed files. Run `node scripts/guard.mjs` to check manually.',
  ];
  return lines.filter(Boolean).join('\n');
}

function isFrontendProject(cwd) {
  try {
    const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    return ['react', 'next', 'vue', 'nuxt', 'svelte', '@angular/core'].some((k) => k in deps);
  } catch { return false; }
}

main().catch(() => { process.exitCode = process.exitCode ?? 0; });
