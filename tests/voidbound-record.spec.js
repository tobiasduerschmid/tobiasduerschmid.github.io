const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

// The light curve that is drawn by hand while the star counts, over Earth
// (scene 1) and on the bridge (scene 6).
test.use({
  viewport: { width: 1728, height: 972 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio', ...(process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])] },
});

for (const id of ['lost', 'arrival-dark']) test.describe(`the record of ${id}`, () => {
  test.beforeEach(async ({ page }) => {
    test.slow();
    await page.goto('/games/stargazer/');
    await page.evaluate(async id => {
      const load = name => import(`/js/voidbound/${name}.mjs`);
      const [{ createVista }, { prologue }, { dims, dimLength, dimming }, { sceneTime, timing }] =
        await Promise.all(['vista', 'narrative', 'count', 'edit'].map(load));
      const shot = prologue.find(candidate => candidate.id === id);
      const starts = dims(shot), width = 1728, height = 972;
      let first = 0;
      const groups = shot.count.map(size => {
        const own = starts.slice(first, first += size);
        return { starts: own, end: own.at(-1) + dimLength };
      });
      const paint = createVista(() => {}, width), stage = document.createElement('div');
      const copy = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
      const picture = async (seconds, count, voice) => {
        const start = performance.now();
        while (!paint(stage, shot.scene, seconds, count, undefined, undefined, undefined, voice)) {
          if (paint.needsFallback() || performance.now() - start > 40000) throw new Error('Nothing to look at');
          await new Promise(resolve => setTimeout(resolve, 5));
        }
        copy.drawImage(stage.querySelector('canvas'), 0, 0);
        return copy.getImageData(0, 0, width, height).data;
      };
      // What is drawn over the picture at a moment of the voice: the places
      // in the colour of the chalk, blue or gold, that the same picture
      // without the voice does not have. A shade around them is no stroke.
      const drawing = async time => {
        const seconds = sceneTime(id, timing(id).lead/1000 + time), count = dimming(shot, time);
        const plain = await picture(seconds, count), drawn = await picture(seconds, count, time);
        const marks = [];
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          const i = 4*(y*width + x);
          const [r, g, b] = drawn.subarray(i, i+3);
          const blue = b > 235 && g > 200 && b > plain[i+2] + 2, gold = r > 225 && b < 175 && r > plain[i] + 2;
          const change = Math.max(Math.abs(r - plain[i]), Math.abs(g - plain[i+1]), Math.abs(b - plain[i+2]));
          if (change > 40 && (blue || gold)) marks.push({ x, y, gold });
        }
        return { marks, drawn };
      };
      window.record = { groups, dimLength, drawing, width };
    }, id);
  });

  test('the pen dips exactly when the star dims', async ({ page }) => {
    const tips = await page.evaluate(async () => {
      const { groups, dimLength, drawing } = window.record;
      const tip = async time => {
        const line = (await drawing(time)).marks.filter(mark => !mark.gold);
        const right = Math.max(...line.map(mark => mark.x));
        const last = line.filter(mark => mark.x > right - 3);
        return last.reduce((sum, mark) => sum + mark.y, 0) / last.length;
      };
      const [first] = groups[0].starts, dips = [];
      for (const { starts } of groups) for (const [i, start] of starts.entries()) {
        dips.push({ dip: `${i+1} of ${starts.length}`, dark: await tip(start + dimLength/2), after: await tip(start + dimLength + .1) });
      }
      return { level: await tip(first - .06), dips };
    });
    for (const { dip, dark, after } of tips.dips) {
      expect(dark - tips.level, `low in dip ${dip}, while the star is dark`).toBeGreaterThan(40);
      expect(Math.abs(after - tips.level), `on the line after dip ${dip}`).toBeLessThan(4);
    }
  });

  test('a number is written when its group is complete, not before', async ({ page }) => {
    const gold = await page.evaluate(async () => {
      const { groups, drawing } = window.record;
      const count = async time => (await drawing(time)).marks.filter(mark => mark.gold).length;
      const result = [];
      for (const { starts, end } of groups.slice(0, 2)) {
        result.push({ start: await count(starts[0]), forming: await count(end - .02), complete: await count(end + .7) });
      }
      return result;
    });
    for (const { start, forming, complete } of gold) {
      expect(Math.abs(forming - start), 'nothing is written while the group forms').toBeLessThan(40);
      expect(complete - forming, 'then a brace and a number').toBeGreaterThan(250);
    }
  });

  test('strokes and numbers stand out from what is behind them', async ({ page }) => {
    const contrast = await page.evaluate(async () => {
      const { groups, drawing, width } = window.record;
      const { marks, drawn } = await drawing(groups[1].end + .8);
      const linear = value => value/255 <= .04045 ? value/255/12.92 : ((value/255+.055)/1.055)**2.4;
      const luminance = place => .2126*linear(drawn[4*place]) + .7152*linear(drawn[4*place+1]) + .0722*linear(drawn[4*place+2]);
      const strokes = new Set(marks.map(({ x, y }) => y*width + x));
      const ratios = { line: [], number: [] };
      for (const { x, y, gold } of marks) {
        const here = y*width + x;
        // The heart of a stroke against the places beside it, straight
        // across, where the stroke is thin.
        for (const step of [1, width]) {
          let before = 0, after = 0;
          while (strokes.has(here - step*(before+1))) before++;
          while (strokes.has(here + step*(after+1))) after++;
          if (before + after > 7 || Math.abs(before - after) > 1) continue;
          for (const beside of [here - step*(before+4), here + step*(after+4)]) {
            if (!strokes.has(beside)) ratios[gold ? 'number' : 'line'].push((luminance(here)+.05) / (luminance(beside)+.05));
          }
        }
      }
      // In the turns of the pen some places beside a stroke belong to its own
      // soft edge. They are fewer than a fifth.
      const weak = values => values.sort((a, b) => a-b)[Math.floor(values.length*.2)];
      return { line: weak(ratios.line), number: weak(ratios.number) };
    });
    expect(contrast.line).toBeGreaterThan(3);
    expect(contrast.number).toBeGreaterThan(3);
  });
});

