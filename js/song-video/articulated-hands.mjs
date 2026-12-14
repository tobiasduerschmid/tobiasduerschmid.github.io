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

// Skin folds are valleys of shade. Drawn as hairlines they read as pen marks beside a
// painted face, so each is a wider, fainter stroke.
function crease(layer, d, width = .086, opacity = .42) {
  svg('path', { d, fill: 'none', stroke: 'var(--oc-hand-shade, var(--hero-face-edge-ink))', 'stroke-linecap': 'round',
    'stroke-width': width * 1.5, opacity: typeof opacity === 'number' ? opacity * .5 : `calc(${opacity} * .5)` }, layer);
}

// A crease catches light on the far lip and fades to a point at either
// end. Use the same curve for the light and dark sides of the fold.
function furrow(layer, d, opacity) {
  svg('path', { d, transform:'translate(0 .105)', fill:'#ffdcad', opacity:opacity*.4 }, layer);
  svg('path', { d, fill:'var(--oc-hand-shade, #56241b)', opacity:opacity*.62 }, layer);
}

function anatomy({ defs, prefix, gradient, halo }) {
  const group = name => svg('g', { id: prefix + name }, defs);
  const shade = halo('hand-shade', 'var(--oc-hand-shade, var(--hero-face-edge-ink))');
  const light = halo('hand-light', 'var(--oc-hand-light, var(--hero-skin-highlight))');
  const flush = halo('hand-flush', 'var(--oc-hand-flush)');
  const rim = halo('hand-rim', 'var(--oc-hand-rim, var(--hero-skin-highlight))');
  // Break up the colour at two scales. The pattern is stable in hand
  // coordinates, so it doesn't sparkle when a recording is paused or scrubbed.
  const pores = svg('pattern', { id: prefix + 'pores', patternUnits: 'userSpaceOnUse', width: 7, height: 7 }, defs);
  for (const [seed, color, size, density, opacity] of [
    [11, '#bb4931', .46, 62, .037], [97, '#fff4cd', .32, 85, .032],
    [43, '#fce3b8', .11, 456, .073], [127, '#401c11', .12, 438, .066],
  ]) {
    let d = '', point = seed;
    for (let i = 0; i < density; i++) {
      point = point * 48271 % 2147483647;
      d += 'M' + (point % 700) / 100 + ' ' + (Math.floor(point / 700) % 700) / 100
        + ['l.09 .02','l.01 -.06','l.05 -.1','l.01 .02'][point%4];
    }
    svg('path', { d, stroke: color, 'stroke-width': size, 'stroke-linecap': 'round', opacity }, pores);
  }
  // The whole silhouette underlies the rolling fingers. Let the palm's
  // light fall back to skin tone rather than a shadow under every tip.
  const skin = gradient('radialGradient', 'skin', { gradientUnits:'userSpaceOnUse', cx:-1.7, cy:8.2, r:10.7 }, [
    [0, 'var(--oc-hand-pad, var(--hero-skin-light))'], [.52, 'var(--oc-hand-tone)'],
    [1, 'var(--oc-hand-mid)'],
  ]);
  const nailBed = gradient('linearGradient', 'nail', { x1:0, y1:.58, x2:1, y2:.42 }, [
    [0, 'var(--hero-lip-shadow)'], [.21, 'var(--hero-lip-fill)'],
    [.51, 'var(--oc-nail-bed)'], [.7, '#ffd4bf'], [1, 'var(--hero-lip-fill)'],
  ]);
  const nail = group('cuticle');
  pad(nail, shade, -.17, -.21, 1.18, 1.32, .45);
  pad(nail, rim, .73, .02, .22, .83, .38);
  svg('path', { d: 'M-.71 -.34C-.7 -1.14 .66 -1.18 .71 -.4Q.75 .11 .59 .62C.49 1 -.51 1.04 -.6 .56Q-.75 .08 -.71 -.34Z',
    fill: nailBed, opacity: .81 }, nail);
  crease(nail, 'M-.64 .39C-.84 -.54 -.57 -.86 -.1 -.92Q.55 -.99 .69 -.44M-.53 -.88Q-.32 -1.04 .11 -.98M.76 -.19L.74 .17', .048, .31);
  svg('path', { d: 'M-.58 .61Q-.04 .87 .58 .64C.46 1 -.48 1.01 -.58 .61Z', fill: '#fff1db', opacity: .46 }, nail);
  crease(nail,'M-.44 -.41L-.42 .44M-.17 -.53L-.12 .59M.14 -.62L.18 .62M.46 -.18L.43 .38',.033,.1);
  pad(nail, light, .3, -.17, .16, .69, .69);
  pad(nail, light, -.04, -.73, .52, .23, .32);
  svg('path', { d:'M-.48 -.71Q-.02 -1.04 .4 -.72Q.01 -.48 -.48 -.71M.31 -.52Q.52 -.41 .39 .31Q.39 -.23 .31 -.52M.29 .4L.37 .35L.33 .54Z',
    fill:'#fff0d8', opacity:.31 }, nail);
  const fold = group('fold');
  pad(fold, shade, -.15, -.08, 1.4, .53, .27);
  pad(fold, flush, .11, -.24, 1.22, .86, .22);
  pad(fold, light, .1, .32, .91, .29, .38);
  furrow(fold, 'M-1.02 -.19Q-.12 .12 .94 -.12Q-.31 .32 -1.02 -.19Z', .38);
  crease(fold, 'M-.89 -.38Q-.33 -.16 .28 -.25M-.14 .24Q.31 .28 .67 .14', .065, .29);
  // The back of a joint has a raised head with fine arcs of loose skin.
  // Keep deep flexion folds on the palm side.
  crease(fold,'M-.79 .51Q-.61 .52 -.4 .63 M-.41 -.46Q-.13 -.34 .11 -.39M.31 -.28L.57 -.36M.58 .25L.85 .19',.061,.24);
  const knuckle = group('knuckle');
  pad(knuckle, shade, -.4, .36, 1.58, 1.12, .21);
  pad(knuckle, flush, -.32, -.14, 1.63, 1.36, .24);
  pad(knuckle, light, .15, -.22, 1.26, .96, .36);
  furrow(knuckle, 'M-1.01 .07Q-.41 .46 .08 .26Q-.35 .58 -1.01 .07M-.13 -.52Q.49 -.61 .91 -.17Q.52 -.51 -.13 -.52',.3);
  crease(knuckle, 'M-.67 .58Q-.48 .62 -.35 .59M-.46 -.61Q-.16 -.74 .14 -.66M-.26 .51Q.06 .66 .43 .46M.22 .29Q.67 .32 .82 .02', .058, .25);
  crease(knuckle, 'M-.92 -.16Q-.58 -.42 -.18 -.35M.18 -.32Q.41 -.35 .57 -.22M-.39 .09Q-.16 .21 .2 .15M-.42 .7Q-.32 .8 .05 .77M-.56 -.15L-.42 -.21M.4 .09L.68 -.02', .044, 'var(--oc-hand-lines, .27)');

  // The ridges on a fingertip curve round its pad and recede at the edges.
  const pulp = group('pulp');
  pad(pulp,flush,-.23,.06,1.13,1.23,.39);
  pad(pulp,light,.23,.19,.74,.86,.54);
  pad(pulp,rim,.75,.24,.19,.7,.53,-21);
  crease(pulp,'M-.78 -.61C-.82 .08 -.59 .73 .01 .74Q.43 .77 .71 .29M-.55 -.89C-.71 -.08 -.44 .66 .05 .54Q.57 .42 .53 -.26M-.34 -.76C-.44 -.09 -.29 .43 .07 .33Q.45 .19 .28 -.57M-.11 -.56Q-.15 .08 .09 .07',.036,.145);

  // Light across a rounded digit. The cuticle and the folds sit above
  // this base, so the lighting remains continuous as they roll away.
  // The same on both sides: which side is lit is the key light's to say (relief, below).
  const cylinder = gradient('linearGradient','finger',{x1:0,x2:1,y1:0,y2:0},[
    [0,'var(--oc-hand-mid)'], [.2,'var(--oc-hand-tone)'], [.5,'var(--oc-hand-pad, var(--hero-skin-light))'],
    [.8,'var(--oc-hand-tone)'], [1,'var(--oc-hand-mid)'],
  ]);
  // Fade the start of each rounded surface into the web. A hard cut
  // at the joint would leave a visible arc across the palm in profile.
  function fade(name, start, end) {
    const fill = gradient('linearGradient',name+'-fade',{x2:0,y2:1},[
      [start,'white',0], [start+.26*(end-start),'white',.09],
      [start+.74*(end-start),'white',.89], [end,'white',1],
    ]);
    const mask = svg('mask',{id:prefix+name,maskContentUnits:'objectBoundingBox'},defs);
    svg('rect',{width:1,height:1,fill},mask);
    return 'url(#'+mask.id+')';
  }
  return { light, shade, flush, rim, skin, cylinder, nail, fold, pores, knuckle, pulp, defs, prefix,
    blend:fade('root',0,.34), thumbBlend:fade('saddle',.22,.62) };
}

