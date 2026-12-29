/** Bake the game renderer at 4K for Retina displays with motion disabled.
 * Run against a local site build, optionally selecting the shots to update.
 * node scripts/render-voidbound-stills.mjs http://127.0.0.1:4071 lost bridge
 * The other stills of the crossing, before the jump and after the rock, and of
 * the core before it is brought online:
 * node scripts/render-voidbound-stills.mjs http://127.0.0.1:4071 jump-ready jump-hit core-standby
 * Those of the clip after the first exercise:
 * node scripts/render-voidbound-stills.mjs http://127.0.0.1:4071 fans hull sweep alone shell orbit hangar launch rings
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { sceneTime, timing } from '../js/voidbound/edit.mjs';
import { collapseStart, hullStrike } from '../js/voidbound/flight-clock.mjs';
import { ringRuns } from '../js/voidbound/jump-drive.mjs';
import { orbitExposure, bridgeExposure, shutterCrops, blocked } from '../js/voidbound/scene-sun.mjs';

const site = new URL(process.argv[2] ?? 'http://127.0.0.1:4000');
if (!['127.0.0.1', 'localhost'].includes(site.hostname)) throw new Error('Use your local Jekyll server.');
const directory = resolve('assets/voidbound/retina');
const crossing = voice => sceneTime('crossing', timing('crossing').lead/1000 + voice);
// "Nine" in the pilot's count, three seconds before the passage collapses.
const nine = crossing(collapseStart - 3);
// The rings have closed. The rock has hit, and its splinters still fly.
const legs = { 'jump-ready': ['jump',crossing(ringRuns.at(-1).locked + 2)], 'jump-hit': ['jump',crossing(hullStrike + .9)],
  // Without voices the core comes on a moment after the scene has begun.
  'core-standby': ['core',.4] };
const moments = {
  // The Sun is up over Europe by the eighth second.
  lost: orbitExposure, departure: 8, signal: 4.1, jump: nine, bridge: bridgeExposure,
  // She waits for his answer with closed lips.
  blackout: 4.75, core: 4, pioneer: 4.3, rescue: 1.4, reunion: 4.5,
};
// Pictures inside a shot, by the clock of its voice: the first moment of the
// flashback, and the fan at rest with its strip hanging down.
const cutaways = { hill:['lost',0], vent:['orders',1.75] };
// One still for each scene of the clip, by the clock of its picture. The moment tells
// most of what happens there: lit cabins, both cameras, the buoy before the ringed world.
const clipMoments = { fans:1, hull:4.6, console:2.4, sweep:7, alone:14, shell:7, orbit:21, hangar:22, launch:11.4, rings:9.7 };
const selection = process.argv.slice(3);
for (const shot of selection) if (!Object.hasOwn({ ...moments, ...legs, ...cutaways, ...clipMoments },shot)) throw new Error('Unknown shot ' + shot);

await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ args: process.platform === 'darwin'
  ? ['--mute-audio','--enable-gpu', '--use-angle=metal'] : ['--mute-audio','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1920, height: 1080 } });
  await page.goto(new URL('/games/stargazer/', site).href);
  await page.evaluate(async ({ crops, blocked }) => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const film = createVista(() => {}, 3840);
    window.captureStill = async (shot, time, windowOnly = false, quality = shot === 'bridge' ? .76 : .93) => {
      if (shot==='signal' || shot==='blackout') {
        const { prepareCharacterMaps } = await import('/js/voidbound/character-material.mjs');
        if ((await prepareCharacterMaps()).includes(null)) throw new Error('Missing crew detail texture');
      }
      // The sky and the 4K film use separate contexts. Read only the
      // canvas mounted by this capture, including shots after the bridge.
      const stage = document.createElement('div');
      const paint = windowOnly ? createVista(() => {}, 2560, { windowOnly }) : film;
      const start = performance.now();
      const level = ['departure','jump','rescue'].includes(shot) ? { filmLevel:2 } : 0;
      while (!paint(stage, shot, time, level)) {
        if (paint.needsFallback() || performance.now() - start > 15000) throw new Error('WebGL scene unavailable: ' + shot);
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      const gpu = stage.querySelector('canvas');
      if (gpu.getContext('webgl2').getError()) throw new Error('Renderer failed on ' + shot);
      const encode = (canvas, quality) => canvas.toDataURL('image/webp', quality).split(',')[1];
      // The bridge is also the initial CSS backdrop for the software player.
      const retina = windowOnly ? null : encode(gpu, quality);
      if (shot === 'bridge' && !windowOnly) {
        // Bake just the light lost at each pixel. The software player can
        // shade both the glass and the deck with one transparent texture.
        // The animated shutter crop replaces the moving geometry itself.
        const shadow = document.createElement('canvas');
        shadow.width = 800;
        shadow.height = 450;
        const ctx = shadow.getContext('2d', { willReadFrequently: true });
        function exposure() {
          ctx.drawImage(gpu, 0, 0, shadow.width, shadow.height);
          return ctx.getImageData(0, 0, shadow.width, shadow.height);
        }
        const full = exposure().data;
        if (!paint(stage, shot, time, 1)) throw new Error('Bridge lighting unavailable');
        const shaded = exposure();
        const pixels = shaded.data;
        const light = (data, i) => .21*data[i] + .72*data[i+1] + .07*data[i+2];
        for (let i = 0; i < pixels.length; i += 4) {
          const start = light(full, i);
          const loss = start > 5 ? 1 - light(pixels, i) / start : 0;
          pixels[i] = pixels[i+1] = pixels[i+2] = 0;
          // Two alpha levels per step keep the mask compact and smooth.
          pixels[i+3] = 2 * Math.round(127.5 * Math.min(blocked, Math.max(0, loss)));
        }
        ctx.putImageData(shaded, 0, 0);
        return { retina, shadow: encode(shadow, .92) };
      }
      // Composite moving rocks separately so they leave no frozen doubles.
      if (!windowOnly && shot !== 'pioneer' && shot !== 'lost') return { retina };
      const plate = document.createElement('canvas');
      plate.width = windowOnly ? 1672 : 1920;
      plate.height = windowOnly ? 941 : 1080;
      plate.getContext('2d').drawImage(gpu,0,0,plate.width,plate.height);
      const still = { retina, plate: encode(plate, .93) };
      if (!crops[shot]) return still;
      // Store only the patch around the light source. The bridge uses the
      // empty window pass so no rocks or instruments get baked into motion.
      const { x, y, width, height, grid } = crops[shot];
      const poses = document.createElement('canvas');
      poses.width = grid * width;
      poses.height = grid * height;
      const ctx = poses.getContext('2d');
      const sx = gpu.width / 1600, sy = gpu.height / 900;
      for (let i = 0; i < grid*grid; i++) {
        const count = i / (grid*grid - 1);
        if (!paint(stage, shot, time, count)) throw new Error('Shutter unavailable: ' + shot);
        ctx.drawImage(gpu, x*sx, y*sy, width*sx, height*sy,
          i%grid*width, Math.floor(i/grid)*height, width, height);
      }
      // Feather the perimeter into the base exposure. This also keeps
      // bilinear sampling on small screens from picking up the next tile.
      const pixels = ctx.getImageData(0, 0, poses.width, poses.height);
      for (let row = 0; row < poses.height; row++) {
        for (let col = 0; col < poses.width; col++) {
          const u = col % width, v = row % height;
          const margin = Math.min(u, v, width-1-u, height-1-v);
          if (margin < 12) pixels.data[(row*poses.width+col)*4+3] = 255*margin/12;
        }
      }
      ctx.putImageData(pixels, 0, 0);
      return { ...still, shutter: encode(poses, windowOnly ? .86 : .94) };
    };
    let clip;
    window.captureClip = async (scene, time) => {
      const stage = document.createElement('div'), start = performance.now();
      clip ??= createVista(() => {}, 2560);
      while (!clip(stage, scene, time, { filmLevel:2 }, undefined, undefined, undefined, time)) {
        if (clip.needsFallback() || performance.now() - start > 20000) throw new Error('WebGL scene unavailable: ' + scene);
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      const frame = stage.querySelector('canvas');
      if (frame.getContext('webgl2').getError()) throw new Error('Renderer failed on ' + scene);
      return frame.toDataURL('image/webp', .93).split(',')[1];
    };
    window.captureCutaway = async (name, shot, voiceTime) => {
      const stage = document.createElement('div');
      const paint = createVista(() => {}, 1920);
      const start = performance.now();
      while (!paint(stage, shot, voiceTime, undefined, undefined, undefined, undefined, voiceTime)) {
        if (paint.needsFallback() || performance.now() - start > 15000) throw new Error('WebGL scene unavailable: ' + name);
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      return stage.querySelector('canvas').toDataURL('image/webp', .93).split(',')[1];
    };
  }, { crops: shutterCrops, blocked });
  const flight = resolve(directory, '..', 'flight');
  await mkdir(flight, { recursive: true });
  for (const [name, [shot, voiceTime]] of Object.entries(cutaways)) {
    if (selection.length && !selection.includes(name)) continue;
    const picture = await page.evaluate(cut => window.captureCutaway(...cut), [name, shot, voiceTime]);
    await writeFile(resolve(flight, name + '.webp'), Buffer.from(picture, 'base64'));
    console.log(name, '1920 × 1080');
  }
  for (const [name, [shot, time]] of Object.entries(legs)) {
    if (selection.length && !selection.includes(name)) continue;
    const { retina } = await page.evaluate(([shot, time]) => window.captureStill(shot, time, false, .84), [shot, time]);
    await writeFile(resolve(flight, name + '.webp'), Buffer.from(retina, 'base64'));
    console.log(name, '3840 × 2160');
  }
  for (const [scene, time] of Object.entries(clipMoments)) {
    if (selection.length && !selection.includes(scene)) continue;
    // The lonely ship is the second picture of the shot at the antenna.
    const picture = await page.evaluate(moment => window.captureClip(...moment), [scene === 'alone' ? 'sweep' : scene, time]);
    await writeFile(resolve(flight, 'clip-' + scene + '.webp'), Buffer.from(picture, 'base64'));
    console.log(scene, '2560 × 1440');
  }
  for (const moment of Object.entries(moments)) {
    if (selection.length && !selection.includes(moment[0])) continue;
    const { retina, plate, shutter, shadow } = await page.evaluate(([shot, time]) => window.captureStill(shot, time), moment);
    const file = moment[0] + '.webp';
    await writeFile(resolve(directory, file), Buffer.from(retina, 'base64'));
    if (plate) {
      const folder = moment[0] === 'lost' ? flight : resolve(directory, '..');
      await writeFile(resolve(folder, file), Buffer.from(plate, 'base64'));
    }
    if (shutter) await writeFile(resolve(flight, 'lost-shutter.webp'), Buffer.from(shutter, 'base64'));
    if (moment[0] === 'bridge') {
      const sky = await page.evaluate(([shot, time]) => window.captureStill(shot, time, true), moment);
      await writeFile(resolve(flight, 'bridge-light.webp'), Buffer.from(shadow, 'base64'));
      await writeFile(resolve(directory, '..', 'builders.webp'), Buffer.from(sky.plate, 'base64'));
      await writeFile(resolve(flight, 'bridge-shutter.webp'), Buffer.from(sky.shutter, 'base64'));
    }
    console.log(moment[0], '3840 × 2160');
  }
} finally {
  await browser.close();
}
