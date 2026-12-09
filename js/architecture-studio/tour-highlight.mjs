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
 * - `clip`, when given, is the box of the panel that scrolls the target (client px): the ring then surrounds only the
 *   part of the target the panel shows, so a region taller than its panel is not ringed past the panel's edge;
 * - the ring is the target (or its part in `clip`) grown by `gap` on every side;
 * - the label goes below the ring, else above it, else before it, else after it, `space` px clear of it, always inside
 *   the frame and clear of the `avoid` boxes (client px; the tour's own panel); only when none of these fits does it
 *   overlap the ring, inside its top.
 */
export function placeHighlight({ target, frame, label, clip, avoid = [], gap = 4, space = 6 }) {
  const shown = (clip && overlap(target, clip)) ?? target;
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

const isOnScreen = element => element.isConnected && element.getClientRects().length > 0 && !element.closest('[hidden], [inert]');

/** Whether `node` scrolls its content vertically. */
const scrollsContent = node => /auto|scroll/.test(node.ownerDocument.defaultView.getComputedStyle(node).overflowY);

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
 * the tour goes on; `quiet` leaves that unwarned, for a ring given back after a press that may have left its view),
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

  /** Draw the ring where its element is now; hide it while the element is not on screen. */
  function place() {
    const shown = Boolean(element && isOnScreen(element));
    layer.hidden = !shown;
    if (!shown) {
      drawn = '';
      return;
    }
    const box = workspace.getBoundingClientRect();
    const corner = root.getBoundingClientRect();
    const left = box.left + workspace.clientLeft;
    const top = box.top + workspace.clientTop;
    const placed = placeHighlight({
      target: element.getBoundingClientRect(),
      clip: scrollers[0]?.getBoundingClientRect(),
      frame: {
        left, top, width: workspace.clientWidth, height: workspace.clientHeight,
        originLeft: left - corner.left - root.clientLeft, originTop: top - corner.top - root.clientTop,
      },
      label: { width: caption.offsetWidth, height: caption.offsetHeight },
      avoid: avoid().map(box => box.getBoundingClientRect()).filter(box => box.width * box.height > 0),
    });
    const key = JSON.stringify(placed);
    if (key === drawn) return;
    drawn = key;
    for (const [name, value] of Object.entries(placed.ring)) ring.style[name] = `${value}px`;
    caption.style.left = `${placed.label.left}px`;
    caption.style.top = `${placed.label.top}px`;
  }

  // The canvas moves its drawing by a camera transform, which no event reports: while a ring shows, it is placed again
  // every frame. Resizes and scrolls also place it at once, for a page whose frames are held.
  function follow() {
    place();
    frame = window.requestAnimationFrame(follow);
  }
  window.addEventListener('resize', () => place());
  root.addEventListener('scroll', () => place(), { capture: true, passive: true });

  function clear() {
    window.cancelAnimationFrame(frame);
    frame = 0;
    sizes.disconnect();
    target = null;
    element = null;
    scrollers = [];
    keepRevealing = false;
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
