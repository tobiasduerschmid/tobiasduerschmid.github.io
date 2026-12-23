import { fitMouth } from './portrait-mouth.mjs';

const svg = (tag, attrs, parent) => window.SongKit.svg(tag, attrs, parent);
const paint = node => 'url(#' + node.id + ')';
const clamp = n => Math.min(1, Math.max(0, n));

function gradient(defs, id, attrs, stops) {
  const node = svg('radialGradient', {id, ...attrs}, defs);
  for (const [offset, color, opacity = 1] of stops) {
    svg('stop', {offset, 'stop-color':color, 'stop-opacity':opacity}, node);
  }
  return paint(node);
}

// The commissures stay anchored. A smile pushes up through the lower lid,
// apprehension raises the inner upper lid and a downward gaze draws it down.
// The two margins meet on the same arc, even on a smile or a sidelong look.
export function lidPose(amount, mood, side) {
  const {wide, happy, misery, frown, browBias, down = 0, squeeze = 0} = mood;
  const t = clamp(amount);
  const blink = t * t * (3 - 2 * t);
  const cheek = clamp(.8 * happy + .2 * squeeze - .16 * side * (mood.cornerBias || 0));
  // Both lids follow the globe down. The upper lid travels farther.
  // Keep the lower rim seated against the iris as the cheek rises.
  const lift = 1.04 * cheek + .36 * frown + .12 * misery + .18 * blink + .52 * squeeze - .72 * down;
  // In an animated smile the upper lid can rise independently of the
  // cheek. Limit the opening so the iris remains seated under the lid.
  const bright = clamp(happy)*clamp(wide);
  const attention = 2.7*Math.tanh((1.72*wide + .92*bright)/2.7) - .23*happy - .94*frown - 2.35*down - .86*squeeze;
  const outer = attention - 1.29 * misery + .86 * side * browBias;
  const inner = attention + .68 * misery + .46 * side * browBias;
  return {blink, lift, outer, inner, cheek};
}

function eyePaints({defs, prefix, map}) {
  return {
    white:gradient(defs, prefix + 'eye', {cy:'.6', r:'.57'}, [
      [0,'#e4d7c9'], [.46,'#c7b6ab'], [.78,'#97776a'], [1,'#583127'],
    ]),
    shade:gradient(defs, prefix + 'lash-shadow', {cy:'.9', r:'.87'}, [
      [0,'#210b04',0], [.4,'#210b04',.03], [.74,'#200b06',.26], [1,'#160600',.84],
    ]),
    lid:gradient(defs, prefix + 'lid', {cy:'.45', r:'.49'}, [
      [0,map.complexion,.32], [.29,'#7c381f',.24], [.63,'#461d13',.46], [1,'#28100a',.77],
    ]),
    tear:gradient(defs, prefix + 'tear', {}, [
      [0,'#a35949',.93], [.5,'#773926',.61], [1,'#793427',0],
    ]),
    flush:gradient(defs, prefix + 'flush', {}, [
      [0,'#b84022',.19], [.52,'#ad3720',.105], [1,'#9a2f18',0],
    ]),
    light:gradient(defs, prefix + 'light', {}, [
      [0,'#ffcfad',.26], [.57,'#ffbf98',.12], [1,'#ffc59c',0],
    ]),
    glint:gradient(defs, prefix + 'glint', {}, [
      [0,'#fff8e9',.93],[.36,'#fff4dc',.68],[.64,'#ffe6c8',.19],[1,'#ffe6c8',0],
    ]),
  };
}

