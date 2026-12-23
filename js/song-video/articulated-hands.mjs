import { castPaint } from './cast-paint.mjs';
import { handFrame, handScale } from './hand-rig.mjs';

const svg = (tag, attributes, parent) => window.SongKit.svg(tag, attributes, parent);

// A finger runs from its root through the two joints to the tip. Shared
// relief follows its axis even when the finger is folded over the palm.
function place(layer, part, x, y, angle = 0, width = 1, length = 1) {
  return svg('use', { href: '#' + part.id, transform: `translate(${x} ${y}) rotate(${angle}) scale(${width} ${length})` }, layer);
}

function pad(layer, fill, x, y, rx, ry, opacity, angle = 0) {
  return svg('ellipse', { cx: x, cy: y, rx, ry, fill, opacity, transform: `rotate(${angle} ${x} ${y})` }, layer);
}

// Fine skin folds sit in the wider, softer shadows of the joint.
function crease(layer, d, width = .086, opacity = .42) {
  svg('path', { d, fill: 'none', stroke: 'var(--oc-hand-shade, var(--hero-face-edge-ink))', 'stroke-linecap': 'round',
    'stroke-width': width * 1.4, opacity: typeof opacity === 'number' ? opacity * .66 : `calc(${opacity} * .66)` }, layer);
}

// A crease catches light on the far lip and fades to a point at either
// end. Use the same curve for the light and dark sides of the fold.
function furrow(layer, d, opacity) {
  svg('path', { d, transform:'translate(0 .115)', fill:'var(--oc-hand-rim, #ffdcad)', opacity:opacity*.64 }, layer);
  svg('path', { d, fill:'var(--oc-hand-shade, #56241b)', opacity }, layer);
}

