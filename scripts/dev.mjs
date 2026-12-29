// `npm run dev`: l'app + les fonctions (compte, sauvegarde) f PC, b data f memoire (katmse7 mlli t7bess).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useStore } from '../netlify/lib/server.mjs';
import { memoryStore } from '../test/memory-store.mjs';

process.env.ADMIN_PASSWORD ||= 'admin';
process.env.ADMIN_NAME ||= 'NADIR';
const mem = memoryStore();
useStore(() => mem);
const api = {};
for (const n of ['login', 'sync', 'push', 'admin']) api[`/api/${n}`] = (await import(`../netlify/functions/${n}.mjs`)).default;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const root = fileURLToPath(new URL('../public', import.meta.url));
const port = Number(process.env.PORT || 5177);

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (api[pathname]) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const r = await api[pathname](new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), { ip: req.socket.remoteAddress });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const file = join(root, normalize(pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
  try {
    if (!file.startsWith(root)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('404'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
