// Find the look at which a portrait meets the viewer's eyes. Draws the face at film size with a grid of gazes
// around a first guess, and the same eyes enlarged below it. Choose the cell whose irises point at the camera, by
// eye, and enter it as the person's `lens` in js/voidbound/poses.mjs. The head turns to the viewer as well: turn it
// and lower the chin first, then let the eyes do the rest.
// node scripts/measure-voidbound-lens.mjs <local address> <person> <picture.jpg> [gazeX=… gazeY=… turn=… nod=…
//   incline=… step=.15 count=5 size=370]
// It also prints how far the middle cell looks past the camera by the geometry of the fitted head. That is good to
// about three degrees, so let it lead you to the right cell and the picture decide.
// What is left out comes from the person's present lens or viewer mark.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import launchOptions from './chromium-launch-options.js';
import { pastCamera } from './voidbound-eyeline.mjs';
import { headGain } from '../js/voidbound/opening-acting.mjs';
import { marks } from '../js/voidbound/poses.mjs';

const [address, person, picture, ...settings] = process.argv.slice(2);
const site = new URL(address ?? 'http://127.0.0.1:4000');
if (!['127.0.0.1', 'localhost'].includes(site.hostname)) throw new Error('Use a local build.');
if (!person || !picture) throw new Error('Name a person and the picture to write.');
const { step = .15, count = 5, size = 370, ...guess } = Object.fromEntries(settings.map(setting => {
  const [name, value] = setting.split('=');
  if (!Number.isFinite(Number(value))) throw new Error('Not a number: ' + setting);
  return [name, Number(value)];
}));

const browser = await chromium.launch(launchOptions.graphicsLaunchOptions());
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.goto(new URL('/games/stargazer/', site).href);
  const sheet = await page.evaluate(async ({ person, guess, step, count, size }) => {
    const { portraitCamera } = await import('/js/voidbound/crew-actor.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const { cast } = await import('/js/voidbound/crew-cast.mjs');
    const { marks, rest } = await import('/js/voidbound/poses.mjs');
    const { articulation } = await import('/js/voidbound/articulation.mjs');
    const { headGain } = await import('/js/voidbound/opening-acting.mjs');
    const { prepareCharacterMaps } = await import('/js/voidbound/character-material.mjs');
    await prepareCharacterMaps();
    const face = faces[person];
    // The portraits are 724 units wide. Render sharp and show the face as large as in the film.
    const units = 724, sharp = 1448, label = 20, strip = Math.round(size * .35);
    const corners = face.eyes.flat();
    const middle = [0, 1].map(axis => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length);
    const width = 230, height = width * strip / size;
    // The film camera leaves room for the crown, so the face stands this much lower than in the portrait.
    const lower = 48;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = sharp;
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
    const texture = new Image();
    texture.src = '/assets/voidbound/' + (cast[person].sheet ?? 'crew') + '.webp';
    await texture.decode();
    const draw = portraitCamera(gl, texture, true);
    await draw.loaded;
    const centre = { incline: 0, ...(marks[person].lens ?? marks[person].viewer), ...guess };
    const cell = label + size + strip, out = document.createElement('canvas');
    out.width = count * size;
    out.height = count * cell;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#27303c';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.font = '15px monospace';
    ctx.imageSmoothingQuality = 'high';
    const from = -(count - 1) / 2;
    for (let row = 0; row < count; row++) for (let column = 0; column < count; column++) {
      const look = { ...centre, gazeX: centre.gazeX + step * (column + from), gazeY: centre.gazeY + step * (row + from) };
      draw(face, { ...rest, ...articulation(null, 0, 0), ...look, blink: 0, breath: .5,
        turn: headGain.turn * look.turn, nod: headGain.nod * look.nod });
      const x = column * size, y = row * cell, scale = sharp / units;
      ctx.drawImage(canvas, x, y + label, size, size);
      ctx.drawImage(canvas, (middle[0] - width / 2) * scale, (middle[1] + lower - height / 2) * scale, width * scale,
        height * scale, x, y + label + size, size, strip);
      ctx.fillStyle = '#ffffdd';
      ctx.fillText(`${look.gazeX.toFixed(2)}, ${look.gazeY.toFixed(2)}  turn ${look.turn} nod ${look.nod} tilt ${look.incline}`,
        x + 6, y + 15);
    }
    if (gl.getError()) throw new Error('Could not render ' + person);
    return out.toDataURL('image/jpeg', .92).split(',')[1];
  }, { person, step, count, size, guess });
  await writeFile(picture, Buffer.from(sheet, 'base64'));
  console.log(picture);
  const look = { ...(marks[person].lens ?? marks[person].viewer), ...guess };
  const { side, down } = pastCamera(person, { ...look, turn: headGain.turn * look.turn, nod: headGain.nod * look.nod });
  console.log(`${side.toFixed(1)}° to the right of the camera, ${down.toFixed(1)}° below it`);
} finally {
  await browser.close();
}