function anatomy({ defs, prefix, id, gradient, halo }, {nailWidth = 1, nailLength = 1}, texture) {
  const group = name => svg('g', { id: id(name) }, defs);
  const shade = halo('hand-shade', 'var(--oc-hand-shade, var(--hero-face-edge-ink))');
  const light = halo('hand-light', 'var(--oc-hand-light, var(--hero-skin-highlight))');
  const inner = halo('hand-inner', 'var(--oc-hand-inner, var(--oc-hand-tone))');
  const flush = halo('hand-flush', 'var(--oc-hand-flush)');
  const rim = halo('hand-rim', 'var(--oc-hand-rim, var(--hero-skin-highlight))');
  // Break up the colour at two scales. The pattern is stable in hand
  // coordinates, so it doesn't sparkle when a recording is paused or scrubbed.
  const pores = svg('pattern', { id: id('pores'), patternUnits: 'userSpaceOnUse', width: 7, height: 7 }, defs);
  for (const [seed, color, size, density, opacity] of [
    [11, 'var(--oc-hand-flush)', .34, 48, .032], [97, 'var(--oc-hand-light, #fff4cd)', .28, 76, .042],
    [43, 'var(--oc-hand-rim, #fce3b8)', .085, 456, .057], [127, 'var(--oc-hand-shade, #401c11)', .08, 438, .035],
  ]) {
    let d = '', point = seed;
    for (let i = 0; i < density; i++) {
      point = point * 48271 % 2147483647;
      d += 'M' + (point % 700) / 100 + ' ' + (Math.floor(point / 700) % 700) / 100
        + ['l.09 .02','l.01 -.06','l.05 -.1','l.01 .02'][point%4];
    }
    svg('path', { d, fill: 'none', stroke: color, 'stroke-width': size, 'stroke-linecap': 'round', opacity }, pores);
  }
  // The whole silhouette underlies the rolling fingers. Let the palm's
  // light fall back to skin tone rather than a shadow under every tip.
  const skin = gradient('radialGradient', 'skin', { gradientUnits:'userSpaceOnUse', cx:-1.7, cy:8.2, r:10.7 }, [
    [0, 'var(--oc-hand-pad, var(--hero-skin-light))'], [.52, 'var(--oc-hand-tone)'],
    [1, 'var(--oc-hand-mid)'],
  ]);
  // Translucent nail plate over a pink bed. The darker lateral folds, pale
  // crescent at the cuticle and narrow free edge all turn with the fingertip.
  const nailBed = gradient('linearGradient', 'nail', { x1:0, y1:.58, x2:1, y2:.43 }, [
    [0, 'var(--oc-hand-mid)'], [.12, 'var(--oc-hand-flush)', .62],
    [.32, 'var(--oc-nail-bed)'], [.63, 'var(--oc-nail-bed)'],
    [.87, 'var(--oc-hand-flush)', .53], [1, 'var(--oc-hand-mid)'],
  ]);
  const nail = group('cuticle');
  nail.setAttribute('transform', 'scale(' + nailWidth + ' ' + nailLength + ')');
  pad(nail, flush, 0, -.42, 1.25, 1.48, .5);
  pad(nail, shade, -.08, -.17, 1.14, 1.26, .14);
  pad(nail, rim, .79, -.08, .2, .81, .44);
  pad(nail, shade, -.76, -.04, .18, .92, .37);
  svg('path', { d: 'M-.68 -.34C-.64 -1.14 .61 -1.19 .68 -.35Q.74 .09 .6 .57C.45 1 -.42 1.02 -.61 .57Q-.75 .18 -.68 -.34Z',
    fill: nailBed, opacity: .88 }, nail);
  furrow(nail, 'M-.68 -.23C-.74 -1.21 .64 -1.24 .68 -.32C.53 -1.08 -.57 -1 -.68 -.23Z', .2);
  crease(nail, 'M-.62 .49Q-.76 -.17 -.63 -.51M-.5 -.76Q-.22 -1 .15 -.94M.66 -.32Q.75 -.1 .64 .43', .041, .4);
  svg('path', { d: 'M-.61 .56Q-.04 .89 .6 .56C.46 .98 -.42 1.02 -.61 .56Z', fill: '#fff4e8', opacity: .43 }, nail);
  crease(nail,'M-.44 -.41L-.42 .44M-.17 -.53L-.12 .59M.14 -.62L.18 .62M.46 -.18L.43 .38',.033,.1);
  pad(nail, rim, .04, -.12, .63, .84, .26);
  pad(nail, light, -.07, -.66, .52, .19, .47);
  svg('path', { d:'M-.43 -.72Q-.09 -1.02 .42 -.7Q.03 -.43 -.43 -.72Z',
    fill:'#fff5ed', opacity:.24 }, nail);
  texture?.(nail, 'nail', 0, -.04, 1.9, 2.42);
  // A thumbnail has a broader bed and a shorter, gently sloped edge.
  // Leave the corners embedded in the skin folds as it turns into profile.
  const thumbnail = group('thumbnail');
  thumbnail.setAttribute('transform', 'scale(' + nailWidth + ' ' + nailLength + ')');
  pad(thumbnail, flush, 0, -.29, 1.1, 1.4, .42);
  pad(thumbnail, shade, 0, -.27, .98, 1.03, .25);
  svg('path',{d:'M-.79 -.43C-.68 -1.03 .59 -1.09 .78 -.4Q.87 .07 .7 .63C.56 .95 -.48 .99 -.71 .68Q-.87 .27 -.79 -.43Z',
    fill:nailBed, opacity:.84},thumbnail);
  crease(thumbnail,'M-.74 .53Q-.85 .02 -.77 -.41C-.68 -.92 .19 -1.05 .59 -.67M.75 -.46Q.89 .06 .69 .62',.061,.47);
  svg('path',{d:'M-.71 .59Q-.11 .84 .7 .56C.55 .88 -.48 .99 -.71 .59Z',fill:'#fff0df',opacity:.39},thumbnail);
  pad(thumbnail, light, .05, -.67, .61, .21, .48);
  pad(thumbnail, rim, 0, -.05, .69, .73, .29);
  svg('path',{d:'M-.5 -.64Q-.03 -1 .52 -.64Q.04 -.39 -.5 -.64Z',fill:'#fff5ed',opacity:.23},thumbnail);
  // A small reflection moves across the convex plate as the digit rolls.
  const glint = group('nail-glint');
  pad(glint, rim, 0, 0, .26, .68, .54);
  svg('path',{d:'M-.054 -.46Q.09 -.36 .045 .11L-.02 .25Q.007 -.2 -.054 -.46M-.02 .36l.035 -.05 .013 .12Z',fill:'#fffaf5',opacity:.51},glint);
  texture?.(thumbnail, 'nail', 0, -.02, 2.08, 2.15);
  const fold = group('fold');
  pad(fold, shade, -.15, -.08, 1.4, .48, .34);
  pad(fold, flush, .11, -.24, 1.22, .86, .34);
  pad(fold, light, .1, .32, .91, .29, .58);
  furrow(fold, 'M-1.02 -.19Q-.12 .12 .94 -.12Q-.31 .32 -1.02 -.19Z', .29);
  crease(fold, 'M-.89 -.38Q-.33 -.16 .28 -.25M-.14 .24Q.31 .28 .67 .14', .065, .29);
  // The back of a joint has a raised head with fine arcs of loose skin.
  // Keep deep flexion folds on the palm side.
  crease(fold,'M-.79 .51Q-.61 .52 -.4 .63 M-.41 -.46Q-.13 -.34 .11 -.39M.31 -.28L.57 -.36M.58 .25L.85 .19',.061,.24);
  const knuckle = group('knuckle');
  pad(knuckle, shade, -.4, .44, 1.53, .78, .26);
  pad(knuckle, flush, -.19, -.13, 1.63, 1.42, .36);
  pad(knuckle, light, .13, -.25, 1.06, .83, .54);
  pad(knuckle, rim, .26, -.24, .47, .22, .26, 8);
  furrow(knuckle, 'M-1.01 .07Q-.41 .46 .08 .26Q-.35 .58 -1.01 .07M-.13 -.52Q.49 -.61 .91 -.17Q.52 -.51 -.13 -.52',.3);
  crease(knuckle, 'M-.67 .58Q-.48 .62 -.35 .59M-.46 -.61Q-.16 -.74 .14 -.66M-.26 .51Q.06 .66 .43 .46M.22 .29Q.67 .32 .82 .02', .058, .25);
  crease(knuckle, 'M-.92 -.16Q-.58 -.42 -.18 -.35M.18 -.32Q.41 -.35 .57 -.22M-.39 .09Q-.16 .21 .2 .15M-.42 .7Q-.32 .8 .05 .77M-.56 -.15L-.42 -.21M.4 .09L.68 -.02', .044, 'var(--oc-hand-lines, .27)');

  // The ridges on a fingertip curve round its pad and recede at the edges.
  const pulp = group('pulp');
  pad(pulp,flush,-.23,.06,1.13,1.23,.57);
  pad(pulp,light,.23,.19,.74,.86,.63);
  pad(pulp,rim,.75,.24,.19,.7,.53,-21);
  crease(pulp,'M-.78 -.61C-.82 .08 -.59 .73 .01 .74Q.43 .77 .71 .29M-.55 -.89C-.71 -.08 -.44 .66 .05 .54Q.57 .42 .53 -.26M-.34 -.76C-.44 -.09 -.29 .43 .07 .33Q.45 .19 .28 -.57M-.11 -.56Q-.15 .08 .09 .07',.036,.145);

  texture?.(pulp, 'pad', 0, 0, 1.92, 2.46);

  // Light across a rounded digit. The cuticle and the folds sit above
  // this base, so the lighting remains continuous as they roll away.
  // The same on both sides: which side is lit is the key light's to say (relief, below).
  const around = [
    [0,'var(--oc-hand-mid)'], [.26,'var(--oc-hand-tone)'], [.5,'var(--oc-hand-pad, var(--hero-skin-light))'],
    [.74,'var(--oc-hand-tone)'], [1,'var(--oc-hand-mid)'],
  ];
  const cylinder = gradient('linearGradient','finger',{x1:0,x2:1,y1:0,y2:0},around);
  const shaft = gradient('linearGradient','shaft',{gradientUnits:'userSpaceOnUse',x1:-1.28,x2:1.28,y1:0,y2:0},around);
  // Fade the start of each rounded surface into the web. A hard cut
  // at the joint would leave a visible arc across the palm in profile.
  function fade(name, start, end) {
    const fill = gradient('linearGradient',name+'-fade',{x2:0,y2:1},[
      [start,'white',0], [start+.26*(end-start),'white',.09],
      [start+.74*(end-start),'white',.89], [end,'white',1],
    ]);
    const mask = svg('mask',{id:id(name),maskContentUnits:'objectBoundingBox'},defs);
    svg('rect',{width:1,height:1,fill},mask);
    return 'url(#'+mask.id+')';
  }
  return { light, shade, inner, flush, rim, skin, cylinder, shaft, nail, thumbnail, glint, fold, pores, knuckle, pulp, defs, prefix, texture,
    blend:fade('root',0,.34), thumbBlend:fade('saddle',.22,.62) };
}

