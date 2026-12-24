const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'] },
});
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function openShot(page, number) {
  // Skip compilation and dissolves of intervening shots on software GPUs.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Read silently').click();
  for (let i = 1; i < number; i++) await button(page, 'Next scene').click();
  const title = await page.evaluate(async n =>
    (await import('/js/voidbound/narrative.mjs')).prologue[n - 1].title, number);
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Measure the picture, not the transcript laid over it. The copy keeps
  // its space, so the camera frames the shot exactly as a reader sees it.
  await page.addStyleTag({ content: '.opening-copy { visibility: hidden !important; }' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(button(page, 'Reduce motion')).toHaveAttribute('aria-pressed', 'false');
}

// Use the film's playback interface to seek the voice while locking the
// camera. Otherwise drift alone can move a bright point out of its sample.
async function frame(page, number, when, cameraAdvance = 0) {
  await page.evaluate(async ({ number, when, cameraAdvance }) => {
    const { project } = await import('/js/voidbound/motion.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const { dims, dimLength, beat } = await import('/js/voidbound/count.mjs');
    const shot = prologue[number - 1];
    const times = dims(shot);
    const peak = times.length ? times[1] + dimLength / 2 : 0;
    const voice = { dim: peak, closing: peak - dimLength / 4,
      rest: (times[1] + dimLength + times[2]) / 2, later: peak + beat };
    await new Promise(ready => project(shot, {
      paused: true, ready, remaining: () => Infinity,
      seconds: () => (number === 1 ? 2.55 : 6.2) + cameraAdvance,
      voiceTime: () => times.length ? voice[when] : 0,
    }));
    await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations === 1)
      .map(a => a.finished.catch(() => {})));
  }, { number, when, cameraAdvance });
}

// Sample the composited screen, including CSS stills and the software path.
async function pixels(page, clip, sampleDisc = false) {
  const data = await page.screenshot({ clip });
  return page.evaluate(async ({ url, sampleDisc }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const rgba = ctx.getImageData(0, 0, image.width, image.height).data;
    let light = 0, seams = 0, silhouettes = 0;
    const values = [];
    for (let i = 0; i < rgba.length; i += 4) {
      const r = rgba[i], g = rgba[i+1], b = rgba[i+2];
      light += .21*r + .72*g + .07*b;
      if (sampleDisc) values.push(g);
      if (r > 150 && r > g*1.8 && g > b*1.3) seams++;
      // Dark plate edges crossing the exposed photosphere in either direction.
      if (i % (image.width*4) >= 12 && Math.abs(g - rgba[i-11]) > 110) silhouettes++;
    }
    return { light: light * 4 / rgba.length, seams, silhouettes, values };
  }, { url: 'data:image/png;base64,' + data.toString('base64'), sampleDisc });
}

// The camera frames scene 1 around the caption, so the star's place on
// screen follows the layout. Find it as the brightest point of the sky,
// with the overlaid controls hidden but still taking their space.
async function findStar(page) {
  await page.addStyleTag({ content: '.opening-tools { visibility: hidden !important; }' });
  const viewport = page.viewportSize();
  const data = await page.screenshot();
  const found = await page.evaluate(async url => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { data: rgba, width, height } = ctx.getImageData(0, 0, image.width, image.height);
    const light = (x, y) => { const i = 4*(y*width + x); return .21*rgba[i] + .72*rgba[i+1] + .07*rgba[i+2]; };
    let best = { light: -1 };
    // The star stands in the sky, above Earth and the narrator.
    for (let y = 2; y < height / 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        if (light(x, y) < 200) continue;
        let sum = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) sum += light(x+dx, y+dy);
        if (sum/25 > best.light) best = { x, y, light: sum/25 };
      }
    }
    return { ...best, scale: width / innerWidth };
  }, 'data:image/png;base64,' + data.toString('base64'));
  await page.evaluate(() => document.head.lastElementChild.remove());
  // A point this bright and compact is the star's white core, not the moon or a face.
  expect(found.light, 'a white star core on screen').toBeGreaterThan(230);
  const x = Math.round(found.x / found.scale), y = Math.round(found.y / found.scale);
  return { x: Math.max(0, Math.min(viewport.width - 20, x - 10)), y: Math.max(0, Math.min(viewport.height - 20, y - 10)),
    width: 20, height: 20 };
}

