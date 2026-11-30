import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, watch, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectFramework } from './frameworks.mjs';

/** Where the panel keeps its list when its shell names no folder. */
export function dataDir() {
  return path.join(os.homedir(), '.costaff-workspace-plugin');
}

const MAX = 30;

/**
 * A folder as the disk spells it. macOS does not mind case, so /users/me/x and
 * /Users/me/x are one folder; the real path (and its symlinks resolved) makes
 * them one entry, and lets ~/ shorten it.
 */
export function canonical(dir) {
  try {
    return realpathSync.native(dir);
  } catch {
    return dir;
  }
}

/** The workspaces opened in the panel, most recent first. */
export class WorkspaceStore {
  constructor(dir) {
    this.file = path.join(dir, 'workspaces.json');
  }

  list() {
    let rows = [];
    try {
      rows = JSON.parse(readFileSync(this.file, 'utf8'));
    } catch {
      return [];
    }
    if (!Array.isArray(rows)) return [];
    // Entries saved before paths were made canonical may name one folder twice: keep the first.
    const seen = new Set();
    return rows
      .filter((r) => r && typeof r.path === 'string')
      .map((r) => ({ ...r, path: canonical(r.path) }))
      .filter((r) => !seen.has(r.path) && seen.add(r.path));
  }

