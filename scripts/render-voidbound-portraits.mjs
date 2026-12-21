// Bake the four transparent stills from the same poses and masks used on film.
// Run with a local build, e.g. node scripts/render-voidbound-portraits.mjs http://127.0.0.1:4000
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const site = new URL(process.argv[2] ?? 'http://127.0.0.1:4000');
if (!['127.0.0.1', 'localhost'].includes(site.hostname)) throw new Error('Use a local build.');
const directory = resolve('assets/voidbound/portraits');
const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ reducedMotion:'reduce' });
  await page.goto(new URL('/games/stargazer/',site).href);
  const frames = await page.evaluate(async () => {
    const { portraitCamera } = await import('/js/voidbound/crew-actor.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const { direction, listenerMark } = await import('/js/voidbound/acting.mjs');
    const { prepareCharacterMaps } = await import('/js/voidbound/character-material.mjs');
    if ((await prepareCharacterMaps()).includes(null)) throw new Error('Missing crew detail texture');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 724;
    const gl = canvas.getContext('webgl2', { alpha:true, antialias:true });
    const frames = {};
    for (const sheet of ['crew','hana']) {
      const texture = new Image();
      texture.src = '/assets/voidbound/'+sheet+'.webp';
      await texture.decode();
      const draw = portraitCamera(gl,texture,true);
      // Give the renderer its first texture upload before freezing a pose.
      await draw.loaded;
      for (const [person,face] of Object.entries(faces)) {
        if ((person === 'hana') !== (sheet === 'hana')) continue;
        const pose = person === 'hana' ? direction('lost-0',0,1) : { ...direction(null), ...listenerMark };
        draw(face,{ ...pose, jaw:0, wide:0, round:0, blink:0, breath:.5 });
        if (gl.getError()) throw new Error('Could not render '+person);
        frames[person] = canvas.toDataURL('image/webp',.95).split(',')[1];
      }
      draw.dispose();
    }
    return frames;
  });
  await mkdir(directory,{ recursive:true });
  for (const [person,frame] of Object.entries(frames)) {
    await writeFile(resolve(directory,person+'.webp'),Buffer.from(frame,'base64'));
  }
} finally {
  await browser.close();
}