// The key light across the hand: `x` is how far it comes from the side the thumb is on in a palm
// view (-1 to 1). Relief drawn for light from that side is mirrored to follow it, and fades as
// the light comes round to fall along the fingers, where neither side is the lit one.
function lit(relief, x) {
  relief.setAttribute('transform', x < 0 ? 'scale(-1 1)' : '');
  opacity(relief, 1.7 * Math.abs(x));
}

function palmHeel(layer, {shade, light, flush, rim}) {
  // Warm light bouncing from the pads fills the hollow of the palm.
  // Keep the heel rounded without laying dark bands over its creases.
  pad(layer, light, .1, 7.82, 7.1, 9.1, .33);
  pad(layer, flush, -3.69, 6.67, 2.85, 5.77, .24, 14);
  pad(layer, light, -3.73, 5.95, 2.44, 5.51, .62, 14);
  pad(layer, rim, -3.81, 5.65, 1.1, 3.31, .22, 10);
  pad(layer, shade, -5.91, 6.4, 1.37, 5.1, .28, 12);
  pad(layer, flush, 3.39, 5.22, 4.4, 6.8, .39, -31);
  pad(layer, light, 3.06, 4.63, 3.2, 5.22, .67, -33);
  pad(layer, light, 5.12, 6.44, 2.31, 4.74, .52, -38);
  pad(layer, rim, 2.89, 4.28, 1.58, 3.67, .33, -35);
  // The raised thumb pad turns into the hollow of the palm. Roll
  // the light off gradually so the crease sits in the shallow valley.
  pad(layer, shade, -.12, 5.85, 2.64, 3.43, .17, -22);
  pad(layer, flush, 2.61, 4.15, 1.72, 3.59, .26, -34);
  pad(layer, light, 2.49, 4.84, 1.56, 3.73, .65, -29);
  pad(layer, rim, 2.45, 5.34, .84, 2.58, .2, -34);
  pad(layer, light, -2.86, 3.85, 1.89, 3.71, .46, 19);
  furrow(layer,'M.7 2.1Q.81 4.36 1.46 5.66Q2.54 7.79 4.82 9.2Q2.51 7.99 1.32 5.79Q.72 4.34 .7 2.1Z',.18);
  furrow(layer,'M-3.78 1.13Q-.83 .69 2.72 1.21Q-.91 .86 -3.78 1.13Z',.15);
}

function palmLines(layer,{light,shade,flush}) {
  // Let the two transverse folds taper into the skin below the fingers.
  pad(layer, light, -.46, 9.62, 5.24, 1.81, .43, 12);
  pad(layer, shade, -2.7, 10.19, 3.41, .63, .16, 9);
  pad(layer, flush, 2.94, 10.43, 2.26, 1.54, .3, 14);
  pad(layer, light, 3.26, 10.64, 1.98, 1.29, .62, 13);
  pad(layer, light, -.65, 8.88, 3.12, 1.07, .37, 16);
  pad(layer, shade, .72, 8.44, 2.32, .44, .1, 22);
  furrow(layer,'M-5.46 9.77Q-4.25 10.19 -2.78 10.16Q-1.12 10.15 .26 10.9Q1.39 11.49 2.26 12.05Q1.01 11.42 .15 11.02C-1.35 10.24 -2.12 10.39 -3.19 10.31Q-4.56 10.23 -5.46 9.77Z',.21);
  furrow(layer,'M4.49 9.53Q2.41 9.29 .98 8.53C-.36 7.82 -2.27 7.22 -4.11 7.09Q-1.49 7.13 .99 8.37Q2.45 9.2 4.49 9.53Z',.2);
  crease(layer,'M-4.54 9.99Q-3.84 10.23 -3.59 10.49M-2.77 10.19Q-2.29 10.07 -1.83 10.14M.49 10.98Q1.21 11.26 1.56 11.71M-2.68 7.28Q-2.09 7.5 -1.91 7.69',.058,.18);
  crease(layer,'M.86 3.98Q.92 4.71 1.42 5.24M1.61 6.52L1.95 6.86M2.23 7.29Q2.62 7.92 3.04 8.05M-3.16 7.17L-2.21 7.08M-1.58 10.17Q-1.06 10.33 -.55 10.31',.054,.16);
  crease(layer,'M-3.76 9.91Q-3.21 10.04 -2.76 10.46M.64 8.14Q1.49 8.42 2.43 8.95',.044,.14);
}

