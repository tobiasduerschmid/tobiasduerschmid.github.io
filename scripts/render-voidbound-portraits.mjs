// Bake the four transparent stills from the same poses and masks used on film.
// Append --calls for the opaque first frames of the in-place crew interviews.
// Run with a local build, e.g. node scripts/render-voidbound-portraits.mjs http://127.0.0.1:4000
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const site = new URL(process.argv.slice(2).find(arg => arg !== '--calls') ?? 'http://127.0.0.1:4000');
if (!['127.0.0.1', 'localhost'].includes(site.hostname)) throw new Error('Use a local build.');
const calls = process.argv.includes('--calls');
const directory = resolve('assets/voidbound/portraits', calls ? 'calls' : '');
const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ reducedMotion:'reduce' });
  await page.goto(new URL('/games/stargazer/',site).href);
  const frames = await page.evaluate(async calls => {
    const { portraitCamera } = await import('/js/voidbound/crew-actor.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const { direction } = await import('/js/voidbound/acting.mjs');
    const { listenerMark } = await import('/js/voidbound/poses.mjs');
    const { createPerformance } = await import('/js/voidbound/performance.mjs');
    const { prepareCharacterMaps } = await import('/js/voidbound/character-material.mjs');
    if ((await prepareCharacterMaps()).includes(null)) throw new Error('Missing crew detail texture');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 724;
    const gl = canvas.getContext('webgl2', { alpha:!calls, antialias:true });
    const frames = {};
    for (const sheet of ['crew','hana']) {
      const texture = new Image();
      texture.src = '/assets/voidbound/'+sheet+'.webp';
      await texture.decode();
      const draw = portraitCamera(gl,texture,!calls);
      // Give the renderer its first texture upload before freezing a pose.
      await draw.loaded;
      for (const [person,face] of Object.entries(faces)) {
        if ((person === 'hana') !== (sheet === 'hana')) continue;
        const pose = person === 'hana' ? direction('lost-0',0,1) : { ...direction(null), ...listenerMark };
        const firstFrame = calls ? createPerformance(null, null, new Map())(0, person)
          : { ...pose, jaw:0, wide:0, round:0, blink:0, breath:.5 };
        draw(face,firstFrame);
        if (gl.getError()) throw new Error('Could not render '+person);
        const name = calls && person === 'hana' ? 'sophia' : person;
        frames[name] = canvas.toDataURL('image/webp',.95).split(',')[1];
      }
      draw.dispose();
    }
    return frames;
  }, calls);
  await mkdir(directory,{ recursive:true });
  for (const [person,frame] of Object.entries(frames)) {
    await writeFile(resolve(directory,person+'.webp'),Buffer.from(frame,'base64'));
  }
} finally {
  await browser.close();
}
