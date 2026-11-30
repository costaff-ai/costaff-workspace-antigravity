import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectFramework, frameworkById, FRAMEWORKS, installedFramework, older } from './frameworks.mjs';
import { trackRunning } from './running.mjs';
import { forgetUserPath, Servers, toolchain } from './servers.mjs';
import { canonical, checkWorkspace, costaffRecent, dataDir, defaultParent, discover, forgetModified, freeName, itemsIn, lastModified, NAME, watchItems, WorkspaceStore } from './store.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HERE, '..', 'web');
const ASSETS = path.join(HERE, '..', 'assets');
const LOOPBACK = ['127.0.0.1', 'localhost', '[::1]'];

// Who may frame the page. frame-ancestors checks every ancestor, up to the top window:
// Antigravity's (https://127.0.0.1, plugin://) and VS Code's (vscode-webview://, inside vscode-file://).
const FRAMERS = "'self' http://127.0.0.1:* http://localhost:* https://*.antigravity.google plugin: vscode-webview: vscode-file: antigravity: jetski: app: file:";
const csp = (nonce) => [
  "default-src 'self'",
  `script-src 'nonce-${nonce}'`,
  `style-src 'self' 'nonce-${nonce}'`,
  "img-src 'self' data:",
  "connect-src 'self'",
  // The workspaces' own dev servers, on other loopback ports.
  'frame-src http://127.0.0.1:* http://localhost:*',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  `frame-ancestors ${FRAMERS}`,
].join('; ');

/**
 * The page with its stylesheet and script inline, allowed by a nonce: inside
 * Antigravity (plugin://) the page's own <script src> never loads, as GCP
 * Companion found too.
 */
function page() {
  const nonce = randomBytes(16).toString('base64');
  const read = (f) => readFileSync(path.join(WEB, f), 'utf8');
  const html = read('index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style nonce="${nonce}">\n${read('style.css').replace(/<\/style/gi, '<\\/style')}</style>`)
    .replace('<script type="module" src="app.js"></script>', () => `<script nonce="${nonce}">\n${read('app.js').replace(/<\/script/gi, '<\\/script')}</script>`);
  return { html, nonce };
}

const FILES = {
  '/icons/logo.svg': ['logo.svg', ASSETS, 'image/svg+xml'],
  ...Object.fromEntries(FRAMEWORKS.map((f) => [`/icons/${f.icon}`, [f.icon, ASSETS, 'image/svg+xml']])),
};

const STATUS = { no_trash: 501, no_node: 424, exists: 409, bad_name: 400, bad_path: 400, missing: 404, not_workspace: 400, not_listed: 404, not_installed: 409, failed: 502, no_package_manager: 424, local_framework: 409 };

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

/** A request body as bytes, up to `limit` (a Word file to import). */
function readBytes(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('too_large'), { code: 'too_large' }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) {
        reject(Object.assign(new Error('too_large'), { code: 'bad_path' }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('bad_json'), { code: 'bad_path' }));
      }
    });
    req.on('error', reject);
  });
}

