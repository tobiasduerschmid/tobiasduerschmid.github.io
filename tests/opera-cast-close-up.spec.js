// @ts-check
const { test, expect } = require('@playwright/test');

// The cast renderer (js/song-video/opera-cast.js) models a figure for close
// viewing in a stakeholder interview's portrait, and leaves a song stage's
// small figures as they were. The oracles are rendered pixels, taken on a
// transparent background, not the structure of the layers that paint them.
test.use({ reducedMotion: 'reduce', viewport: { width: 1000, height: 640 } });

const SIZE = { width: 480, height: 600 };

/** The interview's own portrait document, with the cast renderer loaded. */
async function openPortrait(page) {
  await page.goto('/assets/stakeholder-interviews/portrait.html');
  for (const file of ['timeline', 'kit', 'figure-geometry', 'opera-cast']) {
    await page.addScriptTag({ url: `/js/song-video/${file}.js` });
  }
  await page.waitForFunction(() => window.OperaCast);
}

/**
 * Builds a figure framed as the interview frames it, in a portrait or (with
 * the portrait marker taken off while it is built) as a song stage builds
 * it, and poses it at the height of a gesture. Returns its index; its
 * actor is window.actors[index].
 */
async function figure(page, { costume, move, side, portrait, tokens }) {
  return page.evaluate(({ costume, move, side, portrait, tokens, size }) => {
    const C = window.OperaCast;
    const index = document.querySelectorAll('.oc-art').length;
    const box = document.createElement('div');
    box.style.cssText = `position:absolute;left:${10 + index * (size.width + 10)}px;top:10px;width:${size.width}px;height:${size.height}px`;
    document.body.appendChild(box);
    if (!portrait) document.body.removeAttribute('data-stage-portrait');
    const svg = window.SongKit.svg('svg', { class: `oc-figure oc-figure--${costume} oc-art`, viewBox: '10 6 140 175', preserveAspectRatio: 'xMidYMin slice', width: size.width, height: size.height }, box);
    const actor = C.buildFigure(svg, window.SongKit.svg('g', {}, svg), costume);
    (window.actors ??= [])[index] = actor;
    document.body.setAttribute('data-stage-portrait', '');
    if (tokens) {
      svg.classList.add('oc-art--hero');
      for (const [name, value] of Object.entries(tokens)) svg.style.setProperty(name, value);
    }
    const keys = C.MOVES[move]({ side, pats: 0, taps: 1 });
    actor.pose({ ...C.REST, ...C.poseAt(keys, keys[0][0] + keys[0][1], false) }, 0, 0, 0);
    return index;
  }, { costume, move, side, portrait, tokens, size: SIZE });
}

/** The page's pixels in `clip` on a transparent background, as RGBA rows. */
async function pixels(page, clip) {
  const png = await page.screenshot({ clip, omitBackground: true });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const { data: rgba, width, height } = context.getImageData(0, 0, image.width, image.height);
    return { rgba: Array.from(rgba), width, height };
  }, png.toString('base64'));
}

/**
 * The skin just inside a raised palm's left and right edges, past their
 * outline: the mean luminance across the rows of the palm, below the
 * fingers and above the wrist.
 */
async function palmEdges(page, index, side) {
  const rect = await page.evaluate(({ index, side }) => {
    const hand = document.querySelectorAll('.oc-art')[index].querySelector(`[data-testid="oc-arm-${side}"] [data-testid="oc-hand"]`);
    const skin = [...hand.querySelectorAll('.oc-skin')].find((part) => part.getBoundingClientRect().width > 0);
    const { x, y, width, height } = skin.getBoundingClientRect();
    return { x: Math.floor(x) - 2, y: Math.round(y + height * 0.62), width: Math.ceil(width) + 4, height: Math.round(height * 0.2) };
  }, { index, side });
  const { rgba, width, height } = await pixels(page, rect);
  const luminance = (x, y) => {
    const i = (y * width + x) * 4;
    return 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
  };
  const edges = { left: 0, right: 0, rows: 0 };
  for (let y = 0; y < height; y++) {
    const covered = [];
    for (let x = 0; x < width; x++) if (rgba[(y * width + x) * 4 + 3] >= 250) covered.push(x);
    if (covered.length < 16) continue;
    const [first, last] = [covered[0], covered.at(-1)];
    for (let k = 4; k <= 6; k++) {
      edges.left += luminance(first + k, y) / 3;
      edges.right += luminance(last - k, y) / 3;
    }
    edges.rows++;
  }
  return { left: edges.left / edges.rows, right: edges.right / edges.rows, lighterOnTheLeft: (edges.left - edges.right) / edges.rows };
}