const sun = { x: 956, y: 106, width: 156, height: 146 };

// Surfaces lit by the star, directly or by its sunlit planet. Each sample
// is read where that light dominates: the brightest quarter of a rock is
// its lit face, the chair's back is lit through the window.
const sunlit = {
  ocean: { x: 990, y: 333, width: 100, height: 72 },
  clouds: { x: 1240, y: 338, width: 155, height: 88 },
  rock: { x: 325, y: 128, width: 44, height: 35, litFace: true },
  chair: { x: 740, y: 480, width: 120, height: 60 },
};
// Thin or partly shadowed bodies mix with sky in their samples.
const alsoSunlit = {
  moon: { x: 668, y: 154, width: 34, height: 96 },
  rings: { x: 708, y: 157, width: 52, height: 35 },
  atmosphere: { x: 1250, y: 210, width: 160, height: 38 },
};
// Light of their own: a powered display, and a patch of nebula far from
// anything sunlit (it keeps all but the camera's veil from the window).
const selfLit = {
  display: { x: 1353, y: 568, width: 68, height: 38 },
  scope: { x: 180, y: 560, width: 100, height: 45 },
  nebula: { x: 1400, y: 60, width: 30, height: 30 },
};

// Per-pixel luminance of a screen region.
async function luma(page, clip) {
  const data = await page.screenshot({ clip });
  return page.evaluate(async url => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const rgba = ctx.getImageData(0, 0, image.width, image.height).data;
    const values = [];
    for (let i = 0; i < rgba.length; i += 4) values.push(.21*rgba[i] + .72*rgba[i+1] + .07*rgba[i+2]);
    return values;
  }, 'data:image/png;base64,' + data.toString('base64'));
}

async function lightLevels(page, samples) {
  const levels = {};
  for (const [name, clip] of Object.entries(samples)) levels[name] = await luma(page, clip);
  return levels;
}

// The fraction of the light a sample keeps between two frames. A lit face
// is compared on the pixels that were brightest in the open frame.
function kept(open, closed, litFace) {
  const threshold = litFace ? [...open].sort((a, b) => a - b)[Math.floor(open.length * .75)] : -1;
  let before = 0, after = 0;
  open.forEach((v, i) => { if (v >= threshold) { before += v; after += closed[i]; } });
  return after / before;
}

const blockedFraction = page => page.evaluate(async () => (await import('/js/voidbound/scene-sun.mjs')).blocked);

// These banks are beyond the stellar limb. Moving edges should replace
// background with metal even where there is no white disc to obscure.
async function outerBanks(page) {
  const banks = [];
  for (const [x, y, width, height] of [[890, 154, 34, 68], [1004, 72, 60, 14], [1144, 154, 34, 68]]) {
    banks.push((await pixels(page, { x, y, width, height }, true)).values);
  }
  return banks;
}

// The star's own disc, inside its limb, located from the open frame.
async function discPixels(page) {
  const area = { x: 850, y: 40, width: 400, height: 300 };
  const open = await luma(page, area);
  let sx = 0, sy = 0, n = 0;
  open.forEach((v, i) => { if (v > 225) { sx += i % area.width; sy += Math.floor(i / area.width); n++; } });
  const cx = sx / n, cy = sy / n;
  const inside = open.map((v, i) => Math.hypot(i % area.width - cx, Math.floor(i / area.width) - cy) < 68 && v > 150);
  return { area, open, inside };
}

