// Run with node scripts/tools/voidbound-audition/serve.mjs from this checkout.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordings } from './catalog.mjs';

const root = new URL('../../../', import.meta.url);
const port = 4386;
const mime = { '.html':'text/html', '.css':'text/css', '.mjs':'text/javascript',
  '.json':'application/json', '.webp':'image/webp', '.mp3':'audio/mpeg', '.bin':'application/octet-stream' };
// Local tools do not run through Jekyll. Serve the shared print controller as a script.
const printController = new URL('_includes/print-light-controller.html', root);

// Only these read-only routes exist. Never decode or resolve arbitrary request paths.
const media = new Set();
for (const [clip, {shot}] of recordings) {
  media.add('/assets/voidbound/speech/' + (shot?.id ?? clip) + '.mp3');
  if (!shot) media.add('/assets/voidbound/metahuman/' + clip + '.json');
}
const routes = [
  /^\/js\/voidbound\/(library-lessons|exercises\/dead-air)\.mjs$/,
  /^\/js\/face-engine\/[a-z-]+\.mjs$/,
  /^\/js\/stakeholder-interview\/(portrait-eyes|reverse-search)\.mjs$/,
  /^\/js\/voidbound\/(interviewer|meta-performance|opening-acting|opening-sources)\.mjs$/,
  /^\/js\/voidbound\/(acting|articulation|attention|character-material|closeup-reactions|crew-(actor|cast|dialogue|geometry|silhouettes)|delivery(-cues)?|edit|eye-motion|feature-atlas|film-score|flight-clock|head-(data|model|loops)|headset|portrait-(heads|return)|poses|narrative|nose-paintings|opening-cues|render-budget|speaker-frame|speech-cues|voyage)\.mjs$/,
  /^\/assets\/voidbound\/((crew|hana)-depth\.bin|(crew|hana|noses|face-parts|skin-detail|facial-features)\.webp)$/,
  /^\/assets\/voidbound\/opening-(performances|cutaways)\.json$/,
  /^\/css\/print-light\.css$/,
];
function route(path) {
  if (path === '/') return new URL('index.html', import.meta.url);
  if (path === '/print.mjs') return printController;
  if (['/audition.mjs','/player.mjs','/css/audition.css'].includes(path)) return new URL(path.slice(1), import.meta.url);
  if (media.has(path) || routes.some(pattern => pattern.test(path))) return new URL(path.slice(1), root);
}
createServer(async (request, response) => {
  try {
    if (!['GET','HEAD'].includes(request.method) ||
        !['127.0.0.1:'+port,'localhost:'+port].includes(request.headers.host)) return response.writeHead(403).end();
    const path = request.url.split('?')[0];
    // Keep the exercise registry and its dependencies on the server.
    if (path === '/catalog.json') {
      return response.writeHead(200, {
        'Content-Type':mime['.json'], 'Cache-Control':'no-store',
        'Cross-Origin-Resource-Policy':'same-origin', 'X-Content-Type-Options':'nosniff',
      }).end(JSON.stringify([...recordings]));
    }
    const url = route(path);
    if (!url || await realpath(url) !== fileURLToPath(url)) return response.writeHead(404).end();
    const print = url === printController;
    const content = print ? (await readFile(url, 'utf8')).split('<script>')[1].split('</script>')[0] : await readFile(url);
    response.writeHead(200, {
      'Content-Type':mime[print ? '.mjs' : extname(url.pathname)], 'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'Cross-Origin-Resource-Policy':'same-origin',
      'X-Content-Type-Options':'nosniff',
    }).end(content);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Audition at http://127.0.0.1:'+port+'/'));
