// The Antigravity App starts this (sidecars/workspaces/sidecar.json) with the
// port, token and data folder in its environment, and shows the page in a tab
// at plugin://costaff-workspace-antigravity--workspaces-<port>/.
import os from 'node:os';
import path from 'node:path';
import { runPanelServer } from './core/src/server.mjs';
import { WorkspaceStore } from './core/src/store.mjs';

const env = process.env;
await runPanelServer(Number(env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0), {
  store: new WorkspaceStore(env.ANTIGRAVITY_EXECUTABLE_DATA_DIR || path.join(os.homedir(), '.costaff-workspace-plugin')),
  token: env.ANTIGRAVITY_SIDECAR_UI_TOKEN,
  // Lands in Antigravity's sidecar.log.
  log: (line) => console.error(line),
  running: { host: 'antigravity-app' },
});