// Hold the camera still and close the plates. The disc between the plates
// keeps its brightness, the plates hide blocked × count of it, and every
// surface the star lights keeps the same fraction of its light.
async function checkShutter(page) {
  const blocked = await blockedFraction(page);
  const lit = await lightLevels(page, { ...sunlit, ...alsoSunlit });
  const own = await lightLevels(page, selfLit);
  const banks = await outerBanks(page);
  const { area, open, inside } = await discPixels(page);
  const discSize = inside.filter(Boolean).length;
  expect(discSize, 'The disc is visible through the lattice').toBeGreaterThan(5000);
  for (const [pose, count] of [['closing', .5], ['dim', 1]]) {
    await frame(page, 6, pose);
    const current = await luma(page, area);
    const hidden = open.filter((v, i) => inside[i] && current[i] < v * 2/3).length;
    expect(Math.abs(hidden / discSize - blocked * count), `the plates hide ${blocked} × ${count} of the disc`)
      // The plates are solid and stand around a ball, so the outer ones cover more or less than the middle ones.
      .toBeLessThan(.13);
    // Between the plates the surface itself never changes. Only the
    // camera's glow from the now smaller visible disc may fall a little.
    const changes = open.map((v, i) => inside[i] && current[i] >= v * 2/3 ? (current[i] - v) / v : null)
      .filter(change => change !== null).sort((a, b) => a - b);
    expect(Math.abs(changes[Math.floor(changes.length / 2)]), 'the uncovered disc keeps its brightness').toBeLessThan(.06);
  }
  const closed = await outerBanks(page);
  banks.forEach((bank, index) => {
    const moving = bank.filter((g, i) => Math.abs(g - closed[index][i]) > 25);
    expect(moving.length, 'plate movement beyond the limb in bank ' + index).toBeGreaterThan(bank.length * .025);
  });
  const shaded = await lightLevels(page, { ...sunlit, ...alsoSunlit });
  for (const [name, clip] of Object.entries(sunlit)) {
    expect(Math.abs(kept(lit[name], shaded[name], clip.litFace) - (1 - blocked)), name + ' keeps the light that passes')
      .toBeLessThan(.14);
  }
  for (const name of Object.keys(alsoSunlit)) {
    expect(kept(lit[name], shaded[name]), name + ' darkens with the star').toBeLessThan(.85);
  }
  const unlit = await lightLevels(page, selfLit);
  expect(Math.abs(kept(own.display, unlit.display) - 1), 'the powered display keeps its own light').toBeLessThan(.02);
  expect(Math.abs(kept(own.scope, unlit.scope) - 1), 'the range scope keeps its own light').toBeLessThan(.02);
  expect(kept(own.nebula, unlit.nebula), 'the nebula keeps its light').toBeGreaterThan(.9);
}

test('the star is darker during a dim than between groups', async ({ page }) => {
  await openShot(page, 1);
  await frame(page, 1, 'rest');
  const blocked = await blockedFraction(page);
  const star = await findStar(page);
  // One unresolved point: sum the light the star adds to the sky around it.
  // The camera records 1 - exp(-light) over the sky, so undo that response
  // everywhere except in the saturated core, which stays white either way.
  const around = { x: star.x - 50, y: star.y - 50, width: 120, height: 120 };
  const open = await luma(page, around);
  await frame(page, 1, 'dim');
  const closed = await luma(page, around);
  const edge = open.filter((_, i) => i % 120 < 6 || i % 120 >= 114 || i < 720 || i >= 120*114);
  const sky = [...edge].sort((a, b) => a - b)[Math.floor(edge.length / 2)] / 255;
  const light = v => Math.max(0, -Math.log(Math.max(1e-4, (1 - v/255) / (1 - sky))));
  let before = 0, after = 0;
  open.forEach((v, i) => { if (v < .95*255) { before += light(v); after += light(closed[i]); } });
  expect(Math.abs(after / before - (1 - blocked)), 'the light around the star falls by blocked').toBeLessThan(.08);
  const core = values => Math.max(...values);
  const footprint = values => values.filter(v => v > 128).length;
  expect(core(closed), 'the core stays white').toBeGreaterThan(235);
  expect(footprint(closed) / footprint(open), 'the star visibly shrinks').toBeLessThan(.55);
});

test('the plates hide part of a steady sun and everything it lights dims by that part', async ({ page }) => {
  await openShot(page, 6);
  await frame(page, 6, 'rest');
  await checkShutter(page);
});

