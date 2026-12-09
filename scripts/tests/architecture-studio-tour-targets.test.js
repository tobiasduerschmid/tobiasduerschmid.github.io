// The guided tour's highlight: how a target's name is matched (tour-targets.mjs) and where the ring and its label go
// (placeHighlight in tour-highlight.mjs). Finding elements in the live Studio is covered by the tour's browser spec.
const assert = require('node:assert/strict');
const test = require('node:test');

const targets = import('../../js/architecture-studio/tour-targets.mjs');
const highlight = import('../../js/architecture-studio/tour-highlight.mjs');

test('a name matches the text it equals or starts with, white space collapsed', async () => {
  const { namesMatch } = await targets;
  assert.equal(namesMatch('Run simulation', 'Run simulation'), true);
  assert.equal(namesMatch('Version: main', 'Version'), true);
  assert.equal(namesMatch('  Menu,\n  1 view control inside ', 'Menu, 1 view'), true);
  assert.equal(namesMatch('Run', 'Run simulation'), false, 'a shorter name is not a match');
  assert.equal(namesMatch('Rerun simulation', 'Run'), false, 'a match starts at the name\'s start');
  assert.equal(namesMatch('run simulation', 'Run simulation'), false, 'names are matched with their capitals');
  assert.equal(namesMatch('Anything', '   '), false, 'an empty text names nothing');
});

const frame = { left: 100, top: 50, width: 1000, height: 600 };
const label = { width: 200, height: 30 };

test('the ring surrounds the target by its gap, in the frame\'s coordinates', async () => {
  const { placeHighlight } = await highlight;
  const { ring } = placeHighlight({ target: { left: 400, top: 200, width: 100, height: 40 }, frame, label, gap: 4 });
  assert.deepEqual(ring, { left: 296, top: 146, width: 108, height: 48 });
});

test('the label goes below the ring when there is room, its start in line with the ring\'s', async () => {
  const { placeHighlight } = await highlight;
  const placed = placeHighlight({ target: { left: 400, top: 200, width: 100, height: 40 }, frame, label, gap: 4 });
  assert.deepEqual(placed.label, { left: 296, top: 194 + 6 });
});

test('the label goes above a target near the frame\'s bottom', async () => {
  const { placeHighlight } = await highlight;
  const placed = placeHighlight({ target: { left: 400, top: 600, width: 100, height: 40 }, frame, label, gap: 4 });
  // The ring's top is 600 − 50 − 4 = 546 in the frame; the label ends 6 px above it.
  assert.deepEqual(placed.label, { left: 296, top: 546 - 6 - 30 });
});

test('beside a target as tall as the frame, the label goes to its start side, clear of it', async () => {
  const { placeHighlight } = await highlight;
  const placed = placeHighlight({ target: { left: 800, top: 52, width: 290, height: 596 }, frame, label, gap: 4 });
  // The ring starts at 696; its top (−2) is held at the frame's top.
  assert.deepEqual(placed.label, { left: 696 - 6 - 200, top: 0 });
});

test('a label never leaves the frame', async () => {
  const { placeHighlight } = await highlight;
  const placed = placeHighlight({ target: { left: 1050, top: 200, width: 40, height: 40 }, frame, label, gap: 4 });
  assert.equal(placed.label.left, 1000 - 200, 'held at the frame\'s end');
  const start = placeHighlight({ target: { left: 100, top: 200, width: 40, height: 40 }, frame, label, gap: 4 });
  assert.equal(start.label.left, 0, 'held at the frame\'s start');
});

test('a frame whose corner lies elsewhere in the layer moves the ring and the label with it', async () => {
  const { placeHighlight } = await highlight;
  const scrolled = { ...frame, originLeft: 20, originTop: 300 };
  const placed = placeHighlight({ target: { left: 400, top: 200, width: 100, height: 40 }, frame: scrolled, label, gap: 4 });
  assert.deepEqual(placed.ring, { left: 316, top: 446, width: 108, height: 48 });
  assert.deepEqual(placed.label, { left: 316, top: 500 });
});

test('a label keeps clear of the boxes it must not cover, taking the next place that is clear', async () => {
  const { placeHighlight } = await highlight;
  const target = { left: 400, top: 200, width: 100, height: 40 };
  // The tour panel just under the target: below is taken, above is clear.
  const panel = { left: 300, top: 250, width: 500, height: 200 };
  const placed = placeHighlight({ target, frame, label, avoid: [panel], gap: 4 });
  assert.deepEqual(placed.label, { left: 296, top: 146 - 6 - 30 });
});

test('when every place is covered, the label takes the first that fits the frame', async () => {
  const { placeHighlight } = await highlight;
  const target = { left: 400, top: 200, width: 100, height: 40 };
  const everything = { left: 100, top: 50, width: 1000, height: 600 };
  const placed = placeHighlight({ target, frame, label, avoid: [everything], gap: 4 });
  assert.deepEqual(placed.label, { left: 296, top: 200 });
});

test('a target taller than its scrolling panel is ringed where the panel shows it', async () => {
  const { placeHighlight } = await highlight;
  const target = { left: 400, top: 200, width: 100, height: 900 };
  const panel = { left: 380, top: 100, width: 300, height: 400 };
  const { ring } = placeHighlight({ target, frame, label, clip: panel, gap: 4 });
  assert.deepEqual(ring, { left: 296, top: 146, width: 108, height: 308 });
  const away = placeHighlight({ target, frame, label, clip: { left: 0, top: 0, width: 50, height: 50 }, gap: 4 });
  assert.deepEqual(away.ring, { left: 296, top: 146, width: 108, height: 908 }, 'a target outside the panel keeps its own box');
});
