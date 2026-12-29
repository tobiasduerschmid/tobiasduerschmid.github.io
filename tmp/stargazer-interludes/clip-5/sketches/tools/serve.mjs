// Serves the sketches of clip 5: PORT=4795 node tools/serve.mjs
// Order: sketches/, then clip 4 as copied on 28 December 2026 (its own session keeps changing the original), then clip 3's modules, then the repository's master.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';
import { engineSnapshot } from './engine.mjs';

const here = fileURLToPath(new URL('../', import.meta.url)), clip4 = join(here, '../borrowed/clip-4'), root = join(here, '../../../..');
const roots = [here, clip4, join(clip4, 'borrowed'), engineSnapshot(root), root];
const types = { '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json', '.jpg':'image/jpeg', '.mp4':'video/mp4', '.png':'image/png', '.webp':'image/webp', '.m4a':'audio/mp4', '.bin':'application/octet-stream', '.svg':'image/svg+xml' };
const voices = join(here, '../voices'), draft = join(here, '../draft');
const find = path => {
  if (path.includes('..') || path.includes('\\')) return;
  if (path.startsWith('/three/addons/')) return join(clip4, 'node_modules/three/examples/jsm', path.slice(14));
  if (/^\/three\/three\.(module|core)(\.min)?\.js$/.test(path)) return join(clip4, 'node_modules/three/build', path.slice(7));
  if (path.startsWith('/voices/')) return join(voices, path.slice(8));
  if (path === '/draft/' || /^\/draft\/draft-[\w-]+\.(mp4|m4a)$/.test(path)) return join(draft, path.slice(7) || 'index.html');
  if (!/^\/(js|lab|css|assets|pictures|fonts)\//.test(path)) return;
  return roots.map(folder => join(folder, path)).find(file => statSync(file, { throwIfNoEntry:false })?.isFile());
};
const port = Number(process.env.PORT || 4795);
createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname), file = find(path === '/' ? '/lab/index.html' : path);
  if (!file || !statSync(file, { throwIfNoEntry:false })?.isFile()) return response.writeHead(404).end();
  const type = types[extname(file)] ?? 'application/octet-stream', { size } = statSync(file), asked = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  // Sound is asked for in pieces, so that a player can jump.
  const start = asked ? +asked[1] : 0, end = asked?.[2] ? Math.min(+asked[2], size - 1) : size - 1;
  response.writeHead(asked ? 206 : 200, { 'Content-Type':type + (/^text/.test(type) ? '; charset=utf-8' : ''), 'Cache-Control':'no-cache', 'Accept-Ranges':'bytes', 'Content-Length':end - start + 1, ...asked && { 'Content-Range':`bytes ${start}-${end}/${size}` } });
  if (request.method === 'HEAD') return response.end();
  createReadStream(file, { start, end }).pipe(response);
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'));