// The key light across the hand: `x` is how far it comes from the side the thumb is on in a palm
// view (-1 to 1). Relief drawn for light from that side is mirrored to follow it, and fades as
// the light comes round to fall along the fingers, where neither side is the lit one.
function lit(relief, x, axis = 0) {
  relief.setAttribute('transform', x < 0 ? `translate(${2 * axis} 0) scale(-1 1)` : '');
  opacity(relief, 1.7 * Math.abs(x));
}

function palmHeel(layer, {shade, light, flush}) {
  // The palm catches more reflected warmth than the back of the hand.
  // Let the two fleshy pads frame a shallow, cooler hollow.
  pad(layer, light, .46, 11.9, 8, 9, .19);
  pad(layer, shade, -.31, 7.15, 4.17, 5.76, .45, -33);
  pad(layer, shade, -1.09, 9.21, 4.79, 1.62, .44, 23);
  pad(layer, flush, -3.57, 6.78, 1.97, 4.54, .3, 25);
  pad(layer, flush, -4.4, 6.28, 2.1, 5.01, .28, 17);
  pad(layer, light, -3.83, 5.66, 2.37, 5.21, .45, 22);
  pad(layer, shade, -5.8, 6.55, 1.23, 4.94, .46, 16);
  pad(layer, flush, 3.17, 6.51, 4.36, 6.2, .43, -29);
  pad(layer, light, 3.01, 4.74, 3.28, 5.94, .62, -34);
  pad(layer, light, 4.5, 5.53, 1.37, 3.39, .32, -35);
  pad(layer, shade, .73, 4.83, .91, 3.48, .3, -14);
  furrow(layer, 'M.36 1.23C1.13 3.62 .19 6.51 4.93 9.48C.31 6.96 .94 4.23 .36 1.23Z', .32);
  furrow(layer, 'M-4.36 1.14Q-2.74 .8 -.37 .99Q-1.47 .76 -4.36 1.14M-.78 .92Q1.03 .9 3.28 1.36Q1.37 1.16 -.78 .92Z', .24);
  crease(layer, 'M.53 3.16Q.29 4.74 .88 6.19M1.27 5.18Q1.57 6.44 2.6 7.34M-2.3 3.09Q-.48 5.32 -.33 6.7M-1.2 4.21L-.79 4.76M-1.67 6.04L-2.12 5.22', .056, .26);
}

