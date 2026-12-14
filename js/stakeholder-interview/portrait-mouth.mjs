// The visible lip line is a single joint shared by two curved surfaces.
// Coordinates are in half-mouth widths, with positive y toward the chin.
const svg = (tag, attrs, parent) => window.SongKit.svg(tag, attrs, parent);
const paint = node => 'url(#' + node.id + ')';
const clamp = n => Math.min(1, Math.max(0, n));
const round = n => +n.toFixed(4);

/** The cheek pulls at the corners. The mandible opens beneath a much
 * quieter upper lip. Both arcs end at exactly the same two points. */
export function lipPose(mood, speech, width) {
  const {smile, happy, misery, browBias, frown} = mood;
  const joy = clamp(smile / 1.65);
  const tension = clamp(-smile + .22 * misery);
  const open = clamp(speech);
  const purse = clamp((1 - width) * 5 + mood.round * .45);
  // Lips pressed together roll inward and thin, the way resolve or a held-back word shows.
  // Speech parts them again.
  const press = clamp(mood.press || 0) * (1 - clamp(4 * open));
  // Rounding draws both corners forward and releases the cheek pull.
  // Carrying the full smile through a rounded vowel makes a sharp V.
  const span = .98 + .107 * joy * (1-purse) - .045 * tension - .146 * purse + .33 * clamp(width-1) - .03 * press;
  const angle = open * .31;
  const drop = 1.64 * Math.sin(angle);
  // At lip contact the cheek can keep lifting while the corners stop
  // short of a deep bow. Keep this continuous across voiced consonants.
  const release = 1 - .14 * joy*joy * (1-clamp(3*open));
  const lift = (.37*joy*release - .112*tension - .028*frown) * (1-.79*purse) * (1-.29*open);
  // A knowing smile can favor one corner without pulling up the whole
  // brow. Keep both corners on the same arc through a rounded syllable.
  const offset = (.009 + .048 * browBias + .136 * (mood.cornerBias || 0) + .019 * happy) * (1-.74*purse);
  // Release the last bit of cheek pull as a smile fades. A fixed
  // upturn would still read as amusement after a difficult answer.
  const corners = -.025 * clamp(2*smile) - lift + .24 * drop + .02 * press;
  const upper = -(.205 + .18*joy*(1-purse)) * drop - .04 * joy * (1 - .6 * press) + .008 * purse;
  const lower = upper + drop;
  return {span, upper, lower, left: corners + offset, right: corners - offset, purse, joy, press};
}

function rim({span, left, right, purse, upper, lower}, middle) {
  const point = (x,y) => round(x * span) + ' ' + round(y);
  const a = point(-1,left), b = point(1,right), centre = point(.012,middle);
  // On "oo" the lips touch along both sides of the opening. End the
  // contact at the same point on both lips, then bow around the vowel.
  const contact = .54 * purse * clamp((lower-upper)*9);
  const radius = 1 - contact;
  const edge = corner => corner + contact * (upper + .44*(lower-upper) - corner);
  const start = point(-radius,edge(left)), end = point(radius,edge(right));
  const pull = .34 - .18*purse;
  const l = point(-radius*(.67+.18*purse), edge(left)*pull + middle*(1-pull));
  const r = point(radius*(.66+.19*purse), edge(right)*pull + middle*(1-pull));
  const u = point(-.31*radius,middle-.023*(1-purse)), v = point(.28*radius,middle-.018*(1-purse));
  const front = 'C' + l + ' ' + u + ' ' + centre + 'C' + v + ' ' + r + ' ' + end;
  const back = 'C' + r + ' ' + v + ' ' + centre + 'C' + u + ' ' + l + ' ' + start;
  return {
    forward:'M' + a + (contact ? 'L' + start + front + 'L' + b : front),
    back:contact ? 'L' + end + back + 'L' + a : back,
    inside:'M' + start + front, returnInside:back,
  };
}

