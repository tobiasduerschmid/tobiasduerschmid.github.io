/*
 * Illustrations for the User Stories video narration (window.UserStoriesArt),
 * placed, posed, and revealed by user-stories-kit.js (art, person) and styled
 * by css/video-narration-user-stories-art.css.
 *
 * Each function draws one finished picture: NAME(parent, options) appends
 * one <svg class="usa-art usa-NAME" viewBox="0 0 W H" aria-hidden="true">
 * to `parent`, which the caller sizes to the viewBox (UserStoriesArt.SIZES),
 * and returns it. Paint is by class only, with fixed colors that are the
 * same in both modes (paper objects that carry their own contrast); only
 * cast shadows and the people's outer outline (pale on the dark wall)
 * follow the mode. States are classes on the root (is-...),
 * each a still pose, so the seekable timeline can show any moment; moving
 * parts are groups with a CSS pivot. There is no text in the art (the kit
 * writes words as HTML beside or over it), and no ids, gradients, filters,
 * clip paths, or masks, because the lesson notes copy the stage once per cue
 * and print it as vector art. Shapes of one paint in one part share a path.
 *
 * The cast are three people and a stand-in, drawn on one skeleton in a
 * three-quarter view facing right (the kit mirrors them to face left):
 *   owner   the student who lost an item: coral hoodie, jeans, dark ponytail
 *   finder  the student who found an item: green T-shirt, khakis, a purple
 *           backpack on both shoulders, headphones around the neck, a watch
 *   desk    the desk worker: blue cardigan over a shirt, glasses, short gray
 *           beard, a yellow lanyard with a staff badge
 *   anyone  "a user": the same body in plain gray, with no face or hair
 * A person is two copies of one rig of nested joint groups: an ink pass that
 * draws every part's silhouette as a thick dark line, under a fill pass that
 * paints the parts with fine inner lines. The silhouette of the whole body
 * therefore has one clean outline however the joints turn, and each joint is
 * round on both sides so a bent elbow or knee stays closed. A pose is a set
 * of joint rotations in the stylesheet, plus which hand shape, face, and
 * prop each pose shows; there is one drawing per person, never a redraw.
 */
