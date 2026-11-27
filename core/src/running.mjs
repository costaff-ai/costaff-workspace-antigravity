// The workspaces whose dev servers run now, in a file other programs can read
// (a Claude Code mod, a script): which project is open and on which port.
//
// One file for every host on the machine: each VS Code window and the Antigravity
// App run a panel server of their own, so each rewrites only its own rows, keyed by
// its process id, and drops the rows of a process that is gone.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dataDir } from './store.mjs';

/** `~/.costaff-workspace-plugin/running.json`, or `COSTAFF_WORKSPACE_RUNNING`. */
export function runningFile() {
  return process.env.COSTAFF_WORKSPACE_RUNNING || path.join(dataDir(), 'running.json');
}

/** Whether a process with this id is alive (EPERM: alive, but someone else's). */
export function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
}

/** The rows in `file`; nothing for a missing or unreadable one. */
export function readRunning(file = runningFile()) {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(data?.workspaces) ? data.workspaces.filter((r) => r && typeof r.path === 'string') : [];
  } catch {
    return [];
  }
}

/** This process's rows, from a Servers' running map: only servers starting or ready. */
export function rowsOf(servers, { host, pid = process.pid }) {
  return [...servers.running.entries()]
    .filter(([, e]) => e.state === 'ready' || e.state === 'starting')
    .map(([dir, e]) => ({
      path: dir,
      name: path.basename(dir),
      framework: e.framework?.id ?? null,
      port: e.port,
      url: e.url,
      state: e.state,
      startedAt: e.startedAt ?? null,
      host,
      pid,
    }));
}

/**
 * Rewrites `file` with `rows` as this process's, keeping other live processes' rows.
 * Written whole to a temporary file and renamed, so a reader never sees half of it;
 * owner-only, since it names the user's folders.
 */
export function writeRunning(rows, { file = runningFile(), pid = process.pid, isAlive = alive } = {}) {
  const others = readRunning(file).filter((r) => r.pid !== pid && isAlive(r.pid));
  const workspaces = [...others, ...rows];
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), workspaces }, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, file);
  return workspaces;
}

/** Keeps `file` in step with a Servers; returns a function that clears this process's rows. */
export function trackRunning(servers, { host, file = runningFile(), log = () => {} } = {}) {
  const write = (rows) => {
    try {
      writeRunning(rows, { file });
    } catch (e) {
      log(`running.json: ${e?.message ?? e}`);
    }
  };
  servers.onChange = () => write(rowsOf(servers, { host }));
  write(rowsOf(servers, { host }));
  return () => {
    servers.onChange = null;
    write([]);
  };
}