function backLines(layer,{shade,light,flush,rim}) {
  // Veins sit beneath the skin, between the tendons.
  // The plane of the hand rounds away from the light at the outer edge.
  pad(layer,shade,5.88,7.86,3.22,9.46,.52,-9);
  pad(layer,light,-2.95,8.57,3.16,6.4,.23,14);
  pad(layer,shade,-2.73,6.81,.76,3.7,.12,18);
  pad(layer,light,-2.13,6.77,.78,3.68,.2,18);
  // A shallow hollow between the thumb extensor and the index finger.
  pad(layer,shade,-3.87,7.07,1.05,2.57,.19,21);
  pad(layer,light,-3.23,7.94,.91,2.93,.45,18);
  pad(layer,light,1.69,7.41,.71,2.76,.16,39);
  pad(layer,flush,3.81,4.07,1.39,1.82,.34,28);
  pad(layer,shade,-3.11,3.48,1.33,1.28,.29);
  pad(layer,light,-2.81,2.97,1.01,.75,.51);
  // The hollow on the thumb side of the wrist runs between two tendons.
  pad(layer,shade,-3.05,4.67,1.28,2.17,.24,32);
  pad(layer,light,-3.81,4.21,.68,3.17,.32,27);
  pad(layer,rim,-2.88,2.9,.57,.35,.3);
  pad(layer,shade,2.84,3.3,1.44,2.54,.27,-16);
  pad(layer,light,2.65,2.7,1.27,.86,.59,-9);
  // Sparse pigment breaks up the broad plane between the tendons. Keep
  // these marks off the palm and let them turn away with the dorsal skin.
  for (const [x,y,r] of [[-1.85,5.4,.19],[-1.63,5.8,.095],[2.15,9.58,.17],[.65,6.13,.12],
    [3.6,8.82,.11],[-3.84,9.6,.14],[1.7,3.5,.17],[-.23,10.01,.09]]) {
    pad(layer,shade,x,y,r,r*.87,'calc(.55 * var(--oc-hand-pigment, .24))');
  }
  crease(layer,'M-4.99 6.66Q-4.51 6.36 -4.47 5.39M-4.45 6.77L-4.11 5.97M2.94 2.14Q2.38 2.62 2.29 3.61M-1.27 2.42Q-1.79 3.02 -1.82 3.68',.05,.18);
  svg('path', {d:'M-3.8 10.4Q-3.3 8.1 -2.5 7.2T-2.4 4.6Q-2.1 6.6 -2.4 7.4T-3.8 10.4M-2.39 7.2Q-.7 7.15 -.2 5.1Q-.45 7 -2.39 7.35M-.2 5.1Q.15 3.6 -.46 1Q.31 3.52 -.2 5.1M.18 9.69Q.07 7.04 2.73 6.1Q.28 7.39 .18 9.69', fill:'#325656', opacity:'calc(.7 * var(--oc-hand-veins, .08))'}, layer);
}

const group = parent => svg('g',{},parent);
const opacity = (layer,value) => layer.setAttribute('opacity',Math.max(0,Math.min(1,value)));
const move = (layer,x,y,sx=1,sy=1) => layer.setAttribute('transform',`translate(${x} ${y}) scale(${sx} ${sy})`);

// The back of a curled digit runs from the high point of its knuckle
// to the nail. The bend shortens this surface independently of the
// finger rising above the web. Keep the contact shadow on the palm.
function curledFinger(layer, art, index) {
  const {shade,flush,light,rim} = art;
  const surface = group(layer);
  pad(surface,shade,.14,4.39,1.91,3.89,.47);
  pad(surface,shade,.11,6.55,1.47,.81,.54);
  svg('path',{d:'M-1.2 1.45C-1.18 -.38 1.14 -.46 1.24 1.4Q1.29 2.39 1.12 3.18Q1.21 3.89 1.06 4.51C1.01 5.6 1.09 6.81 .07 6.83C-1.08 6.9 -1.05 5.71 -1.1 4.53Q-1.25 3.93 -1.13 3.21Q-1.28 2.1 -1.2 1.45Z',fill:art.shaft},surface);
  pad(surface,flush,0,1.46,1.46,1.6,.46);
  pad(surface,light,0,.93,1.19,.94,.66);
  pad(surface,shade,0,2.57,1.25,.86,.21);
  pad(surface,flush,0,5.5,1.34,1.44,.41);
  const relief = group(surface);
  pad(relief,shade,-1.04,3.24,.69,3.61,.69);
  pad(relief,light,.47,2.36,.72,1.52,.56);
  pad(relief,rim,.92,1.65,.24,1.12,.46);
  pad(relief,rim,.8,4.46,.19,1.08,.42);
  const slant = [-6,-2,3,6][index];
  place(surface,art.knuckle,0,1.2,slant,1.01,.78);
  place(surface,art.knuckle,0,3.81,-slant,.92,.87);
  const folds = group(surface);
  opacity(folds,.72);
  art.texture?.(folds, 'joint', 0, 1.29, 2.4, 2.32, 3-index);
  art.texture?.(folds, 'distal', 0, 3.74, 2.13, 2.29);
  const plate = group(surface);
  place(plate,art.nail,0,0,slant,.96,.98);
  const shine = place(plate,art.glint,0,0);
  return {
    draw(folded,s) {
      opacity(surface,folded ? folded.exposure*1.76 : 0);
      if (!folded) return;
      surface.setAttribute('transform',folded.axis);
      move(plate,-.43*s,5.5,1-.52*s*s,.49+.5*folded.exposure);
      opacity(plate,folded.exposure*(1-.49*s*s));
    },
    illuminate(x) {
      lit(relief,x);
      move(shine,.29*x,-.12,.94,.81);
    },
  };
}

