/**
 * The guided tour's highlight (spec section "The highlight"): one ring drawn around the element the narration is about,
 * with an optional caption beside it, in a layer over the Studio's workspace that takes no pointer events, so the
 * control under it can still be pressed. The ring follows its target while the layout changes or the canvas moves.
 *
 * The layer is `[data-studio-tour-highlight]`, over the workspace in the Studio's root (_includes/architecture-studio.html),
 * placed in the root's coordinates, so the workspace's own layout (floating or scrolling) does not move it; the label
 * stays inside the workspace's visible box. Its looks are in css/architecture-studio-tour.css. The ring and the caption are decorative to screen readers: the narration says what
 * they mark.
 */

import { isOnScreen } from './tour-targets.mjs';

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

/** The part two boxes (`left`, `top`, `width`, `height`) share, or null when they do not overlap. */
function overlap(a, b) {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.left + a.width, b.left + b.width);
  const bottom = Math.min(a.top + a.height, b.top + b.height);
  return right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : null;
}

/**
 * Where the ring and its label go, in the layer's coordinates.
 * - `target`: the target's box, client px; `frame`: the box the label must stay inside (the workspace's visible box),
 *   client px, with `originLeft` and `originTop`, where its corner lies in the layer (0 when they share it);
 *   `label`: the label's size;
 * - `clips` are the boxes that clip the target (client px): every ancestor that scrolls or clips it, and the window. The
 *   ring surrounds only the part of the target all of them show, so a region taller than its panel is not ringed past
 *   the panel's edge; where no part of it shows, there is no ring and no label (`{ ring: null, label: null }`);
 * - the ring is the target (or its part in `clip`) grown by `gap` on every side;
 * - the label goes below the ring, else above it, else before it, else after it, `space` px clear of it, always inside
 *   the frame and clear of the `avoid` boxes (client px; the tour's own panel); only when none of these fits does it
 *   overlap the ring, inside its top.
 */
export function placeHighlight({ target: drawn, frame, label, clips = [], avoid = [], gap = 4, space = 6 }) {
  // A line drawn level or upright (a straight pipe) has no height or no width: it is ringed as a line of 1 px.
  const target = { ...drawn, width: Math.max(drawn.width, 1), height: Math.max(drawn.height, 1),
    left: drawn.left - Math.max(0, 1 - drawn.width) / 2, top: drawn.top - Math.max(0, 1 - drawn.height) / 2 };
  const shown = clips.reduce((part, clip) => part && overlap(part, clip), target);
  if (!shown) return { ring: null, label: null };
  const ring = {
    left: shown.left - frame.left - gap, top: shown.top - frame.top - gap,
    width: shown.width + 2 * gap, height: shown.height + 2 * gap,
  };
  const alongLeft = clamp(ring.left, 0, frame.width - label.width);
  const alongTop = clamp(ring.top, 0, frame.height - label.height);
  const below = ring.top + ring.height + space;
  const above = ring.top - space - label.height;
  const before = ring.left - space - label.width;
  const after = ring.left + ring.width + space;
  const blocked = avoid.map(box => ({ left: box.left - frame.left, top: box.top - frame.top, right: box.left - frame.left + box.width,
    bottom: box.top - frame.top + box.height }));
  const clear = ({ left, top }) => !blocked.some(box => left < box.right && box.left < left + label.width
    && top < box.bottom && box.top < top + label.height);
  const candidates = [
    below + label.height <= frame.height && { left: alongLeft, top: below },
    above >= 0 && { left: alongLeft, top: above },
    before >= 0 && { left: before, top: alongTop },
    after + label.width <= frame.width && { left: after, top: alongTop },
  ].filter(Boolean);
  const place = candidates.find(clear) ?? candidates[0]
    ?? { left: alongLeft, top: clamp(ring.top + space, 0, frame.height - label.height) };
  const { originLeft = 0, originTop = 0 } = frame;
  return {
    ring: { ...ring, left: ring.left + originLeft, top: ring.top + originTop },
    label: { left: place.left + originLeft, top: place.top + originTop },
  };
}


/** Whether `node` scrolls its content vertically. */
const scrollsContent = node => /auto|scroll/.test(node.ownerDocument.defaultView.getComputedStyle(node).overflowY);

/**
 * The boxes (client px) that clip `element`: the window, and every ancestor that clips its content (it scrolls, or hides
 * or clips what overflows it), each only along the axis it clips (`overflow-x: clip` leaves the height open). Ancestors
 * beyond a fixed-position one do not clip it (a Studio in Full screen covers the window whatever its page's main does).
 * Only the part of the element inside all of them can be seen.
 */