  #write(rows) {
    mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(rows.slice(0, MAX), null, 2)}\n`);
    renameSync(tmp, this.file);
  }

  /** Adds (or moves to the top) a folder after checking it is an open-x workspace. */
  add(input) {
    const dir = checkWorkspace(input);
    const framework = detectFramework(dir);
    const row = { path: dir, name: path.basename(dir), frameworkId: framework.id, openedAt: new Date().toISOString() };
    this.#write([row, ...this.list().filter((r) => r.path !== dir)]);
    return row;
  }

  remove(dir) {
    this.#write(this.list().filter((r) => r.path !== dir));
  }

  /** Renames a listed workspace's folder in place (same parent) and keeps its place in the list. */
  rename(dir, name) {
    if (typeof name !== 'string' || !NAME.test(name)) throw Object.assign(new Error('bad_name'), { code: 'bad_name' });
    const target = path.join(path.dirname(dir), name);
    if (target === dir) return this.list().find((r) => r.path === dir);
    if (existsSync(target)) throw Object.assign(new Error('exists'), { code: 'exists' });
    renameSync(dir, target);
    const next = canonical(target);
    const rows = this.list().map((r) => (r.path === dir ? { ...r, path: next, name } : r));
    this.#write(rows);
    return rows.find((r) => r.path === next);
  }

  /** Moves a listed workspace's folder to the Trash (recoverable) and drops it from the list. */
  trash(dir) {
    moveToTrash(dir);
    this.remove(dir);
  }

  /** Whether the setup guide is behind this person: finished or skipped, or a list from before it. */
  setupDone() {
    if (this.list().length) return true;
    try {
      return JSON.parse(readFileSync(this.#setupFile(), 'utf8')).done === true;
    } catch {
      return false;
    }
  }

  markSetupDone() {
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeFileSync(this.#setupFile(), `${JSON.stringify({ done: true, at: new Date().toISOString() })}\n`);
  }

  #setupFile() {
    return path.join(path.dirname(this.file), 'setup.json');
  }
}

/** A new workspace's folder name: letters, digits, - and _, as every framework's init accepts. */
export const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/**
 * Where the setup guide puts a new workspace, unless the person picks a folder:
 * the project open in the editor (so the agent beside it sees the workspace),
 * else Documents/CoStaff (or ~/CoStaff without a Documents folder).
 */
export function defaultParent(uris) {
  for (const uri of Array.isArray(uris) ? uris.slice(0, 10) : []) {
    try {
      const u = new URL(String(uri));
      if (u.protocol !== 'file:') continue;
      const dir = canonical(fileURLToPath(u));
      if (dir === canonical(os.homedir()) || dir === path.parse(dir).root) continue;
      if (existsSync(dir) && statSync(dir).isDirectory()) return { parent: dir, project: true };
    } catch {
      // Not a folder on this computer.
    }
  }
  const docs = path.join(os.homedir(), 'Documents');
  return { parent: path.join(existsSync(docs) ? docs : os.homedir(), 'CoStaff'), project: false };
}

/** `base`, or base-2, base-3, … : the first name not taken in `parent`. */
export function freeName(parent, base) {
  for (let i = 1; i < 100; i++) {
    const name = i === 1 ? base : `${base}-${i}`;
    if (!existsSync(path.join(parent, name))) return name;
  }
  return `${base}-${Date.now()}`;
}

/** An absolute, existing folder that some framework recognises; throws with a code otherwise. */
export function checkWorkspace(input) {
  const raw = typeof input === 'string' ? input.trim() : '';
  const expanded = /^~[\\/]/.test(raw) ? path.join(os.homedir(), raw.slice(2)) : raw;
  if (!expanded || !path.isAbsolute(expanded)) throw Object.assign(new Error('bad_path'), { code: 'bad_path' });
  if (!existsSync(expanded) || !statSync(expanded).isDirectory()) throw Object.assign(new Error('missing'), { code: 'missing' });
  const dir = canonical(path.resolve(expanded));
  if (!detectFramework(dir)) throw Object.assign(new Error('not_workspace'), { code: 'not_workspace' });
  return dir;
}

/**
 * The workspace a path belongs to: the folder itself, or the nearest folder above
 * a file or folder inside one (a document, `docs/report/index.tsx`). Stops below
 * the home folder and the disk's root; throws with checkWorkspace's codes.
 */
export function workspaceFor(input) {
  const raw = typeof input === 'string' ? input.trim() : '';
  const expanded = /^~[\\/]/.test(raw) ? path.join(os.homedir(), raw.slice(2)) : raw;
  if (!expanded || !path.isAbsolute(expanded)) throw Object.assign(new Error('bad_path'), { code: 'bad_path' });
  if (!existsSync(expanded)) throw Object.assign(new Error('missing'), { code: 'missing' });
  const home = canonical(os.homedir());
  let dir = canonical(path.resolve(expanded));
  if (!statSync(dir).isDirectory()) dir = path.dirname(dir);
  for (let i = 0; i < 12; i++) {
    if (dir === home || dir === path.parse(dir).root) break;
    if (detectFramework(dir)) return dir;
    dir = path.dirname(dir);
  }
  throw Object.assign(new Error('not_workspace'), { code: 'not_workspace' });
}

/**
 * The page in `dir`'s framework app for a file or folder inside one of its items
 * (`docs/q1/index.tsx` → `/d/q1`), or null for anything else in the workspace.
 */
export function itemRouteIn(dir, input) {
  const raw = typeof input === 'string' ? input.trim() : '';
  const expanded = /^~[\\/]/.test(raw) ? path.join(os.homedir(), raw.slice(2)) : raw;
  const framework = detectFramework(dir);
  if (!framework?.itemRoute || !expanded) return null;
  const parts = path.relative(dir, canonical(path.resolve(expanded))).split(path.sep);
  if (parts[0] !== framework.contentDir || !parts[1] || parts[1].startsWith('.')) return null;
  return framework.itemRoute(parts[1]);
}

/**
 * The items in a workspace (the documents of open-doc, the decks of open-slide, …): one per
 * folder in its content folder, newest first, each with its page in the framework app.
 * Hidden and _private folders are left out; at most `limit`.
 */
export function itemsIn(dir, { limit = 200 } = {}) {
  const framework = detectFramework(dir);
  if (!framework?.itemRoute || !framework.contentDir) return [];
  const content = path.join(dir, framework.contentDir);
  let entries;
  try {
    entries = readdirSync(content, { withFileTypes: true });
  } catch {
    return [];
  }
  const items = [];
  for (const e of entries) {
    if (!e.isDirectory() || /^[._]/.test(e.name)) continue;
    const folder = path.join(content, e.name);
    // When it changed: the newest of the folder and what is directly in it.
    let newest = 0;
    try {
      newest = statSync(folder).mtimeMs;
      for (const f of readdirSync(folder)) newest = Math.max(newest, statSync(path.join(folder, f)).mtimeMs);
    } catch {
      // Gone or unreadable while listing: keep the folder's own date.
    }
    items.push({ id: e.name, title: itemTitle(folder), route: framework.itemRoute(e.name), modifiedAt: newest ? new Date(newest).toISOString() : null });
    if (items.length >= limit) break;
  }
  return items.sort((a, b) => (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? ''));
}

/**
 * An item's own title, as its framework writes it: `title` in the `export const meta` of its
 * index.tsx (open-doc, open-slide, open-dashboard, open-design-frame), or the top-level
 * "title" of its workbook.json (open-spreadsheet). Null when there is none to read.
 */
export function itemTitle(folder) {
  for (const name of ['index.tsx', 'index.ts', 'index.jsx', 'index.js', 'workbook.json']) {
    let text;
    try {
      const file = path.join(folder, name);
      if (statSync(file).size > 4 * 1024 * 1024) continue;
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (name.endsWith('.json')) {
      const m = text.match(/^\s*\{[\s\S]{0,200}?"title"\s*:\s*"((?:\\.|[^"\\])*)"/);
      if (m) return clean(JSON.parse(`"${m[1]}"`));
      continue;
    }
    const meta = text.search(/export\s+const\s+meta\b/);
    if (meta < 0) continue;
    const m = text.slice(meta, meta + 3000).match(/\btitle\s*:\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/);
    if (m) return clean(m[2].replace(/\\(.)/g, '$1'));
  }
  return null;
}
const clean = (t) => {
  const s = String(t).replace(/\s+/g, ' ').trim();
  return s && !s.includes('${') ? s.slice(0, 200) : null;
};

/**
 * Calls `onChange(id)` when anything in one of a workspace's items changes on disk (an agent
 * or a person saving it), at most once a second per item. Returns a function that stops it.
 */
export function watchItems(dir, onChange) {
  const framework = detectFramework(dir);
  if (!framework?.contentDir) return () => {};
  const content = path.join(dir, framework.contentDir);
  const last = new Map();
  let watcher;
  try {
    watcher = watch(content, { recursive: true }, (_event, file) => {
      const id = String(file ?? '').split(/[\\/]/)[0];
      if (!id || /^[._]/.test(id)) return;
      const now = Date.now();
      if (now - (last.get(id) ?? 0) < 1000) return;
      last.set(id, now);
      onChange(id);
    });
  } catch {
    return () => {};
  }
  watcher.on('error', () => {});
  return () => watcher.close();
}

/**
 * The system's Trash, by hand, since Node has no API for it: macOS ~/.Trash, Linux the
 * freedesktop trash (with the .trashinfo the file manager restores from). Elsewhere, or across
 * disks (a rename cannot cross them), it refuses rather than deleting for good.
 */
export function moveToTrash(dir, { platform = process.platform, home = os.homedir(), now = new Date() } = {}) {
  const base = path.basename(dir);
  const free = (folder) => {
    for (let i = 1; i < 1000; i++) {
      const name = i === 1 ? base : `${base} ${i}`;
      if (!existsSync(path.join(folder, name))) return name;
    }
    throw Object.assign(new Error('no_trash'), { code: 'no_trash' });
  };
  const move = (from, to) => {
    try {
      renameSync(from, to);
    } catch (e) {
      throw Object.assign(new Error('no_trash'), { code: 'no_trash', cause: e });
    }
  };
  if (platform === 'darwin') {
    const trash = path.join(home, '.Trash');
    move(dir, path.join(trash, free(trash)));
    return;
  }
  if (platform === 'linux') {
    const root = path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'Trash');
    mkdirSync(path.join(root, 'files'), { recursive: true });
    mkdirSync(path.join(root, 'info'), { recursive: true });
    const name = free(path.join(root, 'files'));
    const stamp = now.toISOString().slice(0, 19);
    writeFileSync(path.join(root, 'info', `${name}.trashinfo`), `[Trash Info]\nPath=${encodeURI(dir)}\nDeletionDate=${stamp}\n`);
    move(dir, path.join(root, 'files', name));
    return;
  }
  throw Object.assign(new Error('no_trash'), { code: 'no_trash' });
}

/** Workspaces CoStaff Desktop opened that this panel can show, as suggestions. */
export function costaffRecent(file = path.join(os.homedir(), 'Library', 'Application Support', 'CoStaff Desktop', 'recent.json')) {
  try {
    const rows = JSON.parse(readFileSync(file, 'utf8'));
    return rows
      .filter((r) => r && typeof r.path === 'string' && existsSync(r.path) && detectFramework(r.path))
      .map((r) => {
        const dir = canonical(r.path);
        return { path: dir, name: path.basename(dir), frameworkId: detectFramework(dir).id };
      });
  } catch {
    return [];
  }
}

const SKIP = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'Library', 'Applications']);

/**
 * The open-x workspaces in a project folder Antigravity says is selected: the
 * folder itself if it is one, else those up to three levels down (no hidden
 * folders, no node_modules), at most `limit`.
 */
export function discover(uris, { depth = 3, limit = 60, maxDirs = 4000 } = {}) {
  const found = new Map();
  let seen = 0;
  const walk = (dir, level) => {
    if (found.size >= limit || seen++ > maxDirs) return;
    const f = detectFramework(dir);
    if (f) {
      // `exact`: the selected project is itself this workspace.
      found.set(dir, { path: dir, name: path.basename(dir), frameworkId: f.id, exact: level === 0 });
      return;
    }
    if (level >= depth) return;
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name)) walk(path.join(dir, e.name), level + 1);
    }
  };
  for (const uri of Array.isArray(uris) ? uris.slice(0, 10) : []) {
    let dir;
    try {
      const u = new URL(String(uri));
      if (u.protocol !== 'file:') continue;
      dir = fileURLToPath(u);
    } catch {
      continue;
    }
    if (!path.isAbsolute(dir) || !existsSync(dir)) continue;
    dir = canonical(dir);
    // The home folder or a drive's root (/, C:\) is too much to walk.
    if (dir === canonical(os.homedir()) || dir === path.parse(dir).root) continue;
    walk(dir, 0);
  }
  return [...found.values()];
}

const modifiedCache = new Map();
/** Forgets the cached dates, for a reload the person asked for. */
export function forgetModified() {
  modifiedCache.clear();
}

/**
 * When a workspace's content (docs/, sheets/, ...) last changed: the newest
 * file a few levels down, else the folder itself. Cached for a minute, since
 * a list asks for dozens at once.
 */
export function lastModified(dir, framework, { now = Date.now() } = {}) {
  const hit = modifiedCache.get(dir);
  if (hit && now - hit.at < 60_000) return hit.value;
  let newest = 0;
  let files = 0;
  const walk = (d, level) => {
    let entries = [];
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (files > 2000 || e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (level < 4) walk(p, level + 1);
      } else {
        files++;
        try {
          newest = Math.max(newest, statSync(p).mtimeMs);
        } catch {
          // Gone between listing and stat.
        }
      }
    }
  };
  if (framework?.contentDir) walk(path.join(dir, framework.contentDir), 0);
  if (!newest) {
    try {
      newest = statSync(dir).mtimeMs;
    } catch {
      newest = 0;
    }
  }
  const value = newest ? new Date(newest).toISOString() : null;
  modifiedCache.set(dir, { at: now, value });
  return value;
}
