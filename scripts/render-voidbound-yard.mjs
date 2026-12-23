// Run from the repository root with node scripts/render-voidbound-yard.mjs.
// Render the idle dock, and both sides of the launch dissolve from one camera.
// Canvas adds the moving tools and exhaust on devices without WebGL2.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ body: '<!doctype html>', contentType: 'text/html' });
    if (/^\/js\/(voidbound|face-engine|stakeholder-interview)\/[\w-]+\.mjs$|^\/assets\/voidbound\/(earth\/)?[\w-]+\.webp$/.test(path)) {
      return route.fulfill({ path: path.slice(1), contentType: path.endsWith('.mjs') ? 'application/javascript' : 'image/webp' });
    }
    return route.abort();
  });
  await page.goto('http://localhost/');
  const images = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { dockStop } = await import('/js/voidbound/edit.mjs');
    const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
    const empty = createVista(() => {}, 2560, { idleDock:true });
    const plate = createVista(() => {}, 2560, { painted:true });
    // The stills do not dissolve, so their launch keeps the Earth in its sky.
    const film = createVista(() => {}, 3840);
    const stage = document.createElement('div');
    async function capture(draw, scene, time, voiceTime) {
      const start = performance.now();
      while (!draw(stage, scene, time, 0, undefined, undefined, undefined, voiceTime)) {
        if (draw.needsFallback() || performance.now() - start > 15000) throw Error('Renderer unavailable for ' + scene);
        await new Promise(requestAnimationFrame);
      }
      const frame = stage.querySelector('canvas');
      if (frame.getContext('webgl2').getError()) throw Error('Rendering failed for ' + scene);
      return frame.toDataURL('image/webp', .89).split(',')[1];
    }
    return {
      'yard-dock': await capture(empty, 'yard', 4.8),
      'flight/launch': await capture(film, 'yard', dockStop, openingAudio.shipyard.duration),
      'flight/launch-empty': await capture(plate, 'yard', dockStop, openingAudio.shipyard.duration),
      'flight/departure': await capture(plate, 'departure', 0),
    };
  });
  for (const [name, image] of Object.entries(images)) {
    const data = Buffer.from(image, 'base64');
    await writeFile('assets/voidbound/' + name + '.webp', data);
    console.log('Saved ' + name + ' (' + data.length + ' bytes)');
  }
} finally {
  await browser.close();
}