function clippingBoxes(element) {
  const window = element.ownerDocument.defaultView;
  const far = 1e7;
  const boxes = [{ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }];
  for (let node = element.parentElement; node && node !== element.ownerDocument.documentElement; node = node.parentElement) {
    const { overflowX, overflowY, position } = window.getComputedStyle(node);
    const [x, y] = [overflowX !== 'visible', overflowY !== 'visible'];
    if (x || y) {
      const box = node.getBoundingClientRect();
      boxes.push({
        left: x ? box.left + node.clientLeft : -far, width: x ? node.clientWidth : 2 * far,
        top: y ? box.top + node.clientTop : -far, height: y ? node.clientHeight : 2 * far,
      });
    }
    if (position === 'fixed') break;
  }
  return boxes;
}

/**
 * The ancestors of `element`, up to and including `limit`, that scroll their content, innermost first: a panel such
 * as Properties, and the workspace itself where the panels sit in its flow.
 */
function scrollingAncestors(element, limit) {
  const found = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (scrollsContent(node)) found.push(node);
    if (node === limit) break;
  }
  return found;
}

/**
 * Scroll `scroller` alone, at once, the least distance that shows `element` in it, clear of its scroll padding (the
 * room a panel that stays in view takes, as the tour panel does in the workspace's flow); an element taller than that
 * shows its top. Nothing else scrolls and focus stays where it is.
 */
function scrollToShow(scroller, element) {
  const style = scroller.ownerDocument.defaultView.getComputedStyle(scroller);
  const padding = side => Number.parseFloat(style[`scrollPadding${side}`]) || 0;
  const view = scroller.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const top = view.top + scroller.clientTop + padding('Top');
  const bottom = view.top + scroller.clientTop + scroller.clientHeight - padding('Bottom');
  let by = 0;
  if (box.top < top) by = box.top - top;
  else if (box.bottom > bottom) by = Math.min(box.bottom - bottom, box.top - top);
  if (by) scroller.scrollTo({ top: scroller.scrollTop + by, behavior: 'instant' });
}

/** Whether boxes `a` and `b` (client px) overlap. */
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * The highlight layer of the Studio `root`. `find(target)` returns the element a target names, or null when it is not
 * on screen (tour-targets.mjs); `avoid()` the elements a label must not cover. With `warn`, as in development and test
 * builds, a target that is not on screen is logged, and so is a ring drawn outside the visible workspace.
 * Returns { show(target, label, { quiet }), clear(), pulse() }: show rings the target (no ring when it is not on screen;
 * the tour goes on, and the ring is drawn when the target appears; `quiet` leaves that unwarned, for a ring given back
 * after a press that may have left its view),
 * clear removes the ring, and pulse finds the target again after a design change and pulses the ring once.
 *
 * Revealing: a target outside the canvas is shown by scrolling only the panel that scrolls it (a field low in
 * Properties; the workspace itself where the panels sit in its flow). A diagram element is the canvas camera's to
 * show, so where the workspace scrolls, the workspace brings the canvas into view instead. The reveal happens when the
 * target is ringed and again when a panel changes size while it is ringed, until the student scrolls, presses a key or
 * a pointer in the Studio: after that, nothing pulls the view back. Focus never moves.
 */