// The thumb edge (the index finger) is closest to the viewer through
// supination. Draw from little finger to index, each pad covering the
// next. Roll the nail away on the convex side, opposite the flexion folds.
function digit(layer, art, index, handId) {
  const {shade,light,flush} = art;
  // In profile the near finger shades the one behind it. Clip its skin to
  // the same moving contour as the silhouette, so a distant nail or crease
  // cannot show through the near pad as the fingers curl past one another.
  const contact = group(layer);
  pad(contact,shade,0,5.4,2.33,6.4,.72);
  pad(contact,shade,0,9.05,1.85,2.97,.67);
  const clip = svg('clipPath', {id:handId+'-finger-'+index}, art.defs);
  const edge = svg('path', {}, clip);
  const root = group(svg('g', {'clip-path':'url(#'+clip.id+')'}, layer));
  const shaft = svg('rect',{x:-3,y:-1.3,width:6,height:12.8,fill:art.shaft,mask:art.blend},root);
  // A finger is a rounded form: a shaded side, a lit side and a thin bright edge. Drawn here
  // for light from +x, and turned to the key light by `lit`.
  const palmarPad = pad(root, art.inner, 0, 5.51, 2.13, 6.26, 0);
  const curve = group(root);
  const relief = group(curve);
  pad(relief,shade,-1.18,2.21,1.18,4.73,.41);
  pad(relief,shade,-1.04,5.76,.82,7.06,.67);
  pad(relief,shade,-.66,3.21,.66,1.68,.19);
  pad(relief,shade,-.68,7.91,.48,1.23,.2);
  pad(relief,art.rim,.87,9.94,.29,1.02,.57,-8);
  pad(relief,art.rim,.98,6.16,.23,1.44,.48);
  pad(relief,art.rim,1.13,2.93,.21,1.71,.63,4);
  pad(relief,light,.33,2.51,.97,2.19,.59);
  pad(relief,light,.41,6.19,.85,1.81,.56);
  pad(relief,light,.53,9.55,.37,.93,.53);
  pad(relief,art.rim,.52,2.73,.22,1.48,.4);
  pad(relief,art.rim,.45,6.31,.18,1.21,.27,-3);
  crease(root,'M-.79 5.53L-.54 5.61M.48 7.81Q.74 7.82 .86 7.7', .053, .22);
  const tip = group(root);
  pad(tip,shade,.13,1.26,1.28,.77,.14);
  pad(tip,art.rim,.19,1.19,.69,.3,.36,-14);
  pad(tip,flush,-.18,.09,1.31,2.08,.46);
  pad(tip,light,.26,.48,.9,1.18,.42);
  crease(tip,'M-.81 -.15Q-.65 -.78 -.31 -.86',.053,.22);
  const pulp = group(tip);
  place(pulp,art.pulp,0,0,4-index*3);
  const joint = (width, length, angle, distal = false) => {
    const part = group(root);
    const ridge = group(part), line = group(part);
    place(ridge,art.knuckle,0,0);
    place(line,art.fold,0,0);
    art.texture?.(ridge, distal ? 'distal' : 'joint', 0, 0, 2.64, 3.65, distal ? 0 : 3-index);
    art.texture?.(line, distal ? 'crease' : 'fold', 0, 0, 2.58, 3.16, distal ? 0 : index%2);
    return (x,y,c,s,visibility) => {
      part.setAttribute('transform',`translate(${x} ${y}) rotate(${angle})`);
      opacity(part,visibility);
      move(ridge,.39*s,0,width,length);
      move(line,-.6*s,0,width,length);
      opacity(ridge,.53-.47*c);
      opacity(line,.27+.34*c);
    };
  };
  const slant = [8, 3, -3, -8][index];
  const first = joint(.94,[.82,.95,1,.9][index],slant), last = joint(.82,.72,[2,-6,1,-8][index],true);
  const back = group(tip);
  place(back,art.nail,0,0,[6,2,-1,-5][index],[.96,1,1.04,1.02][index],[1.03,1.09,1.12,1.06][index]);
  const shine = place(back, art.glint, 0, 0);
  // A metacarpal head has a broader mound and fewer lines than the
  // finger joints. The extensor tendon meets it on the wrist side.
  // The web, the knuckle mound and the tip of a fully folded finger
  // extend onto the palm, beyond the outline of the raised digit.
  const knuckle = group(layer);
  const base = group(knuckle);
  base.setAttribute('transform',`translate(0 ${[-.51,-.89,-.96,-.66][index]}) rotate(${slant})`);
  // One broad change of tone at the joint. Stacking it again on the
  // tendon and the finger root would form a dark ring around each ridge.
  pad(base,shade,-1.09,.72,1.16,1.89,.39,slant);
  pad(base,flush,-.12,-.31,2.08,2.46,.42);
  pad(base,light,.23,-.44,1.52,1.48,.56);
  pad(base,shade,-.48,-.89,1.03,.59,.16,slant);
  pad(base,art.rim,.14,-.16,.73,.52,.28,slant);
  pad(base,art.rim,.33,-.49,.62,.68,.24,slant);
  crease(base,[
    'M-.67 .06Q-.44 .36 .09 .27M-.53 .4L-.18 .55',
    'M-.87 -.21Q-.62 -.51 -.16 -.46M-.38 .38Q.17 .69 .73 .12M.51 .01L.68 -.12',
    'M-.62 -.52Q-.16 -.72 .31 -.59M-.78 .14Q-.34 .29 -.04 .18M-.23 .54Q.24 .57 .59 .25',
    'M-.71 -.27Q-.34 -.49 -.03 -.41M-.42 .14Q.12 .52 .74 .04M.31 .5L.66 .23',
  ][index],.057,'var(--oc-hand-lines, .29)');
  art.texture?.(base, 'knuckle', 0, 0, 3.2, 3.72, 3-index);
  const web = group(knuckle);
  pad(web,light,.11,-.42,1.67,1.98,.66);
  pad(web,flush,.05,-.88,1.28,1.23,.34);
  pad(web,art.rim,-.09,-.58,1.22,.7,.29,slant);
  pad(web,shade,-1.34,.91,.7,2.83,.28,slant);
  pad(web,light,-.13,-.65,1.24,1.27,.58,slant);
  pad(web,shade,1.21,.22,.51,1.38,.23,-slant);
  place(web,art.fold,0,[.51,.73,.62,.39][index],slant,.95,.7);
  crease(web,'M-.8 .17Q-.37 .43 .14 .38 M-.96 1.06Q-.62 1.26 -.3 1.19',.071,.39);
  const curled = curledFinger(layer,art,index);
  function draw(frame, c, s) {
    edge.setAttribute('d',frame.edge);
    root.setAttribute('transform',frame.axis);
    knuckle.setAttribute('transform',frame.axis);
    contact.setAttribute('transform',frame.axis);
    opacity(contact,s*s*(1-frame.tuck)*(1-.65*Math.max(0,c)));
    move(shaft,.7*frame.arc,0);
    move(curve,.79*frame.arc,0);
    // A folded finger shows its dorsal joints above the web.
    const normal = c*(1-2*frame.tuck);
    first(frame.arc,frame.proximal,normal,s,1-.53*frame.tuck);
    last(.76*frame.arc,frame.distal,normal,s,.81*Math.max(0,1-frame.tuck*1.77));
    opacity(palmarPad,.48*normal);
    opacity(base,(1-frame.tuck)*(.43-.45*c));
    opacity(web,(1-frame.tuck)*(.23+.36*c));
    // Both surfaces follow the same arc. The fingertip pad rolls into
    // view as the nail turns away, even when pointing at the camera.
    const centre = 11.25-1.57*frame.pad;
    const u = centre/11.25;
    const bend = Math.atan(4*frame.arc*(2*u-1)/11.25)*180/Math.PI;
    const offset = 4*frame.arc*u*(1-u);
    tip.setAttribute('transform',`translate(${offset} ${centre}) rotate(${bend}) scale(1 ${frame.pad})`);
    move(back,.74*s,0,1-.73*s*s,1);
    opacity(back,(.14-1.47*c)*(1-frame.tuck));
    move(pulp,-.46*s,.17,1-.47*s*s,1+.57*(1-frame.pad));
    opacity(pulp,Math.max(normal,frame.facing*(1-frame.tuck)));
    curled.draw(frame.folded,s);
  }
  return {draw, illuminate(frame,key) {
    const x = key(frame);
    lit(relief,x);
    move(shine,.33*x,-.11);
    if (frame.folded) curled.illuminate(key(frame.folded));
  }};
}