test('play carries the count on from the prime after the arrival’s last group', async ({ page }) => {
  await openShot(page, 1);
  const beat = await page.evaluate(async () => (await import('/js/voidbound/count.mjs')).beat);
  // The window of the bridge is drawn from its first dim on only if its pictures are there.
  await page.waitForLoadState('networkidle');
  const start = new Date('2026-12-20T12:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(+start + 10000));
  await button(page, 'Skip intro').click();
  await expect(button(page, 'Continue')).toBeVisible();
  const bridge = await page.getByRole('main').boundingBox();
  const disc = { ...sun, y: Math.round(sun.y + bridge.y + (bridge.height-900)/2) };
  const halfStep = Math.round(beat*1500);
  await page.clock.fastForward(50);
  const groups = [];
  let group = 0;
  const after = await page.evaluate(async () =>
    (await import('/js/voidbound/narrative.mjs')).prologue.find(shot => shot.id === 'arrival-dark').count.at(-1));
  const primes = [];
  for (let n = after + 1; primes.length < 2; n++) {
    if (Array.from({ length: n - 2 }, (_, i) => i + 2).every(d => n % d)) primes.push(n);
  }
  // Sample the open and closed halves of each position through the
  // first two groups, including the rest before and between them.
  for (let i = 0; i < primes[0] + primes[1] + 5; i++) {
    const before = (await pixels(page, disc)).light;
    await page.clock.fastForward(halfStep);
    const after = (await pixels(page, disc)).light;
    if (after < before * .94) group++;
    else if (group) { groups.push(group); group = 0; }
    await page.clock.fastForward(halfStep);
  }
  expect(groups).toEqual(primes);
});

test('reduced motion shows a steady star and a steady bridge', async ({ page }) => {
  for (const number of [1, 6]) {
    await openShot(page, number);
    await frame(page, number, 'rest');
    const region = number === 1 ? await findStar(page) : sun;
    await frame(page, number, 'dim');
    const during = await pixels(page, region);
    await button(page, 'Reduce motion').click();
    await frame(page, number, 'dim');
    // Switching during a dim must restore full light, never freeze the dip.
    await expect.poll(async () => (await pixels(page, region)).light).toBeGreaterThan(during.light * 1.1);
    const still = await pixels(page, region);
    await frame(page, number, 'later');
    // The browser may resample the same still a hair differently.
    expect((await pixels(page, region)).light).toBeCloseTo(still.light, 1);
  }
});

test('the software player shows the moving shutter and the broken world', async ({ page }) => {
  const pictures = [];
  page.on('response', r => { if (r.ok()) pictures.push(new URL(r.url()).pathname); });
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.startsWith('webgl') ? null : context.call(this, type, ...args);
    };
  });
  await openShot(page, 6);
  await expect.poll(() => pictures).toContain('/assets/voidbound/builders.webp');
  await frame(page, 6, 'rest');
  await expect.poll(async () => (await pixels(page, sun)).silhouettes,
    { message: 'Collector plates must eclipse part of the sun without WebGL' }).toBeGreaterThan(90);
  await checkShutter(page);
  await frame(page, 6, 'rest');
  // The planet beside the star is a broken world. Its cracks glow here too.
  expect((await pixels(page, { x: 550, y: 148, width: 160, height: 150 })).seams).toBeGreaterThan(20);
  // Check that the software canvas draws drifting foreground rocks.
  const sky = { x: 110, y: 120, width: 340, height: 190 };
  const first = await page.screenshot({ clip: sky });
  await frame(page, 6, 'rest', 2);
  expect((await page.screenshot({ clip: sky })).equals(first)).toBe(false);
});

test('a phone keeps the shutter and ringed moon in frame during the count', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openShot(page, 1);
  await frame(page, 1, 'rest');
  await expect(button(page, 'Reduce motion')).toBeInViewport();
  const distant = { x: 108, y: 133, width: 14, height: 14 };
  const before = (await pixels(page, distant)).light;
  await frame(page, 1, 'dim');
  expect((await pixels(page, distant)).light).toBeLessThan(before * .8);
  await openShot(page, 6);
  await frame(page, 6, 'rest');
  const left = { x: 62, y: 123, width: 95, height: 85 };
  const right = { x: 210, y: 103, width: 150, height: 93 };
  expect((await pixels(page, left)).seams, 'No molten seams on the moon').toBeLessThan(40);
  await expect.poll(async () => (await pixels(page, right)).silhouettes,
    { message: 'Plates crossing the sun in the visible window' }).toBeGreaterThan(60);
  const full = (await pixels(page, right)).light;
  await frame(page, 6, 'dim');
  expect((await pixels(page, right)).light).toBeLessThan(full * .95);
});
