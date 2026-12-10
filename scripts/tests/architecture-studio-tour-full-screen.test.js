// The guided tour in the Studio's Full screen mode (editor-tour-full-screen.mjs): when the tour enters it, when it
// leaves it, and that the learner's leaving it stands. The Studio is a stand-in whose button toggles its mode.
const assert = require('node:assert/strict');
const test = require('node:test');

const tourFullScreen = import('../../js/architecture-studio/editor-tour-full-screen.mjs');

/** A Studio stand-in: its Full screen button toggles the mode and tells the tour, as the class change does. */
async function studio({ on = false } = {}) {
  const { createTourFullScreen } = await tourFullScreen;
  const stand = { on, presses: 0 };
  stand.fullScreen = createTourFullScreen({
    active: () => stand.on,
    press: () => { stand.presses += 1; stand.on = !stand.on; stand.fullScreen.changed(); },
  });
  /** The learner presses the button, or Escape leaves the mode. */
  stand.learnerToggles = () => { stand.on = !stand.on; stand.fullScreen.changed(); };
  return stand;
}

test('Start tour enters the mode through the Studio\'s button; Exit tour leaves it again', async () => {
  const stand = await studio();
  stand.fullScreen.start();
  assert.equal(stand.on, true);
  stand.fullScreen.release();
  assert.equal(stand.on, false);
  assert.equal(stand.presses, 2);
});

test('a tour opened at a step enters the mode on the first Play press only', async () => {
  const stand = await studio();
  stand.fullScreen.play();
  assert.equal(stand.on, true);
  stand.learnerToggles();
  stand.fullScreen.play();
  assert.equal(stand.on, false, 'not forced back on');
});

test('once the learner has left the mode, Play does not enter it again, and Exit tour leaves nothing to undo', async () => {
  const stand = await studio();
  stand.fullScreen.start();
  stand.learnerToggles();
  stand.fullScreen.play();
  assert.equal(stand.on, false);
  stand.learnerToggles();
  stand.fullScreen.release();
  assert.equal(stand.on, true, 'the learner turned it on again themselves: the tour leaves it as it is');
});

test('Start again enters the mode again, even after the learner had left it', async () => {
  const stand = await studio();
  stand.fullScreen.start();
  stand.learnerToggles();
  stand.fullScreen.start();
  assert.equal(stand.on, true);
});

test('a mode the learner turned on before the tour is theirs: Start tour keeps it, Exit tour does not leave it', async () => {
  const stand = await studio({ on: true });
  stand.fullScreen.start();
  stand.fullScreen.release();
  assert.equal(stand.on, true);
  assert.equal(stand.presses, 0);
});
