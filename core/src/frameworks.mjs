import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * What the panel needs to know about each open-x framework: how to recognise
 * a workspace, which CLI starts its dev server, and how to tell it is up.
 * Same shape as CoStaff Desktop's adapters (open-desktop/src/main/frameworks.ts);
 * more frameworks are one entry each.
 */
export const FRAMEWORKS = [
  {
    id: 'open-doc',
    displayName: 'open-doc',
    color: '#0f766e',
    icon: 'open-doc.svg',
    detect: { configFiles: ['open-doc.config.ts', 'open-doc.config.js', 'open-doc.config.mjs'], dependency: '@open-document/core' },
    contentDir: 'docs',
    // The page of one item (`docs/<id>/…`) in the framework's own app.
    itemRoute: (id) => `/d/${encodeURIComponent(id)}`,
    create: 'npx @open-document/cli init my-docs',
    starter: 'my-docs',
    // How the setup guide makes one: `npx <package> <args>` in the parent folder, then the package install.
    init: (dir) => ['@open-document/cli', ['init', dir, '--no-install', '--no-git']],
    cli: 'open-doc',
    // After updating the framework package: bring the workspace in line (CoStaff Desktop runs the same).
    afterUpdate: [['sync:skills']],
    devArgs: (port) => ['dev', '--port', String(port)],
    readyPath: '/',
  },
  {
    id: 'open-dashboard',
    displayName: 'open-dashboard',
    color: '#2563eb',
    icon: 'open-dashboard.svg',
    detect: { configFiles: ['open-dashboard.config.ts', 'open-dashboard.config.js', 'open-dashboard.config.mjs'], dependency: '@open-dashboard/core' },
    contentDir: 'dashboards',
    // The page of one item (`dashboards/<id>/…`) in the framework's own app.
    itemRoute: (id) => `/d/${encodeURIComponent(id)}`,
    create: 'npx @open-dashboard/cli init my-dashboards',
    starter: 'my-dashboards',
    init: (dir) => ['@open-dashboard/cli', ['init', dir, '--sample']],
    cli: 'open-dashboard',
    afterUpdate: [['upgrade', '--write'], ['sync-skills']],
    devArgs: (port) => ['dev', '--port', String(port)],
    readyPath: '/',
  },
  {
    id: 'open-slide',
    displayName: 'open-slide',
    color: '#c2410c',
    icon: 'open-slide.svg',
    detect: { configFiles: ['open-slide.config.ts', 'open-slide.config.js', 'open-slide.config.mjs'], dependency: '@open-slide/core' },
    contentDir: 'slides',
    // The page of one item (`slides/<id>/…`) in the framework's own app.
    itemRoute: (id) => `/s/${encodeURIComponent(id)}`,
    create: 'npx @open-slide/cli init my-slides',
    starter: 'my-slides',
    init: (dir) => ['@open-slide/cli', ['init', dir, '--no-install', '--no-git']],
    cli: 'open-slide',
    afterUpdate: [['sync:skills']],
    devArgs: (port) => ['dev', '--port', String(port)],
    readyPath: '/',
  },
  {
    id: 'open-spreadsheet',
    displayName: 'open-spreadsheet',
    color: '#217346',
    icon: 'open-spreadsheet.svg',
    detect: { configFiles: ['open-spreadsheet.config.json'], dependency: '@open-spreadsheet/core' },
    contentDir: 'sheets',
    // The page of one item (`sheets/<id>/…`) in the framework's own app.
    itemRoute: (id) => `#/w/${encodeURIComponent(id)}`,
    create: 'npx open-spreadsheet init my-sheets',
    starter: 'my-sheets',
    init: (dir) => ['open-spreadsheet', ['init', dir]],
    cli: 'open-spreadsheet',
    afterUpdate: [['sync-skills']],
    devArgs: (port) => ['dev', '--port', String(port)],
    readyPath: '/',
  },
  {
    id: 'open-design-frame',
    displayName: 'open-design-frame',
    color: '#7c3aed',
    icon: 'open-design-frame.svg',
    detect: { configFiles: ['open-design-frame.config.ts', 'open-design-frame.config.js', 'open-design-frame.config.mjs'], dependency: '@open-design-frame/core' },
    contentDir: 'frames',
    // The page of one item (`frames/<id>/…`) in the framework's own app.
    itemRoute: (id) => `/f/${encodeURIComponent(id)}`,
    create: 'npx @open-design-frame/core init my-frames',
    starter: 'my-frames',
    init: (dir) => ['@open-design-frame/core', ['init', dir]],
    cli: 'open-design-frame',
    afterUpdate: [['sync-skills']],
    // The dev server also serves the agent's MCP endpoint, at the port the workspace's .mcp.json names.
    devArgs: (port) => ['dev', '--port', String(port), '--mcp'],
    preferredPort: (dir) => mcpPort(dir, 'open-design-frame'),
    readyPath: '/',
  },
];

/**
 * The loopback port a workspace's .mcp.json points its agent at for this
 * server (`http://localhost:5173/mcp`), or null. When the dev server serves the
 * MCP endpoint itself, starting it there keeps the agent connected.
 */
export function mcpPort(dir, server) {
  try {
    const config = JSON.parse(readFileSync(path.join(dir, '.mcp.json'), 'utf8'));
    const url = new URL(config?.mcpServers?.[server]?.url);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null;
    const port = Number(url.port);
    return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : null;
  } catch {
    return null;
  }
}

export const frameworkById = (id) => FRAMEWORKS.find((f) => f.id === id);

function dependencies(dir) {
  try {
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return { ...pkg.dependencies, ...pkg.devDependencies };
  } catch {
    return {};
  }
}

/** The framework a folder is a workspace of, by its config file or core dependency; null if none. */
export function detectFramework(dir, frameworks = FRAMEWORKS) {
  for (const f of frameworks) {
    if (f.detect.configFiles.some((file) => existsSync(path.join(dir, file)))) return f;
  }
  const deps = dependencies(dir);
  return frameworks.find((f) => f.detect.dependency in deps) ?? null;
}

/**
 * The workspace's own copy of the framework CLI, or null before `pnpm install`.
 * On Windows node_modules/.bin holds a .cmd (or bun's .exe) beside a shell script
 * Windows cannot run, so the script is never the answer there.
 */
export function workspaceCli(dir, framework, platform = process.platform) {
  const bin = path.join(dir, 'node_modules', '.bin', framework.cli);
  const candidates = platform === 'win32' ? [`${bin}.exe`, `${bin}.cmd`] : [bin];
  return candidates.find((f) => existsSync(f)) ?? null;
}

/**
 * The framework package a workspace has: what it asks for in package.json and
 * what is installed. `local` when it links to a checkout (link:, file:,
 * workspace:), which an npm update must not touch.
 */
export function installedFramework(dir, framework) {
  const dep = framework.detect.dependency;
  let spec = null;
  let dev = false;
  try {
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
    spec = pkg.dependencies?.[dep] ?? pkg.devDependencies?.[dep] ?? null;
    dev = !pkg.dependencies?.[dep] && Boolean(pkg.devDependencies?.[dep]);
  } catch {
    // No package.json: nothing to compare.
  }
  let version = null;
  try {
    version = JSON.parse(readFileSync(path.join(dir, 'node_modules', dep, 'package.json'), 'utf8')).version ?? null;
  } catch {
    // Not installed yet.
  }
  return { name: dep, spec, dev, version, local: /^(link|file|workspace|portal):/.test(spec ?? '') };
}

/** a < b for x.y.z versions (pre-release tags ignored). */
export function older(a, b) {
  const parts = (v) => String(v).split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  return false;
}