function thumb(layer,art) {
  const mount = group(layer);
  const {shade,flush,light,rim} = art;
  pad(mount,shade,1.24,9.16,4.7,1.98,.25,-39);
  pad(mount,shade,1.9,11.48,4.73,1.04,.25,-23);
  pad(mount,light,4.59,6.17,2.26,4.88,.71,24);
  // The thumb rotates across the palm on a broad fleshy base. Its
  // contact shadow deepens under the tip and dissolves at the heel.
  pad(mount,flush,3.49,4.91,2.71,4.72,.38,31);
  pad(mount,shade,1.42,5.17,1.57,3.37,.33,9);
  pad(mount,light,3.57,5.27,2.1,4.6,.81,31);
  pad(mount,rim,3.68,5.62,.94,2.65,.35,27);
  furrow(mount,'M.59 2.86Q.59 5.13 2.83 7.07Q.21 5.14 .59 2.86Z',.19);
  const root = group(layer);
  // Contact darkens the palm only when the thumb actually crosses it.
  const contact = group(root);
  pad(contact, shade, .4, 6.24, 2.36, 6.31, .47);
  pad(contact, shade, -1.13, 8.62, 1.23, 3.68, .58);
  pad(contact, shade, -1.4, 6.21, .94, 2.42, .32, -6);
  pad(contact, shade, -.3, 9.14, 2.63, 2.67, .41);
  const shaft = group(root);
  svg('path',{d:'M-1.91 2.23C-1.72 3.87 -1.65 5.34 -1.56 6.13Q-1.56 6.68 -1.32 7.4Q-1.16 8.42 -1.2 9.99C-1.03 11.69 1.06 11.66 1.22 10Q1.25 8.69 1.45 7.32Q1.66 6.36 1.57 5.43Q1.61 3.21 2.06 1.49Q-.29 -3.38 -1.91 2.23Z',fill:art.cylinder,mask:art.thumbBlend},shaft);
  pad(shaft, flush, -.11, 4.1, 2.17, 5.76,.22);
  pad(shaft, shade, .25, 2.86, 1.73, .81, .09,-18);
  pad(shaft, shade, -.99, 4.37, .77, 2.03, .24, -8);
  pad(shaft, rim, .46, 4.42, .5, 1.41, .24, 7);
  pad(shaft, light, .03, 1.44, 2.18, 2.13, .61);
  pad(shaft, light, .09, 4.57, 1.48, 2.61,.54);
  pad(shaft, shade, -.25, 6.26, 1.34, .71, .13, 8);
  pad(shaft, rim, .02, 7.08, .92, .57, .23, 8);
  pad(shaft, flush, .07, 7.15, 1.6, 1.21,.23);
  pad(shaft, light, -.04, 7.94, 1.15, .8, .51);
  pad(shaft, flush, .08, 9.01, 1.27, 1.61,.24);
  const relief = group(shaft);
  pad(relief, shade, -1.47, 3.63, 1.18, 4.61,.22,5);
  pad(relief, shade, -1.04, 8.13, .91, 3.54,.32,-6);
  pad(relief, light, .48, 5.32, 1.08, 3.05,.7);
  pad(relief, light, .53, 9.34, .81, 1.87,.63);
  pad(relief, rim, .84, 4.47, .28, 1.65,.46,5);
  pad(relief, rim, 1.13, 6.77, .35, 2.08,.66,7);
  pad(relief, rim, .94, 9.6, .29, .96,.5);
  const joint = place(shaft,art.knuckle,0,6.51,-6,1.1,.89);
  const fold = place(shaft,art.fold,0,6.56,6,1.11,.92);
  art.texture?.(shaft, 'thumb', 0, 6.51, 2.93, 2.98);
  const tip = group(root);
  const plate = group(tip);
  place(plate,art.thumbnail,0,0);
  const shine = place(plate,art.glint,0,0);
  const pulp = group(tip);
  place(pulp,art.pulp,0,.19,-8,1.2,1.21);
  pad(pulp,flush,.03,-.18,1.21,1.78,.28);
  pad(pulp,light,.23,.13,.84,1.29,.6);
  function draw({thumb,c,s}) {
    opacity(mount,thumb.turn);
    root.setAttribute('transform',thumb.axis);
    shaft.setAttribute('transform',`translate(${1.71*thumb.arc} 0) skewX(${-7.6*thumb.arc})`);
    opacity(contact, Math.max(thumb.turn, s*s*(1-.65*Math.max(0,c))));
    // The nail sits on the distal segment, centred over its curved pad.
    // It narrows to the side before the pad turns into view.
    const facing = (.67*s-.74*c)*(1-thumb.turn)+.91*thumb.turn;
    // Project the same surface normal across the digit. The plate passes
    // the centre and recedes over the opposite edge as the palm opens.
    const sideways = (.67*c+.74*s)*(1-thumb.turn);
    const exposure = Math.max(0,Math.min(1,facing));
    const angle = 14.6*thumb.arc - 7*thumb.outside + thumb.turn*(4-4*thumb.across);
    tip.setAttribute('transform',`translate(${.4*thumb.arc+.11*thumb.outside} 9.74) rotate(${angle})`);
    move(plate,.74*sideways*(1-exposure*exposure),0,.2+.89*exposure,1.08-.08*thumb.turn);
    opacity(plate,(exposure-.15)/.47);
    opacity(joint,.64*exposure);
    opacity(fold,-1.14*facing);
    move(pulp,-.46*sideways,0,1-.44*sideways*sideways,1);
    opacity(pulp,-1.65*facing);
  }
  return {draw, illuminate(x) {
    lit(relief,x);
    move(shine,.37*x,-.09,1.11,.94);
  }};
}