/** Pixels painted beyond the figure: translucent, more than two pixels from anything opaque. */
async function haloPixels(page, index) {
  const { rgba, width, height } = await pixels(page, { x: 10 + index * (SIZE.width + 10), y: 10, ...SIZE });
  const opaque = (x, y) => x >= 0 && y >= 0 && x < width && y < height && rgba[(y * width + x) * 4 + 3] >= 248;
  let halo = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = rgba[(y * width + x) * 4 + 3];
      if (alpha < 12 || alpha >= 248) continue;
      let nearFigure = false;
      for (let dy = -2; dy <= 2 && !nearFigure; dy++) for (let dx = -2; dx <= 2 && !nearFigure; dx++) nearFigure = opaque(x + dx, y + dy);
      if (!nearFigure) halo++;
    }
  }
  return halo;
}

for (const side of ['right', 'left']) {
  test(`a portrait lights the ${side} raised hand from the upper left, where a song stage keeps it evenly lit`, async ({ page }) => {
    await openPortrait(page);
    const portrait = await figure(page, { costume: 'flight-crew', move: 'reassure', side, portrait: true });
    const stage = await figure(page, { costume: 'flight-crew', move: 'reassure', side, portrait: false });
    const close = await palmEdges(page, portrait, side);
    const flat = await palmEdges(page, stage, side);
    // One key light for both arms: the mirrored arm is not lit from the right.
    expect(close.lighterOnTheLeft, `portrait palm ${JSON.stringify(close)}`).toBeGreaterThan(5);
    expect(Math.abs(flat.lighterOnTheLeft), `stage palm ${JSON.stringify(flat)}`).toBeLessThan(4);
  });
}

test('a portrait keeps the shadows of a hand on the chest on the figure, with no halo on the scenery', async ({ page }) => {
  await openPortrait(page);
  // The same pose on a song stage paints the same translucent edges (a hem's
  // shadow, wisps of hair): a portrait's shadows may add none beyond them.
  const stage = await figure(page, { costume: 'casual-hoodie', move: 'chest', side: 'left', portrait: false });
  const portrait = await figure(page, { costume: 'casual-hoodie', move: 'chest', side: 'left', portrait: true });
  expect(await haloPixels(page, portrait)).toBeLessThanOrEqual(await haloPixels(page, stage) + 20);
});

/** Poses a figure `t` seconds into a gesture, timed as the interview times it: from rest at 0. */
async function poseAt(page, index, { move, side, t }) {
  await page.evaluate(({ index, move, side, t }) => {
    const C = window.OperaCast;
    const keys = C.MOVES[move]({ side, pats: 0, taps: 1 });
    const start = Math.min(...keys.map(([at]) => at));
    const actor = window.actors[index];
    actor.pose({ ...C.REST, ...C.poseAt(keys, start + t, false) }, 0, 0, 0);
  }, { index, move, side, t });
}

/** Mean colour change per pixel (0-255) between two screenshots of the same region. */
async function meanChange(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const read = async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height).data;
    };
    const [p, q] = await Promise.all([read(a), read(b)]);
    let sum = 0;
    for (let i = 0; i < p.length; i += 4) sum += (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])) / 3;
    return sum / (p.length / 4);
  }, [a.toString('base64'), b.toString('base64')]);
}

/** The screen rectangle of a region of a figure, given in figure units. */
async function figureRegion(page, index, [x1, y1, x2, y2]) {
  return page.evaluate(({ index, x1, y1, x2, y2 }) => {
    const m = document.querySelectorAll('.oc-art')[index].getScreenCTM();
    const a = new DOMPoint(x1, y1).matrixTransform(m), b = new DOMPoint(x2, y2).matrixTransform(m);
    return { x: Math.round(Math.min(a.x, b.x)), y: Math.round(a.y), width: Math.round(Math.abs(b.x - a.x)), height: Math.round(b.y - a.y) };
  }, { index, x1, y1, x2, y2 });
}

