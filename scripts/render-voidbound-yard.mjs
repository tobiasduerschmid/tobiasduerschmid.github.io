// Run from the repository root with node scripts/render-voidbound-yard.mjs.
// Render both sides of the launch dissolve from one camera. Canvas adds
// the moving tools and exhaust on devices without WebGL2.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ body: '<!doctype html>', contentType: 'text/html' });
    if (/^\/js\/(voidbound|face-engine|stakeholder-interview)\/[\w-]+\.mjs$|^\/assets\/voidbound\/[\w-]+\.webp$/.test(path)) {
      return route.fulfill({ path: path.slice(1), contentType: path.endsWith('.mjs') ? 'application/javascript' : 'image/webp' });
    }
    return route.abort();
  });
  await page.goto('http://localhost/');
  const images = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const draw = createVista(() => {}, 2560, { idleDock:true });
    const stage = document.createElement('div');
    async function capture(scene, time) {
      const start = performance.now();
      while (!draw(stage, scene, time)) {
        if (draw.needsFallback() || performance.now() - start > 15000) throw Error('Renderer unavailable for ' + scene);
        await new Promise(requestAnimationFrame);
      }
      const frame = stage.querySelector('canvas');
      if (frame.getContext('webgl2').getError()) throw Error('Rendering failed for ' + scene);
      return frame.toDataURL('image/webp', .89).split(',')[1];
    }
    return {
      'yard-dock': await capture('yard', 4.8),
      'flight/departure': await capture('departure', 0),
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
