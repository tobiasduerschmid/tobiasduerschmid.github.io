const assert = require('node:assert/strict');
const test = require('node:test');

const toolbar = import('../../js/architecture-studio/diagram-selection-toolbar.mjs');

const frame = { left: 0, top: 0, width: 1280, height: 800 };
const size = { width: 300, height: 40 };
const overlaps = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width
  && a.top < b.top + b.height && b.top < a.top + a.height;

test('the toolbar sits centred just above the card when the room there is free', async () => {
  const { toolbarPlacement } = await toolbar;
  const card = { left: 500, top: 300, width: 200, height: 100 };
  assert.deepEqual(toolbarPlacement(card, size, frame, []), { left: 450, top: 254 });
});

test('the toolbar goes below the card when a panel covers the room above', async () => {
  const { toolbarPlacement } = await toolbar;
  const card = { left: 500, top: 80, width: 200, height: 100 };
  const topRow = { left: 0, top: 0, width: 1280, height: 60 };
  assert.deepEqual(toolbarPlacement(card, size, frame, [topRow]), { left: 450, top: 186 });
});

test('the toolbar ends before a panel beside its row instead of sliding under it', async () => {
  const { toolbarPlacement } = await toolbar;
  const card = { left: 800, top: 300, width: 200, height: 100 };
  const properties = { left: 967, top: 60, width: 307, height: 600 };
  const place = toolbarPlacement(card, size, frame, [properties]);
  assert.equal(place.top, 254);
  assert.equal(place.left, 967 - 6 - 300);
  assert.equal(overlaps({ ...place, ...size }, properties), false);
});

test('the toolbar starts after a panel at its row’s start', async () => {
  const { toolbarPlacement } = await toolbar;
  const card = { left: 100, top: 300, width: 100, height: 100 };
  const bar = { left: 6, top: 130, width: 120, height: 340 };
  assert.deepEqual(toolbarPlacement(card, size, frame, [bar]), { left: 132, top: 254 });
});

test('without room beside a panel above, the toolbar takes the free row below', async () => {
  const { toolbarPlacement } = await toolbar;
  const card = { left: 800, top: 300, width: 200, height: 100 };
  // A panel across the row above leaves less than the toolbar's width; the row below is open.
  const above = { left: 650, top: 240, width: 630, height: 50 };
  const place = toolbarPlacement(card, size, frame, [above]);
  assert.equal(place.top, 406);
  assert.equal(overlaps({ ...place, ...size }, above), false);
});

test('when no row has room for the whole toolbar, it is offered the widest free stretch beside the card', async () => {
  const { toolbarPlacement } = await toolbar;
  // 700 × 600: the build bar ends at 125 and Properties starts at 431, both covering the rows above and below.
  const narrow = { left: 0, top: 0, width: 700, height: 600 };
  const bar = { left: 6, top: 60, width: 119, height: 400 };
  const properties = { left: 431, top: 60, width: 263, height: 480 };
  const card = { left: 200, top: 200, width: 190, height: 100 };
  const wide = { width: 411, height: 40 };
  assert.deepEqual(toolbarPlacement(card, wide, narrow, [bar, properties]), { width: 431 - 6 - (125 + 6) });
  // Wrapped to that width, it fits above the card between the two panels.
  const wrapped = { width: 294, height: 80 };
  const place = toolbarPlacement(card, wrapped, narrow, [bar, properties]);
  assert.deepEqual(place, { left: 131, top: 114 });
  for (const panel of [bar, properties]) assert.equal(overlaps({ ...place, ...wrapped }, panel), false);
});

test('with no free stretch beside the card at all, there is no place for the toolbar', async () => {
  const { toolbarPlacement } = await toolbar;
  const card = { left: 200, top: 200, width: 190, height: 100 };
  const cover = { left: 0, top: 0, width: 1280, height: 800 };
  assert.equal(toolbarPlacement(card, size, frame, [cover]), null);
});
