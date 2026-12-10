// How far the floating panels reach into the workspace (rowInsets in editor-panels.mjs): the rows set the insets the
// Studio's sheets, canvas and Properties keep clear of; a panel that floats out of its row over the workspace (the
// guided tour's panel) adds nothing to them, only to the cover the sheets keep reachable beneath it.
const assert = require('node:assert/strict');
const test = require('node:test');

const panels = import('../../js/architecture-studio/editor-panels.mjs');
const frame = { top: 100, bottom: 700 };

test("the rows set the top and bottom insets, measured from the workspace's edges", async () => {
  const { rowInsets } = await panels;
  const insets = rowInsets(frame, [
    { row: 'top', overlay: false, rect: { top: 106, bottom: 150 } },
    { row: 'bottom', overlay: false, rect: { top: 640, bottom: 694 } },
    { row: 'bottom', overlay: false, rect: { top: 660, bottom: 694 } },
  ]);
  assert.deepEqual(insets, { top: 50, bottom: 60, coverBottom: 0 });
});

test('a panel floating over the workspace above the bottom row does not shrink the main UI: it is cover, not inset', async () => {
  const { rowInsets } = await panels;
  const insets = rowInsets(frame, [
    { row: 'bottom', overlay: false, rect: { top: 640, bottom: 694 } },
    { row: 'bottom', overlay: true, rect: { top: 300, bottom: 634 } },
  ]);
  assert.deepEqual(insets, { top: 0, bottom: 60, coverBottom: 340 }, 'it covers from 300 down to the row at 640');
});
