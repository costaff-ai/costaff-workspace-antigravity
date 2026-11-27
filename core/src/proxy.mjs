import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const BRIDGE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'bridge.js');
const BRIDGE_PATH = '/__costaff/bridge.js';
const LOOPBACK = ['127.0.0.1', 'localhost', '[::1]'];

const hostOk = (host) => {
  try {
    return LOOPBACK.includes(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
};

/**
 * A pass-through in front of one workspace's dev server, for hosts that frame
 * the workspace somewhere it cannot use the clipboard (VS Code's webviews).
 * Every request and WebSocket goes to the dev server unchanged, except that
 * Host and a loopback Origin are rewritten to the dev server's own (so its
 * checks see a same-origin request), and an HTML page gets one script tag:
 * the clipboard bridge (web/bridge.js), served at /__costaff/bridge.js.
 * Root maps to root, so the framework's own paths need no rewriting.
 */
export function startProxy(targetPort, { panelPort, extraFramers = [] } = {}) {
  const target = `localhost:${targetPort}`;
  // This proxy's own address, known once it listens: only a page served by it is made same-origin.
  let own = [];
  const rewrite = (headers) => {
    const out = { ...headers, host: target };
    // The proxied page's own requests become the dev server's own; any other origin (another local
    // app, another workspace) goes through as it is, for the dev server's own checks to judge.
    if (out.origin && own.includes(out.origin)) out.origin = `http://${target}`;
    const from = own.find((o) => out.referer?.startsWith(`${o}/`));
    if (from) out.referer = `http://${target}${out.referer.slice(from.length)}`;
    return out;
  };
  // Only the panel (and the editor windows it sits in) may frame a proxied page: another page that
  // framed it could set the frame's name and use the bridge.
  const framers = [
    "'self'",
    ...(panelPort ? [`http://127.0.0.1:${panelPort}`, `http://localhost:${panelPort}`] : []),
    'https://127.0.0.1:*',
    'https://*.antigravity.google',
    'plugin:',
    'vscode-webview:',
    'vscode-file:',
    'antigravity:',
    'jetski:',
    'app:',
    ...extraFramers,
  ].join(' ');

  const server = createServer((req, res) => {
    if (!hostOk(req.headers.host ?? '')) {
      res.writeHead(421).end();
      return;
    }
    if (req.method === 'GET' && req.url === BRIDGE_PATH) {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(readFileSync(BRIDGE));
      return;
    }
    const upstream = request(
      { host: 'localhost', port: targetPort, method: req.method, path: req.url, headers: rewrite(req.headers), autoSelectFamily: true },
      (up) => {
        const type = String(up.headers['content-type'] ?? '');
        if (!type.startsWith('text/html')) {
          res.writeHead(up.statusCode ?? 502, up.headers);
          up.pipe(res);
          return;
        }
        // An HTML page: take it whole, unpack it if it came packed, add the bridge.
        const chunks = [];
        up.on('data', (c) => chunks.push(c));
        up.on('end', () => {
          let body = Buffer.concat(chunks);
          const encoding = String(up.headers['content-encoding'] ?? '');
          try {
            if (encoding === 'gzip') body = zlib.gunzipSync(body);
            else if (encoding === 'br') body = zlib.brotliDecompressSync(body);
            else if (encoding === 'deflate') body = zlib.inflateSync(body);
          } catch {
            // Not what it said it was: send it on untouched.
            res.writeHead(up.statusCode ?? 502, up.headers);
            res.end(Buffer.concat(chunks));
            return;
          }
          const tag = `<script src="${BRIDGE_PATH}"></script>`;
          let html = body.toString('utf8');
          html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + tag) : tag + html;
          const headers = { ...up.headers };
          // Its own policy stays; this one is added beside it.
          headers['content-security-policy'] = [].concat(headers['content-security-policy'] ?? [], `frame-ancestors ${framers}`);
          delete headers['content-encoding'];
          delete headers['content-length'];
          delete headers['transfer-encoding'];
          const out = Buffer.from(html, 'utf8');
          headers['content-length'] = String(out.length);
          res.writeHead(up.statusCode ?? 200, headers);
          res.end(out);
        });
        up.on('error', () => res.destroy());
      },
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  });

  // WebSockets (Vite's live updates): replay the handshake upstream, then join the two sockets.
  // Kept in a set so closing the proxy ends them too.
  const sockets = new Set();
  server.on('upgrade', (req, socket, head) => {
    if (!hostOk(req.headers.host ?? '')) return socket.destroy();
    const up = net.connect({ host: 'localhost', port: targetPort, autoSelectFamily: true }, () => {
      const headers = rewrite(req.headers);
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (const [k, v] of Object.entries(headers)) for (const one of [].concat(v)) lines.push(`${k}: ${one}`);
      up.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (head?.length) up.write(head);
      up.pipe(socket);
      socket.pipe(up);
    });
    sockets.add(socket).add(up);
    const end = () => {
      socket.destroy();
      up.destroy();
      sockets.delete(socket);
      sockets.delete(up);
    };
    for (const s of [socket, up]) {
      s.on('error', end);
      s.on('close', end);
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      own = [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
      resolve({
        port,
        url: `http://127.0.0.1:${port}/`,
        close: () => {
          server.close();
          server.closeAllConnections?.();
          for (const s of sockets) s.destroy();
        },
      });
    });
  });
}
