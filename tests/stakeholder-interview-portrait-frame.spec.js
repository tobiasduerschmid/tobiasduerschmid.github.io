// @ts-check
const { test, expect } = require('@playwright/test');
const { enterInterview } = require('./helpers/stakeholder-interview');

// The portrait is drawn in its own frame over the scene. An arm swung out
// in a gesture must be cut only by the scene's edge, never by that frame's
// edge in the middle of the scenery. The oracle is the painted figure: the
// frame's pixels with a stand-in figure shown, against the same pixels with
// it hidden, through every gesture the interviews use.
test.use({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });

const GESTURES = [['chest', 'left'], ['shrug', undefined], ['reassure', 'right'], ['finger', 'right'], ['temple', 'right']];

test('a gesturing arm stays inside the portrait frame, which only the scene may crop', async ({ page }) => {
  // Capture and compare all 130 poses, even on a software renderer.
  test.slow();
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const frame = page.locator('[data-stage-portrait] iframe');
  await expect(page.locator('[data-stage-portrait]')).toHaveAttribute('data-face-state', 'ready');
  // Hold the conversation still and clear the scene of what moves on its
  // own (rain, captions) and of its badges: only the figure may change.
  await page.evaluate(() => document.querySelectorAll('audio').forEach((clip) => clip.pause()));
  await page.addStyleTag({ content: '.interview-stage__underlay, .interview-stage__set, .interview-scene-motion, .interview-stage__subtitles, .interview-stage__byline, [data-stage-setting] { visibility: hidden !important; }' });
  // A stand-in figure, framed as the portrait frames its own (portrait.mjs),
  // in place of the live one, which reacts to the conversation.
  await frame.evaluate((iframe) => {
    const doc = iframe.contentDocument;
    const surface = doc.querySelector('.interview-portrait');
    for (const live of surface.querySelectorAll('.oc-art')) live.style.visibility = 'hidden';
    const svg = window.SongKit.svg('svg', { class: 'oc-figure oc-figure--casual-hoodie oc-art', viewBox: '10 6 140 175', preserveAspectRatio: 'xMidYMin slice', 'data-testid': 'stand-in' }, surface);
    window.standIn = window.OperaCast.buildFigure(svg, window.SongKit.svg('g', {}, svg), 'casual-hoodie');
    window.standIn.pose({ ...window.OperaCast.REST }, 0, 0, 0);
  });
  const box = await frame.boundingBox();
  const scene = await page.locator('.interview-stage__scene').boundingBox();
  if (!box || !scene) throw new Error('the stage has no layout');
  // The frame where it lies on the scene, and its sides that lie inside the
  // scene (an edge the scene crops is no fault of the frame).
  const [left, top] = [Math.ceil(Math.max(box.x, scene.x)), Math.ceil(Math.max(box.y, scene.y))];
  const clip = { x: left, y: top,
    width: Math.floor(Math.min(box.x + box.width, scene.x + scene.width)) - left,
    height: Math.floor(Math.min(box.y + box.height, scene.y + scene.height)) - top };
  const sides = { left: box.x > scene.x + 1, right: box.x + box.width < scene.x + scene.width - 1 };
  const setStandIn = (shown) => frame.evaluate((iframe, shown) => {
    iframe.contentDocument.querySelector('[data-testid="stand-in"]').style.visibility = shown ? '' : 'hidden';
  }, shown);
  await setStandIn(false);
  const without = await page.screenshot({ clip });
  await setStandIn(true);
  const reached = [];
  for (const [move, side] of GESTURES) {
    for (let t = 0; t <= 2.6; t += 0.1) {
      await frame.evaluate((iframe, { move, side, t }) => {
        const C = window.OperaCast;
        const keys = C.MOVES[move]({ side, pats: 0, taps: 1 });
        window.standIn.pose({ ...C.REST, ...C.poseAt(keys, Math.min(...keys.map(([at]) => at)) + t, false) }, 0, 0, 0);
      }, { move, side, t });
      const shot = await page.screenshot({ clip });
      // The columns the figure paints, against the frame without it.
      const [first, last] = await page.evaluate(async ([a, b]) => {
        const read = async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        };
        const [p, q] = await Promise.all([read(a), read(b)]);
        let lo = p.width, hi = -1;
        for (let y = 0; y < p.height; y += 2) {
          for (let x = 0; x < p.width; x++) {
            const i = (y * p.width + x) * 4;
            if (Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2])) > 24) {
              if (x < lo) lo = x;
              if (x > hi) hi = x;
            }
          }
        }
        return [lo, hi];
      }, [without.toString('base64'), shot.toString('base64')]);
      if ((sides.left && first <= 1) || (sides.right && last >= clip.width - 2)) reached.push(`${move} ${side || 'both'} at ${t.toFixed(1)} s`);
    }
  }
  expect(reached, 'moments when the figure reaches the frame\'s edge').toEqual([]);
});