function palmLines(layer,{light,shade}) {
  // Main transverse creases curve round the pads. Short tributaries
  // break up their edges at full screen without outlining the palm.
  pad(layer, shade, -3.27, 10.08, 3.84, .68, .33, 8);
  pad(layer, light, -.67, 9.36, 4.76, 1.39, .45, 12);
  furrow(layer, 'M-5.61 9.8C-3.97 10.17 -.88 9.79 2.38 12.18C-.98 10.07 -4.56 10.24 -5.61 9.8Z', .24);
  furrow(layer, 'M4.56 9.8C3.51 9.49 -.28 9.45 -4.38 6.71C-.27 9.08 3.73 9.55 4.56 9.8Z', .18);
  crease(layer, 'M-5.43 9.38Q-4.65 9.6 -3.1 9.69M-4.38 10.12Q-3.47 10.37 -2.95 11.41M-2.41 10.57L-1.78 10.71M-.91 10.59Q.09 11.32 .4 12.16M.52 11.45L.97 11.8', .062, .33);
  crease(layer, 'M-4.98 6.98Q-3.86 7.58 -3.66 7.94M-2.49 7.93Q-1.13 8.64 .37 9.12M-.47 8.22L.15 8.72M3.6 9.82Q4.94 9.88 5.4 10.18M-1.31 4.68Q-1.63 5.98 -1.49 7.03M-1.48 7.6Q-1.23 8.71 -1.43 9.88', .054, .2);
}

