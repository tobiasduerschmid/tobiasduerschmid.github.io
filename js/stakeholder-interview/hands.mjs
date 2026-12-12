// The four hand views used by the interview. Work in the cast's wrist
// coordinates, before it mirrors a dorsal view or rotates either arm.
const svg = (tag, attributes, parent) => window.SongKit.svg(tag, attributes, parent);

// Paths are in the cast's wrist frame, with absolute coordinate pairs so
// its contact shadows can project each point onto the chest. Follow the
// relaxed finger cascade from the thumb round to the shorter little finger.
const spread = 'M4.4 0 C4.7 2.6 6.6 4.1 7.65 6.65 C8.1 7.7 8.34 8.37 9.17 9.56 '
  + 'C9.68 10.2 9.56 10.44 10.14 11.28 C11.07 12.57 11.3 13.46 11.08 14.38 '
  + 'C10.84 15.46 9.74 15.71 8.99 14.82 C8.25 13.96 8.08 12.76 7.16 12.22 '
  + 'C6.18 11.54 5.49 11.14 5.65 12.72 C5.83 14.29 6.28 15.95 6.36 16.93 '
  + 'C6.44 18.09 6.68 19.02 6.57 19.85 C6.6 21.09 6.65 22.62 5.81 22.98 '
  + 'C4.73 23.46 4.16 22.59 4.05 21.58 C3.84 20.05 3.77 19.24 3.46 18.06 '
  + 'C3.14 16.95 3.24 16.44 2.87 14.94 Q2.58 14.29 2.62 15.35 '
  + 'C2.67 16.8 2.96 17.51 2.8 18.76 C2.65 20.66 2.9 21.04 2.59 22.1 '
  + 'C2.47 23.31 2.59 24.95 1.14 24.97 C.11 24.99 -.14 24.15 -.16 22.8 '
  + 'C-.22 21.62 -.16 20.04 -.31 18.84 Q-.46 17.85 -.37 16.43 '
  + 'C-.43 15.81 -.6 15.56 -.59 16.64 C-.68 18.06 -.44 18.14 -.57 19.15 '
  + 'C-.72 20.63 -.47 21.58 -.59 22.69 C-.72 24.4 -2.64 24.49 -2.91 22.92 '
  + 'C-3.21 21.12 -3.28 20.33 -3.28 18.76 Q-3.51 17.76 -3.33 16.47 '
  + 'C-3.47 15.28 -3.7 14.33 -3.79 15.96 C-3.85 17.38 -4.15 18.16 -4.06 19.29 '
  + 'C-3.85 21.05 -5.53 21.72 -6.05 20.11 C-6.51 18.55 -6.42 16.71 -6.34 15.43 '
  + 'C-6.12 13.9 -6.43 12.19 -6.08 10.65 C-5.59 8.61 -6.08 5.65 -4.4 0';
const pointing = 'M4.4 0 C4.91 2.86 7.05 4.2 7.07 7.54 C7.14 9.26 5.88 10.7 5.7 12.4 '
  + 'C5.37 14.1 5.8 16.6 5.56 18.65 C5.54 20.17 5.17 20.46 5.17 22.19 '
  + 'C5.09 23.31 5.26 25.42 4.21 25.71 C2.8 26.04 2.31 24.99 2.28 23.79 '
  + 'C2.16 22.13 2.58 20.83 2.39 18.95 Q2.35 17.75 2.44 16.27 '
  + 'C2.22 17.24 .35 17.3 -.56 15.66 C-1.39 16.42 -2.72 15.82 -3.28 14.58 '
  + 'C-4.76 15.22 -5.77 13.89 -5.91 12.46 C-6.57 8.27 -5.4 3.79 -4.4 0';

function silhouettes() {
  const part = (d, transform) => [{fill:d + ' Z', ink:'', details:[], transform}];
  return {flat:part(spread, 'scale(-1 1)'), open:part(spread), point:part(pointing)};
}

// A finger runs from its root through the two joints to the tip. Shared
// relief follows its axis even when the finger is folded over the palm.
function place(layer, part, x, y, angle = 0, width = 1, length = 1) {
  svg('use', { href: '#' + part.id, transform: `translate(${x} ${y}) rotate(${angle}) scale(${width} ${length})` }, layer);
}