function fitEye({defs, map, prefix, sample, scale, paint:skin, edge}, eyes, iris, paints, i) {
  const r = map.radius;
  const cx = 400 + (map.pupils[i] - map.x) * scale;
  const side = i ? -1 : 1;
  const [x0,y0,x1,y1,x2,y2,x3,y3,x4,y4,x5,y5] = map.lid.map((value, index) =>
    index % 2 ? 185 + (value - map.eyes) * scale : cx + side * (value - map.pupils[0]) * scale);
  // A smile in the painting should not leave a permanent squint.
  // Compare the lid gap at the midpoint of the two cubics to the iris.
  const aperture = .375 * (y5-y1 + y4-y2);
  const relax = Math.max(0, 1.54*r*scale - aperture);
  const orbit = svg('mask', {id:prefix + 'orbit-' + i}, defs);
  svg('ellipse', {cx, cy:186, rx:16, ry:6.2, fill:edge}, orbit);
  svg('rect', {x:cx-16, y:179, width:32, height:14, fill:skin, mask:paint(orbit)},eyes);

  // A continuous skin surface covers the entire socket. Never cross-fade
  // with an open eye underneath, even on a single fractional blink frame.
  const point = (x,y) => x.toFixed(2) + ' ' + y.toFixed(2) + ' ';
  const start = 'M' + point(x0,y0), end = point(x3,y3);
  const arc = (a,b,c,d) => 'C' + point(a,b) + point(c,d);
  const mask = svg('mask',{id:prefix+'lid-'+i,maskUnits:'userSpaceOnUse',x:cx-15,y:177,width:30,height:17},defs);
  const outerEdge = point(x0-side*.62,y0+.1);
  const innerEdge = point(x3+side*.31,y3+.14);
  // Feather across the original lash roots with a short graduated border.
  // A hard cut here leaves a second, motionless lid above the moving one.
  const roots = .94 + 1.94 * map.lashes;
  const socket = 'M'+outerEdge+arc(x1,y1-roots,x2,y2-roots*.91)+innerEdge
    +arc(x4,y4+.38,x5,y5+.32)+outerEdge+'Z';
  for (const [width,opacity] of [[3.5,.13],[2.3,.3],[1.2,.57],[.4,1]]) {
    svg('path',{d:socket,fill:'white',stroke:'white','stroke-linejoin':'round',
      'stroke-width':width,opacity},mask);
  }
  const bed = svg('g',{mask:paint(mask)},eyes);
  const fold = sample('fold-' + i, map.pupils[i]-69, map.eyes+52, 138, 54);
  const bounds = {x:cx-13.4,y:179.42,width:26.8,height:11.16};
  svg('rect',{...bounds,fill:fold},bed);
  svg('rect',{...bounds,fill:paints.lid},bed);

  const clip = svg('clipPath',{id:prefix+'opening-'+i},defs);
  const margin = svg('path',{},clip);
  const globe = svg('g',{'clip-path':paint(clip)},eyes);
  const sclera = svg('path',{fill:paints.white,'data-hero-eye-surface':i ? 'right' : 'left'},globe);
  // Keep the two original gaze pivots. Sample well inside the limbus so
  // neither a lash nor a strip of white travels across the eye with it.
  const crop = .92 * r;
  iris.setAttribute('cx',cx);
  iris.setAttribute('cy',185.08);
  iris.setAttribute('r',r * scale * 1.02);
  iris.setAttribute('fill',sample('iris-'+i,map.pupils[i]-crop,map.eyes-2-crop,2*crop,2*crop,'var(--hero-eye, #482814)'));
  iris.setAttribute('stroke','#291511');
  iris.setAttribute('stroke-width','.25');
  globe.append(iris);
  svg('ellipse',{cx:x3,cy:y3,rx:3.5,ry:2.5,fill:paints.tear},globe);
  const shade = svg('path',{fill:paints.shade,opacity:.82},globe);
  // Corneal reflection of the same window in both eyes. It travels
  // less than the pupil and vanishes under the lash during a blink.
  const glint = svg('ellipse',{cx:cx-1.08,cy:184.17,rx:.89,ry:.78,fill:paints.glint},globe);
  const lidShadow = svg('path',{fill:'#371913',opacity:.38},eyes);
  const lowerRim = svg('path',{fill:'#562516',stroke:'#41170a','stroke-width':.49,'stroke-opacity':.38},eyes);
  const crease = svg('path',{fill:'#35160e'},eyes);
  const water = svg('path',{fill:'#fff2de'}, eyes);
  const lash = svg('path',{fill:'#23100b',stroke:'#29130c','stroke-width':.32,'stroke-opacity':.48},eyes);
  const fan = svg('path',{fill:'#200c09',opacity:.53 * map.lashes},eyes);

  // Light catches the cheek as it rises. The lower socket stays attached
  // to this plane while the pupil moves freely inside the aperture.
  const cheek = svg('g',{},eyes);
  svg('ellipse',{cx:cx-side*4,cy:201,rx:14,ry:10,fill:paints.flush},cheek);
  svg('ellipse',{cx:cx-side*2,cy:197,rx:10,ry:4,fill:paints.light},cheek);
  let previous, previousBlink, previousCheek, previousLight, previousGaze;
  return (amount, mood) => {
    const gaze = 'translate(' + (1.85*mood.look).toFixed(2) + ' ' + (1.6*mood.down).toFixed(2) + ')';
    if (gaze !== previousGaze) {
      glint.setAttribute('transform', gaze);
      previousGaze = gaze;
    }
    const {blink:t,lift,outer,inner,cheek:raise} = lidPose(amount,mood,side);
    const flush = +raise.toFixed(2);
    if (flush !== previousCheek) {
      cheek.setAttribute('opacity',flush);
      cheek.setAttribute('transform',`translate(${-side*flush} ${-2*flush})`);
      previousCheek = flush;
    }
    const state = [t,lift,outer,inner].map(n=>n.toFixed(3)).join();
    if (previous === state) return;
    previous = state;
    const mix = (a,b) => a + (b-a) * t;
    const lo = y5+.22*relax-lift*1.2+1.12*t, li = y4+.2*relax-lift*.75+.74*t;
    const a = mix(x1,x5), b = mix(y1-outer-1.1*relax,lo);
    const c = mix(x2,x4), d = mix(y2-inner-.94*relax,li);
    const top = start + arc(a,b,c,d) + end;
    const bottom = arc(x4,li,x5,lo) + point(x0,y0) + 'Z';
    const opening = top+bottom;
    margin.setAttribute('d',opening);
    sclera.setAttribute('d',opening);
    shade.setAttribute('d',opening);
    lidShadow.setAttribute('d',top+arc(c,d-1.05,a,b-1.94)+point(x0,y0)+'Z');
    lowerRim.setAttribute('d',start+arc(x5,lo+.96,x4,li+.77)+end+bottom);
    water.setAttribute('d',start+arc(x5,lo+.41,x4,li+.18) + end + bottom);
    lash.setAttribute('d',top + arc(c,d-.39,a,b-1.34) + point(x0,y0) + 'Z');
    // The fold follows the opening with less travel than the lash line.
    // On closure it gives way to the lid, leaving a single dark margin.
    const tail = y1 - 2.1 - .6*(outer+relax)*(1-t) + 1.34*t;
    const root = y2 - 2.2 - .62*(inner+relax)*(1-t) + 1.34*t;
    crease.setAttribute('d',start + arc(x1,tail,x2,root) + end
      + arc(x2,root-.45,x1,tail-.67) + point(x0,y0) + 'Z');
    // Distance between the two cubics at their midpoint. At the same
    // blink time a smiling eye admits less light than a surprised one.
    // Shade the globe under the lashes before the two margins meet.
    const gap = .375 * (lo-b + li-d);
    const light = t > 0 ? clamp((gap-.68)/2.1) : 1;
    const visibility = 1 - (1-light*light*(3-2*light))*clamp(t*2.6);
    if (visibility !== previousLight) {
      globe.setAttribute('opacity',visibility);
      previousLight = visibility;
    }
    if (t !== previousBlink) {
      previousBlink = t;
      crease.setAttribute('opacity',.34-.27*t);
      lowerRim.setAttribute('opacity',.54-.35*t);
      water.setAttribute('opacity',.31*(1-t)**3);
      lash.setAttribute('opacity',.89-.08*t);
    }
    // Short, tapered lashes attached to the outer third of the cubic.
    const onLid = (p,q,r,s,u) => (1-u)**3*p + 3*(1-u)**2*u*q + 3*(1-u)*u*u*r + u**3*s;
    let hairs = '';
    for (const [u,length] of [[.014,.67],[.045,1.12],[.09,.85],[.113,1],[.153,.55],[.183,1.05],[.208,.82],[.276,.74],[.32,.53]]) {
      const x = onLid(x0,a,c,x3,u);
      const y = onLid(y0,b,d,y3,u)-.14;
      const reach = (1.94 - u*3.35) * length * map.lashes;
      const dy = ((t-.39)*1.94 - 1.68*u) * length * map.lashes;
      hairs += 'M'+point(x,y)+'q'+point(-side*.7,dy*.25)+point(-side*reach,dy)
        +'Q'+point(x-side*.42,y+dy*.22-.31)+point(x+side*.16,y-.18)+'Z';
    }
    fan.setAttribute('d',hairs);
  };
}

function fitEyes(context) {
  const {head} = context;
  const eyes = head.querySelector('[data-hero-slot="eye-shape"]');
  const pupils = Array.from(eyes.querySelectorAll('g[clip-path]'),g=>g.querySelector('circle'));
  if (pupils.length !== 2 || pupils.some(p=>!p)) return;
  // Remove the stage-scale squash and second blink clock. Project each
  // moving lid directly on the socket plane, in the same units as the iris.
  const plane = eyes.closest('[data-hero-turn-plane]');
  plane.append(eyes);
  eyes.replaceChildren();
  for (const layer of head.querySelectorAll('[data-hero-motion="closed-eyelids"], [data-hero-motion="eyelash-blink"], [data-hero-motion="eye-blink"]')) {
    layer.setAttribute('display', 'none');
  }
  const paints = eyePaints(context);
  const lids = pupils.map((iris,i)=>fitEye(context,eyes,iris,paints,i));
  return (amount,mood) => {
    for (const close of lids) close(amount,mood);
  };
}

export function fitFeatures(context) {
  return {speak:fitMouth({...context,gradient}), blink:fitEyes(context)};
}