function backLines(layer,{shade,light,flush}) {
  // Veins sit beneath the skin, between the tendons.
  // The plane of the hand rounds away from the light at the outer edge.
  pad(layer,shade,5.88,7.86,3.22,9.46,.52,-9);
  pad(layer,light,-2.95,8.57,3.16,6.4,.23,14);
  pad(layer,shade,-2.73,6.81,.56,3.7,.21,18);
  pad(layer,light,-2.13,6.77,.55,3.68,.36,18);
  pad(layer,light,1.69,7.41,.52,2.76,.28,39);
  pad(layer,flush,3.81,4.07,1.39,1.82,.34,28);
  pad(layer,shade,-3.11,3.48,1.33,1.28,.29);
  pad(layer,light,-2.81,2.97,1.01,.75,.51);
  crease(layer,'M-4.99 6.66Q-4.51 6.36 -4.47 5.39M-4.45 6.77L-4.11 5.97M2.94 2.14Q2.38 2.62 2.29 3.61M-1.27 2.42Q-1.79 3.02 -1.82 3.68',.05,.18);
  svg('path', {d:'M-3.8 10.4Q-3.3 8.1 -2.5 7.2T-2.4 4.6Q-2.1 6.6 -2.4 7.4T-3.8 10.4M-2.39 7.2Q-.7 7.15 -.2 5.1Q-.45 7 -2.39 7.35M-.2 5.1Q.15 3.6 -.46 1Q.31 3.52 -.2 5.1M.18 9.69Q.07 7.04 2.73 6.1Q.28 7.39 .18 9.69', fill:'#325656', opacity:'var(--oc-hand-veins, .08)'}, layer);
}

const group = parent => svg('g',{},parent);
const opacity = (layer,value) => layer.setAttribute('opacity',Math.max(0,Math.min(1,value)));
const move = (layer,x,y,sx=1,sy=1) => layer.setAttribute('transform',`translate(${x} ${y}) scale(${sx} ${sy})`);

