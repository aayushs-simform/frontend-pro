#!/usr/bin/env node
// End-to-end check of the shadcn flow with the real CLIs. For each framework it scaffolds a project, generates a
// design system, runs `shadcn init` and `shadcn add --all`, applies the theme bridge, then runs the type check
// and a production build and verifies the built CSS carries the design system's values.
//
//   node scripts/test-shadcn.mjs                 react, vue and next
//   node scripts/test-shadcn.mjs react vue       a subset
//
// Needs network access (npm registry, shadcn registry). Slower than the other tests (minutes), so CI runs it as a
// separate, non-required job: a failure usually means an upstream CLI change the skill must absorb.
// Package versions are limited to releases at least three days old to avoid registry propagation gaps.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skills = join(root, 'plugins/frontend/skills');
const sync = join(skills, 'design-system-sync/scripts');
const bridgeScript = join(skills, 'design-system-components/scripts/shadcn-bridge.mjs');
const all = ['react', 'vue', 'next'];
const wanted = process.argv.slice(2).filter((a) => all.includes(a));
const combos = wanted.length ? wanted : all;
const before = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
const env = { ...process.env, CI: '1', npm_config_before: before, npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false' };

const run = (cwd, cmd, args, label, input = '') => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env, input, timeout: 15 * 60 * 1000 });
  if (r.status !== 0) { console.error(`  FAIL ${label} (exit ${r.status})\n${((r.stdout ?? '') + (r.stderr ?? '')).split('\n').slice(-40).join('\n')}`); return null; }
  return r;
};
const npm = (cwd, args, label) => run(cwd, 'npm', ['install', '--loglevel=error', ...args], label);
const node = (cwd, script, args, label) => run(cwd, process.execPath, [script, ...args], label);

const { generateTokens } = await import(pathToFileURL(join(sync, 'generate-tokens.mjs')).href);
const bridge = await import(pathToFileURL(bridgeScript).href);
const expectedPrimary = bridge.makeResolver(generateTokens({ themes: 'light,dark' }).tokens).color('action-primary', 'light');

function check(dir, cssFiles, label) {
  const css = cssFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
  const need = [[`--primary:${expectedPrimary}`, 'brand color in --primary'], ['.rounded-lg{border-radius:12px}', 'rounded-lg is the design system radius-md'], ['.rounded-xl{border-radius:20px}', 'rounded-xl is radius-lg'], ['--tw-shadow:0px 4px 12px', 'shadow-md from elevation-2'], ['[data-theme=dark]', 'dark theme selector']];
  for (const [needle, what] of need) if (!css.includes(needle) && !css.includes(needle.replace('--primary:', '--primary: '))) { console.error(`  FAIL built CSS: ${what} (${needle})`); return false; }
  if (label !== 'next' && /Geist/.test(css)) { console.error('  FAIL built CSS still contains the preset font (Geist)'); return false; }
  // create-next-app's own starter layout loads Geist through next/font, so for Next.js check the design-system font instead
  if (label === 'next' && !/font-family:\s*["']?Inter/.test(css)) { console.error('  FAIL built CSS does not use the design-system font (Inter) for font-sans'); return false; }
  return true;
}

function viteProject(dir, fw) {
  const w = (rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); };
  w('package.json', JSON.stringify({ name: `shadcn-${fw}`, private: true, type: 'module' }));
  const prod = fw === 'react' ? ['react', 'react-dom'] : ['vue'];
  const dev = ['vite', fw === 'react' ? '@vitejs/plugin-react' : '@vitejs/plugin-vue', 'typescript@5', ...(fw === 'react' ? ['@types/react', '@types/react-dom'] : ['vue-tsc']), '@types/node', 'tailwindcss', '@tailwindcss/vite'];
  if (!npm(dir, prod, 'npm install (runtime)') || !npm(dir, ['-D', ...dev], 'npm install (dev)')) return false;
  const plugin = fw === 'react' ? "import react from '@vitejs/plugin-react';" : "import vue from '@vitejs/plugin-vue';";
  w('vite.config.ts', `import path from 'path';\nimport { defineConfig } from 'vite';\n${plugin}\nimport tailwindcss from '@tailwindcss/vite';\nexport default defineConfig({ plugins: [${fw === 'react' ? 'react()' : 'vue()'}, tailwindcss()], resolve: { alias: { '@': path.resolve(__dirname, './src') } } });\n`);
  const include = fw === 'react' ? ['src'] : ['src/**/*.ts', 'src/**/*.vue'];
  const tsconfig = JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'bundler', strict: true, skipLibCheck: true, noEmit: true, jsx: fw === 'react' ? 'react-jsx' : 'preserve', paths: { '@/*': ['./src/*'] } }, include });
  w('tsconfig.json', tsconfig); w('tsconfig.app.json', tsconfig);
  w('index.html', `<!doctype html><html><body><div id="${fw === 'react' ? 'root' : 'app'}"></div><script type="module" src="/src/main.${fw === 'react' ? 'tsx' : 'ts'}"></script></body></html>`);
  return w;
}