const hostOk = (host) => {
  try {
    return LOOPBACK.includes(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
};

/**
 * A write must come from the panel itself. Antigravity shows the panel at
 * plugin://<plugin>--<sidecar>-<port>/ and passes requests through with their
 * Origin; outside it (a browser, tests) the page is on loopback. A custom
 * header a cross-site page cannot add without a preflight, which this server
 * never grants, is required either way.
 */
function originAllowed(origin) {
  if (!origin) return true;
  try {
    const o = new URL(origin);
    return o.protocol === 'plugin:' || LOOPBACK.includes(o.hostname);
  } catch {
    return false;
  }
}
const writeAllowed = (req) => req.headers['x-costaff'] === '1' && originAllowed(req.headers.origin);

/**
 * Every /api/* call carries the panel's token: the host puts it on the page's
 * URL (?token=) and the page sends it back as X-Sidecar-Token. Antigravity and
 * the VS Code extension supply one; otherwise the server makes its own.
 */
function tokenOk(req, url, token) {
  const given = req.headers['x-sidecar-token'] ?? url.searchParams.get('token') ?? '';
  const a = Buffer.from(String(given));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The panel's HTTP server: the page and /api/*. Each shell (the Antigravity
 * sidecar, the VS Code extension) starts one and shows its page.
 * `token`: required on every /api/* call; a random one when none is given.
 */
/**
 * The newest version of a package on npm that is at least a day old, asked at
 * most every six hours. Only the package's name goes out (one of the four
 * framework packages). A day, because pnpm (11 and later) will not install a
 * version younger than that: reminding of one would offer an update that does
 * nothing. It also spares a release that is pulled soon after.
 */
const LATEST_TTL = 6 * 60 * 60 * 1000;
export const MIN_RELEASE_AGE = 24 * 60 * 60 * 1000;
const latestCache = new Map();
export async function latestVersion(name, { fetchImpl = fetch, now = Date.now() } = {}) {
  const hit = latestCache.get(name);
  if (hit && now - hit.at < LATEST_TTL) return hit.version;
  let version = null;
  try {
    const res = await fetchImpl(`https://registry.npmjs.org/${name.replace('/', '%2f')}`, { signal: AbortSignal.timeout(5000) });
    if (res.ok) version = settledLatest(await res.json(), now);
  } catch {
    // Offline or slow: no reminder this time.
  }
  latestCache.set(name, { at: now, version });
  return version;
}

/** From a registry document: the newest release (no pre-release tag) published at least a day before `now`. */
export function settledLatest(doc, now) {
  const times = doc?.time ?? {};
  const settled = Object.keys(doc?.versions ?? {}).filter(
    (v) => !v.includes('-') && times[v] && now - Date.parse(times[v]) >= MIN_RELEASE_AGE,
  );
  return settled.sort((a, b) => (older(a, b) ? 1 : older(b, a) ? -1 : 0))[0] ?? null;
}

export function createPanelServer({
  store = new WorkspaceStore(dataDir()),
  servers = new Servers(),
  suggestions = costaffRecent,
  token,
  log = () => {},
  // Whether to ask npm for frameworks' latest versions (a host setting may turn it off).
  checkUpdates = true,
  latest = latestVersion,
} = {}) {
  // A token too short to guess is no token: make one (the host's page then cannot use the API,
  // which fails closed rather than open).
  if (typeof token !== 'string' || token.length < 16) token = randomBytes(24).toString('base64url');
  const describe = (row) => {
    const f = frameworkById(row.frameworkId) ?? detectFramework(row.path);
    return {
      ...row,
      framework: f ? { id: f.id, name: f.displayName, color: f.color, icon: `icons/${f.icon}` } : null,
      server: servers.status(row.path),
      modifiedAt: lastModified(row.path, f),
    };
  };
  const listed = (dir) => store.list().find((r) => r.path === dir);

  // Item changes, for the list's "updated just now": each workspace whose items were listed is
  // watched, and every change goes to the pages listening on /api/events (server-sent events).
  const watched = new Map();
  const listeners = new Set();
  const watchFor = (dir) => {
    if (watched.has(dir)) return;
    watched.set(dir, watchItems(dir, (id) => {
      const line = `data: ${JSON.stringify({ path: dir, id, at: new Date().toISOString() })}\n\n`;
      for (const res of listeners) res.write(line);
    }));
  };

  const server = createServer(async (req, res) => {
    // One line per request, without the query (it holds the token).
    res.on('finish', () => log(`${req.method} ${(req.url ?? '/').split('?')[0]} ${res.statusCode} host=${req.headers.host ?? '-'} origin=${req.headers.origin ?? '-'}`));
    try {
      if (!hostOk(req.headers.host ?? '')) return send(res, 421, { error: 'host' });
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname.startsWith('/api/') && !tokenOk(req, url, token)) return send(res, 403, { error: 'forbidden' });

      if (req.method === 'GET' && url.pathname === '/') {
        const { html, nonce } = page();
        res.setHeader('Content-Security-Policy', csp(nonce));
        return send(res, 200, html, 'text/html; charset=utf-8');
      }
      if (req.method === 'GET' && FILES[url.pathname]) {
        const [file, dir, type] = FILES[url.pathname];
        return send(res, 200, readFileSync(path.join(dir, file)), type);
      }
      if (req.method === 'GET' && url.pathname === '/api/workspaces') {
        // ?fresh=1: the reload button; look at the folders again instead of the minute-old dates.
        if (url.searchParams.get('fresh') === '1') forgetModified();
        const rows = store.list();
        const known = new Set(rows.map((r) => r.path));
        return send(res, 200, {
          // For showing paths as ~/…
          home: os.homedir(),
          // How to start a workspace of each kind, for the empty list.
          frameworks: FRAMEWORKS.map((f) => ({ id: f.id, name: f.displayName, color: f.color, icon: `icons/${f.icon}`, create: f.create })),
          workspaces: rows.map(describe),
          suggestions: suggestions().filter((s) => !known.has(s.path)).map(describe),
        });
      }
      if (req.method === 'GET' && url.pathname === '/api/items') {
        // The documents (decks, sheets, …) in one workspace, for the list to show under it. Read only.
        let dir;
        try {
          dir = checkWorkspace(url.searchParams.get('path'));
        } catch (e) {
          return send(res, 400, { error: e.code ?? 'bad_path' });
        }
        watchFor(dir);
        return send(res, 200, { items: itemsIn(dir) });
      }
      if (req.method === 'GET' && url.pathname === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': ok\n\n');
        listeners.add(res);
        // A comment now and then keeps proxies and sleeping laptops from dropping it.
        const beat = setInterval(() => res.write(': beat\n\n'), 25_000);
        req.on('close', () => {
          clearInterval(beat);
          listeners.delete(res);
        });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/import') {
        // A Word file dropped or picked in the list, as raw bytes: written into the workspace,
        // turned into a document by its own open-doc, then removed. Listed open-doc workspaces only.
        if (!writeAllowed(req)) return send(res, 403, { error: 'forbidden' });
        const row = listed(url.searchParams.get('path') ?? '');
        if (!row) return send(res, 404, { error: 'not_listed' });
        const f = detectFramework(row.path);
        if (f?.id !== 'open-doc') return send(res, 400, { error: 'not_doc' });
        const name = path.basename(String(url.searchParams.get('name') ?? '')).replace(/[^\p{L}\p{N} ._()-]/gu, '_');
        if (!/\.(docx|docm|dotx|dotm|md|markdown)$/i.test(name)) return send(res, 400, { error: 'not_docx' });
        const bytes = await readBytes(req, 50 * 1024 * 1024);
        const tmp = path.join(row.path, '.costaff-import');
        mkdirSync(tmp, { recursive: true });
        writeFileSync(path.join(tmp, name), bytes);
        try {
          const { id, warnings } = await servers.importDoc(row.path, f, path.join('.costaff-import', name));
          return send(res, 200, { id, route: f.itemRoute(id), warnings });
        } catch (e) {
          return send(res, 500, { error: e.code ?? 'import_failed', log: e.log });
        } finally {
          rmSync(tmp, { recursive: true, force: true });
        }
      }
      if (req.method === 'GET' && url.pathname === '/api/setup') {
        // Whether to show the setup guide: never once it is finished, skipped, or a list exists.
        return send(res, 200, { done: store.setupDone() });
      }
      if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
        if (!writeAllowed(req)) return send(res, 403, { error: 'forbidden' });
        const body = await readJson(req);
        switch (url.pathname) {
          case '/api/workspaces/add':
            return send(res, 200, describe(store.add(body.path)));
          case '/api/workspaces/remove': {
            const dir = checkWorkspace(body.path);
            servers.stop(dir);
            store.remove(dir);
            return send(res, 200, { ok: true });
          }
          case '/api/open': {
            // Only folders the person added: a request cannot start code anywhere else.
            const row = listed(body.path);
            if (!row) return send(res, 404, { error: 'not_listed' });
            const f = detectFramework(row.path);
            if (!f) return send(res, 400, { error: 'not_workspace' });
            const entry = await servers.open(row.path, f);
            store.add(row.path);
            // VS Code's webviews keep the clipboard from framed pages: frame it through the proxy there.
            // `direct` stays the dev server's own address, for opening in a browser.
            const url = body.via === 'proxy' ? await servers.proxied(row.path) : entry.url;
            return send(res, 200, { url: url ?? entry.url, direct: entry.url });
          }
          case '/api/discover':
            // The project folders Antigravity has selected (file:// URIs from its workspace-change message).
            return send(res, 200, { workspaces: discover(body.uris).map(describe) });
          case '/api/host': {
            // What the host sent the page, in short, for the log: message types and theme variable names.
            const keys = Array.isArray(body.keys) ? body.keys.slice(0, 80).map(String).join(' ') : '';
            log(`host ${String(body.type).slice(0, 40)} ${keys}`.slice(0, 2000));
            return send(res, 200, { ok: true });
          }
          case '/api/install': {
            // Only folders the person added, as for /api/open: installing runs the packages' scripts.
            if (!listed(body.path)) return send(res, 404, { error: 'not_listed' });
            return send(res, 200, await servers.install(body.path));
          }
          case '/api/version': {
            // The workspace's framework package against npm's latest; only for listed folders.
            const row = listed(body.path);
            if (!row) return send(res, 404, { error: 'not_listed' });
            const f = detectFramework(row.path);
            if (!f) return send(res, 400, { error: 'not_workspace' });
            const pkg = installedFramework(row.path, f);
            if (!checkUpdates || pkg.local || !pkg.version) return send(res, 200, { ...pkg, latest: null, outdated: false });
            const newest = await latest(pkg.name);
            return send(res, 200, { ...pkg, latest: newest, outdated: Boolean(newest && older(pkg.version, newest)) });
          }
          case '/api/update': {
            // Updating runs the package manager and the framework's CLI: listed folders only.
            const row = listed(body.path);
            if (!row) return send(res, 404, { error: 'not_listed' });
            const f = detectFramework(row.path);
            if (!f) return send(res, 400, { error: 'not_workspace' });
            const pkg = installedFramework(row.path, f);
            if (pkg.local) return send(res, 409, { error: 'local_framework' });
            return send(res, 200, await servers.update(row.path, f, pkg));
          }
          case '/api/install/status':
            return send(res, 200, servers.installStatus(String(body.path)));
          case '/api/log': {
            // A listed workspace's dev server output (its own lines, on this computer).
            if (!listed(body.path)) return send(res, 404, { error: 'not_listed' });
            return send(res, 200, servers.logOf(body.path));
          }
          case '/api/reveal': {
            // Shows a workspace folder in the system's file manager (Finder on macOS): any open-x
            // workspace, listed or suggested, since it only opens a window.
            const dir = checkWorkspace(body.path);
            const [cmd, args] =
              process.platform === 'darwin' ? ['open', ['-R', dir]] : process.platform === 'win32' ? ['explorer', [dir]] : ['xdg-open', [dir]];
            spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
            return send(res, 200, { ok: true });
          }
          case '/api/setup/check': {
            // Node.js may have been installed since the panel started: ask the login shell again.
            forgetUserPath();
            return send(res, 200, await toolchain(servers.pathFor));
          }
          case '/api/setup/place': {
            // Where a new workspace goes (the open project, else Documents/CoStaff) and a free name per kind there.
            let place = defaultParent(body.uris);
            if (typeof body.parent === 'string' && path.isAbsolute(body.parent)) place = { parent: body.parent, project: false };
            const names = Object.fromEntries(FRAMEWORKS.map((f) => [f.id, freeName(place.parent, f.starter)]));
            return send(res, 200, { ...place, home: os.homedir(), names });
          }
          case '/api/create': {
            // The setup guide's one action: run a known framework's init in a folder the person chose.
            const f = frameworkById(body.framework);
            if (!f?.init) return send(res, 400, { error: 'not_workspace' });
            const name = String(body.name ?? '').trim();
            if (!NAME.test(name)) return send(res, 400, { error: 'bad_name' });
            let parent = typeof body.parent === 'string' ? body.parent : '';
            if (!path.isAbsolute(parent)) return send(res, 400, { error: 'bad_path' });
            // Only the default place may be made here; any other folder must exist already.
            if (!existsSync(parent)) {
              if (parent !== defaultParent([]).parent) return send(res, 404, { error: 'missing' });
              mkdirSync(parent, { recursive: true });
            }
            if (!statSync(parent).isDirectory()) return send(res, 400, { error: 'bad_path' });
            parent = canonical(parent);
            const target = path.join(parent, name);
            const running = servers.installStatus(target);
            if (existsSync(target) && running.state !== 'installing') return send(res, 409, { error: 'exists' });
            return send(res, 200, { path: target, ...(await servers.create(parent, name, f)) });
          }
          case '/api/create/status': {
            const target = String(body.path ?? '');
            const status = servers.installStatus(target);
            // Done: the new folder joins the list, as if the person had added it.
            if (status.state === 'done' && !store.list().some((r) => r.path === target)) {
              try {
                store.add(target);
              } catch (e) {
                return send(res, 200, { ...status, state: 'failed', log: `${status.log}\n${e.message}` });
              }
            }
            return send(res, 200, status);
          }
          case '/api/setup/done':
            store.markSetupDone();
            return send(res, 200, { ok: true });
          case '/api/rename': {
            // A listed workspace only, renamed beside itself; its server stops first.
            const row = listed(body.path);
            if (!row) return send(res, 404, { error: 'not_listed' });
            servers.stop(row.path);
            await new Promise((r) => setTimeout(r, 300));
            return send(res, 200, describe(store.rename(row.path, body.name)));
          }
          case '/api/trash': {
            // To the Trash, never deleted for good; a listed workspace only.
            const row = listed(body.path);
            if (!row) return send(res, 404, { error: 'not_listed' });
            servers.stop(row.path);
            await new Promise((r) => setTimeout(r, 300));
            store.trash(row.path);
            return send(res, 200, { ok: true });
          }
          case '/api/stop': {
            if (listed(body.path)) servers.stop(body.path);
            return send(res, 200, { ok: true });
          }
        }
      }
      send(res, 404, { error: 'not_found' });
    } catch (e) {
      const code = e?.code && STATUS[e.code] ? e.code : null;
      if (!code) console.error(e);
      send(res, code ? STATUS[code] : 500, { error: code ?? 'internal', log: e?.log ?? '' });
    }
  });
  server.on('close', () => {
    for (const stop of watched.values()) stop();
    for (const res of listeners) res.end();
  });
  return { server, servers, token };
}

