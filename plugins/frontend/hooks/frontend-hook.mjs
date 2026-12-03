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
//
// Design-first workflow (active when design/<slug>/manifest.json exists or decisions.design.required):
//   PreToolUse    block code in a design's scope until the user has approved that design (and
//                 while it has changed since); block hand-written approvals
//   PostToolUse   validate design files after they are created or edited, and after the Claude
//                 Design artifact is published or updated (the repo copy must follow it)
//   Stop          the design files changed in git must validate
import { readFileSync, existsSync } from 'node:fs';
import { resolve, join, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const guardUrl = pathToFileURL(resolve(here, '../skills/frontend-workflow/scripts/guard.mjs')).href;
const designUrl = pathToFileURL(resolve(here, '../skills/frontend-design/scripts/design.mjs')).href;
const UI_EXT = new Set(['.tsx', '.jsx', '.vue', '.svelte', '.css', '.scss', '.html']);

const out = (obj) => process.stdout.write(JSON.stringify(obj) + '\n');
const context = (event, text) => out({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
const block = (text) => { process.stderr.write(text + '\n'); process.exitCode = 2; };

async function main() {
  let input = {};
  try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { /* no stdin */ }
  const event = input.hook_event_name ?? process.argv[2];
  const cwd = input.cwd ?? process.cwd();
  const g = await import(guardUrl);
  const dz = await import(designUrl);
  const root = g.findRoot(cwd);
  const d = root ? g.loadDecisions(root) : null;
  const droot = d ? root : dz.findDesignRoot(cwd);
  const designOn = !!droot && (!!d?.design?.required || dz.listSlugs(droot).length > 0);

  if (designOn) {
    const r = await designHook({ event, input, cwd, g, dz, droot, d });
    if (r === 'handled') return;
  }

  if (event === 'SessionStart') {
    if (d) return context('SessionStart', briefing(d) + (designOn ? '\n' + designBriefing(dz, droot, d) : ''));
    if (designOn) return context('SessionStart', designBriefing(dz, droot, d));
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

// Returns 'handled' when it blocked (so the rest of the hook must not run).
async function designHook({ event, input, cwd, g, dz, droot, d }) {
  const file = input.tool_input?.file_path ? resolve(cwd, input.tool_input.file_path) : null;
  const rel = file ? relative(droot, file).split('\\').join('/') : null;
  const inDesign = rel && rel.startsWith('design/') && !rel.startsWith('..');
  const cfg = d?.design ?? {};

  if (event === 'PreToolUse' && file) {
    if (inDesign && rel.endsWith('/manifest.json')) {
      const next = input.tool_input.content ?? null;
      if (next !== null) {
        const cur = existsSync(file) ? readFileSync(file, 'utf8') : null;
        const why = dz.manifestEditViolation(cur, next);
        if (why) { block(`Blocked: ${why}. Ask the user to approve the design in chat first.`); return 'handled'; }
      } else if (input.tool_input.new_string !== undefined && /"(approved|waived)"|"status"\s*:\s*"(approved|waived)"/.test(input.tool_input.new_string)) {
        block('Blocked: the approval record can only be written by "node scripts/design.mjs approve <slug> --by <name> --quote <the user\'s words>", after the user has approved the design in chat.');
        return 'handled';
      }
    }
    if (!inDesign && !rel.startsWith('..')) {
      const gate = dz.gateFor(droot, file);
      if (gate) {
        block(`Blocked: ${rel} is covered by the design "${gate.title}" (design/${gate.slug}), and ${gate.reason}.\nShow the user the Claude Design preview and wait for their approval (frontend-design skill, "design first"), then run: node scripts/design.mjs approve ${gate.slug} --by <name> --quote "<their words>". Do not write the code before that.`);
        return 'handled';
      }
      if (cfg.required && needsDesign(g, d, droot, file, rel) && !dz.coveringDesigns(droot, file).length) {
        block(`Blocked: this project requires a design before UI code (decisions.design.required), and ${rel} is not covered by any design.\nUse the frontend-design skill: create the screen in Claude Design with mobile, tablet and desktop views, get the user's approval, store it in design/<slug>/, and list this path in its "scope". If the user says to skip the design step, record that with: node scripts/design.mjs waive <slug> --by <name> --quote "<their words>" --scope "<glob>".`);
        return 'handled';
      }
    }
  }

  if (event === 'PostToolUse') {
    if (file && inDesign) {
      const parts = rel.split('/'); const slug = parts[1];
      if (!slug || !dz.readManifest(droot, slug) && !rel.endsWith('/manifest.json') && parts.length > 2) {
        context('PostToolUse', `design/${slug}/ has no manifest.json. Create it with: node scripts/design.mjs init ${slug} --title "..." --artifact <Claude Design link> --screens "<id>[:state+state],..." --scope "<code globs>"`);
        return;
      }
      const only = parts[2] === 'project' ? [parts.slice(2).join('/')] : null;
      const res = dz.validateDesign(droot, slug, { complete: false, files: only ?? [], config: cfg });
      const structural = rel.endsWith('/manifest.json') ? res.errors : res.errors.filter((e) => e.rule !== 'approval' && e.rule !== 'mirror');
      const warns = res.warnings;
      const m = res.manifest;
      let note = '';
      if (m?.status === 'approved' && !rel.endsWith('/manifest.json') && parts[2] === 'project') {
        dz.writeManifest(droot, slug, { ...m, status: 'draft', previousApproval: m.approved, approved: undefined, revokedReason: `design file changed: ${rel}` });
        note = `The design "${m.title}" was approved but ${rel} changed, so it is a draft again. Show the user the updated preview and get approval again before implementing.`;
      }
      if (structural.length) { block(`Design validation failed for design/${slug} (${rel}):\n${dz.formatIssues([...structural, ...warns])}\nFix these in the design (and in the Claude Design artifact if it is the source), then continue.${note ? '\n' + note : ''}`); return 'handled'; }
      const msgs = [];
      if (warns.length) msgs.push(`Design warnings for ${rel}:\n${dz.formatIssues(warns)}`);
      if (note) msgs.push(note);
      if (msgs.length) { context('PostToolUse', msgs.join('\n\n')); return 'handled'; }
      return;
    }
    if (input.tool_name === 'Artifact') {
      const url = input.tool_input?.url ?? (typeof input.tool_response === 'string' ? input.tool_response : JSON.stringify(input.tool_response ?? '')).match(/https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9_-]+/)?.[0];
      const isPublish = !input.tool_input?.action || input.tool_input.action === 'publish';
      if (isPublish && input.tool_input?.asset !== true) {
        const slug = url ? dz.slugForArtifact(droot, url) : null;
        if (slug) {
          const m = dz.readManifest(droot, slug);
          dz.writeManifest(droot, slug, { ...m, needsMirror: true, ...(m.status === 'approved' ? { status: 'draft', previousApproval: m.approved, approved: undefined, revokedReason: 'the Claude Design artifact was updated' } : {}) });
          context('PostToolUse', `The Claude Design artifact for design/${slug} was updated. Copy its project/ files into design/${slug}/project/ (Artifact read with paths, or the local files you published), run node scripts/design.mjs validate ${slug}, then node scripts/design.mjs mirrored ${slug}. Give the user the preview link and get their approval again before implementing.`);
          return 'handled';
        }
        if (/canvas\.json|\.dc\.html/.test(JSON.stringify(input.tool_input ?? {}))) {
          context('PostToolUse', 'A Claude Design artifact was published. Store it in this repo: node scripts/design.mjs init <slug> --title "..." --artifact <link> --screens "..." --scope "<code globs>", then copy its project/ files into design/<slug>/project/ and validate with node scripts/design.mjs validate <slug>. Share the preview link and wait for the user\'s approval before implementing.');
          return 'handled';
        }
      }
    }
  }

  if (event === 'Stop' && !input.stop_hook_active) {
    let changed = [];
    try { changed = g.changedFiles(droot); } catch { /* not git */ }
    const slugs = new Set(changed.map((f) => relative(droot, f).split('\\').join('/')).filter((r) => r.startsWith('design/')).map((r) => r.split('/')[1]));
    const errs = [];
    for (const slug of slugs) { if (!dz.readManifest(droot, slug)) continue; errs.push(...dz.validateDesign(droot, slug, { complete: true, config: cfg }).errors); }
    for (const f of changed) { const gate = dz.gateFor(droot, f); if (gate) errs.push({ severity: 'error', file: relative(droot, f), rule: 'design-approval', message: `design "${gate.title}": ${gate.reason}` }); }
    if (errs.length) { block(`Not finished: design checks fail.\n${dz.formatIssues(errs)}\nFix the design files, or get the user's approval for the design before leaving code that implements it.`); return 'handled'; }
  }
}

function needsDesign(g, d, droot, file, rel) {
  if (!UI_EXT.has(extname(file))) return false;
  if (/\.(test|spec|stories)\./.test(rel) || /(^|\/)(__tests__|tests?|e2e)\//.test(rel)) return false;
  const src = (d?.srcDir ?? 'src') + '/';
  if (!rel.startsWith(src)) return false;
  if (d?.ui?.kit && rel.startsWith(d.ui.kit.path + '/')) return false;
  if (g.isProtected(droot, d, file)) return false;
  const only = d?.design?.paths;
  if (Array.isArray(only) && only.length) return only.some((p) => rel.startsWith(p.replace(/\/$/, '') + '/'));
  return true;
}

function designBriefing(dz, droot, d) {
  const slugs = dz.listSlugs(droot);
  const rows = slugs.map((s) => { const m = dz.readManifest(droot, s); const a = dz.approvalState(droot, s, m); return `  - design/${s}: ${m?.status}${a.ok ? '' : ` (not ready: ${a.reason})`}`; });
  return ['Design-first workflow is active:',
    '- Any design or UI task starts in Claude Design: create the screen with mobile, tablet and desktop artboards (plus loading, empty and error states), share the preview link, and STOP until the user approves it. Only then write code.',
    '- Keep the design in the repo: design/<slug>/manifest.json plus design/<slug>/project/ (the artifact\'s files). Scripts: node scripts/design.mjs status|validate|approve. Never write the approval record by hand.',
    '- Code covered by a design\'s "scope" is blocked until that design is approved, and again after the design changes. Design files are validated after every edit.',
    d?.design?.required ? '- This project requires a design for UI code (decisions.design.required).' : null,
    rows.length ? 'Designs:\n' + rows.join('\n') : 'No designs yet.'].filter(Boolean).join('\n');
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