for (const costume of ['casual-hoodie', 'pm']) {
  test(`a ${costume} portrait's shoulder keeps its shape while the forearm crosses the chest`, async ({ page }) => {
    await openPortrait(page);
    const index = await figure(page, { costume, move: 'chest', side: 'left', portrait: true });
    // The picture's left shoulder, above where the forearm and hand pass.
    const shoulder = await figureRegion(page, index, [48, 80, 76, 104]);
    let previous = null;
    const changes = [];
    for (let frame = 0; frame <= 72; frame++) {
      await poseAt(page, index, { move: 'chest', side: 'left', t: frame / 30 });
      const shot = await page.screenshot({ clip: shoulder });
      if (previous) changes.push({ t: (frame / 30).toFixed(2), change: await meanChange(page, previous, shot) });
      previous = shot;
    }
    // The upper arm turns a little; the shoulder must not be redrawn in a frame.
    const jump = changes.reduce((worst, step) => (step.change > worst.change ? step : worst));
    expect(jump.change, `largest change between frames, at ${jump.t} s`).toBeLessThan(1);
  });
}

/**
 * How sharply a figure's surface changes across the line where a long
 * sleeve's forearm, drawn in front, meets its upper sleeve: the closing
 * edge of the forearm's outline. Along that line, the change over the 0.6
 * figure units centred on it, less the mean change over the 0.6 units on
 * each flank. A smooth gradient changes alike in all three; a step in the
 * light, or a pocket cut off, concentrates at the line. Mean luminance
 * levels (0-255).
 */