/**
 * `opts.running`: { host } to keep running.json (running.mjs) in step with this
 * panel's dev servers; hosts pass it, tests leave it out.
 */
export function startPanelServer(port = 0, opts) {
  const { server, servers, token } = createPanelServer(opts);
  const untrack = opts?.running ? trackRunning(servers, { host: opts.running.host, log: opts.log }) : () => {};
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const bound = server.address().port;
      // Proxies let only the panel frame the workspaces they serve.
      servers.panelPort = bound;
      resolve({
        server,
        servers,
        token,
        port: bound,
        untrack,
        close: () =>
          new Promise((r) => {
            servers.stopAll();
            untrack();
            server.close(() => r());
            server.closeAllConnections?.();
          }),
      });
    });
  });
}

/** Runs a panel server as this process's job, closing it (and its dev servers) on exit. */
export async function runPanelServer(port, opts) {
  const running = await startPanelServer(port, opts);
  // No token here: a host's log (Antigravity's sidecar.log) must not hold it.
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => running.close().finally(() => process.exit(0)));
  }
  // The dev servers are in their own process groups; take them down with the panel.
  process.on('exit', () => {
    running.servers.stopAll();
    running.untrack();
  });
  return running;
}

// `pnpm dev`: the panel in a browser.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const running = await runPanelServer(Number(process.env.PORT || 8790), { log: (line) => console.error(line), running: { host: 'browser' } });
  // `pnpm dev` only: the address with its token, for whoever ran it.
  console.error(`CoStaff Workspace panel on http://127.0.0.1:${running.port}/?token=${running.token}`);
}