// Project the centre and two sides of each arch separately. The centre
// carries the philtrum and lip texture, the sides rotate out to the dimples.
// Overlapping weights avoid a hard join at each change of tangent.
function lipSurface({defs, prefix, map}, parent, name, direction, panels) {
  const clip = svg('clipPath', {id:prefix + name}, defs);
  const edge = svg('path', {}, clip);
  const skin = svg('g', {'clip-path':paint(clip)}, parent);
  const surfaces = panels.map(attrs => svg('rect',attrs,skin));
  return (pose, cy, curve) => {
    const {span,left,right,purse} = pose;
    edge.setAttribute('d', curve.forward + 'H1.65V' + direction * 1.45 + 'H-1.65V' + left + 'Z');
    const thickness = 1 + .12 * purse - .07 * pose.joy - .2 * pose.press;
    const matrix = (slope,y) => 'matrix(' + [span,slope,0,thickness,0,y].map(round).join(' ') + ')';
    surfaces[0].setAttribute('transform', matrix(0,cy));
    for (const [i,side] of [-1,1].entries()) {
      const corner = side < 0 ? left : right;
      const displacement = corner - cy + map.lips[3+i] * thickness;
      const tangent = displacement * (1.45 - purse*.27);
      surfaces[i+1].setAttribute('transform', matrix(side * tangent, cy + displacement - tangent));
    }
  };
}

