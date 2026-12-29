// Draws the rough film of clip 5, 640 x 360, 24 pictures a second, with its captions, into single pictures. One headless, muted browser of its own.
//   node sketches/tools/draft-render.mjs FOLDER film [shot …]        every picture of the film, or only of these shots: FOLDER/000123.jpg is picture 123
//   node sketches/tools/draft-render.mjs FOLDER still 12.5,60,…      single seconds: FOLDER/0012.50.jpg
// CLEAN=1 leaves out names, time and captions. SERVER is where the sketches are served, and SCRIPT which script is played.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire('/Users/tobiasduerschmid/Projects/tobiasduerschmid.github.io/package.json')('playwright');
const [folder, mode, ...asked] = process.argv.slice(2), server = process.env.SERVER ?? 'http://127.0.0.1:4795', script = process.env.SCRIPT ?? '/assets/clip5/draft.json', fps = 24, wide = Number(process.env.WIDE ?? 640);
mkdirSync(folder, { recursive:true });

/** Runs in the page: a picture of the film at a second, with the name of the scene, the time, and the caption of whoever speaks, as a JPEG. */
async function pictureAt([time, quality, clean]) {
  const { film, timeline } = window.live, canvas = document.querySelector('#film canvas');
  if (!film.show(time) && !await film.still(time)) throw Error('No picture at ' + time);
  const sheet = window.sheet ??= new OffscreenCanvas(canvas.width, canvas.height).getContext('2d'), { width:w, height:h } = sheet.canvas, unit = h/360;
  sheet.drawImage(canvas, 0, 0, w, h);
  if (!clean) {
  const chapter = timeline.chapters?.findLast(({ from }) => from <= time)?.name ?? '', minutes = `${Math.floor(time/60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
  sheet.font = `600 ${10.7*unit}px "Avenir Next", system-ui, sans-serif`; sheet.lineWidth = 2.6*unit; sheet.lineJoin = 'round'; sheet.strokeStyle = 'rgba(0,0,0,.45)'; sheet.fillStyle = 'rgba(214,224,240,.80)';
  for (const [text, x] of [[chapter, 10.7*unit], [minutes, w - 10.7*unit - sheet.measureText(minutes).width]]) { sheet.strokeText(text, x, 17*unit); sheet.fillText(text, x, 17*unit); }
  const line = timeline.lines.find(({ at, until }) => at <= time && time < until);
  if (line) {
    const size = 14.5*unit, name = line.speaker + '  ', rows = [[]];
    const bold = `650 ${size}px system-ui, sans-serif`, plain = `${size}px system-ui, sans-serif`, measure = (text, font) => { sheet.font = font; return sheet.measureText(text).width; };
    let x = measure(name, bold);
    for (const word of line.words.split(' ')) { const long = measure(word + ' ', plain); if (x + long > 540*unit) { rows.push([]); x = 0; } rows.at(-1).push(word); x += long; }
    const texts = rows.map(row => row.join(' ')), widths = texts.map((text, i) => measure(text, plain) + (i ? 0 : measure(name, bold))), high = 19*unit, box = Math.max(...widths) + 18*unit, top = h - 12*unit - rows.length*high - 5*unit;
    sheet.fillStyle = 'rgba(3,9,19,.74)'; sheet.beginPath(); sheet.roundRect((w - box)/2, top, box, rows.length*high + 7*unit, 4*unit); sheet.fill();
    texts.forEach((text, i) => { let left = (w - widths[i])/2; const y = top + (i + 1)*high - 3*unit; if (!i) { sheet.font = bold; sheet.fillStyle = '#efc97c'; sheet.fillText(name, left, y); left += sheet.measureText(name).width; } sheet.font = plain; sheet.fillStyle = '#fffcf4'; sheet.fillText(text, left, y); });
  }
  }
  const bytes = new Uint8Array(await (await sheet.canvas.convertToBlob({ type:'image/jpeg', quality })).arrayBuffer());
  let text = ''; for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(text);
}
const manyAt = `async times => { const at = ${pictureAt}; const out = []; for (const time of times) out.push(await at([time, .9, ${Boolean(process.env.CLEAN)}])); return out; }`;

const browser = await chromium.launch({ args:['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }), said = new Set(), began = Date.now();
const note = text => { if (!said.has(text)) { said.add(text); console.log('PAGE', text.slice(0, 900)); } };
try {
  const page = await browser.newPage({ viewport:{ width:wide, height:wide*9/16 } });
  page.on('pageerror', error => note(error.stack ?? error.message));
  page.on('console', message => ['error', 'warning'].includes(message.type()) && !/ReadPixels|GPU stall/.test(message.text()) && note(message.text()));
  const film = mode === 'film', open = at => page.goto(`${server}/lab/clip5.html?bare&fine=2&script=${encodeURIComponent(script)}&at=${at}`).then(() => page.waitForFunction('window.ready', undefined, { timeout:180000 }));
  if (!film) {
    const times = asked.join(',').split(',').map(Number);
    await open(times[0]);
    for (const time of times) { const from = Date.now(), [picture] = await page.evaluate(`(${manyAt})(${JSON.stringify([time])})`); writeFileSync(join(folder, time.toFixed(2).padStart(7, '0') + '.jpg'), Buffer.from(picture, 'base64')); if (Date.now() - from > 1500) console.log(time, Date.now() - from, 'ms'); }
  } else {
    await open(0);
    const shots = await page.evaluate(() => window.live.timeline.scenes.map(({ name, from, duration }) => ({ name, from, duration }))), wanted = asked.length ? shots.filter(({ name }) => asked.includes(name)) : shots;
    for (const name of asked) if (!shots.some(shot => shot.name === name)) throw Error('There is no shot ' + name);
    for (const { name, from, duration } of wanted) {
      const first = Math.ceil(from*fps - 1e-6), last = Math.ceil((from + duration)*fps - 1e-6), start = Date.now();
      for (let i = first; i < last; i += 24) { const some = Array.from({ length:Math.min(24, last - i) }, (_, k) => i + k), pictures = await page.evaluate(`(${manyAt})(${JSON.stringify(some.map(n => n/fps))})`); pictures.forEach((picture, k) => writeFileSync(join(folder, String(some[k]).padStart(6, '0') + '.jpg'), Buffer.from(picture, 'base64'))); }
      console.log(name, last - first, 'pictures', ((Date.now() - start)/(last - first)).toFixed(0), 'ms each');
    }
  }
} finally { await browser.close(); console.log(((Date.now() - began)/1000).toFixed(0), 's'); }