// Opens scene 6 and holds it at a moment of the narration.
async function countOnTheBridge(page, time, reducedMotion = 'no-preference') {
  await page.goto('/games/stargazer/');
  await page.getByRole('button', { name: 'Read silently', exact: true }).click();
  for (let i = 1; i < 6; i++) await page.getByRole('button', { name: 'Next scene', exact: true }).click();
  await page.emulateMedia({ reducedMotion });
  await page.evaluate(async time => {
    const load = name => import(`/js/voidbound/${name}.mjs`);
    const [{ project }, { prologue }, { sceneTime, timing }, { openingGuide }] =
      await Promise.all(['motion', 'narrative', 'edit', 'opening-guides'].map(load));
    const shot = prologue[5];
    const playback = { paused: true, remaining: () => Infinity, voiceTime: () => time, ready() {},
      seconds: () => sceneTime(shot.id, timing(shot.id).lead/1000 + time) };
    project(shot, playback);
    openingGuide(document.querySelector('#story'), shot, playback)(time);
  }, time);
}
const box = page => page.getByText(/^Dims/);
const drawing = page => page.locator('#prologue .shows-trace');

for (const [screen, size] of [
  ['a wide screen', { width: 1728, height: 972 }],
  ['a phone', { width: 390, height: 844 }],
]) test(`${screen} shows the drawing and no box`, async ({ page }) => {
  test.slow();
  await page.setViewportSize(size);
  await countOnTheBridge(page, 16.5);
  await expect(drawing(page)).toBeVisible({ timeout: 30000 });
  await expect(box(page)).toBeHidden();
});

test('with reduced motion the box counts beside the still picture', async ({ page }) => {
  test.slow();
  await countOnTheBridge(page, 16.5, 'reduce');
  await expect(box(page)).toBeVisible();
  await expect(box(page)).toContainText('7');
  await expect(drawing(page)).toHaveCount(0);
});

test('without WebGL the box counts', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.startsWith('webgl') ? null : context.call(this, type, ...args);
    };
  });
  await countOnTheBridge(page, 16.5);
  await expect(box(page)).toBeVisible();
  await expect(drawing(page)).toHaveCount(0);
});
