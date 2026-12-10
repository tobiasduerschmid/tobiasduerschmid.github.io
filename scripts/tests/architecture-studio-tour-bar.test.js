// The tour bar's section tooltip (editor-tour-bar.mjs): which step a time falls in, what the tooltip says, and where
// it goes along the line. Showing it on hover and on focus is covered by tests/architecture-studio-tour.spec.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const bar = () => import('../../js/architecture-studio/editor-tour-bar.mjs');

const steps = [{ start: 0, end: 60000 }, { start: 60000, end: 150000 }, { start: 150000, end: 200000 }];

test('a time falls in the step whose end it has not reached; a step boundary is the later step, the end the last', async () => {
  const { stepAt } = await bar();
  assert.equal(stepAt(steps, 0), 0);
  assert.equal(stepAt(steps, 59999), 0);
  assert.equal(stepAt(steps, 60000), 1, 'a boundary belongs to the step that starts there');
  assert.equal(stepAt(steps, 199999), 2);
  assert.equal(stepAt(steps, 200000), 2, 'the timeline\'s end is the last step');
});

test('the tooltip names the step as "Step N of M · title" and the time as the bar writes it', async () => {
  const { stepPreview } = await bar();
  assert.deepEqual(stepPreview(['Say what the system must do', 'Define the component types', 'Describe the load'], 2, 154321),
    { title: 'Step 3 of 3 · Describe the load', time: '2:34' });
});

test('the tooltip is centred on the pointer, and held inside the line at both ends', async () => {
  const { tooltipLeft } = await bar();
  assert.equal(tooltipLeft(300, 200, 800), 200, 'centred');
  assert.equal(tooltipLeft(20, 200, 800), 0, 'not past the start');
  assert.equal(tooltipLeft(790, 200, 800), 600, 'not past the end');
  assert.equal(tooltipLeft(100, 900, 800), 0, 'one wider than the line starts at its start');
});
