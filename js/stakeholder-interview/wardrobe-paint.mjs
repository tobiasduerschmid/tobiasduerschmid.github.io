// Soft cloth painted without blur filters, for the costumes' interview-size detail
// (wardrobe-fleece.mjs, wardrobe-flight-jacket.mjs). All coordinates are in the cast's rest
// pose. The actor owns the transforms, joint clips, hand shapes and moving shadows.
export const svg = (tag, attributes, parent) => window.SongKit.svg(tag, attributes, parent);
export const MIRROR = 'translate(160 0) scale(-1 1)';
// The scene's own light, as the lighting rig names it (wardrobe.mjs), for the edges that face it.
export const SCENE_LIGHT = 'var(--oc-scene-light, var(--oc-cloth-light))';

/**
 * A cloth's grain at this size: light and dark specks over the cloth's own colour, drawn once on
 * a canvas and repeating without a seam. `blur` softens single pixels into tufts; `streak`
 * draws them out along one diagonal, as the wales of a twill run. Each is cached by its recipe.
 */
const grains = new Map();
function grain(recipe) {
  const key = JSON.stringify(recipe);
  if (grains.has(key)) return grains.get(key);
  let { seed, blur = 2, streak = 0, spread = 2.6, light, dark, size = 64 } = recipe;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const fine = Float32Array.from({ length: size * size }, random);
  // Average over neighbours, wrapping round the edges so the tile meets itself.
  const average = (field, offsets) => field.map((_, i) => {
    const x = i % size, y = (i - x) / size;
    let sum = 0;
    for (const [dx, dy] of offsets) sum += field[((y + dy + size) % size) * size + (x + dx + size) % size];
    return sum / offsets.length;
  });
  const box = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => [dx, dy]));
  const along = Array.from({ length: 2 * streak + 1 }, (_, k) => [k - streak, k - streak]);
  let field = fine;
  for (let i = 0; i < blur; i++) field = average(field, box);
  if (streak) field = average(field, along);
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  field.forEach((value, i) => {
    // Averaging narrows the spread. Stretch it back before mixing in a little fine grain.
    const v = Math.min(1, Math.max(0, .5 + spread * (value - .5) + .3 * (fine[i] - .5)));
    const [r, g, b, alpha] = v > .5 ? light : dark;
    image.data.set([r, g, b, alpha * Math.abs(v - .5)], 4 * i);
  });
  context.putImageData(image, 0, 0);
  grains.set(key, canvas.toDataURL());
  return grains.get(key);
}

/** A cloth's weave (materials in wardrobe.mjs): its grain, one tile every `size` units, turned by `transform`. */
export function grainWeave(recipe, size, transform) {
  return { size, transform, draw: pattern => svg('image', { href: grain(recipe), width: size, height: size, preserveAspectRatio: 'none' }, pattern) };
}

// Two feathered lobes give a raised ridge and the hollow beneath it. They
// taper in both directions, even on a moving joint, without a blur filter.
export function lobe(layer, fill, x, y, rx, ry, angle, opacity) {
  svg('ellipse', { cx: x, cy: y, rx, ry, fill, opacity, transform: 'rotate(' + angle + ' ' + x + ' ' + y + ')' }, layer);
}

export function drape(layer, paint, folds) {
  for (const [x, y, length, depth, angle, opacity] of folds) {
    const direction = angle * Math.PI / 180;
    lobe(layer, paint.shadow, x, y, length, depth, angle, opacity);
    lobe(layer, paint.shine, x + depth * Math.sin(direction), y - depth * Math.cos(direction),
      length * .87, depth * .8, angle, opacity * .57);
  }
}

/**
 * A soft brush stroke along a curve from a, bending towards c, to b: a lens that tapers to
 * points at both ends, laid down in nested layers so its edges fade without a blur filter.
 */
