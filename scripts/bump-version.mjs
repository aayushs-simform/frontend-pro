#!/usr/bin/env node
// Bump the plugin version everywhere it lives and roll the changelog.
//   node scripts/bump-version.mjs patch|minor|major|x.y.z [--dry-run] [--allow-empty]
// Updates: plugin.json, marketplace.json, README version badge, CHANGELOG.md (heading, date, links).
// Does not commit or tag; see .claude/skills/release/SKILL.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const allowEmpty = args.includes('--allow-empty');
const level = args.find((a) => !a.startsWith('--'));
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const fail = (m) => { console.error(`error: ${m}`); process.exit(1); };

if (!level) fail('usage: bump-version.mjs patch|minor|major|x.y.z [--dry-run] [--allow-empty]');

const market = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf8'));
const pluginPath = join(root, market.plugins[0].source, '.claude-plugin/plugin.json');
const pluginText = readFileSync(pluginPath, 'utf8');
const current = JSON.parse(pluginText).version;
const m = SEMVER.exec(current) ?? fail(`current version "${current}" is not x.y.z`);
let [maj, min, pat] = m.slice(1).map(Number);
let next;
if (level === 'major') next = `${maj + 1}.0.0`;
else if (level === 'minor') next = `${maj}.${min + 1}.0`;
else if (level === 'patch') next = `${maj}.${min}.${pat + 1}`;
else if (SEMVER.test(level)) next = level;
else fail(`"${level}" is not patch, minor, major or x.y.z`);
const cmp = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
if (cmp(next, current) <= 0) fail(`new version ${next} must be greater than ${current}`);

const today = new Date().toISOString().slice(0, 10);
const edits = [];

// plugin.json and marketplace.json: replace only the version value, keep formatting
const replaceVersion = (path, text) => {
  const re = new RegExp(`("version"\\s*:\\s*")${current.replace(/\./g, '\\.')}(")`);
  if (!re.test(text)) fail(`${path}: version ${current} not found`);
  return text.replace(re, `$1${next}$2`);
};
edits.push([pluginPath, replaceVersion(pluginPath, pluginText)]);
const marketPath = join(root, '.claude-plugin/marketplace.json');
edits.push([marketPath, replaceVersion(marketPath, readFileSync(marketPath, 'utf8'))]);

// README badge
const readmePath = join(root, 'README.md');
const readme = readFileSync(readmePath, 'utf8');
const badgeRe = new RegExp(`badge/version-${current.replace(/\./g, '\\.')}-`);
if (!badgeRe.test(readme)) fail('README.md: version badge not found');
edits.push([readmePath, readme.replace(badgeRe, `badge/version-${next}-`)]);

// CHANGELOG
const clPath = join(root, 'CHANGELOG.md');
let cl = readFileSync(clPath, 'utf8');
const unreleased = /## \[Unreleased\]\n([\s\S]*?)(?=\n## \[)/.exec(cl);
if (!unreleased) fail('CHANGELOG.md: "## [Unreleased]" section followed by a released version not found');
const body = unreleased[1].trim();
if (!body && !allowEmpty) fail('CHANGELOG.md: [Unreleased] is empty. Add entries (Added, Changed, Fixed, Removed) or pass --allow-empty');
cl = cl.replace('## [Unreleased]', `## [Unreleased]\n\n## [${next}] - ${today}`);
const link = /^\[Unreleased\]: (.+)\/compare\/v[\d.]+\.\.\.HEAD$/m.exec(cl);
if (link) {
  const base = link[1];
  cl = cl.replace(link[0], `[Unreleased]: ${base}/compare/v${next}...HEAD\n[${next}]: ${base}/compare/v${current}...v${next}`);
}
edits.push([clPath, cl]);

console.log(`${current} -> ${next} (${today})`);
for (const [p] of edits) console.log(`  ${dry ? 'would update' : 'updated'} ${p.replace(root + '/', '')}`);
if (!dry) for (const [p, t] of edits) writeFileSync(p, t);
console.log(dry ? '\nDry run: nothing written.' : `\nNext: review git diff, run the checks, then commit "chore(release): v${next}" and tag v${next}.`);