async function stepAtElbow(page, index, side) {
  // The oracle is the surface: outlines, folds, the hand and shadows are hidden.
  await page.addStyleTag({ content: '.oc-ink, .oc-fold, .oc-fold-light, .oc-sleeve-fold, .oc-rib, .oc-cast-shadow, .oc-crook-folds, [data-testid="oc-hand"], .oc-cuff, .oc-cuff-form { display: none !important; }' });
  const clip = { x: 10 + index * (SIZE.width + 10), y: 10, ...SIZE };
  const shot = await page.screenshot({ clip });
  return page.evaluate(async ({ index, side, clip, data }) => {
    const forearm = document.querySelectorAll('.oc-art')[index].querySelector(`[data-testid="oc-arm-${side}"] .oc-sleeve`);
    const points = forearm.getAttribute('d').match(/-?\d*\.?\d+/g).map(Number);
    const [a, b] = [[points[0], points[1]], [points.at(-2), points.at(-1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const toScreen = forearm.getScreenCTM();
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const { data: rgba } = context.getImageData(0, 0, image.width, image.height);
    const luminance = ([x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(toScreen);
      const i = (Math.round(p.y - clip.y) * image.width + Math.round(p.x - clip.x)) * 4;
      return 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    };
    const across = [(a[1] - b[1]) / length, (b[0] - a[0]) / length];
    let step = 0, samples = 0;
    for (let t = 0.2; t <= 0.8001; t += 0.05) {
      const at = (d) => luminance([a[0] + (b[0] - a[0]) * t + across[0] * d, a[1] + (b[1] - a[1]) * t + across[1] * d]);
      step += Math.abs(at(0.3) - at(-0.3)) - (Math.abs(at(0.9) - at(0.3)) + Math.abs(at(-0.3) - at(-0.9))) / 2;
      samples++;
    }
    return step / samples;
  }, { index, side, clip, data: shot.toString('base64') });
}

/**
 * For each resting arm's upper sleeve and forearm: the mean luminance of the
 * 1.5 figure units along its left boundary less that of its middle third,
 * over rows across the part. Only the sleeve's own pixels count: inside its
 * outline, outside the torso's, outlines and fold lines excluded.
 */
async function leftEdgeLight(page, index) {
  const clip = { x: 10 + index * (SIZE.width + 10), y: 10, ...SIZE };
  const shot = await page.screenshot({ clip });
  return page.evaluate(async ({ index, clip, data }) => {
    const svg = document.querySelectorAll('.oc-art')[index];
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const { data: rgba } = context.getImageData(0, 0, image.width, image.height);
    const luminance = (x, y) => { const i = (y * image.width + x) * 4; return 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]; };
    const inside = (shape, x, y) => shape.isPointInFill(new DOMPoint(clip.x + x + 0.5, clip.y + y + 0.5).matrixTransform(shape.getScreenCTM().inverse()));
    const torso = svg.querySelector('clipPath[id^="oc-torso"] path');
    const m = svg.getScreenCTM();
    const toImage = (fx, fy) => { const p = new DOMPoint(fx, fy).matrixTransform(m); return [p.x - clip.x, p.y - clip.y]; };
    const unit = toImage(1, 0)[0] - toImage(0, 0)[0];
    const middle = toImage(80, 0)[0];
    const uppers = svg.querySelectorAll('[data-testid="oc-upper-sleeve"]');
    const result = {};
    for (const [side, upper] of [['right', uppers[0]], ['left', uppers[1]]]) {
      const forearm = svg.querySelector(`[data-testid="oc-arm-${side}"] .oc-sleeve`);
      for (const [part, shape, rows] of [['upper', upper, [108, 116, 124]], ['forearm', forearm, [148, 155, 162]]]) {
        let sum = 0, count = 0;
        for (const fy of rows) {
          const y = Math.round(toImage(0, fy)[1]);
          const xs = [];
          for (let x = 0; x < image.width; x++) {
            if ((side === 'right') !== (x > middle)) continue;
            if (!inside(shape, x, y) || inside(torso, x, y) || luminance(x, y) < 70) continue;
            xs.push(x);
          }
          const third = Math.floor(xs.length / 3);
          const strip = Math.max(2, Math.round(1.5 * unit));
          if (third < 4) continue;
          const mean = (s) => s.reduce((t, x) => t + luminance(x, y), 0) / s.length;
          sum += mean(xs.slice(0, strip)) - mean(xs.slice(third, 2 * third));
          count++;
        }
        result[`${side} ${part}`] = count ? sum / count : null;
      }
    }
    return result;
  }, { index, clip, data: shot.toString('base64') });
}

// The key light falls from the upper left on both arms. Where an arm meets
// the torso, nothing may shade its lit side darker than its middle, or its
// upper half reads as lit from the other side than its forearm.
for (const costume of ['casual-hoodie', 'flight-crew', 'backend']) {
  test(`a ${costume} portrait lights each arm's upper half and forearm from the same side, resting and drifting`, async ({ page }) => {
    await openPortrait(page);
    const index = await figure(page, { costume, move: 'chest', side: 'left', portrait: true });
    const darkened = [];
    // The portrait's listening drift (portrait.mjs idleBody), at moments across its slow cycle.
    for (const t of [0, 3, 6, 9]) {
      await page.evaluate(({ index, t }) => {
        const C = window.OperaCast;
        const drift = (k) => 0.5 * Math.sin(2 * Math.PI * t / (10.3 + 2.7 * k) + (k + 2));
        window.actors[index].pose({ ...C.REST, right: [4 + 1.4 * drift(0), -6 + 2 * drift(1)], left: [4 + 1.4 * drift(2), -6 + 2 * drift(3)],
          rightHand: -8 + 3 * drift(1), leftHand: -8 + 3 * drift(0), rightLift: 0.03, leftLift: 0.03 }, 0, 0, 0);
      }, { index, t });
      for (const [part, light] of Object.entries(await leftEdgeLight(page, index))) {
        if (light !== null && light < -2) darkened.push(`${part} at ${t} s: ${light.toFixed(1)}`);
      }
    }
    expect(darkened, 'sleeve parts whose lit edge reads darker than their middle').toEqual([]);
  });
}

// The flight jacket's upper sleeve carries a pen pocket on the arm that
// raises a finger and taps the temple.
for (const [costume, move, side] of [['casual-hoodie', 'chest', 'left'], ['casual-hoodie', 'temple', 'right'], ['flight-crew', 'finger', 'right'], ['flight-crew', 'temple', 'right']]) {
  test(`a ${costume} portrait draws a long sleeve as one surface through the ${move} gesture's bent elbow`, async ({ page }) => {
    await openPortrait(page);
    const index = await figure(page, { costume, move, side, portrait: true });
    // The forearm and the upper sleeve meet on the cloth of one sleeve:
    // its light and what is on it may not change there more sharply than
    // they do beside it.
    expect(await stepAtElbow(page, index, side)).toBeLessThan(1);
  });
}

for (const [move, side] of [['reassure', 'right'], ['chest', 'left']]) {
  test(`a portrait's ${move} hand comes out of its cuff, never in front of it`, async ({ page }) => {
    await openPortrait(page);
    const index = await figure(page, { costume: 'casual-hoodie', move, side, portrait: true });
    const arm = `[data-testid="oc-arm-${side}"]`;
    const clip = await page.evaluate(({ index, arm }) => {
      const { x, y, width, height } = document.querySelectorAll('.oc-art')[index].querySelector(`${arm} .oc-cuff`).getBoundingClientRect();
      return { x: Math.floor(x) - 4, y: Math.floor(y) - 4, width: Math.ceil(width) + 8, height: Math.ceil(height) + 8 };
    }, { index, arm });
    const setHand = (shown) => page.evaluate(({ index, arm, shown }) => {
      document.querySelectorAll('.oc-art')[index].querySelector(`${arm} [data-testid="oc-hand"]`).style.visibility = shown ? '' : 'hidden';
    }, { index, arm, shown });
    const withHand = await page.screenshot({ clip });
    await setHand(false);
    const withoutHand = await page.screenshot({ clip });
    await setHand(true);
    // Pixels well inside the cuff (a pixel from its edge) that the hand paints over.
    const covered = await page.evaluate(async ({ index, arm, clip, shots }) => {
      const cuff = document.querySelectorAll('.oc-art')[index].querySelector(`${arm} .oc-cuff`);
      const toCuff = cuff.getScreenCTM().inverse();
      const inside = (x, y) => cuff.isPointInFill(new DOMPoint(x, y).matrixTransform(toCuff));
      const read = async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height);
      };
      const [a, b] = await Promise.all(shots.map(read));
      let count = 0;
      for (let y = 0; y < a.height; y++) {
        for (let x = 0; x < a.width; x++) {
          const [cx, cy] = [clip.x + x + 0.5, clip.y + y + 0.5];
          if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => inside(cx + dx, cy + dy))) continue;
          const i = (y * a.width + x) * 4;
          if (Math.max(...[0, 1, 2].map((c) => Math.abs(a.data[i + c] - b.data[i + c]))) > 8) count++;
        }
      }
      return count;
    }, { index, arm, clip, shots: [withHand, withoutHand].map((shot) => shot.toString('base64')) });
    expect(covered).toBe(0);
  });
}