(function () {
  'use strict';

  const { svg } = window.SongKit;
  const art = (window.UserStoriesArt = window.UserStoriesArt || {});

  // ---------------------------------------------------------------- path helpers

  const num = (value) => String(Math.round(value * 100) / 100);
  const pt = (x, y) => `${num(x)} ${num(y)}`;
  const rad = (degrees) => (degrees * Math.PI) / 180;

  /** Polygon (or open polyline) through [x, y] points. */
  const poly = (points, closed = true) => `M${points.map(([x, y]) => pt(x, y)).join(' L')}${closed ? ' Z' : ''}`;

  /** Straight segment. */
  const line = (x1, y1, x2, y2) => `M${pt(x1, y1)} L${pt(x2, y2)}`;

  /** Ellipse as two arcs, optionally turned by `rot` degrees. */
  function ellipse(cx, cy, rx, ry, rot = 0) {
    const dx = rx * Math.cos(rad(rot));
    const dy = rx * Math.sin(rad(rot));
    const arcTo = (x, y) => `A${num(rx)} ${num(ry)} ${num(rot)} 1 0 ${pt(x, y)}`;
    return `M${pt(cx - dx, cy - dy)} ${arcTo(cx + dx, cy + dy)} ${arcTo(cx - dx, cy - dy)} Z`;
  }

  const circle = (cx, cy, r) => ellipse(cx, cy, r, r);

  /** Open arc from angle a0 to a1 (degrees; 0 = east, 90 = south, growing angles turn clockwise). */
  function arc(cx, cy, rx, a0, a1, ry = rx) {
    const at = (a) => pt(cx + rx * Math.cos(rad(a)), cy + ry * Math.sin(rad(a)));
    return `M${at(a0)} A${num(rx)} ${num(ry)} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${at(a1)}`;
  }

  /** Rectangle with rounded corners. */
  function roundRect(x, y, w, h, r) {
    const a = `A${num(r)} ${num(r)} 0 0 1`;
    return `M${pt(x + r, y)} L${pt(x + w - r, y)} ${a} ${pt(x + w, y + r)} L${pt(x + w, y + h - r)} ${a} ${pt(x + w - r, y + h)} ` +
      `L${pt(x + r, y + h)} ${a} ${pt(x, y + h - r)} L${pt(x, y + r)} ${a} ${pt(x + r, y)} Z`;
  }

  /** Smooth (Catmull-Rom) curve through points. */
  function smooth(points, closed = true) {
    const count = points.length;
    const at = (i) => (closed ? points[(i + count) % count] : points[Math.max(0, Math.min(count - 1, i))]);
    let d = `M${pt(...points[0])}`;
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      d += ` C${pt(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)} ` +
        `${pt(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)} ${pt(p2[0], p2[1])}`;
    }
    return d + (closed ? ' Z' : '');
  }

  /** Maps points by scale, then a turn of `rot` degrees, then a shift; `mirror` = -1 flips x first. */
  function mapper(tx, ty, rot = 0, scale = 1, mirror = 1) {
    const cos = Math.cos(rad(rot));
    const sin = Math.sin(rad(rot));
    return ([x, y]) => [tx + scale * (mirror * x * cos - y * sin), ty + scale * (mirror * x * sin + y * cos)];
  }

  /**
   * A limb part from (x, y0) down to (x, y1), half as wide as w0 at the top
   * and w1 at the bottom, with a round cap at each end centered on the joint,
   * so the part can turn about either end without a notch. Returns the
   * outline and its two long edges (the caps are left to the ink pass).
   */
  function limb(x, y0, y1, w0, w1) {
    const fill = `M${pt(x - w0, y0)} L${pt(x - w1, y1)} A${num(w1)} ${num(w1)} 0 0 0 ${pt(x + w1, y1)} ` +
      `L${pt(x + w0, y0)} A${num(w0)} ${num(w0)} 0 0 0 ${pt(x - w0, y0)} Z`;
    return { fill, edges: `${line(x - w0, y0, x - w1, y1)} ${line(x + w0, y0, x + w1, y1)}` };
  }

  /** The strip between two horizontal cuts of a limb part (a cuff, a hem). */
  function band(x, y0, y1, w0, w1, wy0, wy1) {
    const at = (y) => w0 + ((w1 - w0) * (y - y0)) / (y1 - y0);
    return poly([[x - at(wy0), wy0], [x + at(wy0), wy0], [x + at(wy1), wy1], [x - at(wy1), wy1]]);
  }

  /**
   * Collects path data and writes it in the order given, one <path> per run
   * of the same paint (so a paint used again higher up starts a new path).
   * A paint may carry extra classes after a space (a variant shown only in
   * some poses: "usa-c-skin usa-v usa-v-near-fist").
   */
  function painter(parent) {
    const runs = [];
    return {
      add(paint, ...parts) {
        const d = parts.filter(Boolean);
        if (!d.length) return;
        const last = runs[runs.length - 1];
        if (last && last[0] === paint) last[1].push(...d);
        else runs.push([paint, d]);
      },
      flush() {
        runs.forEach(([paint, parts]) => svg('path', { d: parts.join(' '), class: paint }, parent));
        runs.length = 0;
      },
    };
  }

  const group = (parent, className) => svg('g', { class: className }, parent);

  function root(parent, name, [w, h], extra = '') {
    return svg('svg', { viewBox: `0 0 ${w} ${h}`, class: `usa-art usa-${name}${extra ? ` ${extra}` : ''}`, 'aria-hidden': 'true' }, parent);
  }

  art.SIZES = {
    person: [120, 260], idCard: [160, 100], backpack: [140, 150], lostBox: [220, 170], desk: [300, 130],
    item: [48, 48], footprints: [90, 50], lens: [200, 200], gavel: [140, 120], reportCard: [110, 140],
    stopwatch: [120, 140], chain: [120, 40], binder: [150, 170], door: [110, 190], trash: [90, 120],
    signpost: [60, 150],
  };

  // ================================================================ people

  /*
   * The skeleton, in the 120 x 260 box, with every limb hanging straight
   * down (the rest pose the parts are drawn in). The figure faces right in
   * three-quarter view: the near side (the person's right) is on the left.
   * The joint pivots are repeated in the stylesheet's transform-origins.
   */
  const SK = {
    ground: 254,
    neck: [59, 46],
    shoulder: { near: [42, 63], far: [77, 63] },
    elbow: 107,
    wrist: 144,
    hip: { near: [48, 130], far: [68, 130] },
    knee: 190,
    ankle: 244,
  };

  // ---------------------------------------------------------------- hands

  /*
   * Hand shapes in hand-local coordinates: the origin is the wrist, the
   * fingers point along +y, and +x is the thumb side (the front of a
   * hanging hand in this view). Each returns the silhouette, the lines drawn
   * inside it, and the point a held object sits at.
   */
  const HANDS = {
    // A hanging hand seen from the side, fingers loosely together, thumb in front.
    relaxed: () => ({
      fill: smooth([[-3.3, -0.6], [-3.9, 4.6], [-3.7, 9.6], [-2.8, 12.9], [-0.9, 15.1], [1.3, 14.8], [2.5, 12.3],
        [2.9, 10], [4.1, 10.1], [5, 8.7], [4.9, 6.3], [4.1, 3.4], [3.4, -0.6]]),
      lines: 'M2.9 10 Q3 7.6 2.4 5.6 M-1.6 11.8 Q0 13.2 1.4 12.6',
    }),
    // A loose fist (running): curled fingers to the front, thumb across them.
    fist: () => ({
      fill: smooth([[-3.4, -0.6], [-4.2, 4], [-4.3, 8], [-3.4, 10.9], [-0.8, 12.2], [2.4, 11.7], [4.3, 9.3], [4.7, 5.9],
        [4.2, 2.6], [3.4, -0.6]]),
      lines: 'M1 7.2 Q3 7.4 4.5 6.6 M0.6 9.6 Q2.6 10 4.1 9.3 M3.9 3.2 Q2.1 4.2 1.2 6.8',
    }),
    // A flat hand, fingers together and straight (patting, lying on the head).
    flat: () => ({
      fill: smooth([[-3.2, -0.6], [-3.7, 5], [-3.6, 11], [-3, 14.8], [-1.4, 16.8], [0.9, 16.8], [2.7, 15], [3.4, 11],
        [3.5, 8.6], [4.6, 7.8], [4.9, 5], [4.1, 2.4], [3.3, -0.6]]),
      lines: 'M3.4 8.6 Q3.4 6.6 2.6 5 M-1.1 10.2 L-1.2 15.8 M1.1 10.2 L1.2 15.6',
    }),
    // A hand pinching a small card between the thumb and the side of the index.
    pinch: () => ({
      fill: smooth([[-3.4, -0.6], [-4.2, 4.2], [-4, 8.4], [-2.6, 11.2], [0, 11.8], [1.6, 13.6], [3.4, 13.8], [4.6, 12],
        [4.8, 8.6], [5.4, 6], [4.4, 2.4], [3.4, -0.6]]),
      lines: 'M0 11.8 Q1.6 10.4 2.2 8.2 M-2.4 8.4 Q-0.6 9.6 1.2 9',
      grip: [2.6, 12.6],
    }),
    // An open hand turned palm up, the fingers out and the thumb raised.
    palmUp: () => ({
      fill: smooth([[-3.3, -0.6], [-3.7, 4.8], [-3.5, 10.4], [-2.6, 14.2], [-1, 15.8], [1, 15.4], [2.2, 12.6], [3, 8.8],
        [5.4, 7.6], [7.4, 6.2], [7.2, 4.8], [5, 4.6], [3.6, 2.2], [3.3, -0.6]]),
      lines: 'M3 8.8 Q2 6.6 2.4 4.4 M-1.4 7 Q0.4 9.6 0 13',
    }),
    // A hand closed round a phone's lower half.
    grip: () => ({
      fill: smooth([[-3.4, -0.6], [-4.3, 4], [-4.4, 8.4], [-3.4, 11.4], [-0.6, 12.6], [2.6, 12], [4.6, 9.4], [5, 6],
        [4.4, 2.6], [3.4, -0.6]]),
      lines: 'M1.4 6.4 Q3.4 6.6 4.8 5.8 M0.8 9.2 Q2.8 9.6 4.4 8.8',
      grip: [0.4, 6],
    }),
  };

  // ---------------------------------------------------------------- the cast

  /*
   * What each person wears, as parameters of the shared body: the widths of
   * the sleeve and trouser parts, where the sleeves and hems end, and which
   * hand shapes and faces each side needs across the person's poses (a
   * pose shows one of each; the stylesheet picks it). `farFront` adds a
   * copy of the far arm in front of the body, with the listed hand shapes,
   * for a pose whose far hand reaches round the front (the owner patting
   * her pocket).
   */
  const CAST = {
    owner: {
      arm: { upper: [7, 5.8], fore: [5.8, 4.8], cuff: 133, sleeve: 'long' },
      leg: { thigh: [10.6, 7.6], shin: [7.6, 6.2], hem: 238 },
      hands: { near: ['relaxed', 'flat', 'fist', 'grip'], far: ['relaxed', 'flat', 'fist'] },
      faces: ['calm', 'worried', 'happy', 'effort'],
      hem: 129,
      farFront: ['flat'],
    },
    finder: {
      arm: { upper: [5.4, 4.7], fore: [4.7, 3.5], sleeveEnd: 86, sleeve: 'short' },
      leg: { thigh: [10.8, 7.8], shin: [7.8, 6.6], hem: 236 },
      hands: { near: ['relaxed', 'fist'], far: ['pinch'] },
      faces: ['calm', 'hurried'],
      hem: 126,
    },
    desk: {
      arm: { upper: [7.4, 6], fore: [6, 5], cuff: 134, sleeve: 'long' },
      leg: { thigh: [11.2, 8], shin: [8, 6.9], hem: 240 },
      hands: { near: ['relaxed', 'pinch', 'palmUp'], far: ['relaxed', 'palmUp'] },
      faces: ['calm', 'unsure'],
      hem: 136,
    },
    anyone: {
      arm: { upper: [6.4, 5.3], fore: [5.3, 3.8], sleeve: 'plain' },
      leg: { thigh: [10.2, 7.2], shin: [7.2, 5.4], hem: 0 },
      hands: { near: ['relaxed'], far: ['relaxed'] },
      faces: [],
      hem: 0,
    },
  };

  /**
   * One rig part: a joint group (or a plain part when `joint` is empty)
   * with its silhouette for the ink pass, its paints for the fill pass, and
   * the parts that hang from it.
   */
  const part = (joint, kids = []) => ({ joint, back: [], paint: painterless(), kids, under: [] });

  /** A paint list that records [paint, data] pairs until the rig is built. */
  function painterless() {
    const items = [];
    return { items, add: (paint, ...parts) => items.push([paint, parts.filter(Boolean).join(' ')]) };
  }

  /** Builds one pass of the rig into `parent`: 'back' draws silhouettes, 'paint' the fills. */
  function buildPass(parent, node, pass) {
    let host = node.joint ? group(parent, `usa-j usa-j-${node.joint}${node.layer ? ` ${node.layer}` : ''}`) : parent;
    // A part may be drawn at another scale (the heads, a little larger than life).
    if (node.transform) host = svg('g', { transform: node.transform }, host);
    node.under.forEach((kid) => buildPass(host, kid, pass));
    if (pass === 'back') {
      const P = painter(host);
      node.back.forEach(([d, variant]) => P.add(`usa-back${variant ? ` ${variant}` : ''}`, d));
      P.flush();
    } else {
      const P = painter(host);
      node.paint.items.forEach(([paint, d]) => P.add(paint, d));
      P.flush();
    }
    node.kids.forEach((kid) => buildPass(host, kid, pass));
    return host;
  }

  // ---------------------------------------------------------------- arms

  /** The upper arm of `side`: sleeve or skin from the shoulder to the elbow. */
  function upperArm(who, side) {
    const { arm } = CAST[who];
    const [x, y] = SK.shoulder[side];
    const node = part(`arm-${side}`);
    const shape = limb(x, y, SK.elbow, ...arm.upper);
    if (arm.sleeve === 'short') {
      // A T-shirt sleeve over a bare upper arm.
      const hem = `M${pt(x - 7, arm.sleeveEnd)} Q${pt(x, arm.sleeveEnd + 2.2)} ${pt(x + 7, arm.sleeveEnd)}`;
      const sleeveFill = `M${pt(x - 7.6, y)} L${pt(x - 7, arm.sleeveEnd)} Q${pt(x, arm.sleeveEnd + 2.2)} ${pt(x + 7, arm.sleeveEnd)} ` +
        `L${pt(x + 7.6, y)} A7.6 7.6 0 0 0 ${pt(x - 7.6, y)} Z`;
      node.back.push([shape.fill], [sleeveFill]);
      node.paint.add('usa-c-skin', shape.fill);
      node.paint.add('usa-c-skin-shade', poly([[x + 1.6, arm.sleeveEnd], [x + arm.upper[0], arm.sleeveEnd], [x + arm.upper[1], SK.elbow], [x + 1.4, SK.elbow]]));
      node.paint.add('usa-ink-fine', shape.edges);
      node.paint.add('usa-c-top', sleeveFill);
      node.paint.add('usa-c-top-shade', `M${pt(x + 2.6, y + 4)} L${pt(x + 7.4, y + 4)} L${pt(x + 7, arm.sleeveEnd)} Q${pt(x + 5, arm.sleeveEnd + 0.9)} ${pt(x + 2.4, arm.sleeveEnd + 1.2)} Z`);
      node.paint.add('usa-ink-fine', `${line(x - 7.6, y, x - 7, arm.sleeveEnd)} ${line(x + 7.6, y, x + 7, arm.sleeveEnd)} ${hem}`);
      return node;
    }
    node.back.push([shape.fill]);
    const cloth = arm.sleeve === 'plain' ? 'usa-c-skin' : 'usa-c-top';
    node.paint.add(cloth, shape.fill);
    node.paint.add(`${cloth}-shade`, poly([[x + 1.8, y + 2], [x + arm.upper[0], y], [x + arm.upper[1], SK.elbow], [x + 1.6, SK.elbow]]));
    if (arm.sleeve !== 'plain') node.paint.add('usa-c-top-fold', `M${pt(x - 3, SK.elbow - 9)} Q${pt(x, SK.elbow - 7)} ${pt(x + 2, SK.elbow - 10)}`);
    node.paint.add('usa-ink-fine', shape.edges);
    return node;
  }

  /** The forearm of `side` (sleeve, cuff, wrist), with its hand group. */
  function foreArm(who, side, kinds) {
    const { arm } = CAST[who];
    const x = SK.shoulder[side][0];
    const node = part(`fore-${side}`);
    if (arm.sleeve === 'long') {
      const sleeve = limb(x, SK.elbow, arm.cuff + 5, arm.fore[0], arm.fore[1]);
      const wrist = limb(x, arm.cuff + 2, SK.wrist, 3.3, 3.2);
      node.back.push([sleeve.fill], [wrist.fill]);
      node.paint.add('usa-c-skin', wrist.fill);
      node.paint.add('usa-ink-fine', wrist.edges);
      node.paint.add('usa-c-top', sleeve.fill);
      node.paint.add('usa-c-top-shade', poly([[x + 1.4, SK.elbow], [x + arm.fore[0], SK.elbow], [x + arm.fore[1], arm.cuff + 5], [x + 1.2, arm.cuff + 5]]));
      node.paint.add('usa-c-cuff', band(x, SK.elbow, arm.cuff + 5, arm.fore[0], arm.fore[1], arm.cuff, arm.cuff + 5) +
        arc(x, arm.cuff + 5, arm.fore[1], 0, 180));
      node.paint.add('usa-ink-fine', `${sleeve.edges} ${line(x - arm.fore[1], arm.cuff, x + arm.fore[1], arm.cuff)}`);
    } else {
      const shape = limb(x, SK.elbow, SK.wrist, ...arm.fore);
      node.back.push([shape.fill]);
      node.paint.add('usa-c-skin', shape.fill);
      node.paint.add('usa-c-skin-shade', poly([[x + 1.2, SK.elbow], [x + arm.fore[0], SK.elbow], [x + arm.fore[1], SK.wrist], [x + 1, SK.wrist]]));
      node.paint.add('usa-ink-fine', shape.edges);
    }
    if (who === 'finder' && side === 'near') watch(node, x);
    node.kids.push(hand(who, side, kinds));
    return node;
  }

  /** The finder's wristwatch, on the near wrist: a band and a round face on top of the wrist. */
  function watch(node, x) {
    const y = SK.wrist - 6;
    node.paint.add('usa-watch-band', roundRect(x - 4.2, y - 2.4, 8.4, 4.8, 1.6));
    node.paint.add('usa-watch-face', circle(x + 1.4, y, 2.6));
    node.paint.add('usa-ink-fine', `${roundRect(x - 4.2, y - 2.4, 8.4, 4.8, 1.6)} ${circle(x + 1.4, y, 2.6)} M${pt(x + 1.4, y)} L${pt(x + 1.4, y - 1.6)} M${pt(x + 1.4, y)} L${pt(x + 2.5, y + 0.4)}`);
  }

  /** The hand group at the wrist of `side`: every hand shape this person needs, one shown per pose. */
  function hand(who, side, kinds) {
    const x = SK.shoulder[side][0];
    const node = part(`hand-${side}`);
    for (const kind of kinds) {
      const shape = HANDS[kind]();
      // The near hand turned palm up points its fingers the other way, so its thumb flips to the other edge.
      const map = mapper(x, SK.wrist, 0, 1, kind === 'palmUp' && side === 'near' ? -1 : 1);
      const moved = (d) => movePath(d, map);
      const variant = `usa-v usa-v-${side}-${kind}`;
      node.back.push([moved(shape.fill), variant]);
      node.paint.add(`usa-c-skin ${variant}`, moved(shape.fill));
      node.paint.add(`usa-c-skin-line ${variant}`, moved(shape.lines));
      node.paint.add(`usa-ink-fine ${variant}`, moved(shape.fill));
      if (kind === 'pinch') heldCard(node, map(shape.grip), side, variant, who === 'finder', who === 'desk' ? 1.5 : 1);
      if (kind === 'grip') heldPhone(node, map(shape.grip), side, variant);
    }
    return node;
  }

  /**
   * A small ID card held at `grip`, in its own group (card-<side>) so a pose
   * can keep it upright. Its face is a group of its own (cardface-<side>,
   * pivot at the card's center) so a pose can turn the card's picture the
   * right way up without moving it out of the fingers; `scale` enlarges the
   * card about the grip. The thumb lies on the card's front.
   */
  function heldCard(node, [gx, gy], side, variant, bandFar, scale = 1) {
    const card = part(`card-${side}`);
    card.layer = variant;
    const face = part(`cardface-${side}`);
    if (scale !== 1) face.transform = `matrix(${scale} 0 0 ${scale} ${num(gx * (1 - scale))} ${num(gy * (1 - scale))})`;
    const body = roundRect(gx - 4, gy - 1.5, 21, 14, 1.8);
    face.back.push([body]);
    face.paint.add('usa-card-paper', body);
    // The colored band runs along the edge that is on top when the card is shown: by the fingers, or (bandFar) away from them.
    const band = bandFar
      ? `M${pt(gx - 4, gy + 8.4)} L${pt(gx + 17, gy + 8.4)} L${pt(gx + 17, gy + 10.7)} A1.8 1.8 0 0 1 ${pt(gx + 15.2, gy + 12.5)} L${pt(gx - 2.2, gy + 12.5)} A1.8 1.8 0 0 1 ${pt(gx - 4, gy + 10.7)} Z`
      : `M${pt(gx - 2.2, gy - 1.5)} L${pt(gx + 15.2, gy - 1.5)} A1.8 1.8 0 0 1 ${pt(gx + 17, gy + 0.3)} L${pt(gx + 17, gy + 2.6)} L${pt(gx - 4, gy + 2.6)} L${pt(gx - 4, gy + 0.3)} A1.8 1.8 0 0 1 ${pt(gx - 2.2, gy - 1.5)} Z`;
    const top = bandFar ? gy - 1.5 : gy + 2.6;
    face.paint.add('usa-card-band', band);
    face.paint.add('usa-card-photo', roundRect(gx + 9.6, top + 1.6, 5.6, 6, 0.8));
    face.paint.add('usa-card-rule', `${line(gx + 1.8, top + 2.8, gx + 7.6, top + 2.8)} ${line(gx + 1.8, top + 5.8, gx + 6.4, top + 5.8)}`);
    face.paint.add('usa-ink-fine', body);
    card.under.push(face);
    card.paint.add('usa-c-skin', ellipse(gx + 0.4, gy + 1.4, 2.4, 3.2, -20));
    card.paint.add('usa-ink-fine', arc(gx + 0.4, gy + 1.4, 2.4, -110, 150, 3.2));
    node.kids.push(card);
  }

  /** A phone held upright in a closed hand: the back of the case faces us. */
  function heldPhone(node, [gx, gy], side, variant) {
    const phone = part(`phone-${side}`);
    phone.layer = variant;
    const body = roundRect(gx - 4.8, gy - 17, 9.6, 21, 2);
    phone.back.push([body]);
    phone.paint.add('usa-phone-case', body);
    phone.paint.add('usa-phone-edge', roundRect(gx + 2.2, gy - 16.2, 1.8, 19.4, 0.9));
    phone.paint.add('usa-phone-lens', circle(gx - 1.8, gy - 13.4, 1.2));
    phone.paint.add('usa-ink-fine', body);
    node.under.push(phone);
  }

  // ---------------------------------------------------------------- legs

  /** The thigh of `side` (trousers from the hip to the knee) with its shin. */
  function thigh(who, side) {
    const { leg } = CAST[who];
    const [x, y] = SK.hip[side];
    const node = part(`thigh-${side}`, [shin(who, side)]);
    const shape = limb(x, y, SK.knee, ...leg.thigh);
    const cloth = 'usa-c-pants';
    node.back.push([shape.fill]);
    node.paint.add(cloth, shape.fill);
    node.paint.add(`${cloth}-shade`, poly([[x + 3, y + 6], [x + leg.thigh[0], y], [x + leg.thigh[1], SK.knee], [x + 2.4, SK.knee]]));
    node.paint.add(`${cloth}-light`, `M${pt(x - leg.thigh[0] + 2.6, y + 14)} L${pt(x - leg.thigh[1] + 2.2, SK.knee - 10)}`);
    node.paint.add('usa-ink-fine', shape.edges);
    return node;
  }

  /** The shin of `side`: trouser leg down to the hem, ankle, and shoe. */
  function shin(who, side) {
    const { leg } = CAST[who];
    const x = SK.hip[side][0];
    const node = part(`shin-${side}`);
    const hem = leg.hem || SK.ankle;
    const shape = limb(x, SK.knee, hem, ...leg.shin);
    node.back.push([shape.fill]);
    // The shoe sits under the trouser hem: heel at the back (left), toe to the front (right).
    const a = SK.ankle;
    const g = SK.ground;
    const shoe = `M${pt(x - 6.4, a - 4)} C${pt(x - 8.2, a + 1)} ${pt(x - 7.6, g - 4)} ${pt(x - 7, g - 1.6)} ` +
      `L${pt(x - 6.6, g)} L${pt(x + 15.4, g)} C${pt(x + 18.4, g)} ${pt(x + 18.6, g - 4.6)} ${pt(x + 16.4, g - 6.4)} ` +
      `C${pt(x + 13.6, g - 8.6)} ${pt(x + 9.6, g - 10)} ${pt(x + 6.4, a - 3.6)} C${pt(x + 3.6, a - 6.4)} ${pt(x - 2.6, a - 6.6)} ${pt(x - 6.4, a - 4)} Z`;
    const sole = `M${pt(x - 7.3, g - 3.4)} L${pt(x - 6.6, g)} L${pt(x + 15.4, g)} C${pt(x + 17.6, g)} ${pt(x + 18.4, g - 1.8)} ${pt(x + 18, g - 3.4)} Z`;
    node.back.push([shoe]);
    if (who !== 'anyone') {
      const ankle = limb(x, hem - 4, a - 2, 4, 4);
      node.paint.add('usa-c-skin', who === 'desk' ? '' : ankle.fill);
    }
    node.paint.add('usa-c-shoe', shoe);
    node.paint.add('usa-c-shoe-shade', `M${pt(x + 4, g - 3.4)} L${pt(x + 18, g - 3.4)} C${pt(x + 18.4, g - 5)} ${pt(x + 17.6, g - 6)} ${pt(x + 16.4, g - 6.4)} C${pt(x + 12, g - 8.4)} ${pt(x + 8, g - 7)} ${pt(x + 4, g - 3.4)} Z`);
    node.paint.add('usa-c-sole', sole);
    if (who !== 'anyone') node.paint.add('usa-c-shoe-line', `M${pt(x + 4.6, a - 3)} L${pt(x + 7.4, a + 0.4)} M${pt(x + 7.4, a - 4.6)} L${pt(x + 10, a - 1.2)} M${pt(x - 6.2, g - 9.6)} Q${pt(x - 1, g - 8.4)} ${pt(x + 1.6, g - 4)}`);
    node.paint.add('usa-ink-fine', `${shoe} M${pt(x - 7.3, g - 3.4)} L${pt(x + 18, g - 3.4)}`);
    const cloth = 'usa-c-pants';
    node.paint.add(cloth, shape.fill);
    node.paint.add(`${cloth}-shade`, poly([[x + 2.4, SK.knee], [x + leg.shin[0], SK.knee], [x + leg.shin[1], hem], [x + 2, hem]]));
    if (who === 'owner') node.paint.add('usa-c-pants-light', band(x, SK.knee, hem, ...leg.shin, hem - 3.4, hem - 2));
    node.paint.add('usa-ink-fine', `${shape.edges} ${who === 'anyone' ? '' : arc(x, hem, leg.shin[1], 0, 180)}`);
    return node;
  }

  /** Moves absolute path data made of M, L, C, Q, Z (as the hands are) point by point. */
  function movePath(d, map) {
    const tokens = d.match(/[MLCQZ]|-?[\d.]+(?:e-?\d+)?/g) || [];
    const sizes = { M: 1, L: 1, Q: 2, C: 3 };
    let out = '';
    let i = 0;
    let command = 'M';
    while (i < tokens.length) {
      if (/[MLCQZ]/.test(tokens[i])) {
        command = tokens[i++];
        if (command === 'Z') { out += 'Z '; continue; }
      }
      const points = [];
      for (let k = 0; k < sizes[command]; k++, i += 2) points.push(pt(...map([Number(tokens[i]), Number(tokens[i + 1])])));
      out += `${command}${points.join(' ')} `;
    }
    return out.trim();
  }

  // ---------------------------------------------------------------- torso

  // The torso outline every top follows, from the back of the neck round the near shoulder, down the back,
  // along the hem at `hem`, up the front, and over the far shoulder.
  function torsoOutline(hem, slim = 0) {
    const s = slim;
    return `M53 50 C47 52 ${pt(40 + s, 54)} ${pt(36.5 + s, 58)} C${pt(33 + s, 62)} ${pt(32.5 + s, 68)} ${pt(33 + s, 76)} ` +
      `C${pt(33.5 + s, 90)} ${pt(35 + s, 104)} ${pt(35 + s, 116)} L${pt(34.8 + s, hem)} Q${pt(58, hem + 2.6)} ${pt(80.8 - s, hem)} ` +
      `L${pt(80.6 - s, 116)} C${pt(80.4 - s, 106)} ${pt(79.6 - s, 98)} ${pt(81 - s, 88)} C${pt(82 - s, 78)} ${pt(81.6 - s, 68)} ${pt(79 - s, 61)} ` +
      `C${pt(76.5 - s, 56)} 71 53 66 51 Z`;
  }

  const NECK = 'M53.6 36 L54 53 Q59 55.6 64.6 52.4 L64.4 36 Z';
  const NECK_SHADE = 'M54 42 Q59 47.4 64.4 43.6 L64.4 38 L54 38 Z';
  const PELVIS = 'M35 118 L80.6 118 L80.8 134 Q80 139.6 73 140.6 L61 141.2 Q58.2 143.4 55.4 141.2 L43.6 140.6 Q35.6 139.8 35 134 Z';

  /** The shared shading of a top: the front plane in shade, a light edge on the near shoulder. */
  function topShading(T, hem, slim = 0) {
    T.add('usa-c-top-shade', `M${pt(72, 58)} C${pt(77 - slim, 62)} ${pt(80 - slim, 70)} ${pt(79.6 - slim, 86)} C${pt(78.6 - slim, 98)} ${pt(79.6 - slim, 110)} ` +
      `${pt(80.7 - slim, hem)} Q${pt(77, hem + 0.8)} ${pt(74, hem + 1.1)} C${pt(75, 108)} ${pt(74, 92)} ${pt(75.4, 80)} C${pt(76, 70)} ${pt(75, 64)} ${pt(72, 58)} Z`);
    T.add('usa-c-top-light', `M${pt(37.6 + slim, 60)} C${pt(41 + slim, 56.6)} 46 55 50.4 53.8 L49.8 56.6 C${pt(45.4, 57.8)} ${pt(41.4 + slim, 59.8)} ${pt(39.2 + slim, 63.6)} Z`);
  }

  /** The torso of `who`: neck, the top of the trousers, and the clothes, all in one plain part. */
  function torso(who) {
    const node = part('');
    const T = node.paint;
    const hem = CAST[who].hem;
    const outline = torsoOutline(hem || 129, who === 'finder' ? 1 : 0);
    node.back.push([NECK], [PELVIS], [outline]);
    if (who === 'owner') {
      // The hood bunched round the back of the neck, under the head.
      const hood = 'M43.4 56.6 C42.4 48.6 48 43.2 55 43 C58.6 43 61.2 45 62.6 48.4 L65.6 51.6 C61 55.8 53.6 57.6 48.6 57.8 C46.4 57.8 44.6 57.4 43.4 56.6 Z';
      node.back.push([hood]);
      T.add('usa-c-top-shade', hood);
      T.add('usa-c-top-deep', 'M47.6 52.6 C48.8 48.4 52.6 46.2 56.6 46.6 C55 48.6 54 51 54 53.6 Z');
      T.add('usa-ink-fine', hood);
    }
    T.add('usa-c-skin', NECK);
    T.add('usa-c-skin-shade', NECK_SHADE);
    T.add('usa-ink-fine', NECK);
    if (who === 'finder') {
      // Headphones round the neck: the band passes behind it.
      T.add('usa-phones-band', 'M50.4 54.6 C49.8 47.6 54.6 44.8 59.2 45 C63.8 45.2 68.6 48 68.8 54.4');
    }
    T.add('usa-c-pants', PELVIS);
    T.add('usa-c-pants-shade', 'M72 118 L80.6 118 L80.8 134 Q80 139.6 73 140.6 Z');
    T.add('usa-ink-fine', PELVIS);
    T.add('usa-c-pants-seam', 'M60.4 130 Q60.8 136 59.6 141 M70.4 129.6 Q74.2 134.6 80.6 134.2');
    T.add('usa-c-top', outline);
    topShading(T, hem || 129, who === 'finder' ? 1 : 0);
    if (who === 'owner') ownerTop(T);
    if (who === 'finder') finderTop(T);
    if (who === 'desk') deskTop(T);
    T.add('usa-ink-fine', outline);
    if (who === 'finder') finderFront(T);
    if (who === 'desk') lanyard(T);
    return node;
  }

  function ownerTop(T) {
    // Ribbed hem, kangaroo pocket, and drawstrings.
    T.add('usa-c-top-shade', 'M35 123 Q58 125.6 80.6 123 L80.8 129 Q58 131.6 34.8 129 Z');
    T.add('usa-c-top-deep', 'M53 104.6 L75.6 103.6 L77.4 121 L51.4 121.6 Z');
    T.add('usa-c-top', 'M55.8 106.4 L73.6 105.6 L74.8 119.8 L54.6 120.2 Z');
    T.add('usa-ink-fine', 'M53 104.6 L75.6 103.6 M51.4 121.6 L53 104.6 M75.6 103.6 L77.4 121 M55.8 106.4 L54.6 120.2 M73.6 105.6 L74.8 119.8');
    T.add('usa-string', 'M61.6 55.4 L60.8 72 M66.2 54.8 L67 70.4');
    T.add('usa-aglet', `${roundRect(59.6, 71, 2.4, 4, 1)} ${roundRect(65.8, 69.4, 2.4, 4, 1)}`);
  }

  function finderTop(T) {
    // Crew-neck collar.
    T.add('usa-c-top-deep', 'M53.4 50.8 Q59.6 56.4 65.8 51.8 L65 50 Q59.4 54.2 54.2 49.4 Z');
    T.add('usa-c-top-fold', 'M50 96 Q56 99 62 97.4 M66 110 Q71 112 76 110');
  }

  function finderFront(T) {
    // Backpack straps over both shoulders, with their sliders, and the headphone cups on the collarbones.
    const near = 'M40.6 57.4 C44.6 64 46.2 80 45.8 101 L51.4 101 C51.6 80 50.2 64 47 55.8 Z';
    const far = 'M72.4 55.6 C75.6 64 76.8 80 76.2 98 L80.4 97.4 C81.2 80 79.6 66 76.8 57 Z';
    T.add('usa-pack-strap', near + far);
    T.add('usa-pack-strap-light', 'M42.4 58.6 C45.6 64.6 47 78 46.8 98 L47.8 98 C48 78 46.8 65 43.8 57.6 Z');
    T.add('usa-pack-buckle', `${roundRect(44.8, 86, 7.6, 4.6, 1.2)} ${roundRect(75.2, 84, 6, 4.4, 1.2)}`);
    T.add('usa-ink-fine', `${near} ${far} ${roundRect(44.8, 86, 7.6, 4.6, 1.2)} ${roundRect(75.2, 84, 6, 4.4, 1.2)}`);
    const nearCup = ellipse(52.2, 55.2, 4.4, 5.4, 16);
    const farCup = ellipse(68.4, 55.4, 3.4, 5, -14);
    T.add('usa-phones-cup', nearCup + farCup);
    T.add('usa-phones-pad', `${ellipse(53.6, 54.4, 2.2, 3.6, 16)} ${ellipse(67.4, 54.8, 1.6, 3.2, -14)}`);
    T.add('usa-ink-fine', nearCup + farCup);
  }

  function deskTop(T) {
    // An open cardigan over a pale shirt: the shirt shows down the front, with its collar points.
    T.add('usa-shirt', 'M56.6 51 L66.4 51.2 L71.4 72 L71.2 137 L63.6 137.6 L62.4 72 Z');
    T.add('usa-shirt-shade', 'M66.4 51.2 L71.4 72 L71.2 137 L68.6 137.2 L68.4 74 Z');
    T.add('usa-shirt', 'M55.4 49.8 L60.6 58.6 L62.8 52.4 Z M67.2 50.6 L64 58.6 L70.2 54 Z');
    T.add('usa-ink-fine', 'M55.4 49.8 L60.6 58.6 L62.8 52.4 M67.2 50.6 L64 58.6 L70.2 54 M62.4 72 L63.6 137.6 M71.4 72 L71.2 137');
    T.add('usa-c-top-deep', 'M35.4 130 Q58 132.6 80.6 130 L80.8 136 Q58 138.6 34.8 136 Z');
    T.add('usa-c-top-fold', 'M64.6 117 L71 117 M40 114 Q44 116 47 114');
    T.add('usa-button', `${circle(73.6, 84, 1.3)} ${circle(73.4, 98, 1.3)} ${circle(73.4, 112, 1.3)}`);
  }

  function lanyard(T) {
    // A yellow lanyard from behind the neck to a clip, and the staff badge it holds.
    T.add('usa-lanyard', 'M55.2 51.6 L62.8 86.4 L64.8 86.4 L60 52.6 Z M66.6 51.4 L64.8 86.4 L66.4 86.2 L68.6 52.4 Z');
    T.add('usa-ink-fine', 'M55.2 51.6 L62.8 86.4 M60 52.6 L64.8 86.4 M66.6 51.4 L64.8 86.4 M68.6 52.4 L66.4 86.2');
    T.add('usa-badge-clip', roundRect(62.2, 85, 4.4, 4.4, 1));
    T.add('usa-badge', roundRect(57.4, 88.4, 14, 18.6, 1.8));
    T.add('usa-badge-band', 'M59.2 88.4 L69.6 88.4 A1.8 1.8 0 0 1 71.4 90.2 L71.4 93 L57.4 93 L57.4 90.2 A1.8 1.8 0 0 1 59.2 88.4 Z');
    T.add('usa-badge-photo', roundRect(60, 95.2, 5.2, 6, 0.8));
    T.add('usa-badge-rule', `${line(60, 104, 68.8, 104)} ${line(66.6, 97, 69, 97)} ${line(66.6, 100, 69, 100)}`);
    T.add('usa-ink-fine', `${roundRect(57.4, 88.4, 14, 18.6, 1.8)} ${roundRect(62.2, 85, 4.4, 4.4, 1)}`);
  }

  /** The finder's backpack, seen past the back: drawn before the torso, so only its back half shows. */
  function backpackPart() {
    const node = part('');
    const body = 'M46 57 C31 56 24.6 62.4 23.6 71 L22.2 112 C22 119 25.8 122.6 32 122.6 L46 122.6 Z';
    const pocket = 'M23.2 90 L22.6 112.6 C22.6 116.8 25.4 119 29.6 119 L36 119 L36 90 Z';
    node.back.push([body], ['M30.4 61 Q31.4 52.6 39 54.2 L39.4 57 Q33.8 56.4 33.6 61.4 Z']);
    node.paint.add('usa-pack', body);
    node.paint.add('usa-pack-shade', pocket);
    node.paint.add('usa-pack-light', 'M27.2 68.6 C28.6 63.4 32.4 60.6 37 60 C33.2 62.4 30.8 66.2 30 70.4 Z');
    node.paint.add('usa-pack-strap', 'M30.4 61 Q31.4 52.6 39 54.2 L39.4 57 Q33.8 56.4 33.6 61.4 Z');
    node.paint.add('usa-pack-zip', 'M24 86 L36 86');
    node.paint.add('usa-ink-fine', `${body} ${pocket} M30.4 61 Q31.4 52.6 39 54.2 L39.4 57 Q33.8 56.4 33.6 61.4 Z`);
    return node;
  }

  // ---------------------------------------------------------------- head

  const FACE = 'M58 7 C66 7 73 11 75.2 18 C76 21 76 23 76.4 25 L78.2 29.4 Q77.6 31 75.4 31.2 ' +
    'C75.6 33.6 75.4 36.4 73.8 39.4 C72 42.6 68.6 44.4 65 44.4 C61 44.4 57.2 42 54.2 38.6 ' +
    'C51.6 36 49 33 47 29.6 C43.8 25 42.6 19 44.6 14 C47 9 52 7 58 7 Z';
  const EAR = 'M52.6 23.4 C49.6 22.2 47.4 24.2 47.6 27.8 C47.8 31.2 49.8 33.2 52.8 32.4 Z';
  const HEAD_SCALE = 1.08;
  const EYES = { near: [63, 25.6], far: [71.9, 25.5] };

  /** The face's features for one expression, as [paint, data] pairs. */
  const FACES = {
    calm: {
      brows: 'M59.8 20.2 Q62.6 18.8 65.6 19.8 M69.6 19.7 Q71.9 18.9 74 19.9',
      mouth: { line: 'M66.4 35.4 Q69.4 37.4 72.4 35.2' },
    },
    worried: {
      brows: 'M59.8 19.6 Q62.8 19.4 65.6 17.4 M69.4 17.4 Q71.8 18.6 73.8 19.8',
      mouth: { fill: 'M66.8 37.6 Q69.4 34.6 72 37.4 Q69.4 36.6 66.8 37.6 Z' },
      drop: 'M44.6 13.6 Q46.6 17 45.2 18.6 Q43.6 19.4 43 17.6 Q43 15.8 44.6 13.6 Z',
    },
    happy: {
      eyes: 'M60.8 26.2 Q63 23.2 65.2 26 M70.2 26 Q71.9 23.4 73.6 25.8',
      brows: 'M59.8 19.4 Q62.6 17.8 65.6 18.8 M69.6 18.6 Q71.9 17.8 74 18.8',
      mouth: { fill: 'M65.8 34.2 Q69.6 35 73.2 33.8 Q72.6 39.4 69.2 39.4 Q66.6 39.4 65.8 34.2 Z', tongue: 'M67.4 37.8 Q69.4 36.6 71.4 37.8 Q70.6 39.2 69.2 39.2 Q68 39.2 67.4 37.8 Z' },
    },
    effort: {
      brows: 'M59.8 18.8 Q62.8 19.2 65.6 20.8 M69.6 20.8 Q71.9 19.4 74 19',
      mouth: { fill: ellipse(69.4, 36.6, 1.9, 2.2) },
    },
    hurried: {
      look: [0.2, 1],
      brows: 'M59.8 19.2 Q62.6 17.8 65.6 18.6 M69.6 18.4 Q71.9 17.8 74 18.8',
      mouth: { line: 'M66.8 36.4 Q69.4 35.8 71.8 36.2' },
    },
    unsure: {
      brows: 'M59.6 18.4 Q62.4 15.6 65.6 17.2 M69.6 19.8 Q71.9 19.4 74 20.2',
      mouth: { line: 'M66.4 36.4 Q68.2 35.2 69.6 36.4 Q71 37.4 72.4 36' },
    },
  };

  /** Eyes, brows, nose, and mouth for each expression this person needs, one shown per pose. */
  function face(H, who) {
    H.add('usa-c-skin-line', 'M76 26 Q77.4 29 75.6 30.4 M51.6 26 Q49.6 26.4 49.8 28.4 Q50.4 30 51.8 30.2');
    H.add('usa-blush', `${ellipse(63.4, 31.4, 2.8, 1.6)} ${ellipse(73.2, 31.4, 1.6, 1.4)}`);
    for (const name of CAST[who].faces) {
      const look = FACES[name];
      const variant = `usa-v usa-v-face-${name}`;
      const [dx, dy] = look.look || [0, 0];
      if (look.eyes) H.add(`usa-face-line ${variant}`, look.eyes);
      else {
        H.add(`usa-eye ${variant}`, `${ellipse(EYES.near[0] + dx, EYES.near[1] + dy, 1.55, 2)} ${ellipse(EYES.far[0] + dx, EYES.far[1] + dy, 1.3, 1.9)}`);
        H.add(`usa-eye-glint ${variant}`, `${circle(EYES.near[0] + dx + 0.5, EYES.near[1] + dy - 0.7, 0.55)} ${circle(EYES.far[0] + dx + 0.4, EYES.far[1] + dy - 0.7, 0.5)}`);
      }
      H.add(`usa-face-line ${variant}`, look.brows);
      if (look.mouth.line) H.add(`usa-face-line ${variant}`, look.mouth.line);
      if (look.mouth.fill) H.add(`usa-mouth ${variant}`, look.mouth.fill);
      if (look.mouth.tongue) H.add(`usa-tongue ${variant}`, look.mouth.tongue);
      if (look.drop) H.add(`usa-sweat ${variant}`, look.drop);
    }
  }

  /** A bumpy outline through points, for short coily hair: each segment bulges outward a little. */
  function coils(points, bulge) {
    let d = `M${pt(...points[0])}`;
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (y1 - y0) / len;
      const ny = -(x1 - x0) / len;
      d += ` Q${pt((x0 + x1) / 2 - nx * bulge, (y0 + y1) / 2 - ny * bulge)} ${pt(x1, y1)}`;
    }
    return `${d} Z`;
  }

  /** The head of `who`, turning about the neck: hair behind, ear, face, features, hair in front. */
  function head(who) {
    const node = part('head');
    // Heads are drawn a little larger than life, the friendlier proportion, and they read better small.
    node.transform = `matrix(${HEAD_SCALE} 0 0 ${HEAD_SCALE} ${num(SK.neck[0] * (1 - HEAD_SCALE))} ${num(SK.neck[1] * (1 - HEAD_SCALE) + 1.6)})`;
    const H = node.paint;
    if (who === 'anyone') {
      const plain = 'M58 7 C67 7 75.4 12.6 76.4 22 C77.4 31 74 40.6 66 43.8 C58.6 46.4 50.6 41.6 46.4 34 C42 26.4 42.4 16.6 47.8 11.2 C50.6 8.4 54 7 58 7 Z';
      node.back.push([plain]);
      H.add('usa-c-skin', plain);
      H.add('usa-c-skin-shade', 'M76.4 22 C77.4 31 74 40.6 66 43.8 C60 45.8 54 43.6 49.6 38.6 C56 41.4 63.6 40.6 68.4 35.4 C72.4 31 74.4 26 76.4 22 Z');
      H.add('usa-c-skin-light', 'M49 15 C51.6 11.4 55.4 9.6 59.4 9.4 C55.8 11.2 52.8 13.6 51 17.4 Z');
      H.add('usa-ink-fine', plain);
      return node;
    }
    if (who === 'owner') {
      // A high ponytail that swings back when she runs.
      const pony = part('pony');
      const tail = 'M45.6 8.6 C39 5.8 32.2 9 30.8 17 C29.6 24 31.4 33 35.6 40.6 C36.4 42 37.8 41.4 37.4 39.8 C35.8 33 36 25.4 39.2 19.8 C40.8 17 43.6 15.6 46.2 15.2 Z';
      pony.back.push([tail]);
      pony.paint.add('usa-c-hair', tail);
      pony.paint.add('usa-c-hair-light', 'M36.4 11.4 C34 14 33 18 33.2 22.6 C34.4 18.6 36.6 15 40 13 Z');
      pony.paint.add('usa-c-hair-line', 'M38.6 13 C35.4 18 34.4 26 36 34');
      pony.paint.add('usa-ink-fine', tail);
      pony.paint.add('usa-hair-tie', ellipse(45.2, 11.8, 2, 3.4, 20));
      pony.paint.add('usa-ink-fine', ellipse(45.2, 11.8, 2, 3.4, 20));
      node.under.push(pony);
    }
    const hair = HAIR[who];
    node.back.push([FACE], [EAR], [hair.shape]);
    if (hair.beard) node.back.push([hair.beard]);
    H.add('usa-c-skin', `${EAR} ${FACE}`);
    H.add('usa-c-skin-shade', 'M76.4 25 L78.2 29.4 Q77.6 31 75.4 31.2 C75.6 33.6 75.4 36.4 73.8 39.4 C72 42.6 68.6 44.4 65 44.4 C61 44.4 57.2 42 54.2 38.6 C59.6 41.6 66 41.8 70.2 38 C73.2 35 74.2 30.4 74.4 26 Z');
    H.add('usa-ink-fine', `${FACE} ${EAR}`);
    if (hair.beard) {
      H.add('usa-c-hair', hair.beard);
      H.add('usa-c-hair-light', 'M55.6 34.6 C57.6 38 60.6 40.4 64 41.4 C60.6 41.4 57.6 39.4 55.4 36.6 Z');
      H.add('usa-ink-fine', hair.beard);
    }
    face(H, who);
    H.add('usa-c-hair', hair.shape);
    if (hair.shade) H.add('usa-c-hair-shade', hair.shade);
    H.add('usa-c-hair-light', hair.light);
    if (hair.lines) H.add('usa-c-hair-line', hair.lines);
    H.add('usa-ink-fine', hair.shape);
    if (who === 'desk') glasses(H);
    return node;
  }

  const HAIR = {
    // Long dark hair pulled back, a side-swept fringe.
    owner: {
      shape: 'M76.8 18.6 C74 14.6 69.6 12.8 64.8 13.4 C60.2 13.8 56.6 15.6 54.4 18.6 C53.2 20.4 52.8 22.4 53 24.2 ' +
        'L49.6 23.4 C47.8 23.6 46.6 25.2 46.2 27.4 L45.6 31.4 C42.6 27 41 20.6 42.2 15 C43.8 8.2 50 4 58.2 3.8 ' +
        'C66.6 3.6 73.4 7.4 76 13.2 C76.8 15 77.2 16.8 76.8 18.6 Z',
      shade: 'M53 24.2 L49.6 23.4 C47.8 23.6 46.6 25.2 46.2 27.4 L45.6 31.4 C43.4 28 42.2 24 42 20 C45 22 49 23 53 24.2 Z',
      light: 'M47.6 10.4 C51.6 6.8 57 5.6 62 6.2 C56.8 7.6 52.4 10.2 49.6 14 Z',
      lines: 'M60.6 5.2 C64 8.6 68.6 11.4 74.6 13.4 M56.8 5.4 C55 9 53.4 12.6 52.8 17',
    },
    // Short coily hair, a little fuller on top.
    finder: {
      shape: coils([[76.4, 17.4], [76.8, 12.4], [74.2, 7.6], [70.2, 4.2], [65.4, 2.4], [60, 1.8], [54.6, 2.4], [49.6, 4.4],
        [45.6, 7.8], [43, 12.4], [42.2, 17.6], [42.8, 22.8], [44.6, 27.6], [46.4, 25.2], [49.2, 23.6], [52.6, 23.4],
        [52.8, 19.4], [55.6, 16], [60, 13.8], [65.4, 13.2], [70.6, 14], [76.4, 17.4]], 1.3),
      shade: 'M52.6 23.4 L49.2 23.6 C47 24.4 45.6 26 44.6 27.6 C43.4 25 42.8 22.4 42.6 19.8 C45.6 21.8 49 22.8 52.6 23.4 Z',
      light: 'M48 9 C51 6 55 4.4 59.4 4.2 C55.4 5.8 52 8 50 11.2 Z',
      lines: 'M54 7.6 q1.2 -1.2 2.4 0 M61 6.4 q1.2 -1.2 2.4 0 M67.6 8 q1.2 -1.2 2.4 0 M47.4 15.4 q1.2 -1.2 2.4 0 M57 10.4 q1.2 -1.2 2.4 0 M64.2 10.6 q1.2 -1.2 2.4 0 M71.2 11.6 q1.2 -1.2 2.4 0 M44.8 21 q1.2 -1.2 2.4 0',
    },
    // Short gray hair with a side part, and a trimmed beard.
    desk: {
      shape: 'M76.6 17.6 C72.8 13.8 66.6 12.2 60.6 13.4 C57 14.2 54.2 16.2 53 19.2 L52.8 23.8 L49 23.8 ' +
        'C47 24.2 45.8 26 45.6 28.4 C43.6 25.4 42.6 21.4 43 17.4 C43.6 10.8 49 6 56.4 4.8 C64 3.6 71.4 6 75 11 C76.4 13 77 15.4 76.6 17.6 Z',
      shade: 'M52.8 23.8 L49 23.8 C47 24.2 45.8 26 45.6 28.4 C44.4 26.4 43.6 24.2 43.2 22 C46.4 22.8 49.6 23.4 52.8 23.8 Z',
      light: 'M47.4 11.6 C50.6 7.8 55.4 6 60.4 6 C55.6 7.6 51.8 10.4 49.6 14.2 Z',
      lines: 'M62.4 5.2 C60.6 7.6 58.6 10.6 57.6 14 M66 6.4 C69.2 8.4 72.2 11 74.2 14.2',
      beard: 'M52.8 32.4 C53.8 36.8 57.6 41.6 62.8 43.8 C66.4 45.4 70.6 44.6 73 41.6 C74.4 39.6 75 37.6 75.2 35.4 ' +
        'C72.6 36.6 70.4 36.8 68.4 37 C66.2 37.2 64.4 36.2 62.2 35.8 C59.2 35.2 57 34.4 55.6 32 C55 31 54.4 30 54 29 Z',
    },
  };

  /** The desk worker's glasses: two lenses, a bridge, and the temple arm to the ear. */
  function glasses(H) {
    const lenses = `${roundRect(59.2, 22.4, 7.8, 6.6, 2.4)} ${roundRect(69.6, 22.6, 5.8, 6.4, 2.2)}`;
    H.add('usa-glass', lenses);
    H.add('usa-glass-glint', 'M60.6 24.6 L62.2 23.4 M70.8 24.6 L72 23.6');
    H.add('usa-frame', `${lenses} M67 24.8 Q68.4 23.8 69.6 24.8 M59.2 24.6 L52.6 25.6`);
  }

  // ---------------------------------------------------------------- the rig

  /** A whole arm of `side`: upper arm, forearm, hand. `layer` marks the far arm's copy behind or in front. */
  function arm(who, side, layer, kinds = CAST[who].hands[side]) {
    const upper = upperArm(who, side);
    upper.layer = layer;
    upper.kids.push(foreArm(who, side, kinds));
    return upper;
  }

  /*
   * The rig of `who`, back to front: the far leg, the near leg, then the
   * body (which leans about the hips) holding the far arm, the backpack,
   * the torso, the head, the near arm, and (owner only) a second copy of
   * the far arm for the pose where it reaches in front of the body.
   */
  function rig(who) {
    const { hands, farFront } = CAST[who];
    // The far arm's copy in front only needs the hand shapes of the poses that bring it there.
    const behind = farFront ? hands.far.filter((kind) => !farFront.includes(kind)) : hands.far;
    const body = part('body', [arm(who, 'far', 'usa-far-back', behind)]);
    if (who === 'finder') body.kids.push(backpackPart());
    body.kids.push(torso(who), head(who), arm(who, 'near'));
    if (farFront) body.kids.push(arm(who, 'far', 'usa-far-front', farFront));
    return part('', [thigh(who, 'far'), thigh(who, 'near'), body]);
  }

  /**
   * A person of the cast, standing on the bottom of the 120 x 260 box.
   * options.who: owner, finder, desk, or anyone (the default). options.pose
   * sets the first pose class (is-<pose>): owner pat, run, stand, relieved;
   * finder stand, hurry; desk stand, hold, shrug; anyone stand. Stand is the
   * drawing's own pose, so is-stand needs no rules. Joint groups (with CSS
   * pivots): usa-j-figure, usa-j-body, usa-j-head, usa-j-pony (owner),
   * usa-j-arm-near / -far, usa-j-fore-near / -far, usa-j-hand-near / -far,
   * usa-j-thigh-near / -far, usa-j-shin-near / -far.
   */
  art.person = function person(parent, { who = 'anyone', pose = 'stand' } = {}) {
    const cast = CAST[who] ? who : 'anyone';
    const svgRoot = root(parent, 'person', art.SIZES.person, `usa-person--${cast} is-${pose}`);
    svg('path', { class: 'usa-shadow', d: ellipse(60, SK.ground, 36, 4.4) }, svgRoot);
    const figure = group(svgRoot, 'usa-j usa-j-figure');
    const tree = rig(cast);
    buildPass(group(figure, 'usa-pass usa-pass-ink'), tree, 'back');
    buildPass(group(figure, 'usa-pass usa-pass-fill'), tree, 'paint');
    return svgRoot;
  };
  // ================================================================ objects

  /** Starts a picture: its root <svg> and a painter that writes into it. */
  function canvas(parent, name, extra) {
    const svgRoot = root(parent, name, art.SIZES[name], extra);
    return { svgRoot, P: painter(svgRoot) };
  }

  /**
   * A student ID card. viewBox 0 0 160 100: a rounded cream card with a
   * teal header band, a photo with a head-and-shoulders silhouette, and
   * three ruled lines for the name and number.
   */
  art.idCard = function idCard(parent) {
    const { svgRoot, P } = canvas(parent, 'idCard');
    const card = roundRect(4, 4, 152, 92, 9);
    P.add('usa-shadow', roundRect(8, 9, 152, 92, 9));
    P.add('usa-paper', card);
    P.add('usa-paper-shade', 'M4 86 L156 86 L156 87 A9 9 0 0 1 147 96 L13 96 A9 9 0 0 1 4 87 Z');
    P.add('usa-id-band', 'M13 4 L147 4 A9 9 0 0 1 156 13 L156 28 L4 28 L4 13 A9 9 0 0 1 13 4 Z');
    P.add('usa-id-band-light', line(14, 8.4, 146, 8.4));
    P.add('usa-id-seal', circle(20, 16, 6));
    P.add('usa-id-photo', roundRect(16, 36, 40, 50, 4));
    P.add('usa-id-person', `${circle(36, 54, 8.4)} M20 86 C20 74 27 67.6 36 67.6 C45 67.6 52 74 52 86 Z`);
    P.add('usa-id-rule', `${line(68, 46, 142, 46)} ${line(68, 62, 132, 62)} ${line(68, 78, 112, 78)}`);
    P.add('usa-ink-fine', `${roundRect(16, 36, 40, 50, 4)} ${line(4, 28, 156, 28)} ${circle(20, 16, 6)}`);
    P.add('usa-ink', card);
    P.flush();
    return svgRoot;
  };

  /**
   * A backpack seen from the front. viewBox 0 0 140 150. options.open (or the
   * state is-open) shows it unzipped, its lid folded back, and nothing inside.
   */
  art.backpack = function backpack(parent, { open = false } = {}) {
    const { svgRoot, P } = canvas(parent, 'backpack', open ? 'is-open' : '');
    const body = 'M28 46 C28 22 46 12 70 12 C94 12 112 22 112 46 L115 126 C115.6 137 108 144 97 144 L43 144 C32 144 24.4 137 25 126 Z';
    const pocket = roundRect(40, 86, 60, 48, 10);
    P.add('usa-shadow', ellipse(72, 145, 52, 5.4));
    P.add('usa-pack-handle-ink usa-backpack-closed', 'M60 15 C59 1.6 81 1.6 80 15');
    P.add('usa-pack-handle usa-backpack-closed', 'M60 15 C59 1.6 81 1.6 80 15');
    P.add('usa-pack', body);
    P.add('usa-pack-shade', 'M98 16 C107 22 112 32 112 46 L115 126 C115.6 137 108 144 97 144 L92 144 C100 140 104 132 103.6 122 L101 46 C101 32 100 22 98 16 Z');
    P.add('usa-pack-light', 'M34 40 C35 28 44 19 56 16 C46 22 40.6 32 40 46 L38.4 112 L33.4 112 Z');
    P.add('usa-pack-shade', pocket);
    P.add('usa-pack-light', 'M44 92 Q70 87 96 92 L96 95 Q70 90 44 95 Z');
    P.add('usa-pack-strap', `${roundRect(30, 70, 7, 60, 3)} ${roundRect(103, 70, 7, 60, 3)}`);
    P.add('usa-pack-buckle', `${roundRect(29, 98, 9, 8, 2)} ${roundRect(102, 98, 9, 8, 2)}`);
    P.add('usa-pack-zip-line', 'M46 96 Q70 90 94 96');
    P.add('usa-pack-pull', 'M90 95 L91 104 L95 104 L94 95 Z');
    P.add('usa-ink-fine', `${pocket} ${roundRect(30, 70, 7, 60, 3)} ${roundRect(103, 70, 7, 60, 3)} M90 95 L91 104 L95 104 L94 95 Z`);
    // Closed: the zip runs over the top, with its pull.
    P.add('usa-pack-zip-line usa-backpack-closed', 'M31 58 C46 46 94 46 109 58');
    P.add('usa-pack-pull usa-backpack-closed', 'M100 51.6 L101.6 62 L105.6 61.4 L104 51 Z');
    P.add('usa-ink-fine usa-backpack-closed', 'M100 51.6 L101.6 62 L105.6 61.4 L104 51 Z');
    P.add('usa-ink usa-backpack-closed', body);
    // Open: the lid is folded back over the top, showing its pale lining and its handle, and the wide
    // mouth shows a dark, empty inside (only its far wall catches a little light).
    const lid = 'M24 60 C14 34 34 4 70 3 C106 4 126 34 116 60 C100 46 40 46 24 60 Z';
    const mouth = 'M27 62 C38 40 102 40 113 62 C102 84 38 84 27 62 Z';
    P.add('usa-pack-lining usa-backpack-open', lid);
    P.add('usa-pack-lining-seam usa-backpack-open', 'M30 54 C24 34 40 10 70 9 C100 10 116 34 110 54');
    P.add('usa-pack-inside usa-backpack-open', mouth);
    P.add('usa-pack-inside-wall usa-backpack-open', 'M33 60 C44 46 96 46 107 60 C96 54 44 54 33 60 Z');
    P.add('usa-pack-zip-line usa-backpack-open', 'M27 62 C38 84 102 84 113 62');
    P.add('usa-pack-pull usa-backpack-open', 'M113 64 L115 76 L119 75.4 L117 63.4 Z M27 64 L25 76 L21 75.4 L23 63.4 Z');
    P.add('usa-ink-fine usa-backpack-open', `${mouth} M113 64 L115 76 L119 75.4 L117 63.4 Z M27 64 L25 76 L21 75.4 L23 63.4 Z`);
    P.add('usa-ink usa-backpack-open', `${lid} M27.6 62 L25 126 C24.4 137 32 144 43 144 L97 144 C108 144 115.6 137 115 126 L112.4 62`);
    P.flush();
    return svgRoot;
  };

  // A water bottle standing on its base at the origin, 50 tall: body, cap, label and highlight, shade.
  const BOTTLE = {
    body: 'M-8 -30 L-8 -3 Q-8 0 -5 0 L5 0 Q8 0 8 -3 L8 -30 C8 -37 4 -39 4 -42 L-4 -42 C-4 -39 -8 -37 -8 -30 Z',
    cap: 'M-5 -42 L5 -42 L5 -48 Q5 -49.6 3.4 -49.6 L-3.4 -49.6 Q-5 -49.6 -5 -48 Z',
    detail: 'M-8 -24 L8 -24 L8 -14 L-8 -14 Z M-5.6 -30 L-5.6 -26 L-3.6 -26 L-3.6 -30 Z M-5.6 -12 L-5.6 -4 L-3.6 -4 L-3.6 -12 Z',
    shade: 'M3.4 -33 L3.4 -1 Q6.6 -0.4 8 -3 L8 -30 C8 -33 6.6 -35.4 5.4 -36.6 Z',
  };

  /** One bottle at (x, y), turned `rot` degrees and scaled, in paint `tint`. */
  function bottle(P, x, y, rot, tint, scale = 1) {
    bottleRow(P, [[x, y, rot, tint]], scale);
  }

  /**
   * A row of bottles [x, y, rot, tint] that barely overlap: one body path
   * per bottle (each has its own color), then the row's labels, shade, caps,
   * and ink in one path each, which keeps the box light.
   */
  function bottleRow(P, bottles, scale = 1) {
    const parts = { detail: [], shade: [], cap: [], ink: [] };
    bottles.forEach(([x, y, rot, tint]) => {
      const map = mapper(x, y, rot, scale);
      const at = (d) => movePath(d, map);
      P.add(`usa-bottle usa-tint-${tint}`, at(BOTTLE.body));
      parts.detail.push(at(BOTTLE.detail));
      parts.shade.push(at(BOTTLE.shade));
      parts.cap.push(at(BOTTLE.cap));
      parts.ink.push(at(BOTTLE.body), at(BOTTLE.cap));
    });
    P.add('usa-bottle-detail', ...parts.detail);
    P.add('usa-bottle-shade', ...parts.shade);
    P.add('usa-bottle-cap', ...parts.cap);
    P.add('usa-ink-fine', ...parts.ink);
  }

  /**
   * The lost-and-found box: an open cardboard box overflowing with water
   * bottles in many colors, an umbrella's crook handle, and a knitted scarf
   * hanging over the front. viewBox 0 0 220 170.
   */
  art.lostBox = function lostBox(parent) {
    const { svgRoot, P } = canvas(parent, 'lostBox');
    P.add('usa-shadow', ellipse(112, 163, 100, 6));
    // Flaps and the inside of the box, behind what it holds.
    P.add('usa-cardboard-light', 'M44 92 L176 92 L168 64 L52 64 Z');
    P.add('usa-cardboard', 'M30 106 L44 92 L16 74 L4 90 Z M190 106 L176 92 L204 74 L216 90 Z');
    P.add('usa-cardboard-dark', 'M44 92 L176 92 L190 106 L30 106 Z');
    P.add('usa-ink-fine', 'M44 92 L176 92 L168 64 L52 64 Z M30 106 L44 92 L16 74 L4 90 Z M190 106 L176 92 L204 74 L216 90 Z');
    // The crook of an umbrella's handle sticks up at the back right.
    P.add('usa-handle-ink', 'M176 106 L176 22 C176 8 158 7 158 19 C158 23 161 25 163 22');
    P.add('usa-handle', 'M176 106 L176 22 C176 8 158 7 158 19 C158 23 161 25 163 22');
    // Bottles heaped above the rim: a back row, a front row a little lower, and two lying across the top.
    bottleRow(P, [[45, 112, -16, 'blue'], [64, 106, -6, 'pink'], [83, 109, 8, 'green'], [102, 104, -4, 'yellow'],
      [121, 108, 6, 'violet'], [140, 105, -9, 'steel'], [158, 110, 12, 'orange']], 1.15);
    bottleRow(P, [[55, 124, 10, 'red'], [75, 121, -12, 'teal'], [95, 124, 4, 'blue'], [115, 121, -6, 'pink'],
      [135, 124, 9, 'green'], [155, 122, -14, 'yellow']], 1.15);
    bottleRow(P, [[68, 102, -76, 'violet'], [150, 104, 80, 'blue']], 1.05);
    // Front face of the box, with a strip of tape and the flute lines of the cardboard.
    const front = 'M30 106 L190 106 L190 160 L30 160 Z';
    P.add('usa-cardboard', front);
    P.add('usa-cardboard-dark', 'M174 106 L190 106 L190 160 L174 160 Z');
    P.add('usa-cardboard-light', 'M30 106 L190 106 L190 111 L30 111 Z');
    P.add('usa-tape', 'M98 106 L122 106 L122 124 L98 124 Z');
    P.add('usa-cardboard-line', 'M88 144 L130 144 M140 132 L164 132 M98 152 L118 152');
    // A knitted scarf hanging over the front edge at the left, fringe at its end.
    const scarf = 'M36 101 C42 97 56 97 62 102 L64 138 L36 140 Z';
    P.add('usa-scarf', scarf);
    P.add('usa-scarf-stripe', 'M36.5 114 L62.6 113 L62.8 118 L36.6 119 Z M36.8 127 L63.3 126 L63.5 131 L36.9 132 Z');
    P.add('usa-scarf-shade', 'M56 99 C59 99 61 100 62 102 L64 138 L58 138.4 Z');
    P.add('usa-scarf-knit', 'M43 105 L43 111 M50 104 L50 111 M57 104 L57 110 M43 121 L43 125 M50 121 L50 125 M57 120 L57 124');
    P.add('usa-ink-fine', `${scarf} M39 140 L38.4 147 M45 140 L45 148 M51 139.6 L51.4 147 M57 139.2 L57.6 146 M62.6 138.6 L64 145`);
    P.add('usa-ink', front);
    P.flush();
    return svgRoot;
  };

  /**
   * A front-desk counter seen from the front, plain enough for a person to
   * stand behind and a box to stand on (its top is y 6 to 24). viewBox 0 0 300 130.
   */
  art.desk = function desk(parent) {
    const { svgRoot, P } = canvas(parent, 'desk');
    const top = roundRect(2, 6, 296, 18, 4);
    const front = 'M12 24 L288 24 L288 126 L12 126 Z';
    P.add('usa-desk-front', front);
    const panels = [[26, 36], [112, 36], [198, 36]].map(([x, y]) => roundRect(x, y, 76, 72, 3));
    P.add('usa-desk-panel', panels.join(' '));
    P.add('usa-desk-bevel-light', [26, 112, 198].map((x) => `M${x + 1} 107 L${x + 1} 37 L${x + 75} 37`).join(' '));
    P.add('usa-desk-bevel-dark', [26, 112, 198].map((x) => `M${x + 75} 37 L${x + 75} 107 L${x + 1} 107`).join(' '));
    P.add('usa-desk-kick', 'M12 116 L288 116 L288 126 L12 126 Z');
    P.add('usa-desk-shade', 'M270 24 L288 24 L288 116 L270 116 Z');
    P.add('usa-desk-top', top);
    P.add('usa-desk-top-edge', 'M2 18 L298 18 L298 20 A4 4 0 0 1 294 24 L6 24 A4 4 0 0 1 2 20 Z');
    P.add('usa-desk-top-light', line(8, 9.6, 292, 9.6));
    P.add('usa-ink-fine', `${panels.join(' ')} M12 116 L288 116 ${line(2, 18, 298, 18)}`);
    P.add('usa-ink', `${front} ${top}`);
    P.flush();
    return svgRoot;
  };

  /** Small list icons, 48 x 48, by kind. */
  const ITEMS = {
    bottle(P) {
      bottle(P, 24, 45, 0, 'blue', 0.82);
    },
    umbrella(P) {
      const canopy = 'M5 25 C5 12.6 13.6 5 24 5 C34.4 5 43 12.6 43 25 Q38.2 21 33.5 25 Q28.8 21 24 25 Q19.2 21 14.5 25 Q9.8 21 5 25 Z';
      P.add('usa-handle-ink', 'M24 24 L24 39 C24 46 15.6 46 15.6 39.6');
      P.add('usa-handle', 'M24 24 L24 39 C24 46 15.6 46 15.6 39.6');
      P.add('usa-umbrella', canopy);
      P.add('usa-umbrella-shade', 'M24 5 C30 9 33.5 16 33.5 25 Q38.2 21 43 25 C43 12.6 34.4 5 24 5 Z');
      P.add('usa-umbrella-rib', 'M24 5 Q15 11 14.5 25 M24 5 L24 25');
      P.add('usa-ink-fine', 'M24 5 L24 1.6');
      P.add('usa-ink', canopy);
    },
    keys(P) {
      P.add('usa-ring', `${circle(16, 15, 9)} ${circle(16, 15, 6.2)}`);
      const key = (x, y, rot, paint) => {
        const map = mapper(x, y, rot);
        const head = movePath('M-6.5 0 Q-6.5 -6.5 0 -6.5 Q6.5 -6.5 6.5 0 Q6.5 6.5 0 6.5 Q-6.5 6.5 -6.5 0 Z M-2.2 -2 L2.2 -2 L2.2 2 L-2.2 2 Z', map);
        const blade = movePath('M-2.4 5 L-2.4 21 L0 23.4 L2.4 21 L2.4 19 L4.6 18 L2.4 16 L2.4 13.4 L4.8 12.2 L2.4 10.4 L2.4 5 Z', map);
        P.add(paint, `${head} ${blade}`);
        P.add('usa-ink-fine', `${head} ${blade}`);
      };
      key(23, 24, -32, 'usa-key-silver');
      key(28, 21, -62, 'usa-key-gold');
      P.add('usa-ink-fine', `${circle(16, 15, 9)} ${circle(16, 15, 6.2)}`);
    },
    earbuds(P) {
      const shell = 'M8 26 C8 15 15 10 24 10 C33 10 40 15 40 26 C40 36 33 40 24 40 C15 40 8 36 8 26 Z';
      P.add('usa-case', shell);
      P.add('usa-case-shade', 'M8 26 C8 36 15 40 24 40 C33 40 40 36 40 26 L40 24.6 C36 29 30 31 24 31 C18 31 12 29 8 24.6 Z');
      P.add('usa-case-light', 'M13.4 16.6 C16 13.6 19.6 12.4 23 12.4 C19.4 14 16.8 15.8 15.4 18.4 Z');
      P.add('usa-ink-fine', 'M8.6 22 C13 25.6 18.4 27 24 27 C29.6 27 35 25.6 39.4 22');
      P.add('usa-led', circle(24, 33.4, 1.8));
      P.add('usa-ink', shell);
    },
    card(P) {
      const card = roundRect(4, 10, 40, 28, 4);
      P.add('usa-paper', card);
      P.add('usa-id-band', 'M8 10 L40 10 A4 4 0 0 1 44 14 L44 17 L4 17 L4 14 A4 4 0 0 1 8 10 Z');
      P.add('usa-id-photo', roundRect(8, 20.4, 10, 13, 1.4));
      P.add('usa-id-person', `${circle(13, 25, 2.4)} M8.6 33.4 C8.6 30 10.6 28.6 13 28.6 C15.4 28.6 17.4 30 17.4 33.4 Z`);
      P.add('usa-id-rule-small', `${line(22, 24, 39, 24)} ${line(22, 30.4, 35, 30.4)}`);
      P.add('usa-ink', card);
    },
    photo(P) {
      const map = mapper(24, 24, -7);
      const frame = movePath('M-17 -17 L17 -17 L17 18 L-17 18 Z', map);
      const picture = movePath('M-14 -14 L14 -14 L14 10 L-14 10 Z', map);
      P.add('usa-paper', frame);
      P.add('usa-photo-sky', picture);
      P.add('usa-photo-sun', movePath('M4 -8 Q4 -11 7 -11 Q10 -11 10 -8 Q10 -5 7 -5 Q4 -5 4 -8 Z', map));
      P.add('usa-photo-hill', movePath('M-14 10 L-14 1 Q-6 -8 2 2 Q8 -3 14 3 L14 10 Z', map));
      P.add('usa-ink-fine', picture);
      P.add('usa-ink', frame);
    },
  };

  /** A small icon for a list row: options.kind is bottle, umbrella, keys, earbuds, card, or photo. viewBox 0 0 48 48. */
  art.item = function item(parent, { kind = 'bottle' } = {}) {
    const { svgRoot, P } = canvas(parent, 'item', `usa-item--${kind}`);
    (ITEMS[kind] || ITEMS.bottle)(P);
    P.flush();
    return svgRoot;
  };

  /** A pair of shoe prints side by side, toes up, like floor decals. viewBox 0 0 90 50. */
  art.footprints = function footprints(parent) {
    const { svgRoot, P } = canvas(parent, 'footprints');
    const sole = 'M0 -21.6 C7 -21.6 10.2 -15 9.8 -7 C9.6 -1 7.2 3 6.6 8 C6.2 14 7 20.6 1.6 21.6 C-3.6 22.6 -6.4 18.4 -6.4 13 C-6.4 8 -8.8 2 -9 -6 C-9.2 -15 -6.4 -21.6 0 -21.6 Z';
    const tread = 'M-6 -14 L7 -14 M-7.4 -8 L8.4 -8 M-7 -2 L7.6 -2 M-5.2 11 L5.6 11 M-5 16.4 L5 16.4';
    const prints = [[31, 25, -8, -1], [59, 25, 8, 1]];
    const parts = (d) => prints.map(([x, y, rot, flip]) => movePath(d, mapper(x, y, rot, 1, flip))).join(' ');
    P.add('usa-print', parts(sole));
    P.add('usa-print-tread', parts(tread));
    P.add('usa-ink', parts(sole));
    P.flush();
    return svgRoot;
  };

  /**
   * A large magnifying glass, handle to the lower right. The glass is empty,
   * so whatever is behind it shows through. viewBox 0 0 200 200; the glass
   * is the circle at (82, 82), radius 54.
   */
  art.lens = function lens(parent) {
    const { svgRoot, P } = canvas(parent, 'lens');
    const map = mapper(82, 82, 45);
    const at = (d) => movePath(d, map);
    const collar = at('M62 -9 L82 -9 L82 9 L62 9 Z');
    const handle = at('M80 -10.5 L146 -10.5 Q156.6 -10.5 156.6 0 Q156.6 10.5 146 10.5 L80 10.5 Z');
    P.add('usa-shadow', at('M84 -10.5 L150 -10.5 Q160.6 -10.5 160.6 0 Q160.6 10.5 150 10.5 L84 10.5 Z'));
    P.add('usa-lens-wood', handle);
    P.add('usa-lens-wood-light', at('M84 -8 L146 -8 Q152 -8 153.6 -4 L84 -4 Z'));
    P.add('usa-lens-wood-shade', at('M84 4 L153.6 4 Q152 8.4 146 8.6 L84 8.6 Z'));
    P.add('usa-lens-metal', collar);
    P.add('usa-lens-glass', circle(82, 82, 54));
    P.add('usa-lens-rim', `${circle(82, 82, 66)} ${circle(82, 82, 54)}`);
    P.add('usa-lens-rim-light', arc(82, 82, 61.6, 160, 280));
    P.add('usa-lens-rim-shade', arc(82, 82, 60, -10, 110));
    P.add('usa-lens-glint', `${arc(82, 82, 46, 196, 240)} ${arc(82, 82, 46, 248, 258)}`);
    P.add('usa-ink-fine', `${circle(82, 82, 54)} ${collar}`);
    P.add('usa-ink', `${circle(82, 82, 66)} ${handle}`);
    P.flush();
    return svgRoot;
  };

  /** A judge's gavel resting on its round sound block. viewBox 0 0 140 120. */
  art.gavel = function gavel(parent) {
    const { svgRoot, P } = canvas(parent, 'gavel');
    const blockTop = ellipse(64, 94, 48, 12);
    const blockSide = 'M16 94 L16 104 C16 111 37.6 116 64 116 C90.4 116 112 111 112 104 L112 94 C112 100.6 90.4 106 64 106 C37.6 106 16 100.6 16 94 Z';
    P.add('usa-shadow', ellipse(68, 112, 54, 7));
    P.add('usa-wood-dark', blockSide);
    P.add('usa-wood', blockTop);
    P.add('usa-wood-light', arc(64, 94, 40, 190, 260, 8.6));
    P.add('usa-ink', `${blockTop} ${blockSide}`);
    const map = mapper(52, 64, -32);
    const at = (d) => movePath(d, map);
    const handle = at('M12 -4.4 L86 -3.4 Q92 -3.4 92 0 Q92 3.4 86 3.4 L12 4.4 Z');
    const knob = at('M86 -6 Q96 -6 96 0 Q96 6 86 6 Q83 6 83 0 Q83 -6 86 -6 Z');
    const head = at('M-12 -18 Q-12 -21 -9 -21 L9 -21 Q12 -21 12 -18 L12 18 Q12 21 9 21 L-9 21 Q-12 21 -12 18 Z');
    P.add('usa-wood', `${handle} ${knob}`);
    P.add('usa-wood-light', at('M14 -3 L84 -2.2 L84 -0.6 L14 -1 Z'));
    P.add('usa-wood-dark', head);
    P.add('usa-wood', at('M-12 -11 L12 -11 L12 11 L-12 11 Z'));
    P.add('usa-wood-light', at('M-10 -10 L-6 -10 L-6 10 L-10 10 Z'));
    P.add('usa-gold', at('M-12 -15 L12 -15 L12 -11 L-12 -11 Z M-12 11 L12 11 L12 15 L-12 15 Z'));
    P.add('usa-ink-fine', at('M-12 -15 L12 -15 M-12 -11 L12 -11 M-12 11 L12 11 M-12 15 L12 15'));
    P.add('usa-ink', `${handle} ${knob} ${head}`);
    P.flush();
    return svgRoot;
  };

  /** A graded paper: a folded corner, ruled lines, and a red circled mark drawn in strokes. viewBox 0 0 110 140. */
  art.reportCard = function reportCard(parent) {
    const { svgRoot, P } = canvas(parent, 'reportCard');
    const sheet = 'M10 6 L82 6 L100 24 L100 134 L10 134 Z';
    P.add('usa-shadow', 'M14 11 L86 11 L104 29 L104 139 L14 139 Z');
    P.add('usa-paper', sheet);
    P.add('usa-paper-shade', 'M82 6 L82 24 L100 24 Z M10 128 L100 128 L100 134 L10 134 Z');
    P.add('usa-header-rule', `${line(19, 20, 52, 20)} ${line(19, 30, 44, 30)}`);
    P.add('usa-ruled', [74, 88, 102, 116].map((y) => line(19, y, 91, y)).join(' '));
    P.add('usa-grade', `${ellipse(72, 46, 17, 15, -8)} M62.6 54.4 L68.4 37.4 L74.2 54.4 M64.8 48.4 L72 48.4 M78 42 L86 42 M82 38 L82 46`);
    P.add('usa-ink-fine', 'M82 6 L82 24 L100 24');
    P.add('usa-ink', sheet);
    P.flush();
    return svgRoot;
  };

  /**
   * A stopwatch: metal case, crown, side button, white dial with ticks.
   * viewBox 0 0 120 140. Group .usa-stopwatch-hand turns about the dial's
   * center (60, 84); it is drawn pointing at twelve.
   */
  art.stopwatch = function stopwatch(parent) {
    const { svgRoot, P } = canvas(parent, 'stopwatch');
    const C = [60, 84];
    const side = movePath('M-4 -58 L4 -58 L4 -48 L-4 -48 Z', mapper(C[0], C[1], 42));
    const sideCap = movePath('M-7 -66 Q-7 -68 -5 -68 L5 -68 Q7 -68 7 -66 L7 -58 L-7 -58 Z', mapper(C[0], C[1], 42));
    const stem = 'M54 22 L66 22 L66 38 L54 38 Z';
    const crown = roundRect(45, 8, 30, 16, 4);
    P.add('usa-shadow', circle(C[0] + 4, C[1] + 5, 48));
    P.add('usa-metal-dark', `${stem} ${side}`);
    P.add('usa-metal', `${crown} ${sideCap} ${circle(C[0], C[1], 48)}`);
    P.add('usa-metal-shade', `${movePath('M48 0 Q48 48 0 48 Q-28 48 -42 26 Q-4 52 30 22 Q46 4 40 -28 Q48 -16 48 0 Z', mapper(C[0], C[1]))} M66 8 L71 8 Q75 8 75 12 L75 20 Q75 24 71 24 L66 24 Z`);
    P.add('usa-metal-light', arc(C[0], C[1], 43.6, 190, 268));
    P.add('usa-dial', circle(C[0], C[1], 38));
    P.add('usa-dial-shade', arc(C[0], C[1], 35, 20, 110));
    let major = '';
    let minor = '';
    for (let i = 0; i < 60; i += 5) {
      const a = rad(i * 6 - 90);
      const tick = (r0, r1) => `M${pt(C[0] + r0 * Math.cos(a), C[1] + r0 * Math.sin(a))} L${pt(C[0] + r1 * Math.cos(a), C[1] + r1 * Math.sin(a))}`;
      if (i % 15 === 0) major += tick(26, 34);
      else minor += tick(29, 34);
    }
    P.add('usa-tick', major);
    P.add('usa-tick-minor', minor);
    P.add('usa-ink-fine', `${circle(C[0], C[1], 38)} ${stem} ${side} ${sideCap} M52 12 L52 20 M60 12 L60 20 M68 12 L68 20`);
    P.add('usa-ink', `${circle(C[0], C[1], 48)} ${crown}`);
    P.flush();
    const hand = group(svgRoot, 'usa-stopwatch-hand');
    const needle = `M${pt(C[0], C[1] - 32)} L${pt(C[0] + 2.8, C[1])} L${pt(C[0], C[1] + 9)} L${pt(C[0] - 2.8, C[1])} Z`;
    const H = painter(hand);
    H.add('usa-needle', needle);
    H.add('usa-ink-fine', needle);
    H.flush();
    const hub = painter(svgRoot);
    hub.add('usa-hub', circle(C[0], C[1], 4.4));
    hub.add('usa-hub-light', circle(C[0] - 1.2, C[1] - 1.2, 1.4));
    hub.flush();
    return svgRoot;
  };

  /** Three steel chain links in a row, the middle one edge-on, passing over the first and under the last. viewBox 0 0 120 40. */
  art.chain = function chain(parent) {
    const { svgRoot, P } = canvas(parent, 'chain');
    const ring = (cx) => `${ellipse(cx, 20, 22, 14)} ${ellipse(cx, 20, 13.4, 6)}`;
    const side = roundRect(34, 13.6, 52, 12.8, 6.4);
    const slot = roundRect(41, 18.4, 38, 3.2, 1.6);
    P.add('usa-steel usa-even', ring(24));
    P.add('usa-steel-light', arc(24, 20, 17.8, 190, 270, 10));
    P.add('usa-steel-shade', arc(24, 20, 17.8, 30, 100, 10));
    P.add('usa-ink-fine', ring(24));
    P.add('usa-steel', side);
    P.add('usa-steel-gap', slot);
    P.add('usa-steel-light', line(40, 16.4, 80, 16.4));
    P.add('usa-ink-fine', `${side} ${slot}`);
    P.add('usa-steel usa-even', ring(96));
    P.add('usa-steel-light', arc(96, 20, 17.8, 190, 270, 10));
    P.add('usa-steel-shade', arc(96, 20, 17.8, 30, 100, 10));
    P.add('usa-ink-fine', ring(96));
    P.flush();
    return svgRoot;
  };

  /** A thick ring binder, its pages showing at the edge, with a brass padlock on its front cover. viewBox 0 0 150 170. */
  art.binder = function binder(parent) {
    const { svgRoot, P } = canvas(parent, 'binder');
    const back = roundRect(30, 16, 112, 148, 8);
    const pages = roundRect(26, 12, 110, 146, 5);
    const cover = roundRect(14, 6, 116, 152, 8);
    P.add('usa-shadow', roundRect(34, 22, 112, 146, 8));
    P.add('usa-binder-dark', back);
    P.add('usa-paper', pages);
    P.add('usa-paper-edge', [130, 134, 138, 142, 146, 150, 154].map((y) => line(122 + (y - 130) * 0.1, y, 135, y)).join(' ') +
      [40, 60, 80, 100, 120].map((y) => ` M131 ${y} L135 ${y}`).join(''));
    P.add('usa-binder', cover);
    P.add('usa-binder-dark', 'M14 14 Q14 6 22 6 L34 6 L34 158 L22 158 Q14 158 14 150 Z');
    P.add('usa-binder-light', 'M38 10 L124 10 L124 13 L38 13 Z');
    P.add('usa-paper', roundRect(18.6, 30, 11, 40, 2));
    P.add('usa-ink-fine', `${back} ${pages} M34 6 L34 158 ${roundRect(18.6, 30, 11, 40, 2)}`);
    P.add('usa-ink', cover);
    // The padlock: a steel shackle and a brass body with its keyhole.
    P.add('usa-shackle-ink', 'M70 92 L70 78 C70 64 94 64 94 78 L94 92');
    P.add('usa-shackle', 'M70 92 L70 78 C70 64 94 64 94 78 L94 92');
    const lock = roundRect(62, 88, 40, 34, 6);
    P.add('usa-gold', lock);
    P.add('usa-gold-shade', 'M92 88 L96 88 Q102 88 102 94 L102 116 Q102 122 96 122 L66 122 Q63 122 62.4 119.6 Q80 118 88 110 Q92 104 92 88 Z');
    P.add('usa-gold-light', 'M66 92 L84 92 L84 95 L66 95 Z');
    P.add('usa-keyhole', `${circle(82, 101, 4)} M79.6 103.4 L84.4 103.4 L85.6 113 L78.4 113 Z`);
    P.add('usa-ink', lock);
    P.flush();
    return svgRoot;
  };

  /** A plain door in its frame, standing ajar: warm light shows in the gap. viewBox 0 0 110 190. */
  art.door = function door(parent) {
    const { svgRoot, P } = canvas(parent, 'door');
    const frame = 'M6 4 L104 4 L104 188 L94 188 L94 14 L16 14 L16 188 L6 188 Z';
    const slab = 'M16 14 L78 21 L78 181 L16 188 Z';
    P.add('usa-door-light', 'M16 14 L94 14 L94 188 L16 188 Z');
    P.add('usa-door-glow', 'M78 21 L94 14 L94 188 L78 181 Z');
    P.add('usa-door', slab);
    P.add('usa-door-panel', 'M24 30 L70 34 L70 92 L24 94 Z M24 106 L70 104 L70 166 L24 172 Z');
    P.add('usa-door-panel-light', 'M24 30 L70 34 L70 36 L26 32 L26 94 L24 94 Z M24 106 L70 104 L70 106 L26 108 L26 172 L24 172 Z');
    P.add('usa-door-edge', 'M78 21 L81.4 21.6 L81.4 180.6 L78 181 Z');
    P.add('usa-gold', circle(70, 104, 4));
    P.add('usa-ink-fine', `M24 30 L70 34 L70 92 L24 94 Z M24 106 L70 104 L70 166 L24 172 Z ${circle(70, 104, 4)} M78 21 L81.4 21.6 L81.4 180.6 L78 181`);
    P.add('usa-ink', slab);
    P.add('usa-frame-wood', frame);
    P.add('usa-frame-wood-light', 'M6 4 L104 4 L104 8 L10 8 L10 188 L6 188 Z');
    P.add('usa-ink', frame);
    P.flush();
    return svgRoot;
  };

  /** A waste bin: a tapered metal can with ribs and a dark opening. viewBox 0 0 90 120. */
  art.trash = function trash(parent) {
    const { svgRoot, P } = canvas(parent, 'trash');
    const body = 'M10 22 L80 22 L71 112 Q70.6 116 66 116 L24 116 Q19.4 116 19 112 Z';
    const rim = roundRect(6, 14, 78, 11, 5);
    P.add('usa-shadow', ellipse(47, 116, 34, 4.6));
    P.add('usa-bin', body);
    P.add('usa-bin-shade', 'M64 25 L80 22 L71 112 Q70.6 116 66 116 L58 116 Z');
    P.add('usa-bin-light', 'M17 28 L23 28 L28 110 L24 110 Z');
    P.add('usa-bin-rib', 'M32 30 L35 108 M45 30 L45 108 M58 30 L55 108');
    P.add('usa-bin', rim);
    P.add('usa-bin-inside', 'M12 16.6 L78 16.6 Q80 16.6 80 18.6 L10 18.6 Q10 16.6 12 16.6 Z');
    P.add('usa-ink', `${body} ${rim}`);
    P.flush();
    return svgRoot;
  };

  /**
   * A post with one blank sign board, for a place's name (the kit writes it
   * over the board, which spans x 3..57 and y 8..48). viewBox 0 0 60 150.
   */
  art.signpost = function signpost(parent) {
    const { svgRoot, P } = canvas(parent, 'signpost');
    const post = 'M26 44 L34 44 L34 146 L26 146 Z';
    const board = roundRect(3, 8, 54, 40, 5);
    P.add('usa-shadow', ellipse(31, 146, 16, 3.4));
    P.add('usa-frame-wood', post);
    P.add('usa-frame-wood-light', 'M26 48 L28.6 48 L28.6 146 L26 146 Z');
    P.add('usa-ink', post);
    P.add('usa-paper', board);
    P.add('usa-paper-shade', 'M3 42 L57 42 L57 43 A5 5 0 0 1 52 48 L8 48 A5 5 0 0 1 3 43 Z');
    P.add('usa-nail', `${circle(9, 14, 1.4)} ${circle(51, 14, 1.4)}`);
    P.add('usa-ink', board);
    P.flush();
    return svgRoot;
  };
})();
