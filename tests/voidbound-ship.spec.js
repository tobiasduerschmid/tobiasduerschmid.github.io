const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// What the Stargazer herself has to show: her name, and the lines along her
// flank that wake with the engines.
test.use({
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--mute-audio', '--enable-gpu', '--use-angle=metal'] : ['--mute-audio', '--enable-unsafe-swiftshader'] },
});

test.beforeEach(async ({ page }) => {
  test.slow();
  await page.goto('/games/stargazer/');
  await page.evaluate(installAreaFlashScreen);
  await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const cameras = new Map();
    /** The film without its people at a moment of a narration. */
    window.film = async (shot, scene, voice, width) => {
      if (!cameras.has(width)) cameras.set(width,createVista(() => {}, width));
      const paint = cameras.get(width), stage = document.createElement('div');
      while (!paint(stage, scene, sceneTime(shot,timing(shot).lead/1000+voice), 0, undefined, undefined, undefined, voice)) {
        if (paint.needsFallback()) throw new Error('The ship failed to render in WebGL');
        await new Promise(requestAnimationFrame);
      }
      return stage.querySelector('canvas');
    };
    /** The pixels of a box, given in shares of the picture. */
    window.box = (picture, [x, y, w, h]) => {
      const { width, height } = picture, size = [Math.round(w*width), Math.round(h*height)];
      const pen = new OffscreenCanvas(...size).getContext('2d', { willReadFrequently: true });
      pen.drawImage(picture, -Math.round(x*width), -Math.round(y*height));
      return pen.getImageData(0, 0, ...size).data;
    };
  });
});

// A strip through the middle letters. It holds only letters and their plate.
const names = [
  { where:'in the sunrise over Earth', shot:'preface', scene:'departure', voice:20, strip:[.7813,.3673,.0289,.0128] },
  { where:'in the shipyard', shot:'shipyard', scene:'yard', voice:25, strip:[.599,.3621,.026,.0062] },
];
for (const { where, shot, scene, voice, strip } of names) test('her name is readable '+where, async ({ page }) => {
  const contrast = await page.evaluate(async ({ shot, scene, voice, strip }) => {
    const data = window.box(await window.film(shot,scene,voice,3456),strip);
    const linear = v => v < 11 ? v/3294.6 : ((v/255+.055)/1.055)**2.4;
    const light = [];
    for (let i=0; i<data.length; i+=4) light.push(.2126*linear(data[i])+.7152*linear(data[i+1])+.0722*linear(data[i+2]));
    light.sort((a,b) => a-b);
    const share = part => light[Math.floor(part*light.length)];
    return (share(.92)+.05)/(share(.25)+.05);
  },{ shot, scene, voice, strip });
  expect(contrast).toBeGreaterThan(3);
});

// The sun stands behind her bow. No ray of it falls on the side we see, but the metal
// that turns towards it mirrors the bright sky around it.
test('the low sun gilds her keel and leaves the side towards us in the shade', async ({ page }) => {
  const [keel, side, keelByNight] = await page.evaluate(async () => {
    const mean = async (voice, place) => {
      const data = window.box(await window.film('preface','departure',voice,1920),place), sum = [0,0,0];
      for (let i=0; i<data.length; i+=4) for (let c=0; c<3; c++) sum[c] += data[i+c];
      return sum.map(v => 4*v/data.length);
    };
    // The keel below the name, and the plain jacket behind the lower engine.
    return [await mean(7.6,[.626,.392,.02,.008]), await mean(7.6,[.372,.448,.03,.012]), await mean(1,[.60,.372,.02,.008])];
  });
  const light = ([r, g, b]) => .3*r+.59*g+.11*b;
  expect(light(keel)/light(side), `keel ${keel.map(Math.round)}, side ${side.map(Math.round)}`).toBeGreaterThan(2.5);
  expect(keel[0]/keel[2], `The keel is gold: ${keel.map(Math.round)}`).toBeGreaterThan(1.6);
  expect(light(keelByNight)/light(keel), 'Before sunrise nothing gilds her').toBeLessThan(.5);
});

test('the drive lines sleep in the shipyard and glow blue in orbit', async ({ page }) => {
  const [asleep, awake] = await page.evaluate(async () => {
    // The upper flank between the engines and the first arch.
    const flank = [['shipyard','yard',25,[.28,.30,.135,.034]],['preface','departure',20,[.16,.365,.26,.055]]];
    const shares = [];
    for (const [shot,scene,voice,place] of flank) {
      const data = window.box(await window.film(shot,scene,voice,1920),place);
      let blue = 0;
      for (let i=0; i<data.length; i+=4) if (data[i+2] > 110 && data[i+2] > 1.4*data[i]) blue++;
      shares.push(blue/(data.length/4));
    }
    return shares;
  });
  expect(asleep).toBeLessThan(.002);
  expect(awake).toBeGreaterThan(.02);
});

test('the current in the lines swells and never flashes', async ({ page }) => {
  test.setTimeout(240000);
  const { flashes } = await page.evaluate(() => window.areaFlashes(14,19,voice => window.film('preface','departure',voice,960)));
  expect(flashes).toBeLessThanOrEqual(flashesAllowed);
});

test('the arches close to rings below the hull before the pilot calls the jump', async ({ page }) => {
  const covered = await page.evaluate(async () => {
    // Beside the belly of the ship, where only stars stand until the arms come round.
    const place = [.56,.45,.05,.05], shares = [];
    for (const voice of [2,3.2,6.4,9]) {
      const data = window.box(await window.film('crossing','jump',voice,1920),place);
      let lit = 0;
      for (let i=0; i<data.length; i+=4) if (data[i]+data[i+1]+data[i+2] > 110) lit++;
      shares.push(lit/(data.length/4));
    }
    return shares;
  });
  for (const open of covered.slice(0,2)) expect(open).toBeLessThan(.05);
  for (const closed of covered.slice(2)) expect(closed).toBeGreaterThan(.1);
});