// The left arm is the right arm mirrored. A light filter shifts a blurred
// copy of a part towards the light (feOffset), and browsers disagree, even
// frame to frame on one GPU, about whether that shift follows a mirroring
// transform: the mirrored arm's light then jumps from one side to the
// other. Software rendering cannot show the jump, so the rule itself is
// the oracle: no light filter is ever applied in a mirrored frame.
test('a portrait never shifts its form light in a mirrored frame, in any pose of either arm', async ({ page }) => {
  await openPortrait(page);
  const index = await figure(page, { costume: 'flight-crew', move: 'chest', side: 'left', portrait: true });
  const mirrored = [];
  for (const [move, side] of [['chest', 'left'], ['chest', 'right'], ['reassure', 'left'], ['reassure', 'right'], ['finger', 'left'], ['shrug', undefined]]) {
    mirrored.push(...await page.evaluate(({ index, move, side }) => {
      const C = window.OperaCast;
      const svg = document.querySelectorAll('.oc-art')[index];
      const keys = C.MOVES[move]({ side, pats: 0, taps: 1 });
      window.actors[index].pose({ ...C.REST, ...C.poseAt(keys, keys[0][0] + keys[0][1], false) }, 0, 0, 0);
      const found = [];
      for (const group of svg.querySelectorAll('[filter]')) {
        const filter = svg.querySelector(group.getAttribute('filter').slice(4, -1));
        if (!filter?.querySelector('feOffset') || group.getClientRects().length === 0) continue;
        const m = svg.getScreenCTM().inverse().multiply(group.getScreenCTM());
        if (m.a * m.d - m.b * m.c < 0) found.push(`${move} ${side || 'both'}: ${group.getAttribute('class')} in ${group.closest('[data-testid]')?.dataset.testid}`);
      }
      return found;
    }, { index, move, side }));
  }
  expect([...new Set(mirrored)]).toEqual([]);
});

test('on deep skin a portrait edges the hands with the head\'s dark edge ink, not its pale contrast line', async ({ page }) => {
  await openPortrait(page);
  // A worn head's tokens for deep skin: its contrast line turns pale.
  const tokens = { '--hero-face-edge-ink': '#3d261e', '--hero-face-line': '#cea16a', '--hero-skin-light': '#754b39' };
  const index = await figure(page, { costume: 'build', move: 'reassure', side: 'right', portrait: true, tokens });
  const strokes = await page.evaluate((index) => Array.from(
    document.querySelectorAll('.oc-art')[index].querySelectorAll('[data-testid="oc-arm-right"] .oc-hand-outline'),
    (outline) => getComputedStyle(outline).stroke,
  ), index);
  expect(new Set(strokes)).toEqual(new Set(['rgb(61, 38, 30)']));
});
