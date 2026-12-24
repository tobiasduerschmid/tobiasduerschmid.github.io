// The crew's faces on Dead Air's board as pictures (design section 39), with WebGL on: the voice waits for its face, the
// eyes meet the camera on a line said to the student, everyone faces the middle of the screen, and the mouth opens.
const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options.js');

test.use({ launchOptions: graphicsLaunchOptions() });

const BOARD = '/games/stargazer/?mission=dead-air&phase=criteria&view=deployment';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const clipOf = async text => (await import('../js/voidbound/crew-clips.mjs')).crewClip(text);
const talk = page => page.getByRole('region', { name: 'Conversation' });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1710, height: 1066 });
  await page.addInitScript(() => {
    window.starts = [];
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      if (/crew-/.test(this.getAttribute('src'))) {
        const face = document.querySelector('.board-crew-face');
        const live = face?.querySelector('iframe')?.contentDocument?.querySelector('.crew-actor');
        window.crewAudio = this;
        window.starts.push({ live: Boolean(live && !live.hidden), still: Boolean(face?.querySelector('.board-crew-still')?.complete), connecting: 'connecting' in (face?.dataset ?? {}) });
      }
      return play.call(this);
    };
  });
});
const needsGraphics = async page => {
  await page.goto(BOARD);
  test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'this browser draws no live face');
};

/** The face alone, as it is drawn: no hologram, no words over it. */
async function bareFace(page) {
  await page.addStyleTag({ content: `.board-crew-face { mix-blend-mode: normal !important; mask-image: none !important; animation: none !important; }
    .board-crew-face::before, .board-crew-face::after { display: none !important; } .board-crew-face iframe { filter: none !important; }
    .board-crew-words, .board-terminal-plate { visibility: hidden !important; }` });
}
/** `count` pictures of the face across what is playing, each with the second of the line it was taken at. */
async function pictures(page, count, gap = 260) {
  const box = await page.locator('.board-crew-face').boundingBox();
  const taken = [];
  for (let index = 0; index < count; index++) {
    const at = await page.evaluate(() => window.crewAudio?.currentTime ?? 0);
    taken.push({ at, picture: (await page.screenshot({ clip: box })).toString('base64') });
    await page.waitForTimeout(gap);
  }
  return taken;
}

test('a line is said once its face is on screen, the first one too', async ({ page }) => {
  await needsGraphics(page);
  await button(page.locator('.board-kite'), 'Talk to Mara').click({ timeout: 30000 });
  await expect(talk(page).getByText('Connecting…')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.starts), { timeout: 15000 }).toEqual([{ live: true, still: true, connecting: false }]);
  await expect(talk(page).getByText('Connecting…')).toBeHidden();
  await button(talk(page), 'Go on').click();
  await expect.poll(() => page.evaluate(() => window.starts.length)).toBe(2);
});

test('without 3D graphics the still portrait speaks, as soon as it shows', async ({ page }) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /^webgl/.test(kind) ? null : getContext.call(this, kind, ...more); };
  });
  await page.goto(BOARD);
  await button(page.locator('.board-kite'), 'Talk to Mara').click({ timeout: 30000 });
  await expect.poll(() => page.evaluate(() => window.starts), { timeout: 3000 }).toEqual([{ live: false, still: true, connecting: false }]);
  await expect(page.locator('.board-crew-still')).toBeVisible();
});

