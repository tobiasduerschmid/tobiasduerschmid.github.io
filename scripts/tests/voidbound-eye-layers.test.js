const { test } = require('node:test');
const assert = require('node:assert/strict');

const engine = import('../../js/face-engine/eye-layers.mjs');

const smooth = (from, to, x) => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// The lids of both eyes as [x, upper, lower]. The tests look at the first.
const lids = [
  [[100, 60, 60], [112, 52, 62], [124, 48, 63], [136, 48, 63], [148, 52, 62], [160, 60, 60]],
  [[200, 60, 60], [230, 48, 63], [260, 60, 60]],
];
const rim = [130, 55, 12, 12.5];
const upper = x => 48 + 12 * ((x - 130) / 30) ** 2, lower = x => 63 - 3 * ((x - 130) / 30) ** 2;

// A painted eye that is known in every part: a white that is dark under the
// upper lid and warmer on the right, a brown iris with a black pupil and a dark
// rim, and a window on the cornea, one band with a bright end.
async function paintedEye({ band = true, irisBelowLid = 0, join = 0 } = {}) {
  const { eyeFrame } = await engine;
  const columns = 256, rows = 128, frame = eyeFrame(lids[0]), pixels = new Uint8ClampedArray(4 * columns * rows);
  const place = (i, j) => [frame.x + (i + .5) * frame.width / columns, frame.y + (j + .5) * frame.height / rows];
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const [x, y] = place(i, j), px = (x - rim[0]) / rim[2], py = (y - rim[1]) / rim[3], radius = Math.hypot(px, py);
    const height = (y - upper(x)) / Math.max(1, lower(x) - upper(x)), inIris = smooth(1.09, .91, radius);
    const skin = [.5, .32, .24], shade = mix(.25, 1, smooth(0, .6, height)), warm = smooth(110, 150, x);
    const white = [.5, mix(.5, .46, warm), mix(.5, .42, warm)].map(value => value * shade);
    const share = [.42, .26, .12].map(value => value * mix(.1, 1, smooth(.24, .36, radius)) * mix(1, .4, smooth(.75, .92, radius)));
    const pane = band ? smooth(.16, .06, Math.abs(py + .22 + .12 * px * px)) * smooth(.82, .7, Math.abs(px)) * mix(.16, .75, smooth(.3, .42, px)) : 0;
    const lashes = smooth(.05, .3, height);
    const inside = x > 100 && x < 160 && height > 0 && y < lower(x) + (radius < .97 ? irisBelowLid : 0);
    for (let c = 0; c < 3; c++) pixels[4 * (j * columns + i) + c] = 255 * (inside ? mix(white[c], share[c] * white[0] * lashes + pane, inIris) : skin[c]);
    pixels[4 * (j * columns + i) + 3] = 255;
  }
  const { takeApart, ballRange } = await engine;
  const layers = takeApart({ pixels, columns, rows, frame }, lids, rim, join);
  const read = (data, x, y) => {
    const u = (x - frame.x) / frame.width * columns - .5, v = (y - frame.y) / frame.height * rows - .5, i = Math.floor(u), j = Math.floor(v);
    const texel = (di, dj, c) => data[4 * ((j + dj) * columns + i + di) + c] / 255;
    return [0, 1, 2, 3].map(c => mix(mix(texel(0, 0, c), texel(1, 0, c), u - i), mix(texel(0, 1, c), texel(1, 1, c), u - i), v - j));
  };
  return { columns, rows, place, painted: (x, y) => read(pixels, x, y), light: (x, y) => read(layers.light, x, y), glass: (x, y) => read(layers.glass, x, y),
    ball: (x, y) => read(layers.ball, x, y).map(value => value * ballRange), overLid: layers.overLid };
}

const luma = ([r, g, b]) => .3 * r + .59 * g + .11 * b;
const at = (x, height) => [x, mix(upper(x), lower(x), height)];
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

test('under the painted iris the white goes on without a step, dark below the upper lid', async () => {
  const eye = await paintedEye();
  // The tone along rings around the iris, on which new white meets the painted
  // white. The fine grain averages out there and a seam does not.
  const ring = across => mean([.45, .5, .55, .6, .65, .7, .75].map(height => {
    let x = rim[0] + across * rim[2];
    for (let pass = 0; pass < 5; pass++) {
      const [, y] = at(x, height), rise = (y - rim[1]) / rim[3];
      x = rim[0] + Math.sign(across) * rim[2] * Math.sqrt(Math.max(.02, across * across - rise * rise));
    }
    return luma(eye.light(...at(x, height)));
  }));
  for (const side of [-1, 1]) {
    const row = Array.from({ length: 11 }, (_, i) => ring(side * (.85 + .04 * i)));
    const step = Math.max(...row.slice(2).map((value, i) => Math.abs(value - row[i]) / Math.max(value, row[i])));
    assert.ok(step < .03, `side ${side}: the tone jumps by ${(100 * step).toFixed(1)} % within one unit`);
  }
  for (const x of [122, 130, 138]) {
    const under = luma(eye.light(...at(x, .15))), open = luma(eye.light(...at(x, .7)));
    assert.ok(under < .6 * open && under > .1 * open, `x ${x}: ${under.toFixed(2)} below the lid, ${open.toFixed(2)} further down`);
  }
});