// Each hand has a light ramp of its own, since each turns its own way to the light.
let forms = 0;

function renderHand(layer,art) {
  const {shade,light,rim} = art;
  const handId = art.prefix+'hand-'+ ++forms;
  // The detail starts from the skin itself, so what is laid over it can blend with it.
  svg('rect',{x:-14,y:-6,width:28,height:34,fill:art.skin},layer);
  pad(layer,shade,0,.25,7.38,3.93,.53);
  pad(layer,shade,0,.51,6.18,1.54,.53);
  pad(layer,light,-1,4.63,5.24,7.03,.23);
  pad(layer,light,-4.1,7.67,1.12,4.78,.29,12);
  pad(layer,shade,4.8,7.2,1.38,5.59,.27,-9);
  const back = group(layer);
  backLines(back,art);
  const dorsal = group(back);
  art.texture?.(dorsal, 'back', 0, 6.6, 11.4, 13.9);
  art.texture?.(dorsal, 'wrist', 0, 1.24, 7.6, 2.93);
  const palm = group(layer);
  // The palm and the inside of the thumb share one continuous skin
  // surface. Keep the dorsal wrist and tendon shadows behind it.
  svg('rect',{x:-14,y:-6,width:28,height:34,fill:'var(--oc-hand-inner, var(--oc-hand-tone))',opacity:.69},palm);
  palmHeel(palm,art);
  palmLines(palm,art);
  art.texture?.(palm, 'palm', 0, 6.42, 13, 13.48);
  const profile = group(layer);
  pad(profile,light,1.31,6.39,2.48,7.31,.65);
  pad(profile,shade,-.7,8.48,1.23,3.65,.42,-13);
  pad(profile,shade,-2.71,4.2,1.67,4.26,.42);
  pad(profile,light,-1.43,4.64,1.08,3.89,.58);
  pad(profile,rim,-1.78,5.16,.51,2.63,.22,-5);
  crease(profile,'M-1.1 5.9Q-.4 8.89 -.73 10.03M-.5 7.5L-.14 8.92',.055,.19);
  // Lift the palm before painting the digits. The backs of the curled
  // fingers and their nails retain their colour over a much lighter palm.
  const paler = svg('rect',{class:'oc-hand-paler',x:-14,y:-6,width:28,height:34,opacity:0},layer);
  // Broad, low-contrast highlights keep the tendons under the skin.
  const tendons = [], fingers = [];
  for (let i=0; i<4; i++) {
    const tendon = group(back);
    pad(tendon,shade,-.87,-3.49,1.35,5.14,.15);
    pad(tendon,light,.09,-4.06,1.16,4.96,.23);
    pad(tendon,rim,.12,-3.19,.47,2.43,.06);
    tendons.push(tendon);
    fingers.push(digit(layer,art,i,handId));
  }
  const oppose = thumb(layer,art);
  const across = group(layer);
  const relief = group(across);
  pad(relief,shade,-5.21,6.61,2.21,7.22,.67,7);
  pad(relief,light,3.93,6.83,1.86,5.78,.48,-8);
  pad(relief,rim,4.87,7.14,.46,3.14,.45,-6);
  // The hand as one form in the key light: a lit side, and a shaded side as deep as a cheek's.
  const ramp = svg('linearGradient',{id:handId+'-form',gradientUnits:'userSpaceOnUse'},art.defs);
  svg('stop',{offset:0,'stop-color':'var(--oc-lit-skin, var(--oc-hand-rim, var(--hero-skin-highlight)))','stop-opacity':.21},ramp);
  svg('stop',{offset:.44,'stop-color':'var(--oc-hand-shade, var(--hero-skin-shadow))','stop-opacity':0},ramp);
  svg('stop',{offset:1,'stop-color':'var(--oc-hand-shade, var(--hero-skin-shadow))','stop-opacity':.32},ramp);
  svg('rect',{x:-14,y:-6,width:28,height:34,fill:'url(#'+ramp.id+')'},layer);
  const grain = svg('rect',{x:-14,y:-6,width:28,height:34,fill:'url(#'+art.pores.id+')'},layer);
  // The thumb can point across the hand. Project the stage light on
  // each digit's own transverse axis as well as across the palm.
  let lx = 0, ly = 0, frame;
  function illuminate() {
    if (!frame) return;
    const key = ({normal:[x,y]}) => lx*x + ly*y;
    lit(relief,lx);
    oppose.illuminate(key(frame.thumb));
    frame.fingers.forEach((joint,i) => fingers[i].illuminate(joint,key));
  }
  function redraw(next) {
    frame = next;
    const {c,s} = frame;
    opacity(back,-c);
    opacity(palm,c);
    opacity(across,1-.46*Math.max(0,c));
    opacity(paler,.64*c);
    opacity(grain,1-.63*Math.max(0,c));
    opacity(profile,s*s);
    move(across,0,0,frame.palm/5.71,1);
    move(dorsal,0,0,frame.palm/5.35,1);
    move(palm,0,0,frame.palm/6.19,1);
    frame.fingers.forEach((joint,i)=>{
      fingers[i].draw(joint,c,s);
      tendons[i].setAttribute('transform',`translate(${joint.x} ${joint.height}) rotate(${-joint.x*3.42})`);
    });
    oppose.draw(frame);
    illuminate();
  }
  return {
    redraw,
    /** Turn the light to come from `direction`, a vector in the hand's own frame. */
    relight([x,y]) {
      const far = Math.hypot(x,y) || 1;
      lx = x/far;
      ly = y/far;
      // From the lit edge of the hand, through the middle of the palm, to the far edge.
      for (const [end,sign] of [[1,1],[2,-1]]) {
        ramp.setAttribute('x'+end,(sign*9.5*lx).toFixed(2));
        ramp.setAttribute('y'+end,(11+sign*9.5*ly).toFixed(2));
      }
      illuminate();
    },
  };
}