// The thumb edge (the index finger) is closest to the viewer through
// supination. Draw from little finger to index, each pad covering the
// next. Roll the nail away on the convex side, opposite the flexion folds.
function digit(layer, art, index) {
  const {shade,light,flush} = art;
  const root = group(layer);
  svg('path',{d:'M-1.21 -.47Q-1.5 2.03 -1.21 5.13Q-1.16 6.58 -1.1 9.68C-1.12 11.75 1.14 11.75 1.1 9.67Q1.1 7.2 1.23 5Q1.47 1.21 1.21 -.47Q.11 -2.28 -1.21 -.47',
    fill:art.cylinder,mask:art.blend},root);
  // A finger is a rounded form: a shaded side, a lit side and a thin bright edge. Drawn here
  // for light from +x, and turned to the key light by `lit`.
  const relief = group(root);
  pad(relief, shade, -1.18, 2.21, 1.18, 4.73, .3);
  pad(relief,shade,-1.16,5.76,.69,7.06,.5);
  pad(relief,shade,-.66,3.21,.66,1.68,.2);
  pad(relief,shade,-.68,7.91,.48,1.23,.23);
  pad(relief,art.rim,.87,9.94,.29,1.02,.5,-8);
  pad(relief,art.rim,.98,6.16,.2,1.44,.34);
  pad(relief,art.rim,1.13,2.93,.21,1.71,.42,4);
  pad(relief,light,.33,2.51,.97,2.19,.4);
  pad(relief,light,.41,6.19,.85,1.81,.42);
  pad(relief,light,.53,9.55,.27,.93,.4);
  pad(relief,light,.62,2.73,.22,1.48,.26);
  // The pad of the fingertip, whichever way the light falls.
  pad(root,shade,.13,10.95,1.28,.77,.14);
  pad(root,art.rim,.19,10.88,.69,.3,.36,-14);
  pad(root,flush,-.18,9.78,1.31,2.08,.35);
  pad(root,light,.26,10.17,.9,1.18,.42);
  crease(root,'M-.79 5.53L-.54 5.61M.48 7.81Q.74 7.82 .86 7.7M-.81 9.54Q-.65 8.91 -.31 8.83', .053, .22);
  const pulp = place(root,art.pulp,0,9.86,4-index*3);
  const joint = (width, length, angle) => {
    const part = group(root);
    const ridge = place(part,art.knuckle,0,0);
    const line = place(part,art.fold,0,0);
    return (x,y,c,s,visibility) => {
      part.setAttribute('transform',`translate(${x} ${y}) rotate(${angle})`);
      opacity(part,visibility);
      move(ridge,.39*s,0,width,length);
      move(line,-.6*s,0,width,length);
      opacity(ridge,.53-.47*c);
      opacity(line,.41+.59*c);
    };
  };
  const slant = [8, 3, -3, -8][index];
  const first = joint(.94,[.82,.95,1,.9][index],slant), last = joint(.82,.72,[2,-6,1,-8][index]);
  const back = group(root);
  place(back,art.nail,0,0,[6,2,-1,-5][index],[.96,1,1.04,1.02][index],[1.03,1.09,1.12,1.06][index]);
  // A metacarpal head has a broader mound and fewer lines than the
  // finger joints. The extensor tendon meets it on the wrist side.
  const base = group(root);
  base.setAttribute('transform',`translate(0 ${[-.51,-.89,-.96,-.66][index]}) rotate(${slant})`);
  // One broad change of tone at the joint. Stacking it again on the
  // tendon and the finger root would form a dark ring around each ridge.
  pad(base,shade,-1.09,.72,1.27,1.89,.34,slant);
  pad(base,flush,-.12,-.31,1.92,2.36,.31);
  pad(base,light,.3,-.44,1.37,1.69,.57);
  pad(base,art.rim,.56,-.57,.53,.98,.2,slant);
  crease(base,[
    'M-.67 .06Q-.44 .36 .09 .27M-.53 .4L-.18 .55',
    'M-.87 -.21Q-.62 -.51 -.16 -.46M-.38 .38Q.17 .69 .73 .12M.51 .01L.68 -.12',
    'M-.62 -.52Q-.16 -.72 .31 -.59M-.78 .14Q-.34 .29 -.04 .18M-.23 .54Q.24 .57 .59 .25',
    'M-.71 -.27Q-.34 -.49 -.03 -.41M-.42 .14Q.12 .52 .74 .04M.31 .5L.66 .23',
  ][index],.057,'var(--oc-hand-lines, .29)');
  const web = group(root);
  pad(web,light,.11,-.42,1.67,1.98,.66);
  pad(web,shade,-1.34,.91,.7,2.83,.68,slant);
  place(web,art.fold,0,[.51,.73,.62,.39][index],slant,.95,.7);
  crease(web,'M-.8 .17Q-.37 .43 .14 .38 M-.96 1.06Q-.62 1.26 -.3 1.19',.071,.39);
  const folded = index !== 3 && group(root);
  let foldedNail;
  if (folded) {
    // A curled finger shows the back of its tip against the palm.
    pad(folded,shade,-.34,-.58,2.01,2.44,.88);
    pad(folded,shade,-.09,-1.18,1.66,.72,.89);
    svg('path',{d:'M-1.21 .08C-1.19 -2.09 1.1 -2.15 1.22 .09Q1.49 2.51 .77 3.01Q-.04 3.62 -1.17 2.49Z',fill:art.cylinder},folded);
    pad(folded,flush,.13,.21,1.67,1.91,.41);
    pad(folded,shade,.12,1.09,1.42,.41,.72);
    pad(folded,art.rim,.19,2.48,.87,.42,.52);
    crease(folded,'M-.84 1.07Q-.39 .85 .07 .97M-.38 1.13Q.28 1.31 .72 1.05M-.72 1.88L-.38 2.02',.086,.43);
    foldedNail = place(folded,art.nail,0,.03,180,1.03,.98);
    place(folded,art.knuckle,0,2.02,-4,1.11,.94);
    pad(folded,shade,-1.28,1,.69,3.66,.88);
  }
  return (frame, c, s, light) => {
    root.setAttribute('transform',frame.axis);
    lit(relief, light);
    // A folded finger shows its dorsal joints above the web.
    const normal = c*(1-2*frame.tuck);
    first(frame.arc,frame.proximal,normal,s,1-.53*frame.tuck);
    last(.76*frame.arc,frame.distal,normal,s,.81*Math.max(0,1-frame.tuck*1.77));
    opacity(pulp,normal);
    opacity(base,(1-frame.tuck)*(.43-.45*c));
    opacity(web,(1-frame.tuck)*(.4+.6*c));
    move(back,.74*s+.44*frame.arc,11.25-1.57*frame.pad,1-.69*s*s,frame.pad);
    opacity(back,(.45-1.18*c)*(1-frame.tuck));
    if (folded) {
      // The distal joint rolls over the palm toward the viewer before
      // the finger straightens. Its nail travels with the pad and
      // foreshortens until the palmar surface comes into view.
      const {tuck,exposure,nail,length} = frame;
      move(folded,-.21*Math.sin(Math.PI*tuck),nail,1,11.25/length*(.32+.57*exposure));
      opacity(folded,(tuck-.43)/.33);
      opacity(foldedNail,exposure);
    }
  };
}