export function fitMouth(context) {
  const {head, defs, map, prefix, scale, gradient} = context;
  const original = head.querySelector('.song-hero-expression-mouth');
  if (!original) return;
  const [cx,cy,radius] = map.lips;
  const x = 400 + (cx-map.x)*scale, y = 185 + (cy-map.eyes)*scale;
  const mouth = svg('g', {class:'song-hero-expression-mouth',transform:'translate('+ x +' '+ y +') scale('+radius*scale+')'});
  original.replaceWith(mouth);
  head.querySelector('[data-hero-slot="mouth-style"]').setAttribute('opacity','0');

  // Keep all weights in *source* space, inside the sampled skin. A mask
  // on the assembled face can expose the edge of a narrowed or rotated
  // section, or draw beard hairs into the dimples on a rounded vowel.
  const falloff = gradient(defs,prefix+'lip-fade',{},[
    [0,'white'],[.52,'white'],[.67,'white',.89],[.87,'white',.22],[1,'white',0],
  ]);
  function region(name,x,y,rx,ry) {
    const mask = svg('mask',{id:prefix+name,maskUnits:'userSpaceOnUse',x:-1.6,y:-.9,width:3.2,height:1.9},defs);
    svg('ellipse',{cx:x,cy:y,rx,ry,fill:falloff},mask);
    return paint(mask);
  }
  // The neutral skin either side of the lips stays on the cheek. It
  // replaces only the two baked-in commissures underneath the live ones.
  for (const side of [-1,1]) {
    const left = .91 * side - .42;
    const fill = context.sample('cheek-'+side,cx+left*radius,cy-.56*radius,.84*radius,.32*radius);
    svg('rect',{x:left,y:-.4,width:.84,height:.65,fill,mask:region('dimple-'+side,.91*side,-.08,.415,.31)},mouth);
  }
  const fill = context.sample('lip-skin',cx-1.45*radius,cy-.72*radius,2.9*radius,1.5*radius);
  const panels = [0,-1,1].map(side=>({
    x:-1.45,y:-.72,width:2.9,height:1.5,fill,
    mask:side ? region('corner-'+side,side*.778,-.058,.528,.58) : region('middle',0,.025,.897,.662),
  }));
  const upper = lipSurface(context,mouth,'upper',-1,panels);
  const lower = lipSurface(context,mouth,'lower',1,panels);
  // A soft hollow follows the smiling cheek outside each lip corner.
  // Release the crease as the lips round, especially on a narrow vowel.
  const hollow = gradient(defs,prefix+'smile-fold',{},[
    [0,'#491b10',.36],[.47,'#572015',.18],[1,'#582213',0],
  ]);
  const folds = [-1,1].map(side => {
    const fold = svg('g',{},mouth);
    svg('ellipse',{cx:.045*side,cy:-.054,rx:.113,ry:.246,fill:hollow,
      transform:'rotate('+side*19+')'},fold);
    return fold;
  });

  const cavity = svg('g',{class:'song-hero-singing-mouth'},mouth);
  const inside = svg('path',{class:'song-hero-mouth-interior',fill:gradient(defs,prefix+'throat',{cy:'.86',r:'.67'},[
    [0,'#713732'],[.43,'#471e19'],[.74,'#2c1110'],[1,'#381615'],
  ])},cavity);
  const aperture = svg('clipPath',{id:prefix+'aperture'},defs);
  const opening = svg('path',{},aperture);
  const dental = svg('g',{'clip-path':paint(aperture)},cavity);
  const teeth = svg('g',{},dental);
  const enamel = gradient(defs,prefix+'enamel',{cy:'.94',r:'.55'},[
    [0,'#ddcfc2'],[.44,'#c2a896'],[.75,'#845c50'],[1,'#4b241f'],
  ]);
  // Fixed dental arch with rounded contacts. The lower lip can cover it
  // completely, including on the way into and out of a consonant.
  svg('path',{class:'song-hero-mouth-teeth',fill:enamel,
    d:'M-.83 -.32Q0 -.41 .83 -.32Q.8 -.03 .63 .01Q.59 .03 .53 .027Q.48 .07 .35 .062Q.31 .09 .18 .079Q.06 .094 0 .084Q-.13 .094 -.18 .077Q-.31 .084 -.36 .061Q-.49 .066 -.54 .03Q-.68 .043 -.77 -.035Z'},teeth);
  const contact = gradient(defs,prefix+'contact',{cy:'.73',r:'.55'},[
    [0,'#623a31',.46],[.42,'#704435',.23],[1,'#855846',0],
  ]);
  for (const [cx,cy] of [[-.54,.03],[-.36,.061],[-.18,.077],[0,.084],[.18,.079],[.35,.062],[.53,.027]]) {
    svg('ellipse',{cx,cy:cy-.075,rx:.029,ry:.105,fill:contact},teeth);
  }
  const tongue = svg('ellipse',{rx:.54,ry:.145,cx:.014,fill:gradient(defs,prefix+'tongue',{cy:'.15'},[
    [0,'#a05a54'],[.65,'#803f3b'],[1,'#572922'],
  ])},dental);
  const shadow = svg('path',{fill:gradient(defs,prefix+'lip-shadow',{cy:'.67',r:'.69'},[
    [0,'#200907',0],[.5,'#230807',.05],[1,'#270a07',.9],
  ])},dental);
  const seam = svg('path',{class:'song-hero-expression-seam'},mouth);
  let previous;
  return pose => {
    const state = Object.values(pose).map(round).join();
    if (state === previous) return;
    previous = state;
    const top = rim(pose,pose.upper), bottom = rim(pose,pose.lower);
    upper(pose,pose.upper,top);
    lower(pose,pose.lower,bottom);
    for (const [i,fold] of folds.entries()) {
      const corner = i ? pose.right : pose.left;
      const pull = clamp(.47*pose.joy - 1.94*corner)*(1-pose.purse);
      fold.setAttribute('opacity',round(pull));
      fold.setAttribute('transform',`translate(${round(i ? pose.span : -pose.span)} ${round(corner)})`);
    }
    seam.setAttribute('d',top.forward + rim(pose,pose.upper+.016).back + 'Z');
    const gap = pose.lower - pose.upper;
    cavity.setAttribute('display', gap > .003 ? 'inline' : 'none');
    if (gap <= .003) return;
    const cut = top.inside + bottom.returnInside + 'Z';
    for (const path of [inside,opening,shadow]) path.setAttribute('d', cut);
    tongue.setAttribute('cy',pose.lower+.046+.04*pose.purse);
    tongue.setAttribute('opacity',.8 * clamp((gap-.11)*5) * (1-.52*pose.purse));
    const reveal = clamp((gap-.041+.026*pose.joy)/.162);
    teeth.setAttribute('opacity', reveal * (1-.96*pose.purse));
    teeth.setAttribute('transform', 'translate(0 ' + (.012*pose.joy-.065*pose.purse-.012) + ')');
  };
}