export function brush(layer, fill, [ax, ay], [cx, cy], [bx, by], width, opacity) {
  const at = (t) => [(1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t * t * bx, (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t * t * by];
  const along = (t) => [2 * (1 - t) * (cx - ax) + 2 * t * (bx - cx), 2 * (1 - t) * (cy - ay) + 2 * t * (by - cy)];
  for (const [share, alpha] of [[1, .18], [.76, .2], [.52, .24], [.28, .28]]) {
    const left = [], right = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const [x, y] = at(t);
      const [tx, ty] = along(t);
      const half = width * share * Math.sin(Math.PI * t) ** .5 / 2 / Math.hypot(tx, ty);
      left.push((x - ty * half).toFixed(2) + ' ' + (y + tx * half).toFixed(2));
      right.unshift((x + ty * half).toFixed(2) + ' ' + (y - tx * half).toFixed(2));
    }
    svg('path', { d: 'M' + left.concat(right).join(' L') + 'Z', fill, opacity: (opacity * alpha).toFixed(3) }, layer);
  }
}

// A fold of soft cloth, a rounded tube: its hollow in shade, and the ridge beside it in
// light, `lift` units to the hollow's left as it runs from a to b.
export function softFold(layer, [a, c, b], width, opacity, lift = width * .55) {
  brush(layer, 'var(--oc-occlusion)', a, c, b, width, opacity);
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const n = Math.hypot(dx, dy);
  const shift = ([x, y]) => [x + dy / n * lift, y - dx / n * lift];
  brush(layer, 'var(--oc-cloth-light)', shift(a), shift(c), shift(b), width * .9, opacity * .45);
}

/**
 * The cloth's light and its weave over a part of the garment, in a layer just above it. The
 * light is the one over the whole front (materials in wardrobe.mjs), so a pocket or a hem is
 * lit as the body around it is, not as an object of its own.
 */
export function detailing(surface, paint) {
  const layer = svg('g');
  surface.after(layer);
  const d = surface.getAttribute('d');
  svg('path', { d, fill: paint.front }, layer);
  svg('path', { d, fill: paint.weave }, layer);
  return layer;
}

// A seam's furrow and the fine light on its raised edge; soft fleece takes both more gently,
// and a slit (shine 0) has no raised edge at all.
export function seam(path, paint, strength = 1, shine = strength) {
  const d = path.getAttribute('d');
  path.before(svg('path', { d, stroke: paint.shade, 'stroke-width': 1.65, 'stroke-opacity': .22 * strength, fill: 'none' }));
  if (!shine) return;
  path.after(svg('path', { d, stroke: paint.glint, 'stroke-width': .26, 'stroke-opacity': .48 * shine,
    transform: 'translate(-.32 -.25)', fill: 'none' }));
}

/** Lay rib knit over a cuff or hem, in its own frame so the ribs turn with it. */
export function ribbed(part, paint) {
  part.parentNode.insertBefore(svg('path', { d: part.getAttribute('d'), fill: paint.rib }), part.nextSibling);
}

/** Shade deepening from y0 to y1 (opacity `half` halfway, `full` at the end), for light from above. */
export function falloff(paint, part, y0, y1, half, full) {
  return paint.gradient('linearGradient', 'falloff-' + part, { gradientUnits: 'userSpaceOnUse', x1: 0, y1: y0, x2: 0, y2: y1 },
    [[0, paint.shade, 0], [.5, paint.shade, half], [1, paint.shade, full]]);
}

/** The torso's broad pools of light and shade, turned towards the key light without mirroring seams or insignia. */
export function broadLight(layer, paint, fromRight) {
  lobe(layer, paint.shadow, 81, 82, 19, 12, 5, .84);
  const light = svg('g', fromRight ? { transform: MIRROR } : {}, layer);
  lobe(light, paint.shine, 60, 86, 17, 5, -27, .68);
  lobe(light, paint.shine, 99, 85, 13, 2.4, 27, .43);
  lobe(light, paint.shine, 69, 102, 14, 18, -6, .34);
  lobe(light, paint.shadow, 92, 137, 21, 23, 8, .47);
}

/** The torso's detail layer, clipped as the costume clips its own contact shadows (including the cut at the waist). */
export function torsoLayer(figure, paint) {
  const layer = detailing(figure.querySelector('.oc-top'), paint);
  const contact = figure.querySelector('.oc-contact-shadow');
  layer.setAttribute('clip-path', contact.parentNode.getAttribute('clip-path'));
  return layer;
}

// A set-in sleeve's round: light on the shoulder's head and down the arm's outer half, shade
// along its inner side from the shoulder seam to the elbow. As `lobe` arguments, by part.
export const SET_IN_SLEEVE = {
  upper: [['shine', 107, 94, 8, 13, -27, .23], ['shadow', 101, 96, 8, 16, -23, .36],
    ['shadow', 102, 112, 6, 24, -10, .58], ['shine', 109, 114, 5, 26, -6, .23]],
  fore: [['shine', 111, 152, 4, 18, -2, .32], ['shadow', 105, 153, 3, 16, -4, .47]],
};

/** The upper sleeve's and forearm's artwork, drawn once in defs; each arm's moving fold groups show it (insertSleeveArt). */
export function sleeveArt(paint, round = SET_IN_SLEEVE) {
  const art = {};
  for (const part of ['upper', 'fore']) {
    art[part] = svg('g', { id: paint.id(part) }, paint.defs);
    for (const [fill, ...shape] of round[part]) lobe(art[part], paint[fill], ...shape);
  }
  return art;
}

/**
 * Show the sleeve artwork on both arms, and the `lit` artwork only on the arm on the picture's
 * `lit.side` ('left' or 'right'), the one facing the key light. Both the back and front passes
 * use the same upper-arm artwork: it goes into the existing moving fold groups, so all detail
 * stays inside the elbow and sleeve clips through foreshortening and crossed arms. A continuous
 * weave runs through the bend, including the exposed outer elbow between the two rotating
 * sections of the sleeve.
 */
export function insertSleeveArt(figure, paint, art, lit) {
  for (const surface of figure.querySelectorAll('.oc-sleeve + g[clip-path]')) {
    surface.prepend(svg('rect', { x: 12, y: 4, width: 188, height: 183, fill: paint.weave }));
  }
  const parts = { [window.OperaCast.SLEEVE_FOLDS]: 'upper', [window.OperaCast.FORE_SLEEVE_FOLDS]: 'fore' };
  for (const fold of figure.querySelectorAll('.oc-sleeve-fold')) {
    const part = parts[fold.getAttribute('d')];
    if (!part) continue;
    fold.before(svg('use', { href: '#' + art[part].id }));
    const side = fold.closest('[data-side]')?.dataset.side;
    if (lit?.[part] && side === lit.side) fold.before(svg('use', { href: '#' + lit[part].id }));
  }
}