export function createTourHighlight(root, { find, avoid = () => [], warn = false }) {
  const window = root.ownerDocument.defaultView;
  const workspace = root.querySelector('[data-studio-workspace]');
  const layer = root.querySelector('[data-studio-tour-highlight]');
  const ring = layer.querySelector('[data-studio-tour-ring]');
  const caption = layer.querySelector('[data-studio-tour-label]');
  let target = null;
  let element = null;
  let frame = 0;
  let drawn = '';
  let scrollers = [];
  let keepRevealing = false;
  // Whether the dev warning that the target is clipped out of sight has been given for this target.
  let unseenSaid = false;
  const canvas = root.querySelector('[data-studio-viewport]');
  const reveal = () => {
    if (!keepRevealing || !element?.isConnected) return;
    if (canvas?.contains(element)) {
      if (scrollsContent(workspace)) scrollToShow(workspace, canvas);
    } else {
      for (const scroller of scrollers) scrollToShow(scroller, element);
    }
  };
  const sizes = new window.ResizeObserver(() => {
    reveal();
    place();
  });
  // The student's own scrolling, key or pointer ends the reveal, so a later resize does not pull the view back.
  for (const kind of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    root.addEventListener(kind, () => { keepRevealing = false; }, { capture: true, passive: true });
  }

  function locate(quiet = false) {
    sizes.disconnect();
    scrollers = [];
    element = find(target);
    if (!element) {
      if (warn && !quiet) console.warn('The guided tour\'s highlight target is not on screen:', target);
      return;
    }
    scrollers = canvas?.contains(element) ? [] : scrollingAncestors(element, workspace);
    reveal();
    sizes.observe(element);
    sizes.observe(workspace);
    for (const scroller of scrollers) sizes.observe(scroller);
  }

  /**
   * With `warn`, log a ring that lies wholly outside the part of the workspace the window shows. Checked only where the
   * tour draws it (show, pulse), not in every frame of a layout that is still moving.
   */
  function checkDrawn() {
    if (!warn || layer.hidden) return;
    const box = workspace.getBoundingClientRect();
    const seen = {
      left: Math.max(box.left, 0), top: Math.max(box.top, 0),
      right: Math.min(box.right, window.innerWidth), bottom: Math.min(box.bottom, window.innerHeight),
    };
    if (!overlaps(ring.getBoundingClientRect(), seen)) {
      console.warn('The guided tour\'s highlight is drawn outside the visible workspace:', target);
    }
  }

  /**
   * Draw the ring where its element is now, around the part of it the learner can see; hide it while the element is
   * not on screen or wholly clipped out of sight (with `warn`, said once for each target).
   */
  function place() {
    // A target drawn anew (a list the Studio renders again, Properties after a save) is found again in its new element.
    if (element && !element.isConnected) locate(true);
    if (!element || !isOnScreen(element)) {
      hideRing();
      return;
    }
    const box = workspace.getBoundingClientRect();
    const corner = root.getBoundingClientRect();
    const left = box.left + workspace.clientLeft;
    const top = box.top + workspace.clientTop;
    const placed = placeHighlight({
      target: element.getBoundingClientRect(),
      clips: clippingBoxes(element),
      frame: {
        left, top, width: workspace.clientWidth, height: workspace.clientHeight,
        originLeft: left - corner.left - root.clientLeft, originTop: top - corner.top - root.clientTop,
      },
      label: { width: caption.offsetWidth, height: caption.offsetHeight },
      avoid: avoid().map(box => box.getBoundingClientRect()).filter(box => box.width * box.height > 0),
    });
    if (!placed.ring) {
      if (warn && !unseenSaid) console.warn('The guided tour\'s highlight target is clipped out of sight:', target);
      unseenSaid = true;
      hideRing();
      return;
    }
    layer.hidden = false;
    const key = JSON.stringify(placed);
    if (key === drawn) return;
    drawn = key;
    for (const [name, value] of Object.entries(placed.ring)) ring.style[name] = `${value}px`;
    caption.style.left = `${placed.label.left}px`;
    caption.style.top = `${placed.label.top}px`;
  }

  function hideRing() {
    layer.hidden = true;
    drawn = '';
  }

  // The canvas moves its drawing by a camera transform, which no event reports: while a ring shows, it is placed again
  // every frame. Resizes and scrolls also place it at once, for a page whose frames are held.
  function follow() {
    place();
    frame = window.requestAnimationFrame(follow);
  }
  window.addEventListener('resize', () => place());
  root.addEventListener('scroll', () => place(), { capture: true, passive: true });

  // A target that is not on screen yet (results that arrive after a scene is shown, a list a view draws a moment later)
  // is looked for again whenever the Studio changes, until it appears or the ring moves on.
  // It is also looked for in the next frames, for a target whose layout settles without a change to the document.
  let awaiting = 0;
  let framesLeft = 0;
  const lookAgain = () => {
    if (awaiting || !target || element) return;
    awaiting = window.requestAnimationFrame(() => {
      awaiting = 0;
      if (!target || element) return;
      locate(true);
      if (element) {
        appearing.disconnect();
        place();
        follow();
      } else if (framesLeft > 0) {
        framesLeft -= 1;
        lookAgain();
      }
    });
  };
  const appearing = new window.MutationObserver(lookAgain);
  function awaitTarget() {
    appearing.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'inert', 'open', 'aria-expanded'] });
    framesLeft = 30;
    lookAgain();
  }

  function clear() {
    window.cancelAnimationFrame(frame);
    frame = 0;
    appearing.disconnect();
    window.cancelAnimationFrame(awaiting);
    awaiting = 0;
    sizes.disconnect();
    target = null;
    element = null;
    scrollers = [];
    keepRevealing = false;
    unseenSaid = false;
    drawn = '';
    layer.hidden = true;
  }

  return {
    show(next, label, { quiet = false } = {}) {
      clear();
      target = next;
      caption.textContent = label ?? '';
      caption.hidden = !label;
      keepRevealing = true;
      locate(quiet);
      place();
      if (!quiet) checkDrawn();
      if (element) follow();
      else awaitTarget();
    },
    clear,
    pulse() {
      if (!target) return;
      if (!element || !isOnScreen(element)) {
        locate();
        if (element && !frame) follow();
      }
      place();
      checkDrawn();
      ring.classList.remove('is-pulsing');
      void ring.offsetWidth;
      ring.classList.add('is-pulsing');
    },
  };
}
