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

test('a pan that would leave a control with less than 24 px to press beside a panel goes a little further', async () => {
  const { clearPan } = await insets;
  const area = { left: 140, top: 60, width: 500, height: 500 };
  const palette = { left: 10, top: 300, width: 120, height: 60 };
  const target = { left: 300, top: 600, width: 200, height: 80 };
  // The plain reveal moves everything up 132 px; the control would then sit beside the palette's right edge with only a
  // 10 px wide strip of it uncovered.
  const control = { left: 100, top: 450, width: 40, height: 30 };
  const base = { dx: 0, dy: -132 };
  const delta = clearPan({ base, target, area, controls: [control], obstacles: [palette] });
  const moved = { left: control.left + delta.dx, top: control.top + delta.dy };
  const clear = moved.left + control.width <= palette.left || moved.left >= palette.left + palette.width
    || moved.top + control.height <= palette.top || moved.top >= palette.top + palette.height;
  const wholly = moved.left >= palette.left && moved.left + control.width <= palette.left + palette.width
    && moved.top >= palette.top && moved.top + control.height <= palette.top + palette.height;
  assert.ok(clear || wholly, `the control at ${JSON.stringify(moved)} is clear of the palette or wholly under it`);
  // Of the pans that do it, the shortest: 10 px to the left puts the control wholly under the palette.
  assert.deepEqual(delta, { dx: -10, dy: -132 });
  assert.ok(target.left + delta.dx >= area.left && target.left + target.width + delta.dx <= area.left + area.width
    && target.top + delta.dy >= area.top && target.top + target.height + delta.dy <= area.top + area.height, 'the target stays in view');
  assert.deepEqual(clearPan({ base, target, area, controls: [], obstacles: [palette] }), base, 'without controls in the way the reveal is unchanged');
});

test('a control that only a long extra pan would clear leaves the reveal as it is, so the drawing does not jump', async () => {
  const { clearPan } = await insets;
  const area = { left: 140, top: 60, width: 500, height: 500 };
  const palette = { left: 10, top: 300, width: 120, height: 200 };
  const target = { left: 300, top: 600, width: 200, height: 80 };
  // Under the palette's middle: clearing it, or covering it wholly, takes at least 60 px more.
  const control = { left: 60, top: 520, width: 100, height: 30 };
  const base = { dx: 0, dy: -132 };
  assert.deepEqual(clearPan({ base, target, area, controls: [control], obstacles: [palette] }), base);
});