for (const { who, opening, person } of [{ who: 'Talk to the captain', opening: ['Go on'], person: 'captain' },
  { who: 'Talk to Mara', opening: ['Go on', 'And the second?', 'How would you check a fix?', 'Go on'], person: 'engineer' }]) {
  test(`${person}: on a line said to the student the eyes meet the camera, in a face turned to the middle of the screen`, async ({ page }) => {
    await needsGraphics(page);
    await button(page.locator('.board-kite'), who).click({ timeout: 30000 });
    for (const name of opening) await button(talk(page), name).click();
    await bareFace(page);
    await expect.poll(() => page.evaluate(() => window.crewAudio?.currentTime ?? 0), { timeout: 15000 }).toBeGreaterThan(.4);
    const taken = await pictures(page, 14, 250);
    // The same portrait drawn twice with the head turned to the viewer: once with the eyes on the camera, once with the
    // look past it that the portraits are painted with. Where the two differ are the eyes; the live face is nearer to one.
    const nearer = await page.evaluate(async ({ person, taken }) => {
      const load = file => import(`/js/voidbound/${file}.mjs`);
      const [{ portraitCamera }, { faces }, { prepareCharacterMaps }, { marks, rest }, { articulation }] = await Promise.all(['crew-actor', 'crew-geometry', 'character-material', 'poses', 'articulation'].map(load));
      await prepareCharacterMaps();
      const bitmaps = await Promise.all(taken.map(async ({ picture }) => createImageBitmap(await (await fetch('data:image/png;base64,' + picture)).blob())));
      const { width, height } = bitmaps[0];
      const texture = new Image();
      texture.src = '/assets/voidbound/crew.webp';
      await texture.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: height, height });
      const draw = portraitCamera(canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true }), texture, false);
      await draw.loaded;
      const flat = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
      const light = paint => { flat.setTransform(1, 0, 0, 1, 0, 0); paint(flat); const { data } = flat.getImageData(0, 0, width, height); return Float32Array.from({ length: width * height }, (_, index) => (data[4 * index] + data[4 * index + 1] + data[4 * index + 2]) / 3); };
      const { lens, viewer } = marks[person];
      const reference = (gazeX, gazeY) => {
        draw(faces[person], { ...rest, ...articulation(null, 0, 0), blink: 0, breath: 0, inner: 0, press: 0, ...lens, gazeX, gazeY, follow: gazeY });
        // Mirrored as on the board, and cut to the part of the picture that shows.
        return light(to => { to.translate(width, 0); to.scale(-1, 1); to.drawImage(canvas, (width - height) / 2, 0, height, height); });
      };
      const camera = reference(lens.gazeX, lens.gazeY), past = reference(viewer.gazeX, viewer.gazeY);
      const eyes = [...camera.keys()].filter(index => Math.abs(camera[index] - past[index]) > 25);
      const inEyes = new Set(eyes);
      // A ring of 16 pixels around them, thinned out.
      const around = [...new Set(eyes.flatMap(index => [-16, 16].flatMap(off => [index + off, index + off * width])))].filter(index => !inEyes.has(index)).filter((_, at) => at % 5 === 0);
      return { eyes: eyes.length, met: bitmaps.map(bitmap => {
        const live = light(to => to.drawImage(bitmap, 0, 0));
        // The head moves while it speaks. The skin around the eyes, the same in both drawings, says by how much.
        const apart = (drawn, places, across, down) => places.reduce((sum, index) => sum + Math.abs((live[index + down * width + across] ?? 0) - drawn[index]), 0);
        let head = [0, 0], best = Infinity;
        const look = (range, step, [x, y]) => {
          for (let down = y - range; down <= y + range; down += step) for (let across = x - range; across <= x + range; across += step) {
            const off = apart(camera, around, across, down);
            if (off < best) [best, head] = [off, [across, down]];
          }
        };
        look(36, 6, [0, 0]);
        look(5, 1, head);
        const far = drawn => apart(drawn, eyes, ...head);
        return { skin: Math.round(best / around.length), eyes: +(far(camera) / far(past)).toFixed(2) };
      }) };
    }, { person, taken });
    expect(nearer.eyes).toBeGreaterThan(200);
    // The skin around the eyes lies as in the drawing (the head is turned to the camera), and the eyes are clearly nearer to
    // the look at the camera. A blink or a moment's thought may hide it in a picture; across the line it holds for most.
    const met = nearer.met.filter(({ skin, eyes }) => skin < 13 && eyes < .7).length;
    expect(met, `by picture: ${nearer.met.map(({ skin, eyes }) => `${skin}/${eyes}`).join(', ')}`).toBeGreaterThanOrEqual(7);
  });
}