function thumb(layer,art) {
  const mount = group(layer);
  const {shade,flush,light} = art;
  pad(mount,shade,1.24,9.16,4.7,1.98,.56,-39);
  pad(mount,shade,1.9,11.48,4.73,1.04,.41,-23);
  pad(mount,light,4.59,6.17,2.26,4.88,.71,24);
  // The thumb rotates across the palm on a broad fleshy base. Its
  // contact shadow deepens under the tip and dissolves at the heel.
  pad(mount,flush,3.49,4.91,2.71,4.72,.38,31);
  pad(mount,shade,1.42,5.17,1.57,3.37,.51,9);
  pad(mount,light,3.57,5.27,2.1,4.6,.66,31);
  furrow(mount,'M.59 2.86Q.59 5.13 2.83 7.07Q.21 5.14 .59 2.86Z',.36);
  const root = group(layer);
  pad(root, shade, .4, 6.24, 2.36, 6.31, .76);
  pad(root, shade, -.9, 8.62, 1.16, 3.68, .63);
  pad(root, shade, -.3, 9.14, 2.63, 2.67, .69);
  const shaft = group(root);
  svg('path',{d:'M-1.91 2.23C-1.72 3.87 -1.65 5.34 -1.56 6.13Q-1.56 6.68 -1.32 7.4Q-1.16 8.42 -1.2 9.99C-1.03 11.69 1.06 11.66 1.22 10Q1.25 8.69 1.45 7.32Q1.66 6.36 1.57 5.43Q1.61 3.21 2.06 1.49Q-.29 -3.38 -1.91 2.23Z',fill:art.cylinder,mask:art.thumbBlend},shaft);
  pad(root, flush, -.11, 4.1, 2.17, 5.76,.37);
  pad(root, light, .03, .24, 2.84, 3.71, .4);
  crease(root,'M-1.11 6.09Q-.69 6.62 -.29 6.58M-.9 7.03Q-.39 7.26 .34 7.23',.064,.33);
  pad(root, light, .31, 3.72, 1.62, 5.32,.46);
  pad(root, light, .24, 2.26, 1.33, 3.57,.39,-14);
  pad(root, shade, -1.23, 8.64, .57, 2.59,.57,3);
  pad(root, shade, -.38, 10.96, 1.31, .57,.68,-4);
  pad(root, light,.49,9.34,.81,1.87,.61);
  pad(root, shade,-1.58,6.37,.71,4.44,.42);
  pad(root, art.rim,1.13,6.77,.35,2.08,.51,7);
  const joint = place(shaft,art.knuckle,0,6.89,-12,1.25,1.13);
  const fold = place(shaft,art.fold,0,6.88,8,1.17,1.01);
  const nail = place(root,art.nail,0,9.51);
  const pulp = place(root,art.pulp,0,9.76,-17,1.19,1.24);
  return ({thumb,c,s}) => {
    opacity(mount,thumb.turn);
    root.setAttribute('transform',thumb.axis);
    shaft.setAttribute('transform',`translate(${1.37*thumb.arc} 0) skewX(${-6.4*thumb.arc})`);
    const exposure = Math.min(1, .65*s+.74*Math.max(0,-c)+thumb.turn);
    opacity(joint,exposure);
    opacity(fold,1-exposure);
    opacity(pulp,1-exposure);
    const angle = thumb.turn*(16-6*thumb.across);
    nail.setAttribute('transform',`translate(${.41*c*(1-thumb.turn)+.43*thumb.arc} 9.48) rotate(${angle}) scale(${.35+exposure*.89} 1.21)`);
    opacity(nail,exposure);
  };
}

// Each hand has a light ramp of its own, since each turns its own way to the light.
let forms = 0;