test('with a join on the slope new white is round and no brighter than the painted white', async () => {
  const eye = await paintedEye({ join: 1.2 }), strip = x => mean([.6, .65, .7, .75].map(height => luma(eye.light(...at(x, height)))));
  const painted = [114, 115, 145, 146].map(strip), row = Array.from({ length: 10 }, (_, i) => strip(130 + i));
  assert.ok(Math.max(...row) < 1.05 * Math.max(...painted), `new ${row.map(value => value.toFixed(2))}, painted ${painted.map(value => value.toFixed(2))}`);
  assert.ok(row.at(-1) < .98 * row[0], 'the white falls towards the corner');
});

test('the window leaves the iris in one piece', async () => {
  const eye = await paintedEye(), spots = [], seen = new Set(), bright = new Set();
  for (let j = 0; j < eye.rows; j++) for (let i = 0; i < eye.columns; i++) if (luma(eye.glass(...eye.place(i, j))) > .06) bright.add(j * eye.columns + i);
  for (const start of bright) {
    if (seen.has(start)) continue;
    const spot = [start];
    seen.add(start);
    for (const n of spot) for (const next of [n - 1, n + 1, n - eye.columns, n + eye.columns]) if (bright.has(next) && !seen.has(next)) { seen.add(next); spot.push(next); }
    if (spot.length > 6) spots.push(spot.length);
  }
  assert.equal(spots.length, 1, 'separate reflections: ' + spots);
  // Where the window was, the iris is what it is at the same distance below.
  const without = await paintedEye({ band: false });
  for (const [px, py] of [[-.6, -.26], [.55, -.25], [.6, -.26]]) {
    const place = [rim[0] + px * rim[2], rim[1] + py * rim[3]];
    assert.ok(Math.abs(luma(eye.ball(...place)) - luma(without.ball(...place))) < .05, 'the window still shows on the iris');
  }
});

test('the hidden part of an iris continues its rings around a dark pupil', async () => {
  const eye = await paintedEye(), ring = (radius, angle) => luma(eye.ball(rim[0] + rim[2] * radius * Math.cos(angle), rim[1] + rim[3] * radius * Math.sin(angle)));
  const angles = Array.from({ length: 24 }, (_, k) => 2 * Math.PI * k / 24);
  const pupil = mean(angles.map(angle => ring(.12, angle))), iris = mean(angles.map(angle => ring(.55, angle)));
  assert.ok(pupil < .35 * iris, `pupil ${pupil.toFixed(3)}, iris ${iris.toFixed(3)}`);
  for (const angle of angles) assert.ok(Math.abs(ring(.55, angle) / iris - 1) < .2, 'the ring breaks at ' + (angle / Math.PI * 180).toFixed(0) + ' degrees');
  assert.ok(ring(1.12, 0) > .97 && ring(1.12, Math.PI / 2) > .97, 'the white gives back all of its light');
});

test('light, ball and glass make the painting again', async () => {
  const eye = await paintedEye(), errors = [];
  for (let x = 108; x <= 152; x++) for (const height of [.35, .45, .55, .65, .75]) {
    const place = at(x, height), [painted, light, ball, glass] = [eye.painted, eye.light, eye.ball, eye.glass].map(read => read(...place));
    const white = smooth(.905, 1.095, Math.hypot((place[0] - rim[0]) / rim[2], (place[1] - rim[1]) / rim[3]));
    errors.push(Math.abs(luma(painted) - luma([0, 1, 2].map(c => ball[c] * mix(light[3], light[c], white) + glass[c]))));
  }
  assert.ok(mean(errors) < .02, 'mean error ' + mean(errors).toFixed(4));
});

test('an iris that was painted over the edge of the lower lid is noticed', async () => {
  const below = await paintedEye({ irisBelowLid: 1.6 }), clean = await paintedEye();
  assert.ok(below.overLid >= 1.6 && below.overLid < 3, 'reach over the lid: ' + below.overLid);
  assert.equal(clean.overLid, 0);
});