function oneVite(fw) {
  const dir = mkdtempSync(join(tmpdir(), `shadcn-${fw}-`));
  const t0 = Date.now();
  try {
    const w = viteProject(dir, fw); if (!w) return false;
    const cssRel = fw === 'react' ? 'src/index.css' : 'src/style.css';
    mkdirSync(join(dir, 'scripts'), { recursive: true });
    if (!node(dir, join(sync, 'generate-tokens.mjs'), ['--themes', 'light,dark'], 'generate-tokens') || !node(dir, join(sync, 'sync-tokens.mjs'), [], 'sync-tokens')) return false;
    w(cssRel, '@import "tailwindcss";\n@import "./styles/design-tokens.generated.css";\n');
    if (fw === 'react') {
      w('src/vite-env.d.ts', '/// <reference types="vite/client" />\n');
      w('src/main.tsx', 'import "./index.css";\n');
    } else {
      w('src/env.d.ts', '/// <reference types="vite/client" />\ndeclare module "*.vue" { import type { DefineComponent } from "vue"; const c: DefineComponent<{}, {}, any>; export default c; }\n');
      w('src/main.ts', 'import { createApp } from "vue";\nimport "./style.css";\nimport App from "./App.vue";\ncreateApp(App).mount("#app");\n');
      w('src/App.vue', '<template><div>Hello</div></template>\n');
    }
    const cli = fw === 'react' ? 'shadcn@latest' : 'shadcn-vue@latest';
    const init = fw === 'react' ? ['init', '-y', '-p', 'nova', '-b', 'radix', '--no-monorepo', '--no-rtl'] : ['init', '-y', '-p', 'nova', '-b', 'neutral', '--no-rtl'];
    if (!run(dir, 'npx', ['--yes', cli, ...init], `${cli} init`)) return false;
    if (!node(dir, bridgeScript, [], 'shadcn-bridge')) return false;
    if (!run(dir, 'npx', ['--yes', cli, 'add', '--all', '-y'], `${cli} add --all`)) return false;
    if (!node(dir, bridgeScript, [], 'shadcn-bridge after add')) return false;
    if (!node(dir, bridgeScript, ['--check'], 'shadcn-bridge --check')) return false;
    if (fw === 'vue') {
      // documented in the skill: the Vue chart component needs these and the CLI does not install them
      if (!npm(dir, ['@unovis/ts', '@unovis/vue'], 'npm install (vue chart deps)')) return false;
      w('src/App.vue', '<script setup lang="ts">\nimport { Button } from "@/components/ui/button";\nimport { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";\nimport { Input } from "@/components/ui/input";\nimport { Badge } from "@/components/ui/badge";\n</script>\n<template><Card><CardHeader><CardTitle>Hi</CardTitle></CardHeader><CardContent><Button>Go</Button><Input /><Badge>New</Badge></CardContent></Card></template>\n');
    } else {
      w('src/main.tsx', 'import "./index.css";\nimport { createRoot } from "react-dom/client";\nimport { Button } from "@/components/ui/button";\nimport { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";\nimport { Input } from "@/components/ui/input";\nimport { Badge } from "@/components/ui/badge";\ncreateRoot(document.getElementById("root")!).render(<Card><CardHeader><CardTitle>Hi</CardTitle></CardHeader><CardContent><Button>Go</Button><Input /><Badge>New</Badge></CardContent></Card>);\n');
    }
    const bin = (n) => join(dir, 'node_modules/.bin', n);
    if (!run(dir, bin(fw === 'react' ? 'tsc' : 'vue-tsc'), ['--noEmit'], 'type check (all components)')) return false;
    if (!run(dir, bin('vite'), ['build'], 'vite build')) return false;
    const assets = join(dir, 'dist/assets');
    const cssFiles = readdirSync(assets).filter((f) => f.endsWith('.css')).map((f) => join(assets, f));
    if (!check(dir, cssFiles, fw)) return false;
    console.log(`  ok   ${fw} (${Math.round((Date.now() - t0) / 1000)}s): init, add --all, bridge, types, build, theme values`);
    return true;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

function oneNext() {
  const base = mkdtempSync(join(tmpdir(), 'shadcn-next-'));
  const t0 = Date.now();
  try {
    if (!run(base, 'npx', ['--yes', 'create-next-app@latest', 'app', '--ts', '--tailwind', '--eslint', '--app', '--src-dir', '--import-alias', '@/*', '--use-npm', '--yes', '--disable-git'], 'create-next-app')) return false;
    const dir = join(base, 'app');
    mkdirSync(join(dir, 'src/styles'), { recursive: true });
    if (!node(dir, join(sync, 'generate-tokens.mjs'), ['--themes', 'light,dark'], 'generate-tokens') || !node(dir, join(sync, 'sync-tokens.mjs'), [], 'sync-tokens')) return false;
    const css = join(dir, 'src/app/globals.css');
    writeFileSync(css, readFileSync(css, 'utf8').replace('@import "tailwindcss";', '@import "tailwindcss";\n@import "../styles/design-tokens.generated.css";'));
    if (!run(dir, 'npx', ['--yes', 'shadcn@latest', 'init', '-y', '-p', 'nova', '-b', 'radix', '--no-monorepo', '--no-rtl'], 'shadcn init')) return false;
    if (!node(dir, bridgeScript, [], 'shadcn-bridge')) return false;
    if (!run(dir, 'npx', ['--yes', 'shadcn@latest', 'add', '--all', '-y'], 'shadcn add --all')) return false;
    if (!node(dir, bridgeScript, [], 'shadcn-bridge after add') || !node(dir, bridgeScript, ['--check'], 'shadcn-bridge --check')) return false;
    if (!run(dir, join(dir, 'node_modules/.bin/tsc'), ['--noEmit'], 'type check (all components)')) return false;
    if (!run(dir, join(dir, 'node_modules/.bin/next'), ['build'], 'next build')) return false;
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
    const cssFiles = walk(join(dir, '.next/static')).filter((f) => f.endsWith('.css'));
    if (!cssFiles.length || !check(dir, cssFiles, 'next')) return false;
    console.log(`  ok   next (${Math.round((Date.now() - t0) / 1000)}s): init, add --all, bridge, types, build, theme values`);
    return true;
  } finally { rmSync(base, { recursive: true, force: true }); }
}

let failed = 0;
for (const c of combos) { console.log(`\n${c}`); const ok = c === 'next' ? oneNext() : oneVite(c); if (!ok) failed++; }
console.log(`\n${combos.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
