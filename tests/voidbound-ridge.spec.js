const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 960, height: 540 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'] },
});

// A perfect camera sees the average light of a whole pixel. Drawing the same
// moment four times as wide and four times as high comes close to that. Real
// movement is in both pictures, so what changes between them from one frame
// to the next is flicker, and what stays is blur or missing detail.
// Where things stand at each start, in pixels of a film 960 wide. The region
// around the lantern stays: its rock, the grass in front, the lights behind. The
// one of her collar ends where the sky between nape and ponytail begins.
const around = { x: 96, y: 297, w: 288, h: 243 };
const views = {
  .5: { around, lantern: { x: 217, y: 330, w: 43, h: 94 }, telescope: { x: 367, y: 160, w: 194, h: 84 }, collar: { x: 611, y: 142, w: 26, h: 10 } },
  3: { around, lantern: { x: 175, y: 342, w: 45, h: 99 }, telescope: { x: 348, y: 162, w: 185, h: 88 }, collar: { x: 592, y: 145, w: 36, h: 11 } },
  5.5: { around, lantern: { x: 111, y: 358, w: 50, h: 106 }, telescope: { x: 319, y: 164, w: 170, h: 94 }, collar: { x: 564, y: 146, w: 36, h: 11 } },
  8: { around, lantern: { x: 46, y: 376, w: 55, h: 114 }, telescope: { x: 293, y: 166, w: 152, h: 100 }, collar: { x: 528, y: 148, w: 38, h: 11 } },
};
// How much of each may flicker, and how far a still may be from a perfect one.
// Stars and town lights keep their size in pixels, so they cover a larger
// part of a small film. Regions that contain some have room for that.
const limits = {
  around: { flickering: .02, error: 4.2 },
  lantern: { flickering: .1, error: 6.6 },
  telescope: { flickering: .09, error: 4.1 },
  collar: { flickering: .02, error: 1.9 },
};

test('nothing on the ridge flickers or steps while the camera moves', async ({ page }) => {
  test.slow();
  await page.goto('/games/stargazer/');
  const seen = await page.evaluate(async views => {
    const [{ createVista }, edit] = await Promise.all(
      ['vista', 'edit'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const width = 960, height = 540, finer = 4, frames = 8;

    function camera(film) {
      const paint = createVista(() => {}, film), stage = document.createElement('div');
      const lead = edit.timing('lost').lead / 1000;
      return async voice => {
        while (!paint(stage, 'lost', edit.sceneTime('lost', lead + voice), 0, undefined, undefined, undefined, voice)) {
          if (paint.needsFallback()) throw new Error('WebGL ridge unavailable');
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        return stage.querySelector('canvas');
      };
    }
    function sheet(w, h) {
      const context = Object.assign(document.createElement('canvas'), { width: w, height: h })
        .getContext('2d', { willReadFrequently: true });
      context.imageSmoothingQuality = 'low';
      return context;
    }
    // Halving with bilinear reads averages exactly four pixels.
    function brightness(picture) {
      let part = sheet(picture.width, picture.height);
      part.drawImage(picture, 0, 0);
      while (part.canvas.width > width) {
        const half = sheet(part.canvas.width/2, part.canvas.height/2);
        half.drawImage(part.canvas, 0, 0, half.canvas.width, half.canvas.height);
        part = half;
      }
      const { data } = part.getImageData(0, 0, width, height);
      return Float32Array.from({ length: width*height }, (_, i) =>
        .2126*data[4*i] + .7152*data[4*i+1] + .0722*data[4*i+2]);
    }
    function mean({ x, y, w, h }, value) {
      let sum = 0;
      for (let row = y; row < y+h; row++) for (let i = row*width+x; i < row*width+x+w; i++) sum += value(i);
      return sum/(w*h);
    }

    const film = camera(width), perfect = camera(width*finer);
    const results = [];
    for (const start of Object.keys(views).map(Number)) {
      const flicker = new Float32Array(width*height), error = new Float32Array(width*height);
      let before;
      for (let i = 0; i < frames; i++) {
        const shown = brightness(await film(start + i/60)), ideal = brightness(await perfect(start + i/60));
        const off = shown.map((value, k) => value - ideal[k]);
        off.forEach((value, k) => { error[k] += Math.abs(value) / frames; });
        if (before) off.forEach((value, k) => { flicker[k] += Math.abs(value - before[k]) / (frames-1); });
        before = off;
      }
      for (const [name, box] of Object.entries(views[start])) {
        results.push({ start, name, flickering: mean(box, i => flicker[i] > 6), error: mean(box, i => error[i]) });
      }
    }
    return results;
  }, views);
  for (const { start, name, flickering, error } of seen) {
    const limit = limits[name];
    expect.soft(flickering, `share of the ${name} that flickers at ${start} s`).toBeLessThan(limit.flickering);
    // Calm must not be bought with blur.
    expect.soft(error, `difference of the ${name} from a perfect still at ${start} s`).toBeLessThan(limit.error);
  }
});

// Marks that lie on the picture instead of on the tube would stay behind, or
// slide past the brass bands, as soon as the camera travels.
test('the wear on the telescope travels with the tube', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const { band, marks } = await page.evaluate(async () => {
    const [{ createVista }, edit] = await Promise.all(
      ['vista', 'edit'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const width = 3456, height = 1944, paint = createVista(() => {}, width), stage = document.createElement('div');
    const lead = edit.timing('lost').lead / 1000, left = 1380, top = 680, w = 200, h = 160;
    async function detail(voice) {
      while (!paint(stage, 'lost', edit.sceneTime('lost', lead + voice), 0, undefined, undefined, undefined, voice)) {
        if (paint.needsFallback()) throw new Error('WebGL ridge unavailable');
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      const context = Object.assign(document.createElement('canvas'), { width: w, height: h })
        .getContext('2d', { willReadFrequently: true });
      context.drawImage(stage.querySelector('canvas'), -left, -top, width, height);
      const { data } = context.getImageData(0, 0, w, h);
      const light = (x, y) => data[4*(y*w+x)] + data[4*(y*w+x)+1] + data[4*(y*w+x)+2];
      // Take the broad light away, which belongs to the scene and not to the metal.
      return (x, y) => {
        let around = 0;
        for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) around += light(x+i, y+j);
        return light(x, y) - around/81;
      };
    }
    const before = await detail(4), after = await detail(4.5);
    // Where the detail inside a box went: the shift with the best correlation.
    function track({ x, y, w, h }) {
      let best = { likeness: -1 };
      for (let dy = -6; dy <= 16; dy++) for (let dx = -44; dx <= 4; dx++) {
        let ab = 0, aa = 0, bb = 0;
        for (let v = y; v < y+h; v += 2) for (let u = x; u < x+w; u += 2) {
          const a = before(u, v), b = after(u+dx, v+dy);
          ab += a*b; aa += a*a; bb += b*b;
        }
        const likeness = ab/Math.sqrt(aa*bb);
        if (likeness > best.likeness) best = { dx, dy, likeness };
      }
      return best;
    }
    return { band: track({ x: 146, y: 60, w: 34, h: 40 }), marks: track({ x: 98, y: 28, w: 44, h: 40 }) };
  });
  expect(band.dx, 'the camera moves far enough to tell').toBeLessThan(-15);
  expect(marks.likeness, 'the same marks are still there').toBeGreaterThan(.6);
  expect(Math.hypot(marks.dx - band.dx, marks.dy - band.dy), 'pixels between the marks and the band beside them').toBeLessThan(3);
});