// Install on a close-up before the first pose. Build the surface once,
// and let the cast clip the detail directly to the animated silhouette.
// It stays at device resolution, including while turning or zooming.
export function detailHands(figure, paint = castPaint(figure), hands, texture) {
  const art = anatomy(paint, hands ?? {}, texture);
  const breadth = hands?.breadth;
  figure.dataset.articulatedHands = '';
  figure.style.setProperty('--oc-hand-skin',art.skin);
  function surface(side) {
    const home = window.OperaCast.REST[side<0 ? 'leftGrip' : 'rightGrip'];
    let previous, lastRoll, lastShape, lastCount, hand, light = [.6,-.8];
    function flex(grip=home,roll=1,shape,count=1) {
      const step = Math.round(128*Math.max(0,Math.min(1,grip)));
      if (previous===step && lastRoll===roll && lastShape===shape && lastCount===count) return;
      lastCount = count;
      lastShape = shape;
      previous = step;
      lastRoll = roll;
      const frame = handFrame(shape,step/128,roll,count,breadth);
      hand.redraw(frame);
      return frame.fill;
    }
    return [{
      fill:handFrame('rest',home,0,1,breadth).fill, scale:handScale, flex,
      detail(layer) {
        hand = renderHand(layer,art);
        hand.relight(light);
      },
      /** The cast's key light as this hand sees it (opera-cast.js turns it with the wrist). */
      aim(direction) {
        light = direction;
        hand?.relight(light);
      },
    }];
  }
  figure.handSurfaces = new Map(['rest','flat','open','point'].map(shape => [shape, surface]));
}
