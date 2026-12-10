/**
 * The guided tour in the Studio's Full screen mode (editor-full-screen.mjs), so the page around the Studio (the site's
 * header and footer, the page's own scrolling) is out of the way and the tour has the whole window.
 *
 * The tour never has a mechanism of its own: it presses the Studio's Full screen button, as the learner would, and reads
 * the mode from the Studio. The rules:
 * - Start tour and Start again enter the mode (a press, so the browser may grant its full screen; where it refuses, the
 *   Studio fills the window instead, and nothing is said).
 * - A tour opened at a step from the address starts paused, without a press: the first Play press enters the mode.
 * - The learner may leave the mode at any time (the Full screen button, Escape); the tour then goes on in the page and
 *   does not enter it again at a later Play press. Start again is a new start and enters it again.
 * - Exit tour and Open the Studio leave the mode, but only when the tour entered it.
 */

/**
 * The rules above over `studio`: { active() → whether the Studio is in its Full screen mode, press() → press its Full
 * screen button }. Returns { start(), play(), release(), changed() }: start for Start tour and Start again, play for a
 * Play press, release before the learner leaves the tour, and changed whenever the Studio's mode changes.
 */
export function createTourFullScreen(studio) {
  // Whether the mode on now is the tour's doing, and whether the learner has turned it down (left it) since.
  let enteredByTour = false;
  let declined = false;
  // Whether a press has already decided about the mode in this tour (Start tour, or the first Play from the address).
  let decided = false;

  function enter() {
    decided = true;
    if (declined || studio.active()) return;
    enteredByTour = true;
    studio.press();
  }

  return {
    start() {
      declined = false;
      enter();
    },
    play() {
      if (!decided) enter();
    },
    release() {
      if (!enteredByTour || !studio.active()) return;
      enteredByTour = false;
      studio.press();
    },
    changed() {
      if (enteredByTour && !studio.active()) {
        enteredByTour = false;
        declined = true;
      }
    },
  };
}

/** The rules over the Studio `root`'s own Full screen button and mode (the class it sets on the root). */
export function mountTourFullScreen(root) {
  const button = root.querySelector('[data-studio-full-screen]');
  const fullScreen = createTourFullScreen({
    active: () => root.classList.contains('studio-full-screen'),
    press: () => button?.click(),
  });
  new root.ownerDocument.defaultView.MutationObserver(() => fullScreen.changed())
    .observe(root, { attributes: true, attributeFilter: ['class'] });
  return fullScreen;
}
