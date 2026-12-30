// Liste dyal les fichiers dyal l'app + SHA-256. L'app Android kat9ra /bundle.json bach te3ref wach kayn jdid.
// L'HTML dakhel la liste hit Netlify y9der yzid fih chi 7aja (badge) mlli kayserfih.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url), skip = /^(bundle\.json|sw\.js|\.well-known)|\.txt$/;
const sha = (x) => createHash('sha256').update(x).digest('hex');
const files = {};
for (const f of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue;
  const path = `${f.parentPath ?? f.path}/${f.name}`.replaceAll('\\', '/').split('/public/').pop().replace(/^\/+/, '').replace(/\/+/g, '/');
  if (!skip.test(path)) files[`/${path}`] = sha(readFileSync(new URL(path, root)));
}
const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
const id = sha(JSON.stringify(sorted)).slice(0, 16);
writeFileSync(new URL('bundle.json', root), JSON.stringify({ id, files: sorted, html: readFileSync(new URL('index.html', root), 'utf8') }));
console.log(id, Object.keys(sorted).length);

// Netlify kat3ti CONTEXT f build: ay 7aja machi production kat5dem b store bo7do
const { CONTEXT } = process.env;
if (CONTEXT && CONTEXT !== 'production') {
  writeFileSync(new URL('../netlify/lib/where.mjs', import.meta.url), "export const STORE = 'trackili-preview';\n");
  console.log('preview: data bo7dha');
}
