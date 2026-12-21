// Run from the repository root with node scripts/render-voidbound-yard.mjs.
// Render the unoccupied dock once. Canvas draws the moving tools over this
// still on devices without WebGL2. All requests resolve to local files.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ body: '<!doctype html>', contentType: 'text/html' });
    if (/^\/(js|assets)\/voidbound\/[\w-]+\.(mjs|webp)$/.test(path)) {
      return route.fulfill({ path: path.slice(1), contentType: path.endsWith('.mjs') ? 'application/javascript' : 'image/webp' });
    }
    return route.abort();
  });
  await page.goto('http://localhost/');
  const image = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const draw = createVista(() => {}, 2560, { idleDock:true });
    const stage = document.createElement('div');
    const start = performance.now();
    while (!draw(stage, 'yard', 4.8)) {
      if (draw.needsFallback() || performance.now() - start > 15000) throw Error('Shipyard renderer unavailable');
      await new Promise(requestAnimationFrame);
    }
    const frame = stage.querySelector('canvas');
    if (frame.getContext('webgl2').getError()) throw Error('Shipyard rendering failed');
    return frame.toDataURL('image/webp', .89).split(',')[1];
  });
  const data = Buffer.from(image, 'base64');
  await writeFile('assets/voidbound/yard-dock.webp', data);
  console.log('Saved lunar dock (' + data.length + ' bytes)');
} finally {
  await browser.close();
}
