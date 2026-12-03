#!/usr/bin/env node
// Repo checks for the plugin marketplace. No dependencies; run from anywhere.
//   node scripts/check-plugin.mjs                     structure, versions, skills, links, script syntax
//   node scripts/check-plugin.mjs --base origin/main  also require a version bump when plugins/ changed
//   node scripts/check-plugin.mjs --tag v1.2.3        also require the tag to equal "v" + plugin version
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : undefined; };
const errors = [];
const err = (m) => errors.push(m);
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const cmp = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const readJson = (p) => {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { err(`${relative(root, p)}: ${e.message}`); return null; }
};
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// --- marketplace and plugin manifests ---
const market = readJson(join(root, '.claude-plugin/marketplace.json'));
if (!market) finish();
if (!market.name || !/^[a-z0-9-]+$/.test(market.name)) err('marketplace.json: "name" must be kebab-case');
if (!Array.isArray(market.plugins) || market.plugins.length !== 1) err('marketplace.json: expected exactly one plugin entry (this repo ships a single plugin)');
const entry = market.plugins?.[0];
if (!entry) finish();
if (!entry.source?.startsWith('./')) err('marketplace.json: plugin "source" must be a relative path starting with ./');
const pluginDir = resolve(root, entry.source ?? '');
const pluginRel = relative(root, pluginDir);
const plugin = readJson(join(pluginDir, '.claude-plugin/plugin.json'));
if (!plugin) finish();

if (plugin.name !== entry.name) err(`plugin name "${plugin.name}" differs from marketplace entry "${entry.name}"`);
for (const f of ['name', 'version', 'description', 'license']) if (!plugin[f]) err(`plugin.json: missing "${f}"`);
if (!SEMVER.test(plugin.version ?? '')) err(`plugin.json: version "${plugin.version}" is not x.y.z`);
if (entry.version !== plugin.version) err(`version mismatch: plugin.json ${plugin.version} vs marketplace.json ${entry.version}`);
if (!existsSync(join(root, 'LICENSE'))) err('LICENSE is missing at the repo root');

// --- README badge and CHANGELOG ---
const readme = existsSync(join(root, 'README.md')) ? readFileSync(join(root, 'README.md'), 'utf8') : '';
const badge = /badge\/version-(\d+\.\d+\.\d+)-/.exec(readme);
if (!badge) err('README.md: version badge (img.shields.io/badge/version-x.y.z-...) not found');
else if (badge[1] !== plugin.version) err(`version mismatch: README badge ${badge[1]} vs plugin.json ${plugin.version}`);

const changelogPath = join(root, 'CHANGELOG.md');
if (!existsSync(changelogPath)) err('CHANGELOG.md is missing');
else {
  const cl = readFileSync(changelogPath, 'utf8');
  if (!/^## \[Unreleased\]/m.test(cl)) err('CHANGELOG.md: "## [Unreleased]" section is missing');
  if (!new RegExp(`^## \\[${plugin.version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}`, 'm').test(cl)) err(`CHANGELOG.md: no "## [${plugin.version}] - YYYY-MM-DD" section for the current version`);
}

// --- skills ---
const skillsDir = join(pluginDir, 'skills');
const mdFiles = [];
const walk = (dir, fn) => { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p, fn) : fn(p); } };
if (!existsSync(skillsDir)) err(`${pluginRel}/skills is missing`);
else {
  const skills = readdirSync(skillsDir).filter((n) => statSync(join(skillsDir, n)).isDirectory());
  if (!skills.length) err('no skills found');
  for (const s of skills) {
    const file = join(skillsDir, s, 'SKILL.md');
    if (!existsSync(file)) { err(`skills/${s}: SKILL.md is missing`); continue; }
    const text = readFileSync(file, 'utf8');
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
    if (!fm) { err(`skills/${s}/SKILL.md: missing YAML frontmatter`); continue; }
    const field = (k) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(fm[1])?.[1]?.trim();
    const name = field('name'), desc = field('description');
    if (name !== s) err(`skills/${s}/SKILL.md: frontmatter name "${name}" must equal the folder name`);
    if (!/^[a-z0-9-]+$/.test(name ?? '')) err(`skills/${s}/SKILL.md: name must be kebab-case`);
    if (!desc) err(`skills/${s}/SKILL.md: description is missing`);
    else if (desc.length > 1024) err(`skills/${s}/SKILL.md: description is ${desc.length} characters, limit is 1024`);
    const words = text.split(/\s+/).length;
    if (words > 2500) err(`skills/${s}/SKILL.md: ${words} words; move detail into references/`);
  }
  walk(skillsDir, (p) => { if (p.endsWith('.md')) mdFiles.push(p); });
}