function pad(layer, fill, x, y, rx, ry, opacity, angle = 0) {
  svg('ellipse', { cx: x, cy: y, rx, ry, fill, opacity, transform: `rotate(${angle} ${x} ${y})` }, layer);
}

function crease(layer, d, width = .086, opacity = .42) {
  svg('path', { d, fill: 'none', stroke: 'var(--hero-face-edge-ink)', 'stroke-linecap': 'round',
    'stroke-width': width, opacity }, layer);
}

function anatomy({ defs, prefix, gradient, halo }) {
  const group = name => svg('g', { id: prefix + name }, defs);
  const shade = halo('hand-shade', '#35130d');
  const light = halo('hand-light', '#f7bd96');
  const flush = halo('hand-flush', '#ae3623');
  // A tiny, deterministic grain breaks up smooth skin on high-DPI displays.
  // Two paths per tile, repeated in the surface, never a live noise filter.
  const pores = svg('pattern', { id: prefix + 'pores', patternUnits: 'userSpaceOnUse', width: 3, height: 3 }, defs);
  for (const [seed, color] of [[43, '#fce3b8'], [127, '#401c11']]) {
    let d = '', point = seed;
    for (let i = 0; i < 52; i++) {
      point = point * 109 % 919;
      d += 'M' + (point % 30) / 10 + ' ' + Math.floor(point / 30) / 10 + 'l.09 .04';
    }
    svg('path', { d, stroke: color, 'stroke-width': .074, 'stroke-linecap': 'round', opacity: .08 }, pores);
  }
  const skin = gradient('radialGradient', 'skin', { cx: .4, cy: .51, r: .45 }, [
    [0, 'var(--hero-skin-highlight-soft)'], [.44, 'var(--mars-hand-tone)'],
    [.81, 'var(--hero-skin-scatter)'], [1, 'var(--hero-skin-shadow)'],
  ]);
  const polish = gradient('linearGradient', 'nail', { x2: .96, y2: -.19 }, [
    [0, 'var(--hero-lip-shadow)'], [.24, 'var(--hero-lip-fill)'],
    [.54, '#eab798'], [.84, 'var(--hero-skin-highlight-soft)'], [1, 'var(--hero-lip-shadow)'],
  ]);
  const nail = group('cuticle');
  pad(nail, shade, 0, -.12, 1.14, 1.32, .69);
  svg('path', { d: 'M-.73 -.54C-.72 -1.16 .69 -1.17 .73 -.54L.65 .49Q.61 .93 0 .91Q-.61 .88 -.66 .5Z',
    fill: polish, opacity: .73 }, nail);
  crease(nail, 'M-.67 .39C-.81 -.67 -.64 -.93 -.1 -.94Q.6 -.99 .69 -.46', .05, .42);
  svg('path', { d: 'M-.63 .65Q-.02 .93 .62 .63Q.53 .93 0 .91Q-.57 .88 -.63 .65Z', fill: '#fff6e8', opacity: .52 }, nail);
  pad(nail, light, .26, -.3, .16, .72, .74);
  const shaft = group('finger');
  pad(shaft, shade, -1.19, 5.58, 1, 7.36, .71);
  pad(shaft, shade, 1.23, 5.65, .71, 7.3, .4);
  pad(shaft, light, .08, 5.4, 1.16, 7.2, .46);
  pad(shaft, flush, 0, 9.94, 1.62, 2.13, .43);
  pad(shaft, light, 0, 10.45, 1, 1.2, .56);
  const fold = group('fold');
  pad(fold, shade, 0, -.04, 1.4, .46, .52);
  pad(fold, light, .17, .39, 1, .36, .46);
  crease(fold, 'M-.92 -.11Q-.24 .18 .81 -.05M-.71 -.32Q-.32 -.2 .31 -.28M-.22 .28Q.37 .34 .6 .24', .085);
  const finger = group('palm-finger');
  place(finger, shaft, 0, 0);
  place(finger, fold, 0, 4.76, -6);
  place(finger, fold, 0, 8.46, 3, .82, .85);
  pad(finger, light, -.07, 1.93, .9, 2.36, .39);
  const back = group('back-finger');
  place(back, shaft, 0, 0);
  place(back, nail, 0, 9.73, 1, 1.13, 1.08);
  // The back of a joint has a raised head with fine arcs of loose skin.
  // Keep deep flexion folds on the palm side.
  const knuckle = group('knuckle');
  pad(knuckle, shade, -.28, .36, 1.58, 1.12, .44);
  pad(knuckle, flush, -.32, -.14, 1.63, 1.36, .41);
  pad(knuckle, light, .15, -.22, 1.33, .96, .84);
  crease(knuckle, 'M-.84 .21Q-.54 .4 -.18 .35M-.38 -.54Q-.01 -.66 .42 -.51M-.59 .41Q-.23 .64 .39 .53M.08 .39Q.43 .35 .72 .17', .052, .33);
  crease(knuckle, 'M-.92 -.16Q-.58 -.42 -.18 -.35M.18 -.32Q.41 -.35 .57 -.22M-.39 .09Q-.16 .21 .2 .15M-.42 .7Q-.32 .8 .05 .77', .045, .29);
  place(back, knuckle, 0, 4.52, -4);
  place(back, knuckle, 0, 7.77, 6, .81, .73);
  const thumb = gradient('linearGradient', 'folded-thumb', { x1:.16, y1:.94, x2:.82, y2:.26 }, [
    [0,'var(--hero-skin-shadow)'], [.28,'var(--mars-hand-tone)'], [.53,'var(--hero-skin-highlight-soft)'],
    [.82,'var(--mars-hand-tone)',.34], [1,'var(--hero-skin-shadow)',0],
  ]);
  return { light, shade, flush, skin, finger, back, nail, fold, shaft, pores, thumb, knuckle };
}