test('the solves of whoever talks are in before the first line is said, and only theirs are asked for', async ({ page }) => {
  // A stand-in for the solves to come: the game’s list names one clip of Mara’s and one of the captain’s.
  const [hers, his] = [await clipOf('Before you start, two things aren’t up for discussion. They’re mine, so I’m pinning them on your board.'), await clipOf('Bring me what you come up with. I’ll read it before anyone touches the ship.')];
  const asked = [];
  await page.route(/\/metahuman\/index\.json/, route => route.fulfill({ json: { clips: [hers, his, 'coast'] } }));
  let said = null;
  await page.route(/\/metahuman\/crew-[0-9a-f]+\.json/, async route => {
    // A slow connection: the face is drawn long before the solve is there.
    await new Promise(resolve => setTimeout(resolve, 2200));
    said = await page.evaluate(() => window.starts.length);
    asked.push(route.request().url().split('/').pop().split('.json')[0]);
    return route.fulfill({ json: { version: 1, clip: asked.at(-1), fps: 30, duration: 1, channels: { jawOpen: Array.from({ length: 31 }, (_, frame) => frame % 2 / 2) } } });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await needsGraphics(page);
  await button(page.locator('.board-kite'), 'Talk to Mara').click({ timeout: 30000 });
  await expect.poll(() => asked, { timeout: 20000 }).toEqual([hers]);
  expect(said, 'lines said before the solve was in').toBe(0);
  await expect.poll(() => page.evaluate(() => window.starts.length)).toBe(1);
  await button(talk(page), 'Go on').click();
  await expect(talk(page).locator('.board-crew-said')).toContainText('five watts between them');
  expect(errors).toEqual([]);
});

test('at the loudest word of a line the mouth stands clearly open, and it is shut at rest', async ({ page }) => {
  await needsGraphics(page);
  await button(page.locator('.board-kite'), 'Talk to Mara').click({ timeout: 30000 });
  await button(talk(page), 'Go on').click();
  await bareFace(page);
  await expect.poll(() => page.evaluate(() => window.crewAudio?.currentTime ?? 0), { timeout: 15000 }).toBeGreaterThan(.1);
  const speaking = await pictures(page, 22, 120);
  await expect.poll(() => page.evaluate(() => window.crewAudio.ended), { timeout: 15000 }).toBe(true);
  await page.waitForTimeout(700);
  const resting = await pictures(page, 4, 120);
  /** The height of the dark gap between the lips, in thousandths of the picture's height. */
  const gaps = taken => page.evaluate(async taken => Promise.all(taken.map(async ({ picture }) => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + picture)).blob());
    const { width, height } = bitmap;
    const flat = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
    flat.drawImage(bitmap, 0, 0);
    // The lips lie in this part of the mirrored portrait, whichever way the head turns while speaking. The microphone
    // of the headset, which is as dark as an open mouth, hangs below it.
    const [left, top, wide, tall] = [.22, .47, .16, .08].map((share, axis) => Math.round(share * (axis % 2 ? height : width)));
    const { data } = flat.getImageData(left, top, wide, tall);
    const light = (x, y) => { const at = 4 * (y * wide + x); return data[at] + data[at + 1] + data[at + 2]; };
    let best = 0;
    for (let x = 0; x < wide; x++) for (let y = 0, run = 0; y < tall; y++) { run = light(x, y) < 130 ? run + 1 : 0; best = Math.max(best, run); }
    return Math.round(1000 * best / height);
  })), taken);
  const [open, shut] = [Math.max(...await gaps(speaking)), Math.max(...await gaps(resting))];
  // The dark line between closed lips counts as well, so what the mouth adds is what opened. The teeth are light and
  // take part of the gap.
  expect(open - shut, `open ${open}, at rest ${shut}`).toBeGreaterThan(7);
});

test('while the live face is on its way nobody shows, so no head jumps and the label covers none', async ({ page }) => {
  await needsGraphics(page);
  await page.addInitScript(() => {
    window.seen = [];
    setInterval(() => {
      const face = document.querySelector('.board-crew-face');
      if (!face) return;
      const shows = node => Boolean(node) && Number(getComputedStyle(node).opacity) > .02;
      window.seen.push({ spoken: window.starts.length > 0, connecting: 'connecting' in face.dataset, still: shows(face.querySelector('.board-crew-still')), live: shows(face.querySelector('.place-talk-dock')) });
    }, 40);
  });
  await page.reload();
  await button(page.locator('.board-kite'), 'Talk to Mara').click({ timeout: 30000 });
  await expect.poll(() => page.evaluate(() => window.seen.some(item => item.live && !item.connecting)), { timeout: 20000 }).toBe(true);
  const seen = await page.evaluate(() => window.seen);
  expect(seen.filter(item => item.still), 'the still portrait').toEqual([]);
  expect(seen.filter(item => item.connecting && item.live), 'a face under the label').toEqual([]);
  // The turn to the student has landed before the first word: a second at least after the face came up.
  await expect.poll(() => page.evaluate(() => window.starts.length), { timeout: 15000 }).toBe(1);
  const silent = await page.evaluate(() => window.seen.filter(item => item.live && !item.connecting && !item.spoken).length);
  expect(silent * 40, 'milliseconds on screen before the first word').toBeGreaterThan(900);
});
