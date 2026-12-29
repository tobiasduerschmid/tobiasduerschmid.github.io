// Run from clip-5 after the local sketch server is up.
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const out = new URL('../../../../study/keylight/lounge/', import.meta.url);
const browser = await chromium.launch({ headless:true, args:['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('console', message => { if (message.type() === 'error') console.error(message.text().slice(0,700)); });
  await page.route('**/local-cast.mjs', request => request.fulfill({
    path:fileURLToPath(new URL('face.mjs', import.meta.url)), contentType:'text/javascript'
  }));
  await page.goto('http://127.0.0.1:4795/assets/clip5/draft-4e-board.json');
  const { meta, material, vertices, faces } = await page.evaluate(async () => (await import('/local-cast.mjs')).capture());
  await mkdir(out, { recursive:true });
  await writeFile(new URL('pose.json', out), JSON.stringify(meta, null, 2));
  for (const [name, data] of Object.entries({ 'skin.png':material, 'posed.f32':vertices, 'indices.u32':faces })) {
    await writeFile(new URL(name, out), Buffer.from(data, 'base64'));
  }
  console.log('Captured pose at', meta.at, 's', meta.starts, 'vertices', Buffer.byteLength(vertices, 'base64')/(7*4));
} finally {
  await browser.close();
}