function renderHand(layer,art) {
  const {shade,light} = art;
  // The detail starts from the skin itself, so what is laid over it can blend with it.
  svg('rect',{x:-14,y:-6,width:28,height:34,fill:art.skin},layer);
  pad(layer,shade,0,.25,7.38,3.93,.73);
  pad(layer,light,-1,4.63,5.24,7.03,.23);
  pad(layer,light,-4.1,7.67,1.12,4.78,.29,12);
  pad(layer,shade,4.8,7.2,1.38,5.59,.27,-9);
  const back = group(layer);
  backLines(back,art);
  const palm = group(layer);
  palmHeel(palm,art);
  palmLines(palm,art);
  const profile = group(layer);
  pad(profile,light,1.1,6.39,2.83,8.93,.55);
  pad(profile,shade,-.7,7.96,1.51,4.19,.54,-6);
  crease(profile,'M-1.1 5.9Q-.4 8.89 -.73 10.03M-.5 7.5L-.14 8.92',.055,.19);
  const tendons = [], fingers = [];
  for (let i=0; i<4; i++) {
    const tendon = group(back);
    pad(tendon,shade,-.93,-3.73,1.32,5.82,.26);
    pad(tendon,light,.09,-4.47,.99,5.58,.34);
    tendons.push(tendon);
    fingers.push(digit(layer,art,i));
  }
  const oppose = thumb(layer,art);
  // A palm is paler than the back of its hand, and far paler on dark skin (--oc-hand-palm
  // carries how much). It brightens the whole palm side in proportion as it turns into view,
  // so the creases stay as dark against it as they were (.oc-hand-paler).
  const paler = svg('rect',{class:'oc-hand-paler',x:-14,y:-6,width:28,height:34,opacity:0},layer);
  // The hand as one form in the key light: a lit side, and a shaded side as deep as a cheek's.
  const ramp = svg('linearGradient',{id:art.prefix+'hand-form-'+ ++forms,gradientUnits:'userSpaceOnUse'},art.defs);
  svg('stop',{offset:0,'stop-color':'var(--oc-hand-rim, var(--hero-skin-highlight))','stop-opacity':.16},ramp);
  svg('stop',{offset:.36,'stop-color':'var(--oc-hand-shade, var(--hero-skin-shadow))','stop-opacity':0},ramp);
  svg('stop',{offset:1,'stop-color':'var(--oc-hand-shade, var(--hero-skin-shadow))','stop-opacity':.5},ramp);
  svg('rect',{x:-14,y:-6,width:28,height:34,fill:'url(#'+ramp.id+')'},layer);
  svg('rect',{x:-14,y:-6,width:28,height:34,fill:'url(#'+art.pores.id+')'},layer);
  let frame, across = 0;
  const draw = () => {
    const {c,s} = frame;
    opacity(back,-c);
    opacity(palm,c);
    opacity(paler,c);
    opacity(profile,s*s);
    move(palm,0,0,frame.palm/6.19,1);
    frame.fingers.forEach((joint,i)=>{
      fingers[i](joint,c,s,across);
      tendons[i].setAttribute('transform',`translate(${joint.x} ${joint.height}) rotate(${-joint.x*3.42})`);
    });
    oppose(frame);
  };
  return {
    redraw(next) { frame = next; draw(); },
    /** Turn the light to come from `direction`, a vector in the hand's own frame. */
    relight([x,y]) {
      const far = Math.hypot(x,y) || 1;
      const [lx,ly] = [x/far,y/far];
      // From the lit edge of the hand, through the middle of the palm, to the far edge.
      for (const [end,sign] of [[1,1],[2,-1]]) {
        ramp.setAttribute('x'+end,(sign*9.5*lx).toFixed(2));
        ramp.setAttribute('y'+end,(11+sign*9.5*ly).toFixed(2));
      }
      if (lx === across) return;
      across = lx;
      if (frame) draw();
    },
  };
}

// Install on a close-up before the first pose. Build the surface once,
// and let the cast clip the detail directly to the animated silhouette.
// It stays at device resolution, including while turning or zooming.
export function detailHands(figure, paint = castPaint(figure)) {
  const art = anatomy(paint);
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
      const frame = handFrame(shape,step/128,roll,count);
      hand.redraw(frame);
      return frame.fill;
    }
    return [{
      fill:handFrame('rest',home,0).fill, scale:handScale, flex,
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