// Coordinates of the four finger roots with their individual splay,
// breadth and foreshortening. Follow the natural arch across the knuckles.
const extended = [[-4.91, 12.1, 2, .93, .754], [-1.97, 13, -1.2, 1.02, .95], [1.11, 13.47, -.16, 1.1, 1.01], [4.18, 12.83, -7.5, 1.03, .91]];
const relaxed = [[-4.25, 12.35, 7, .9, .74], [-1.88, 13.1, 3, .95, .89], [.56, 13.2, -.6, 1.06, .97], [2.96, 12.5, -8, .99, .85]];

function dorsal(layer, art, resting) {
  for (const [x, y, angle, width, length] of resting ? relaxed : extended) {
    // The tendons fan out from a narrower wrist toward the knuckles.
    const tilt = -x * 3.7;
    pad(layer, art.shade, x * .72 - .71, 7.8, 1.19, 5.93, .32, tilt);
    pad(layer, art.light, x * .72, 7.6, .78, 4.84, .42, tilt);
    place(layer, art.back, x, y, angle, width, length);
    place(layer, art.knuckle, x, y - .67, x * 3, width * 1.2, length * 1.27);
    pad(layer, art.shade, x + 1.29, y + .79, .84, 2.04, .41, angle);
  }
  pad(layer, art.flush, -3.48, 10.5, 4.54, 3.23, .21);
  pad(layer, art.light, 4.27, 6.56, 1.88, 5.18, .47, -23);
  if (resting) place(layer, art.back, 5.3, 7.8, -8, .88, .63);
  else {
    pad(layer, art.shade, 5.88, 10.66, 1.4, 2.8, .66, -24);
    pad(layer, art.light, 5.97, 7.68, 1.33, 4.71, .74, -25);
    place(layer, art.knuckle, 7.12, 9.11, -28, 1.19, 1.12);
    place(layer, art.knuckle, 8.99, 11.68, -22, 1.04, .98);
    place(layer, art.nail, 10.32, 13.88, -24, .92, 1.13);
  }
}

