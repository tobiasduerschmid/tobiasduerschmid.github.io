const assert = require('node:assert/strict');
const test = require('node:test');

const insets = import('../../js/architecture-studio/workspace-insets.mjs');

const frame = { left: 0, top: 0, width: 1280, height: 753 };
const topBar = { left: 12, top: 12, width: 1256, height: 48 };
const bottomBar = { left: 12, top: 693, width: 1256, height: 48 };
const leftPanel = { left: 12, top: 76, width: 84, height: 280 };
const threePanels = [topBar, bottomBar, leftPanel];

test('with no panels the whole frame is free', async () => {
  const { largestFreeRect } = await insets;
  assert.deepEqual(largestFreeRect(frame, []), frame);
});

test('top, bottom and left panels leave the rectangle between them', async () => {
  const { largestFreeRect } = await insets;
  assert.deepEqual(largestFreeRect(frame, threePanels),
    { left: 96, top: 60, width: 1184, height: 633 });
});

test('a panel in one corner does not shrink the frame more than needed', async () => {
  const { largestFreeRect } = await insets;
  // Below the panel: 1000×500 = 500000; right of it: 800×600 = 480000. The larger wins.
  assert.deepEqual(
    largestFreeRect({ left: 0, top: 0, width: 1000, height: 600 },
      [{ left: 0, top: 0, width: 200, height: 100 }]),
    { left: 0, top: 100, width: 1000, height: 500 });
});

test('a panel reaching past the frame only counts where it overlaps the frame', async () => {
  const { largestFreeRect } = await insets;
  assert.deepEqual(
    largestFreeRect({ left: 0, top: 0, width: 1000, height: 600 },
      [{ left: 900, top: -50, width: 300, height: 800 }]),
    { left: 0, top: 0, width: 900, height: 600 });
});

test('a target already clear of every panel does not move', async () => {
  const { revealDelta } = await insets;
  assert.deepEqual(
    revealDelta({ left: 300, top: 200, width: 180, height: 70 }, frame, threePanels),
    { dx: 0, dy: 0 });
});

test('a target under the right panel moves left just clear of it, with the margin', async () => {
  const { revealDelta } = await insets;
  const rightPanel = { left: 968, top: 76, width: 300, height: 601 };
  // Free area is {0,0,968,753}; the target's right edge 1180 must end at 968 - 12 = 956.
  assert.deepEqual(
    revealDelta({ left: 1000, top: 300, width: 180, height: 70 }, frame, [rightPanel]),
    { dx: -224, dy: 0 });
});

test('a target above the free area moves down to the margin', async () => {
  const { revealDelta } = await insets;
  // Free area starts at top 60; inset by margin 20 the target top must reach 80.
  assert.deepEqual(
    revealDelta({ left: 300, top: 30, width: 180, height: 70 }, frame, threePanels, 20),
    { dx: 0, dy: 50 });
});

test('a target larger than the free area aligns its top-left corner with the area', async () => {
  const { largestFreeRect, revealDelta } = await insets;
  const box = { left: 0, top: 0, width: 600, height: 400 };
  const walls = [
    { left: 0, top: 0, width: 96, height: 400 },
    { left: 0, top: 0, width: 600, height: 60 },
    { left: 496, top: 0, width: 104, height: 400 },
    { left: 0, top: 360, width: 600, height: 40 },
  ];
  assert.deepEqual(largestFreeRect(box, walls), { left: 96, top: 60, width: 400, height: 300 });
  assert.deepEqual(
    revealDelta({ left: 0, top: 0, width: 600, height: 500 }, box, walls),
    { dx: 108, dy: 72 });
});
