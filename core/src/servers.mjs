import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { workspaceCli } from './frameworks.mjs';
import { startProxy } from './proxy.mjs';

/** Whether nothing listens on `port` at this loopback address (Vite may take ::1 only). */
function freeOn(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err) => resolve(err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT'));
    server.listen(port, host, () => server.close(() => resolve(true)));
  });
}

/** `preferred` when it is free on both loopback addresses, otherwise any free port. */
export async function portFor(preferred) {
  if (preferred && (await freeOn(preferred, '127.0.0.1')) && (await freeOn(preferred, '::1'))) return preferred;
  return freePort();
}

/** A port the OS says is free on loopback right now. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

let loginPath = null;

/** Forgets the login shell's PATH: Node.js was just installed, so ask again. */
export function forgetUserPath() {
  loginPath = null;
}

/**
 * What the setup guide checks before making a workspace: a Node.js and npm
 * (which npx comes with) on the PATH the panel's children get, and pnpm if there.
 */
export async function toolchain(pathFor = userPath) {
  const PATH = await pathFor();
  const node = which('node', PATH);
  const version = node
    ? await new Promise((resolve) => {
        let out = '';
        const child = launch(node, ['--version'], { env: { ...process.env, PATH }, stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
        child.stdout.on('data', (c) => (out += c));
        child.on('error', () => resolve(null));
        child.on('close', (code) => resolve(code === 0 ? out.trim() : null));
      })
    : null;
  return { node: version, npm: Boolean(which('npm', PATH) && which('npx', PATH)), pnpm: Boolean(which('pnpm', PATH)) };
}

/**
 * The PATH a terminal would have. A host may start the panel with a short PATH
 * (Antigravity runs it with its own Node), where the user's node, pnpm or npm
 * are missing; their login shell knows where those are. Asked once, briefly.
 */
export function userPath() {
  loginPath ??= new Promise((resolve) => {
    const base = [path.dirname(process.execPath), process.env.PATH].filter(Boolean);
    if (process.platform === 'win32' || !process.env.SHELL) return resolve(base.join(path.delimiter));
    const child = spawn(process.env.SHELL, ['-ilc', 'printf "__PATH__%s__PATH__" "$PATH"'], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000 });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    const done = () => {
      const found = /__PATH__(.*?)__PATH__/s.exec(out)?.[1];
      resolve([...base, found].filter(Boolean).join(path.delimiter));
    };
    child.on('error', done);
    child.on('close', done);
  });
  return loginPath;
}

/** The absolute path of an executable on `PATH`, or null. */
export function which(name, PATH, platform = process.platform) {
  // Windows finds a command by its extension (pnpm.cmd, bun.exe); the bare name beside
  // it is a shell script for Git Bash, which Windows itself cannot run.
  const win = platform === 'win32';
  const exts = win ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean).map((e) => e.toLowerCase()) : [''];
  for (const dir of PATH.split(win ? ';' : path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const file = path.join(dir, name + ext);
      try {
        accessSync(file, win ? constants.F_OK : constants.X_OK);
        return file;
      } catch {
        // Not here.
      }
    }
  }
  return null;
}

/**
 * spawn()'s arguments for running `command`. Node runs a .cmd or .bat (what npm and
 * pnpm put in node_modules/.bin and on PATH on Windows) only through cmd.exe, so on
 * Windows it becomes one quoted command line for the shell. Every value is quoted;
 * cmd.exe would still expand %…% and stop at a quote, so those are refused.
 */
