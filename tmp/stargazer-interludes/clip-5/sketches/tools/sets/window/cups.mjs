// Collect the original aperture and brightness of each bioluminescent organ.
// No shot is rendered. The source generates one repeatable pattern per animal.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const output = new URL('../../../../study/keylight/window/', import.meta.url);
const browser = await chromium.launch({headless:true, args:['--mute-audio']});
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:4795/assets/clip5/film-1.json');
  const organs = await page.evaluate(async () => {
    const {createLamps} = await import('/js/pair-lamps.mjs');
    const collect = number => {
      const {places} = createLamps({number, young:1});
      return places.map(a => [a.x, a.y, a.z, a.size, a.strong, a.lot, a.beat, a.hue]);
    };
    return Object.fromEntries([3,8,14].map(number => [number,collect(number)]));
  });
  await mkdir(output, {recursive:true});
  await writeFile(new URL('cups.json',output), JSON.stringify(organs));
  console.log('Bioluminescent cups', Object.values(organs).map(rows => rows.length));
} finally {
  await browser.close();
}