// --- hooks ---
const hooksPath = join(pluginDir, 'hooks/hooks.json');
if (existsSync(hooksPath)) {
  const hooks = readJson(hooksPath);
  const EVENTS = new Set(['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop', 'SubagentStop', 'PreCompact', 'Notification']);
  for (const [event, groups] of Object.entries(hooks?.hooks ?? {})) {
    if (!EVENTS.has(event)) err(`hooks.json: unknown event "${event}"`);
    for (const grp of groups) for (const h of grp.hooks ?? []) {
      if (h.type !== 'command' || !h.command) { err(`hooks.json: ${event} hook needs type "command" and a command`); continue; }
      for (const m of h.command.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"\s]+)/g)) {
        if (!existsSync(join(pluginDir, m[1]))) err(`hooks.json: ${event} references missing file ${m[1]}`);
      }
    }
  }
} else if (existsSync(join(pluginDir, 'hooks'))) err('hooks/ exists without hooks.json');

// --- relative links in plugin and root markdown resolve ---
for (const f of [...mdFiles, join(pluginDir, 'README.md'), join(root, 'README.md'), join(root, 'CONTRIBUTING.md'), join(root, 'CLAUDE.md')]) {
  if (!existsSync(f)) continue;
  const text = readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1].split('#')[0];
    if (!target || /^(https?:|mailto:)/.test(target)) continue;
    if (!existsSync(resolve(dirname(f), target))) err(`${relative(root, f)}: broken link to ${m[1]}`);
  }
}

// --- scripts parse ---
const scripts = [];
for (const dir of [join(root, 'scripts'), pluginDir]) if (existsSync(dir)) walk(dir, (p) => { if (p.endsWith('.mjs')) scripts.push(p); });
for (const s of scripts) {
  try { execFileSync(process.execPath, ['--check', s], { stdio: 'pipe' }); } catch (e) { err(`${relative(root, s)}: syntax error\n${e.stderr?.toString().trim()}`); }
}

// --- manifests contain no attribution or secrets ---
for (const f of [join(pluginDir, '.claude-plugin/plugin.json'), join(root, '.claude-plugin/marketplace.json')]) {
  if (/co-authored-by|generated with/i.test(readFileSync(f, 'utf8'))) err(`${relative(root, f)}: contains attribution text`);
}

// --- optional: tag must equal v + version ---
const tag = arg('--tag');
if (tag && tag !== `v${plugin.version}`) err(`tag ${tag} does not match plugin version v${plugin.version}`);

// --- optional: plugin changes require a version bump ---
const base = arg('--base');
if (base) {
  try {
    const changed = git(['diff', '--name-only', `${base}...HEAD`, '--', pluginRel]).split('\n').filter(Boolean);
    if (changed.length) {
      let baseVersion;
      try { baseVersion = JSON.parse(git(['show', `${base}:${pluginRel}/.claude-plugin/plugin.json`])).version; } catch { /* new plugin */ }
      if (baseVersion) {
        if (cmp(plugin.version, baseVersion) <= 0) err(`${changed.length} file(s) under ${pluginRel}/ changed but the version is ${plugin.version} (base ${baseVersion}). Run: node scripts/bump-version.mjs patch|minor|major`);
      }
    }
  } catch (e) { err(`could not compare with ${base}: ${e.stderr?.toString().trim() || e.message}`); }
}

finish();

function finish() {
  if (errors.length) {
    for (const e of errors) console.error(`error: ${e}`);
    console.error(`\n${errors.length} problem(s) found`);
    process.exit(1);
  }
  console.log(`ok: ${entry?.name ?? 'plugin'} ${plugin?.version ?? ''} checks passed`);
  process.exit(0);
}