export function spawnArgs(command, args, platform = process.platform) {
  if (platform !== 'win32' || !/\.(cmd|bat)$/i.test(command)) return [command, args, {}];
  for (const a of [command, ...args]) {
    if (/["%\r\n]/.test(a)) throw Object.assign(new Error(`unsafe_argument: ${a}`), { code: 'failed' });
  }
  return [[command, ...args].map((a) => `"${a}"`).join(' '), [], { shell: true }];
}

/** spawn(), but able to run a Windows .cmd, and never with a console window of its own. */
function launch(command, args, options) {
  const [file, list, extra] = spawnArgs(command, args);
  return spawn(file, list, { ...options, ...extra, windowsHide: true });
}

/**
 * The package manager a workspace uses: its package.json's packageManager,
 * else its lockfile, else pnpm (open-x's own) when there is one, else npm.
 */
export function packageManager(dir, PATH) {
  try {
    const declared = /^(pnpm|npm|yarn|bun)@/.exec(JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).packageManager ?? '')?.[1];
    if (declared) return declared;
  } catch {
    // No package.json, or not JSON: the lockfiles decide.
  }
  const locks = [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun'], ['package-lock.json', 'npm']];
  for (const [file, pm] of locks) if (existsSync(path.join(dir, file))) return pm;
  return which('pnpm', PATH) ? 'pnpm' : 'npm';
}

/** Keeps the last lines a process printed, for showing why it failed. */
class Tail {
  lines = [];
  partial = '';
  push(chunk) {
    const parts = (this.partial + chunk.toString().replace(/\r\n?/g, '\n')).split('\n');
    this.partial = parts.pop() ?? '';
    this.lines.push(...parts.map((l) => l.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')));
    if (this.lines.length > 200) this.lines.splice(0, this.lines.length - 200);
  }
  text(n = 30) {
    return [...this.lines, this.partial].filter(Boolean).slice(-n).join('\n');
  }
}

/**
 * One dev server per workspace, started on first open and kept until the
 * panel's process ends. The CLI in node_modules/.bin is a shell wrapper around
 * Node, so each runs in its own process group and is signalled as a group
 * (on Windows, a .cmd wrapper whose process tree taskkill stops).
 */
export class Servers {
  /** @type {Map<string, {framework: object, port: number, url: string, state: string, child: import('node:child_process').ChildProcess | null, tail: Tail, ready: Promise<void>}>} */
  running = new Map();

  /** @type {Map<string, {state: 'installing' | 'done' | 'failed', tail: Tail, manager: string}>} */
  installs = new Map();

  /** `pathFor`: the PATH children get (tests pass their own instead of asking the login shell). */
  /** `extraFramers`: more origins allowed to frame proxied pages (test harnesses only). */
  constructor({ readyTimeoutMs = 90_000, pathFor = userPath, extraFramers = [] } = {}) {
    this.readyTimeoutMs = readyTimeoutMs;
    this.pathFor = pathFor;
    this.extraFramers = extraFramers;
  }

  /** Called when a dev server starts, is ready, stops or exits (running.json listens). */
  onChange = null;

  #changed() {
    try {
      this.onChange?.();
    } catch {
      // A listener's failure is not the dev server's.
    }
  }

  /** The dev server's last lines, whatever its state: for "Show log". */
  logOf(dir) {
    const e = this.running.get(dir);
    return e ? { state: e.state, url: e.url, log: e.tail.text(200) } : { state: 'stopped', log: '' };
  }

  installStatus(dir) {
    const i = this.installs.get(dir);
    return i ? { state: i.state, manager: i.manager, step: i.step, log: i.tail.text(12) } : { state: 'none' };
  }

  /**
   * Runs the workspace's package manager (`pnpm install`, …) in the background;
   * installStatus() tells how it goes. One at a time per workspace.
   */
  async install(dir) {
    return this.#job(dir, (manager) => [[manager, ['install']]]);
  }

  /**
   * Updates the workspace's framework package to its latest version, then runs
   * the framework's own after-update commands (sync skills, …), as CoStaff
   * Desktop does. Stops the workspace's dev server first; reopening starts the new one.
   */
  async update(dir, framework, pkg) {
    this.stop(dir);
    const add = (manager) => ({ npm: ['install'], pnpm: ['add'], yarn: ['add'], bun: ['add'] })[manager] ?? ['install'];
    return this.#job(dir, (manager) => [
      [manager, [...add(manager), ...(pkg.dev ? ['-D'] : []), `${pkg.name}@latest`]],
      ...framework.afterUpdate.map((args) => [workspaceCli(dir, framework) ?? path.join(dir, 'node_modules', '.bin', framework.cli), args]),
    ]);
  }

  /**
   * Makes a new workspace for the setup guide: the framework's own `init` through
   * npx in `parent`, then the package install in the new folder. installStatus(target)
   * tells how it goes; `step` says which of the two is running.
   */
  async create(parent, name, framework) {
    const target = path.join(parent, name);
    const current = this.installs.get(target);
    if (current?.state === 'installing') return this.installStatus(target);
    const PATH = await this.pathFor();
    const npx = which('npx', PATH);
    if (!npx || !which('node', PATH)) throw Object.assign(new Error('no_node'), { code: 'no_node' });
    const [pkg, args] = framework.init(name);
    const entry = { state: 'installing', tail: new Tail(), manager: 'npx', step: 'init' };
    this.installs.set(target, entry);
    const env = { ...process.env, PATH, FORCE_COLOR: '0', CI: '1', npm_config_yes: 'true' };
    const run = (command, list, cwd) =>
      new Promise((resolve) => {
        const child = launch(command, list, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
        child.stdout.on('data', (c) => entry.tail.push(c));
        child.stderr.on('data', (c) => entry.tail.push(c));
        child.on('error', (e) => {
          entry.tail.push(`${e.message}\n`);
          resolve(false);
        });
        child.on('close', (code) => resolve(code === 0));
      });
    (async () => {
      if (!(await run(npx, ['--yes', `${pkg}@latest`, ...args], parent))) return (entry.state = 'failed');
      entry.step = 'install';
      const manager = packageManager(target, PATH);
      entry.manager = manager;
      const bin = which(manager, PATH);
      if (!bin || !(await run(bin, ['install'], target))) return (entry.state = 'failed');
      entry.state = 'done';
    })();
    return this.installStatus(target);
  }

  /** Runs steps one after another in the background; installStatus() tells how it goes. */
  async #job(dir, steps) {
    const current = this.installs.get(dir);
    if (current?.state === 'installing') return this.installStatus(dir);
    const PATH = await this.pathFor();
    const manager = packageManager(dir, PATH);
    const bin = which(manager, PATH);
    if (!bin) throw Object.assign(new Error('no_package_manager'), { code: 'no_package_manager' });
    const entry = { state: 'installing', tail: new Tail(), manager };
    this.installs.set(dir, entry);
    const env = { ...process.env, PATH, FORCE_COLOR: '0', CI: '1' };
    const run = ([command, args]) =>
      new Promise((resolve) => {
        const child = launch(command === manager ? bin : command, args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
        child.stdout.on('data', (c) => entry.tail.push(c));
        child.stderr.on('data', (c) => entry.tail.push(c));
        child.on('error', (e) => {
          entry.tail.push(`${e.message}\n`);
          resolve(false);
        });
        child.on('close', (code) => resolve(code === 0));
      });
    (async () => {
      for (const step of steps(manager)) {
        if (!(await run(step))) {
          entry.state = 'failed';
          return;
        }
      }
      entry.state = 'done';
    })();
    return this.installStatus(dir);
  }

  status(dir) {
    const s = this.running.get(dir);
    return s ? { state: s.state, url: s.url, log: s.state === 'failed' || s.state === 'crashed' ? s.tail.text() : '' } : { state: 'stopped' };
  }

  /** Starts the workspace's server (or reuses a live one) and resolves when it answers. */
  async open(dir, framework) {
    const live = this.running.get(dir);
    if (live && (live.state === 'ready' || live.state === 'starting')) {
      await live.ready;
      return live;
    }
    // A failed or crashed one's proxy would go on forwarding to a port another program may take.
    live?.proxy?.then((p) => p.close(), () => {});
    const cli = workspaceCli(dir, framework);
    if (!cli) throw Object.assign(new Error('not_installed'), { code: 'not_installed' });
    const port = await portFor(framework.preferredPort?.(dir));
    // Vite listens on `localhost`, which may be ::1 only, so 127.0.0.1 would not answer.
    const url = `http://localhost:${port}/`;
    // The CLI's `#!/usr/bin/env node` must find a node: the host's, or the user's own.
    const env = { ...process.env, PATH: await this.pathFor(), BROWSER: 'none', FORCE_COLOR: '0' };
    // Its own process group, to stop it whole; not on Windows, where `detached` means a
    // console window of its own and taskkill /t stops the tree instead.
    const child = launch(cli, framework.devArgs(port), { cwd: dir, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    const entry = { framework, port, url, state: 'starting', startedAt: new Date().toISOString(), child, tail: new Tail(), ready: Promise.resolve() };
    this.running.set(dir, entry);
    this.#changed();
    child.stdout.on('data', (c) => entry.tail.push(c));
    child.stderr.on('data', (c) => entry.tail.push(c));
    child.on('error', (e) => entry.tail.push(`${e.message}\n`));
    child.on('exit', () => {
      entry.child = null;
      entry.state = entry.state === 'starting' ? 'failed' : entry.state === 'stopping' ? 'stopped' : 'crashed';
      this.#changed();
    });
    entry.ready = this.#waitReady(entry, framework.readyPath);
    await entry.ready;
    return entry;
  }

  async #waitReady(entry, readyPath) {
    const deadline = Date.now() + this.readyTimeoutMs;
    const target = new URL(readyPath, entry.url).href;
    while (Date.now() < deadline) {
      if (entry.state !== 'starting') throw Object.assign(new Error('exited'), { code: 'failed', log: entry.tail.text() });
      try {
        const res = await fetch(target, { signal: AbortSignal.timeout(2000) });
        if (res.ok) {
          entry.state = 'ready';
          this.#changed();
          return;
        }
      } catch {
        // Not listening yet.
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    this.#signal(entry, 'SIGKILL');
    entry.state = 'failed';
    this.#changed();
    throw Object.assign(new Error('timeout'), { code: 'failed', log: entry.tail.text() });
  }

  #signal(entry, sig) {
    const pid = entry.child?.pid;
    if (!pid) return;
    if (process.platform === 'win32') {
      // No process groups: kill the tree (cmd.exe, the CLI's node, Vite's workers) by its root.
      const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
      spawn(taskkill, ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true }).on('error', () => entry.child?.kill());
      return;
    }
    try {
      process.kill(-pid, sig);
    } catch {
      try {
        entry.child?.kill(sig);
      } catch {
        // Already gone.
      }
    }
  }

  /**
   * The workspace's dev server behind the clipboard proxy (see proxy.mjs), for a
   * host whose frames cannot use the clipboard. One per workspace, made on first ask.
   */
  async proxied(dir) {
    const entry = this.running.get(dir);
    if (!entry || entry.state !== 'ready') return null;
    entry.proxy ??= startProxy(entry.port, { panelPort: this.panelPort, extraFramers: this.extraFramers });
    return (await entry.proxy).url;
  }

  /**
   * Turns a Word file into a document with the workspace's own `open-doc import` (the same
   * import its MCP server offers). `relFile` is inside the workspace. Resolves with the new
   * document's id, or rejects with the CLI's last lines.
   */
  async importDoc(dir, framework, relFile, { timeoutMs = 120_000 } = {}) {
    const cli = workspaceCli(dir, framework);
    if (!cli) throw Object.assign(new Error('not_installed'), { code: 'not_installed' });
    const env = { ...process.env, PATH: await this.pathFor(), FORCE_COLOR: '0', NO_COLOR: '1' };
    const child = launch(cli, ['import', relFile], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const tail = new Tail();
    child.stdout.on('data', (c) => tail.push(c));
    child.stderr.on('data', (c) => tail.push(c));
    const code = await new Promise((resolve) => {
      const timer = setTimeout(() => child.kill(), timeoutMs);
      child.on('error', (e) => { tail.push(`${e.message}\n`); });
      child.on('close', (c) => { clearTimeout(timer); resolve(c); });
    });
    const out = tail.text(60);
    // "✓ <title> → docs/<id>/index.tsx (n blocks)"
    const id = out.match(/→\s*docs[\\/]([^\\/\s]+)[\\/]/)?.[1];
    if (code !== 0 || !id) throw Object.assign(new Error('import_failed'), { code: 'import_failed', log: out });
    return { id, warnings: out.split('\n').filter((l) => /^\s*!/.test(l)).map((l) => l.replace(/^\s*!\s*/, '')) };
  }

  stop(dir) {
    const entry = this.running.get(dir);
    if (!entry) return;
    entry.proxy?.then((p) => p.close(), () => {});
    entry.state = 'stopping';
    this.#signal(entry, 'SIGTERM');
    this.running.delete(dir);
    this.#changed();
  }

  stopAll() {
    for (const dir of [...this.running.keys()]) this.stop(dir);
  }
}
