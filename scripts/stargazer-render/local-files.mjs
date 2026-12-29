// The only roots exposed to the loopback origin are local
// rendering modules and the film's art. Never serve the checkout or .blend
// directory as a directory listing, and never make external requests.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat, readdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { root } from './job.mjs';

const contentTypes = {
  '.mjs':'text/javascript', '.js':'text/javascript', '.json':'application/json',
  '.css':'text/css', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg',
  '.woff2':'font/woff2', '.ttf':'font/ttf', '.svg':'image/svg+xml', '.wasm':'application/wasm',
};

// Edited geometry always travels as a pair. Never combine a replacement
// index with the base vertex data (or vice versa).
async function editedFiles(overrides) {
  if (!overrides) return new Set();
  const names = await readdir(resolve(overrides,'models'));
  const files = new Set(names.filter(name=>/^[a-z0-9-]+\.(bin|json)$/.test(name)));
  if (!files.size) throw Error('No edited models in '+overrides);
  for (const name of files) {
    const prefix = name.slice(0,name.lastIndexOf('.'));
    if (!files.has(prefix+'.json') || !files.has(prefix+'.bin')) throw Error('Incomplete edited model '+prefix);
  }
  return files;
}

async function resources({project,cache,overrides}) {
  const edited = await editedFiles(overrides);
  const roots = [
    ['/scripts/stargazer-render/',resolve(root,'scripts/stargazer-render')],
    ['/scripts/voidbound-other-astronomers/',resolve(root,'scripts/voidbound-other-astronomers')],
    ['/js/',resolve(project,'js')], ['/assets/voidbound/',resolve(project,'assets/voidbound')],
    ['/css/',resolve(project,'css')], ['/fonts/',resolve(project,'fonts')],
  ];
  if (cache) {
    roots.unshift(['/master/photos/',resolve(cache,'photos')],['/master/textures/',resolve(cache,'textures')],['/master/',resolve(cache,'models')]);
  }
  // The fixed-width camera shipped with film-work. Keep it together with
  // its own model worker and shaders. Only pre-recorder edits borrowed
  // the entire camera from this checkout.
  const legacy = project !== root && !(await stat(resolve(project,'js/voidbound/film-work.mjs')).catch(() => null));
  const common = new Set(['vista','clip-pictures','cold-plates','film-stage','film-playback','film-work','frame-clock','render-forecast','frame-budget']);
  return async pathname => {
    const found = roots.find(([prefix]) => pathname.startsWith(prefix));
    if (!found) return;
    const [prefix,dir] = found;
    let name = decodeURIComponent(pathname.slice(prefix.length));
    if (prefix.startsWith('/scripts/') && !name.endsWith('.mjs')) return;
    if (name.split('/').some(part => part.startsWith('.') || !part)) return;
    // Older edits have only the compact sky. Use their own painting,
    // without raising the recorder's missing-resource alarm mid-take.
    if (project !== root && prefix === '/assets/voidbound/' && name === 'retina/space.webp'
        && !(await stat(resolve(dir,name)).catch(() => null))) name = 'space.webp';
    const shared = legacy && prefix === '/js/' && /^voidbound\/[\w-]+\.mjs$/.test(name) && common.has(name.slice(10,-4));
    const file = resolve(dir,name);
    const useRenderer = shared || (project !== root && prefix === '/js/' && !(await stat(file).catch(() => null)));
    let base = useRenderer ? resolve(root,'js') : dir;
    if (prefix==='/master/' && edited.has(name)) base=resolve(overrides,'models');
    if (overrides && prefix==='/master/photos/' && await stat(resolve(overrides,'photos',name)).catch(()=>null)) {
      base=resolve(overrides,'photos');
    }
    const absolute = await realpath(resolve(base,name));
    if (!absolute.startsWith(await realpath(base)+sep)) return;
    return absolute;
  };
}

export async function withFiles(job,work,sink) {
  const locate = await resources(job);
  const address = sink ? '/frames/'+randomUUID() : null;
  let origin;
  const server = createServer(async (req,res) => {
    try {
      const url = new URL(req.url,'http://localhost');
      if (sink && req.method==='POST' && url.pathname===address && req.headers.origin===origin) {
        await sink(req,Number(url.searchParams.get('frame')));
        res.writeHead(204).end();
        return;
      }
      if (url.pathname === '/') {
        res.writeHead(200,{
          'Content-Type':'text/plain', 'X-Robots-Tag':'noindex, noai, noimageai',
          // Keep the render local without proxying 32 MiB readbacks via CDP.
          'Content-Security-Policy':"default-src 'self' data: blob:; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'",
        }).end('');
        return;
      }
      const file = req.method === 'GET' && await locate(url.pathname);
      if (file) {
        const info = await stat(file);
        if (info.isFile()) {
          res.writeHead(200,{'Content-Type':contentTypes[extname(file)] ?? 'application/octet-stream','Content-Length':info.size});
          createReadStream(file).on('error',err => res.destroy(err)).pipe(res);
          return;
        }
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('File unavailable',error.message);
    }
    res.writeHead(404).end();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    origin = 'http://127.0.0.1:'+server.address().port;
    return await work(origin,address);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