function palm(layer, art, pointing) {
  pad(layer, art.shade, .7, 6.3, 2.9, 5.2, .5, -21);
  pad(layer, art.light, -3.35, 5.78, 2.51, 5.88, .52, 9);
  pad(layer, art.flush, 4.18, 6.21, 3.1, 4.56, .39, -27);
  pad(layer, art.light, 3.79, 5.36, 2.9, 5.08, .72, -31);
  crease(layer, 'M1.3 1.9C.94 4.6 1.67 7.8 4.1 9.34M1.3 5Q1.56 6.3 2.86 7.8M1.17 3.36Q.93 4.38 .95 5.69M-1.39 5.2Q-.88 6.79 -.46 7.55');
  if (pointing) {
    crease(layer, 'M-4.7 6.77Q-2 7.79 1.39 8.19M-3.21 7.74Q-.86 8.42 .17 8.29');
    place(layer, art.finger, 4.21, 13.1, 2.4, 1.26, 1.13);
    place(layer, art.fold, 4.06, 14.2);
    // Three curled fingers reveal their nails, then the thumb crosses
    // over them. Both silhouettes sample this same uninterrupted surface.
    for (const [x, y, width] of [[-4.63, 11.54, .89], [-2.02, 11, 1.05], [.96, 10.72, 1.15]]) {
      pad(layer, art.shade, x, y - .82, 2.02, 1.96, .61);
      place(layer, art.shaft, x, y + 5, 180, width * 1.2, .51);
      pad(layer, art.light, x + .18, y + 3.17, 1.3, 2.11, .7);
      place(layer, art.nail, x, y + .37, 180, width, .78);
      place(layer, art.knuckle, x, y + 2.32 * width, x * 2, width * .86, .8);
      pad(layer, art.shade, x + 1.37, y + 2.5, .79, 3.36, .72, x * 2);
    }
    pad(layer, art.shade, 1.74, 12.26, 5.68, 1.88, .71, -21);
    pad(layer, art.shade, 2.58, 9.41, 4.59, 1.15, .8, -33);
    svg('path', {d:'M7.15 9.21C5.23 10.77 4.24 10.95 2.81 11.65Q2.44 11.97 1.81 12.02C.76 12.52 -.34 13.25 -1.23 12.65C-2.52 11.7 -1.55 10.34 -.12 9.97C2.31 9.27 3.42 7.84 5.32 5.61Q6.77 5.46 7.15 6.16Z',
      fill:art.thumb, opacity:.81}, layer);
    pad(layer, art.light, 5.66, 6.43, 2.31, 3.89, .86, -22);
    place(layer, art.knuckle, 2.37, 10.59, 64, 1.15, .95);
    place(layer, art.nail, -.32, 11.5, 65, 1.2, 1.14);
    return;
  }
  for (const [x, y, angle, width, length] of extended) {
    pad(layer, art.light, x, y - 1.02, 1.72, 2.19, .54);
    place(layer, art.finger, x, y, angle, width, length);
  }
  place(layer, art.finger, 6.1, 7.2, -31, 1.19, .78);
  crease(layer, 'M4.78 10.15C1.4 9.61 .26 9.83 -3.84 8.1M-5.26 10.78C-2.97 11.58 .45 11.36 2.37 12.7M-3.5 10.51Q-2.19 11.03 -.84 11.14M-1.97 8.17Q-1.35 8.51 .08 9.26M-4.08 11.29Q-3.15 11.29 -2.32 12');
}

export function detailHands(figure, paint) {
  figure.handSurfaces = silhouettes();
  const art = anatomy(paint);
  // Paint is shared across arms and clipped by the rig's original hand
  // paths. No new work at pose time, including for a replay or a seek.
  for (const pose of ['rest', 'back', 'palm', 'point']) {
    const layer = svg('pattern', { id: paint.prefix + pose, patternUnits: 'userSpaceOnUse',
      x: -8, y: -6, width: 21, height: 34, viewBox: '-8 -6 21 34' }, paint.defs);
    svg('rect', { x: -8, y: -6, width: 21, height: 34, fill: art.skin }, layer);
    pad(layer, art.shade, 0, -.32, 8.1, 4.8, .59);
    if (pose === 'palm' || pose === 'point') palm(layer, art, pose === 'point');
    else dorsal(layer, art, pose === 'rest');
    svg('rect', { x: -8, y: -6, width: 21, height: 34, fill: 'url(#' + art.pores.id + ')' }, layer);
    figure.style.setProperty('--mars-' + pose, 'url(#' + layer.id + ')');
  }
  // At a full bend the outer edge of the wrist projects past the cuff.
  // Continue the skin around the joint and underneath the sleeve.
  for (const hand of figure.querySelectorAll('.oc-hand')) {
    hand.prepend(svg('path', { d: 'M-4.4 .2C-4.4 -5.8 4.4 -5.8 4.4 .2Z', class: 'oc-skin' }));
  }
}
