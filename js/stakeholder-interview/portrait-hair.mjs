// Finishes for hair and glasses that a painting registers (cast.mjs).

// The two arms of wire frames share mirrored coordinates. Both slip under
// the hair a few millimetres behind the hinge.
export function fitGlasses(head) {
  const frames = head.querySelector('[data-hero-option="wireframe-glasses"][display="inline"]');
  if (!frames) return;
  const {svg} = window.SongKit;
  const defs = svg('defs', {}, head);
  function finish(name, axis, stops) {
    const id = head.dataset.heroStyleScope + '-' + name;
    const gradient = svg('linearGradient', {id, gradientUnits:'userSpaceOnUse', ...axis}, defs);
    for (const [offset, color, opacity = 1] of stops) {
      svg('stop', {offset, 'stop-color':color, 'stop-opacity':opacity}, gradient);
    }
    return 'url(#' + id + ')';
  }
  const arms = finish('temples', {x1:361, x2:366.7}, [
    [0,'#2b1b16',0], [.34,'#2b1b16',.8], [.78,'#624331'], [1,'#b48c63'],
  ]);
  const edge = finish('bronze', {x1:366, y1:177, x2:369, y2:196}, [
    [0,'#ffe6bb'], [.23,'#b18960'], [.42,'#604338'], [.79,'#76513b'], [.93,'#d6ab7b'], [1,'#8d6650'],
  ]);
  for (const arm of frames.querySelectorAll('[data-hero-glasses-temple]')) arm.setAttribute('fill', arms);
  // Keep the fitted lenses and bridge on the same turn plane. Only their
  // narrow rims pick up the light, leaving the pupils unobstructed.
  for (const rim of frames.querySelectorAll('path[stroke^="url("]')) {
    const shape = {d:rim.getAttribute('d'), fill:'none', 'stroke-linecap':'round'};
    const transform = rim.getAttribute('transform') || '';
    const shadow = svg('path', {...shape, transform:transform + ' translate(0 .95)',
      stroke:'#35170e', 'stroke-width':1.72, opacity:.17});
    rim.before(shadow);
    rim.setAttribute('stroke', '#422c20');
    svg('path', {...shape, transform:transform + ' translate(0 -.2)', stroke:edge, 'stroke-width':.34}, frames);
  }
  frames.querySelector('use')?.setAttribute('opacity', '.5');
  for (const hinge of frames.querySelectorAll('ellipse')) hinge.setAttribute('fill', '#d8b997');
}

// Long hair hinges at the painting's `hinge` row, which sits at the cast's
// chin pivot. Below that seam the weight of the locks rests on the costume.
// Reuse the same paint and contour so the strands meet even while the skull
// tips or nods.
export function fitDrape(skin, y, scale, drape) {
  const atlas = skin.lastElementChild;
  const hinge = y + drape.hinge * scale;
  const length = atlas.height.baseVal.value - (hinge - y);
  const locks = window.SongKit.svg('g', {});
  const lower = skin.cloneNode(false);
  const tips = atlas.cloneNode(false);
  tips.removeAttribute('mask');
  tips.setAttribute('y', hinge);
  tips.setAttribute('height', length);
  // The cast shadow starts at shoulder height and follows the same outline.
  const shadow = skin.cloneNode(false);
  shadow.setAttribute('transform', 'translate(.9 2.5)');
  window.SongKit.svg('path', {
    d:'M315 310Q400 238 485 310V370H315Z', fill:'#0b111d', opacity:.29,
  }, shadow);
  lower.append(tips);
  locks.append(shadow, lower);
  skin.after(locks);
  // Overlap the join slightly to avoid a hairline of background at low DPI.
  atlas.setAttribute('height', hinge - y + 1.25);

  let previous;
  return ({tilt = 0, nod = 0} = {}) => {
    // Counter the roll progressively down the strands. Absorb most of the
    // head's 1.8-unit dip along the 35 cast units from chin to ends.
    const roll = (.9 * tilt).toFixed(2);
    const stretch = (1 - .04 * nod).toFixed(4);
    const bend = `translate(0 ${hinge}) scale(1 ${stretch}) skewX(${roll}) translate(0 ${-hinge})`;
    if (bend !== previous) locks.setAttribute('transform', bend);
    previous = bend;
  };
}
