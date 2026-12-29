// Draws pictures of the film on request, in one muted browser that everybody shares: FILM=4795 node tools/pictures.mjs 4796
// Every request opens the page anew, so it always shows the code as it is now.
//
//   /still?at=61.5&out=/abs/name.jpg[&w=1920]           one picture; several moments with at=61.5,70,80 and out=/abs/folder
//   /frames?from=60&count=24&out=/abs/folder[&fps=24]   consecutive pictures 00000.jpg …, and all of them on <folder>-sheet.jpg
//   /cost?at=61.5[&count=60]                            milliseconds that one picture costs, nothing else running beside it
//
// fine=0, 1 or 2 asks for small, middle or full fineness.
// page=/lab/other.html opens another page of the lab. It has to set window.ready and window.live.still(seconds) as live.html does.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const { chromium } = createRequire('/Users/tobiasduerschmid/Projects/tobiasduerschmid.github.io/package.json')('playwright');
const film = 'http://127.0.0.1:' + (process.env.FILM ?? 4795), port = Number(process.argv[2] ?? 4796);
const atOnce = 1, patience = 45000, grace = 2500;
let opening, running = 0;
const waiting = [];

const browser = () => opening ??= chromium.launch({ args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist'] })
  .then(opened => { opened.on('disconnected', () => { opening = undefined; }); return opened; });

/** Lets two requests draw side by side. Whoever measures has the graphics card to itself. */
function turn(alone) {
  return new Promise(resolve => {
    waiting.push({ alone, resolve });
    next();
  });
}
function next() {
  while (waiting.length && running < atOnce && !(waiting[0].alone && running)) {
    const { alone, resolve } = waiting.shift(), takes = alone ? atOnce : 1;
    running += takes;
    resolve(() => { running -= takes; next(); });
  }
}

async function onPage({ at, w = 1920, fine, page: path = '/lab/live.html' }, work) {
  const width = Number(w), said = [];
  const page = await (await browser()).newPage({ viewport:{ width, height:Math.round(width*9/16) } });
  page.setDefaultTimeout(patience);
  page.on('pageerror', error => said.push((error.stack ?? error.message).slice(0,900)));
  page.on('console', message => ['error','warning'].includes(message.type()) && !message.text().includes('ReadPixels') && said.push(message.text().slice(0,1200)));
  page.on('requestfailed', request => !request.failure()?.errorText.includes('ABORTED') && said.push(request.failure()?.errorText + ' ' + request.url()));
  page.on('response', answer => answer.status() >= 400 && !answer.url().endsWith('favicon.ico') && said.push(answer.status() + ' ' + answer.url()));
  try {
    await page.goto(film + path + (path.includes('?') ? '&' : '?') + 'bare&at=' + at + (fine === undefined ? '' : '&fine=' + fine));
    // A page with a broken module never gets ready. It leaves the queue soon after its first error.
    const broken = new Promise((_, reject) => { const watch = setInterval(() => { if (said.length) { clearInterval(watch); setTimeout(() => reject(Error('The page has an error')), grace); } }, 200); page.once('close', () => clearInterval(watch)); });
    broken.catch(() => {});
    await Promise.race([page.waitForFunction('window.ready'), broken]).catch(error => { throw Error([error.message.split('\n')[0], ...said].join('\n')); });
    return { ...await work(page), ...said.length && { said:[...new Set(said)] } };
  } finally {
    await page.close().catch(() => {});
  }
}

const jpeg = { type:'jpeg', quality:92 };
const draw = async (page, time) => { await page.evaluate(t => window.live.still(t), time); return page.screenshot(jpeg); };

const jobs = {
  async still(query) {
    const times = query.at.split(',').map(Number);
    return onPage({ ...query, at:times[0] }, async page => {
      const files = [];
      for (const time of times) {
        const file = times.length > 1 ? join(query.out, time.toFixed(2).padStart(6,'0') + '.jpg') : query.out;
        mkdirSync(dirname(file), { recursive:true });
        writeFileSync(file, await draw(page, time));
        files.push(file);
      }
      return { files };
    });
  },
  async frames({ from, count = 24, fps = 24, out, w = 960, ...query }) {
    const first = Number(from), many = Number(count);
    mkdirSync(out, { recursive:true });
    return onPage({ ...query, w, at:first }, async page => {
      const pictures = [];
      for (let i = 0; i < many; i++) {
        const picture = await draw(page, first + i/Number(fps));
        writeFileSync(join(out, String(i).padStart(5,'0') + '.jpg'), picture);
        pictures.push('data:image/jpeg;base64,' + picture.toString('base64'));
      }
      const sheet = await (await browser()).newPage(), columns = Math.ceil(Math.sqrt(many));
      await sheet.setViewportSize({ width:columns*480, height:Math.ceil(many/columns)*270 });
      await sheet.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(' + columns + ',480px)">' + pictures.map(src => '<img width=480 height=270 src="' + src + '">').join(''));
      await sheet.waitForFunction(() => [...document.images].every(image => image.complete));
      writeFileSync(out.replace(/\/$/,'') + '-sheet.jpg', await sheet.screenshot(jpeg));
      await sheet.close();
      return { folder:out, sheet:out.replace(/\/$/,'') + '-sheet.jpg' };
    });
  },
  async cost({ at, count = 60, ...query }) {
    return onPage({ ...query, at }, page => page.evaluate(async ([from, many]) => {
      await window.live.still(from);
      const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2'), pixel = new Uint8Array(4), times = [];
      // Reading one point back waits until the card has finished the picture.
      const show = window.live.film?.show ?? window.live.still;
      for (let i = -8; i < many; i++) {
        const began = performance.now();
        await show(from + Math.max(0,i)/60);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if (i >= 0) times.push(performance.now() - began);
      }
      times.sort((a, b) => a - b);
      return { width:canvas.width, median:+times[many >> 1].toFixed(1), worst:+times.at(-1).toFixed(1) };
    }, [Number(at), Number(count)]));
  },
};

createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost'), kind = pathname.slice(1), began = Date.now();
  if (!Object.hasOwn(jobs, kind)) return response.writeHead(404).end('still, frames or cost\n');
  const leave = await turn(kind === 'cost'), waited = Date.now() - began;
  let answer;
  try {
    answer = await jobs[kind](Object.fromEntries(searchParams));
  } catch (error) {
    response.statusCode = 500;
    answer = { failed:error.message.slice(0,3000) };
  } finally {
    leave();
  }
  console.log(new Date().toTimeString().slice(0,8), kind, (Date.now() - began - waited) + ' ms', 'waited ' + waited, request.url.slice(0,150), answer.failed?.split('\n').slice(0,2).join(' | ') ?? '');
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify({ ...answer, seconds:+((Date.now() - began - waited)/1000).toFixed(1), waited:+(waited/1000).toFixed(1) }, null, 1) + '\n');
}).listen(port, '127.0.0.1', () => console.log('Pictures at http://127.0.0.1:' + port));
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, async () => { await (await opening)?.close(); process.exit(0); });
