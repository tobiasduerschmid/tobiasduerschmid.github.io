// Run from the repository root with node scripts/render-voidbound-yard.mjs.
// Capture the static hull plates for Canvas, plus full stills for reduced motion.
// The software player adds the moving tools, exhaust and rescue vessels.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import launchOptions from './chromium-launch-options.js';
import { withFiles } from './stargazer-render/local-files.mjs';

const browser = await chromium.launch(launchOptions.graphicsLaunchOptions());
try {
  const page = await browser.newPage();
  const images = await withFiles({ project: process.cwd() }, async origin => {
    await page.goto(origin);
    return page.evaluate(capturePlates);
  });
  for (const [name, image] of Object.entries(images)) {
    const data = Buffer.from(image, 'base64');
    if (!data.length) throw Error('Empty exposure for ' + name);
    await writeFile('assets/voidbound/' + name + '.webp', data);
    console.log('Saved ' + name + ' (' + data.length + ' bytes)');
  }
} finally {
  await browser.close();
}

async function capturePlates() {
  const { createVista } = await import('/js/voidbound/vista.mjs');
  const { dockStop, sceneTime, timing } = await import('/js/voidbound/edit.mjs');
  const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
  const empty = createVista(() => {}, 2560, { idleDock:true });
  const plate = createVista(() => {}, 2560, { painted:true });
  // The stills do not dissolve, so their launch keeps the Earth in its sky.
  const film = createVista(() => {}, 3840);
  async function capture(draw, scene, time, voiceTime) {
    // Each camera mounts its own canvas. Keep an earlier camera's frame
    // out of the next exposure when switching between full and empty views.
    const stage = document.createElement('div');
    const start = performance.now();
    while (!draw(stage, scene, time, { filmLevel: 2 }, undefined, undefined, undefined, voiceTime)) {
      if (draw.needsFallback() || performance.now() - start > 15000) throw Error('Renderer unavailable for ' + scene);
      await new Promise(requestAnimationFrame);
    }
    const frame = stage.querySelector('canvas');
    if (frame.getContext('webgl2').getError()) throw Error('Rendering failed for ' + scene);
    return frame.toDataURL('image/webp', .93).split(',')[1];
  }
  return {
    'yard-dock': await capture(empty, 'yard', 4.8),
    // The entrance to the bay is empty. Canvas adds the runway and pods.
    'flight/rescue': await capture(plate, 'rescue', 1.4),
    'flight/yard': await capture(film, 'yard', sceneTime('shipyard', 23.2 + timing('shipyard').lead / 1000), 23.2),
    'flight/launch': await capture(film, 'yard', dockStop, openingAudio.shipyard.duration),
    'flight/launch-empty': await capture(plate, 'yard', dockStop, openingAudio.shipyard.duration),
    'flight/departure': await capture(plate, 'departure', 0),
  };
}
