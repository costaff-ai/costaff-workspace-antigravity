# CoStaff Workspace for the Antigravity App

See and edit your open-x workspaces (open-doc, open-dashboard, open-slide, open-spreadsheet and open-design-frame) in a tab beside the agent in the **Antigravity App**. When the agent edits a file, the page you are looking at changes with it.

This repository holds the built plugin, ready to install. For VS Code, Cursor and the Antigravity IDE, install the extension instead: search for **CoStaff Workspace** in the Extensions view ([VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=costaff.costaff-workspace-vscode), [Open VSX](https://open-vsx.org/extension/costaff/costaff-workspace-vscode)).

## Install

1. Install the plugin with the Antigravity CLI:

   ```bash
   agy plugin install https://github.com/costaff-ai/costaff-workspace-antigravity
   ```

2. Turn on its panel. Antigravity keeps plugin panels off until you turn them on, so add this to `~/.gemini/config/config.json` (keep anything already in `sidecars`):

   ```json
   {
     "sidecars": {
       "costaff-workspace-antigravity/workspaces": { "enabled": true }
     }
   }
   ```

3. Quit the Antigravity App (⌘Q) and open it again.
4. Click **+** in the tab bar and choose **CoStaff Workspace**.

To update, run the install command again. To remove it, run `agy plugin uninstall costaff-workspace-antigravity`.

## Requirements

- The Antigravity App (the agent app with **Open IDE** at the top). The Antigravity IDE does not show plugin panels; use the extension there.
- Node.js 20 or later, for your workspaces' dev servers.
- An open-x workspace, or create one from the panel.

Everything runs on your computer: the panel listens on `127.0.0.1` only, and no account is needed.

## License

Free to install and use. CoStaff Workspace is proprietary software, not open source: see [LICENSE](LICENSE). The open-x frameworks it opens are separate projects under their own licenses.

More at [costaffs.app](https://costaffs.app/plugin/).
