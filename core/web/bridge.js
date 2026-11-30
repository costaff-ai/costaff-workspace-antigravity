// The bridge, added by the panel's proxy to every workspace page it frames.
// Its settings come in the frame's name ("costaff:{…}"), readable before the
// page's own scripts run:
// - theme: the host's light or dark, written where the framework keeps its
//   own choice, so the workspace matches the editor rather than the system.
// - clipboard (VS Code only): there the page never receives ⌘C, ⌘X or ⌘V
//   (VS Code runs them two frames up) and may not read the clipboard. So on
//   those keys, ask the panel (which asks the extension, which has VS Code's
//   clipboard) and fire the page's own copy, cut and paste events with the
//   text, so its handlers run as in a browser. Plain text only.
(() => {
  if (window.parent === window || window.__costaffBridge) return;
  window.__costaffBridge = true;

  let config = {};
  try {
    if (window.name.startsWith('costaff:')) config = JSON.parse(window.name.slice('costaff:'.length)) ?? {};
  } catch {
    config = {};
  }

  // Where each framework keeps its theme. open-doc and open-slide (next-themes)
  // follow a storage event; the others read theirs on start, so they reload.
  const THEME_KEYS = {
    'open-doc': { key: 'theme', live: true },
    'open-slide': { key: 'theme', live: true },
    'open-dashboard': { key: 'odd:theme', live: false },
    'open-spreadsheet': { key: 'open-spreadsheet:theme', live: false },
    'open-design-frame': { key: 'open-design-frame:theme', live: false },
  };
  const setTheme = (theme, now) => {
    const where = THEME_KEYS[config.framework];
    if (!where || (theme !== 'light' && theme !== 'dark')) return;
    try {
      if (localStorage.getItem(where.key) === theme) return;
      localStorage.setItem(where.key, theme);
    } catch {
      return;
    }
    if (!now) return;
    config.theme = theme;
    window.name = `costaff:${JSON.stringify(config)}`;
    if (where.live) window.dispatchEvent(new StorageEvent('storage', { key: where.key, newValue: theme, storageArea: localStorage }));
    else location.reload();
  };
  // Before the page's scripts: no flash of the other theme.
  setTheme(config.theme, false);
  window.addEventListener('message', (event) => {
    if (event.source === window.parent && event.data?.type === 'costaff-bridge:theme') setTheme(event.data.theme, true);
  });

  // The open-x host protocol, with the one thing this host adds: the page in the person's
  // own browser, for what an editor's frame cannot do (print a PDF). The panel opens only
  // this workspace's own address. A host already there (CoStaff Desktop) is left alone.
  if (!window.openxHost) {
    window.openxHost = {
      protocol: 1,
      name: 'CoStaff Workspace',
      capabilities: ['openInBrowser'],
      openInBrowser: (url) => {
        window.parent.postMessage({ type: 'costaff-bridge:open', url: String(url) }, '*');
        return true;
      },
    };
  }

  if (!config.clipboard) return;

  let asked = 0;
  const waiting = new Map();
  /** Asks the panel for the clipboard's text. */
  const readClipboard = () =>
    new Promise((resolve) => {
      const id = ++asked;
      waiting.set(id, resolve);
      window.parent.postMessage({ type: 'costaff-bridge:read', id }, '*');
      setTimeout(() => waiting.delete(id) && resolve(''), 3000);
    });
  const writeClipboard = (text) => window.parent.postMessage({ type: 'costaff-bridge:write', text: String(text) }, '*');

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data?.type !== 'costaff-bridge:text') return;
    const resolve = waiting.get(event.data.id);
    if (!resolve) return;
    waiting.delete(event.data.id);
    resolve(typeof event.data.text === 'string' ? event.data.text : '');
  });

  // Code that asks for the clipboard itself (a "Paste" menu item) takes the same road.
  try {
    if (navigator.clipboard) {
      navigator.clipboard.readText = () => readClipboard();
      navigator.clipboard.writeText = (text) => {
        writeClipboard(text);
        return Promise.resolve();
      };
    }
  } catch {
    // A clipboard that will not be replaced: the keys below still work.
  }

  const deepActive = () => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el ?? document.body;
  };
  const isTextBox = (el) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  const editable = (el) => isTextBox(el) || el?.isContentEditable;
  const selectedText = (el) =>
    isTextBox(el) ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0) : String(window.getSelection() ?? '');

  /** Fires a copy, cut or paste event the page can read from or write to, as a browser would. */
  const fire = (type, el, text) => {
    const data = new DataTransfer();
    if (text !== undefined) data.setData('text/plain', text);
    const event = new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true, composed: true });
    const handled = !el.dispatchEvent(event);
    return { handled, data };
  };

  window.addEventListener(
    'keydown',
    async (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key !== 'c' && key !== 'x' && key !== 'v') return;
      e.preventDefault();
      const el = deepActive();
      if (key === 'v') {
        const text = await readClipboard();
        if (!text) return;
        const { handled } = fire('paste', el, text);
        if (!handled && editable(el)) document.execCommand('insertText', false, text);
        return;
      }
      const { handled, data } = fire(key === 'c' ? 'copy' : 'cut', el);
      const text = handled ? data.getData('text/plain') : selectedText(el);
      if (!text) return;
      writeClipboard(text);
      if (key === 'x' && !handled && editable(el)) document.execCommand('delete');
    },
    true,
  );
})();
