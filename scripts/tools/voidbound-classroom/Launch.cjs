// Launch the extracted classroom edition with Node.js 18+ and no packages.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const data = path.join(__dirname, 'Voidbound.data');
let catalog;
try {
  catalog = JSON.parse(fs.readFileSync(path.join(data, 'catalog.json'), 'utf8'));
} catch {
  console.error('Extract the whole ZIP. Keep Launch.cjs beside the Voidbound.data folder.');
  process.exit(1);
}

function openBrowser(url) {
  const [app, ...args] = process.platform === 'win32' ? ['rundll32.exe', 'url.dll,FileProtocolHandler']
    : process.platform === 'darwin' ? ['open'] : ['xdg-open'];
  const child = spawn(app, [...args, url], { stdio: 'ignore', windowsHide: true });
  child.on('error', () => console.log('Open the printed address in your browser.'));
  child.unref();
}

function byteRange(header, size) {
  const match = /^bytes=(\d{0,15})-(\d{0,15})$/.exec(header);
  if (!match || !(match[1] || match[2])) return null;
  const [, first, last] = match;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(size, Number(last) + 1) : size;
  return [start, end];
}

const routes = new Map(Object.entries(catalog.routes));
const redirects = new Map(Object.entries(catalog.redirects));
const server = http.createServer((request, response) => {
  function empty(status, headers = {}) {
    response.writeHead(status, { ...headers, 'Content-Length': 0 }).end();
  }
  if (request.headers.host !== address) return empty(403);
  if (!['GET', 'HEAD'].includes(request.method)) return empty(405);
  let route;
  try {
    route = decodeURIComponent(request.url.split('?', 1)[0]);
  } catch {
    return empty(400);
  }
  if (route === '/favicon.ico') return empty(204);
  if (redirects.has(route)) return empty(302, { Location: redirects.get(route) });
  const key = routes.get(route);
  if (!key) return empty(404);
  const file = path.resolve(data, key);
  let size;
  try {
    if (!file.startsWith(data + path.sep) || fs.realpathSync(file) !== file) return empty(404);
    size = fs.statSync(file).size;
  } catch {
    return empty(404);
  }
  const part = byteRange(request.headers.range, size);
  const [start, end] = part || [0, size];
  if (part && start >= end) return empty(416, { 'Content-Range': 'bytes */' + size });
  if (part) response.setHeader('Content-Range', 'bytes ' + start + '-' + (end - 1) + '/' + size);
  response.writeHead(part ? 206 : 200, {
    ...catalog.headers,
    'Content-Type': catalog.mime[path.extname(file)] || 'text/plain',
    'Content-Length': end - start,
  });
  if (request.method === 'HEAD' || end === start) return response.end();
  const input = fs.createReadStream(file, { start, end: end - 1 });
  response.on('close', () => input.destroy());
  input.on('error', () => response.destroy());
  input.pipe(response);
});

let address;
server.listen(0, '127.0.0.1', () => {
  address = '127.0.0.1:' + server.address().port;
  const url = 'http://' + address + catalog.home;
  console.log('Open Stargazer at ' + url);
  console.log('Leave this terminal open while playing. Press Ctrl+C to stop.');
  if (!process.argv.includes('--no-browser')) openBrowser(url);
});
