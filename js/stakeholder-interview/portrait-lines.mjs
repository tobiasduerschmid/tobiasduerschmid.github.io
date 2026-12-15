// Skin folds where the muscles under it bunch: between the brows in a frown, across the
// forehead when the brows lift, beside the mouth in a smile and at the outer corners of
// smiling eyes. A painted face holds one expression. These creases come and go with the
// live features, so a raised brow belongs to the forehead above it.
//
// Coordinates are the wearable head's: the pupils on y = 185, the mouth 40 below.
const svg = (tag, attrs, parent) => window.SongKit.svg(tag, attrs, parent);
const clamp = n => Math.min(1, Math.max(0, n));
const point = (x, y) => x.toFixed(2) + ' ' + y.toFixed(2);

/** One family of creases: a fold reads as a soft valley of shade, with only a hint of a line at its bottom. */
function creases(parent, d, width = .5) {
  const group = svg('g', { opacity: 0, fill: 'none', 'stroke-linecap': 'round' }, parent);
  for (const [spread, opacity] of [[4.2, .16], [2.4, .22], [1.1, .3], [.55, .3]]) {
    svg('path', { d, stroke: '#35160c', 'stroke-width': width * spread, opacity }, group);
  }
  return group;
}

/**
 * Draw the creases on the face's own skin layer, under the brows, eyes and lips.
 * Returns the function that shows them for a mood. `map.lines` is how readily this
 * skin creases: about 1 for an adult, more with age.
 */
export function fitLines({ skin, map, scale }) {
  const eye = i => 400 + (map.pupils[i] - map.x) * scale;
  const span = eye(1) - eye(0);
  const brow = (map.brows[0][2] + map.brows[1][2]) / 2;
  const [mouthX, mouthY, halfWidth] = [400 + (map.lips[0] - map.x) * scale, 185 + (map.lips[1] - map.eyes) * scale, map.lips[2] * scale];
  const layer = svg('g', { 'data-portrait-lines': '' }, skin);

  // The two short furrows a frown draws between the brows.
  const knit = creases(layer, [-1, 1].map(side =>
    `M${point(400 + side * 1.7, brow - 3.4)}Q${point(400 + side * 2.7, brow - .6)} ${point(400 + side * 2.1, brow + 2.3)}`).join(''));
  // Sorrow and worry lift only the inner ends of the brows. The middle of the forehead gathers
  // above them in two short folds, arched and rounded at the top, never meeting in a point.
  const ache = creases(layer, [[6.5, 2.2, 6.4], [4.5, 5.4, 8.4]].map(([half, ends, rise]) =>
    `M${point(400 - half, brow - ends)}Q${point(400, brow - rise)} ${point(400 + half, brow - ends)}`).join(''), .44);
  // The forehead gathers in short, uneven folds above the raised brows.
  const lift = creases(layer, [6.4, 10.2, 13.1].map((up, i) => {
    const y = brow - up;
    return `M${point(eye(0) - 4 + 6*i, y + 1.2)}C${point(392, y - 1.3)} ${point(405, y + .6)} ${point(eye(1) + 6 - 5*i, y + .35)}`;
  }).join(''), .39);
  // The folds stay anchored at the nose. On a lopsided smile the more
  // active cheek bunches higher and catches more light at its outer edge.
  const cheeks = [-1, 1].map(side => {
    const wing = 400 + side * .29 * span;
    const d = `M${point(wing,206)}C${point(wing+side*6,209)} ${point(mouthX+side*(halfWidth+3.2),217)} ${point(mouthX+side*(halfWidth+2.5),mouthY)}`;
    const fold = creases(layer, d, .58);
    svg('path', {d, stroke:'#ffd0ac', 'stroke-width':.82, transform:`translate(${side * .94} 0)`, opacity:.22}, fold);
    let previous;
    return (lips, smile) => {
      const corner = side < 0 ? lips.left : lips.right;
      const lift = clamp(lips.upper - corner);
      const pull = clamp(.54*lips.joy + 1.55*lift + .2*Math.max(0,-smile) - .14) * (1-.8*lips.purse);
      const opacity = (.51 * map.lines * pull).toFixed(2);
      const scaleY = (1 - .55*lift).toFixed(2);
      const state = opacity + ',' + scaleY;
      if (state === previous) return;
      previous = state;
      fold.setAttribute('opacity', opacity);
      if (pull) fold.setAttribute('transform', `translate(0 206) scale(1 ${scaleY}) translate(0 -206)`);
    };
  });
  // And crinkle the outer corners of the eyes.
  const crinkle = creases(layer, [0, 1].map(i => {
    const side = i ? 1 : -1;
    const x = eye(i) + side * .33 * span;
    return `M${point(x, 184.6)}l${point(side * 3.1, -1.5)}M${point(x + side * .3, 186)}l${point(side * 3.4, .4)}M${point(x, 187.3)}l${point(side * 2.7, 1.9)}`;
  }).join(''), .4);

  const readiness = map.lines;
  let shown;
  return (mood, lips) => {
    const { brow: raised, misery, frown, wide, happy, smile, squeeze = 0 } = mood;
    for (const cheek of cheeks) cheek(lips, smile);
    const amounts = [
      [knit, .91 * frown + .12 * misery - .08],
      [ache, .75 * misery - .22 * frown - .14],
      [lift, .61 * Math.max(0, raised) + .17 * wide - .22],
      [crinkle, 1.6 * (happy - .55) + .6 * squeeze],
    ].map(([group, amount]) => [group, +(.5 * readiness * clamp(amount)).toFixed(3)]);
    const state = amounts.map(([, amount]) => amount).join() + '|' + raised.toFixed(2);
    if (state === shown) return;
    shown = state;
    for (const [group, amount] of amounts) group.setAttribute('opacity', amount);
    // The forehead's folds ride up with the brows.
    lift.setAttribute('transform', 'translate(0 ' + (-1.4 * Math.max(0, raised)).toFixed(2) + ')');
  };
}
