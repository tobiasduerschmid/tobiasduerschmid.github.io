// The hand rotates about the forearm, with +Y along the fingers. The
// cast mirrors the whole arm for left-handed poses. Distances are in
// local units, in the order little, ring, middle and index.
// A straight middle finger is about three quarters of the palm's length and
// four times as long as it is wide, and the whole hand about as long as the
// face from chin to hairline. Keep the wrist itself the same size as the end
// of the forearm, including when the hand turns.
export const handScale = 1.145;
const wrist = 4.4 / handScale;
// Base across the knuckle arch, distance from wrist, spread in degrees,
// thickness and length. The middle and ring travel as a loose pair.
const rest = [[-4.06,11.1,-3.5,.84,.72], [-1.78,12.04,-1.8,.96,.92], [.65,12.69,-.5,1.02,.99], [3.23,12.32,-4.6,.985,.89]];
// A talking hand is relaxed: its fingers lie together and converge a little
// toward the middle one. Spread and straight, the same hand waves, and the
// gaps between its fingers make each finger look thin.
// Keep the same bone lengths and pad widths as the palm turns. The
// little finger reaches about as far as the last joint of the ring.
const flat = [[-4.13,11.34,1.7,.887,.766], [-1.77,12.26,-.85,1.035,.967], [.92,12.87,-.3,1.09,1.045], [3.61,12.6,-2.8,1.055,.945]];
const spread = angles => flat.map(([x,y,,width,length],i) => [x,y,angles[i],width,length]);
const open = spread([9.3,1.45,-.6,-7.2]);
const point = spread([4,3,0,1.4]);
const counting = spread([10.5,5.3,-.5,-8]);
const poses = {rest, flat, open, point};

const mix = (a,b,t) => a+(b-a)*t;
const unit = t => Math.max(0,Math.min(t,1));
const smooth = t => unit(t)**2 * (3 - 2*unit(t));
// A rounded pad passes over the preceding joint as the finger unfolds.
// Blend the two outlines where they meet to avoid a sudden change in speed.
const envelope = (a,b) => Math.max(a,b) + .25 * Math.max(0,1-Math.abs(a-b))**2;
const xy = (x,y) => Math.round(x*1000)/1000+' '+Math.round(y*1000)/1000+' ';

// Each digit has its own frame. Transform the solid, the surface details
// and the cast shadow from the same coordinates. In particular the
// transverse radius is perpendicular to the finger even in profile.
function bone(x,y,dx,dy,width,arc=0,artLength=11.25) {
  const length = Math.hypot(dx,dy);
  const nx = dy/length, ny = -dx/length;
  const position = (along,across) => {
    const offset = width*(across + arc*Math.max(0,4*along*(1-along)));
    return [x+dx*along+nx*offset, y+dy*along+ny*offset];
  };
  const axis = 'matrix('+xy(nx*width,ny*width)+xy(dx/artLength,dy/artLength)+xy(x,y)+')';
  return {position, at:(u,v) => xy(...position(u,v)), axis, length, normal:[nx,ny]};
}

function finger(pose, i, t, grip, c, s, count, breadth) {
  const countingHand = pose === point;
  const raise = countingHand ? smooth(count - (3-i)) : 1;
  const fanOut = countingHand ? smooth(count-1)*raise : 0;
  const [root, height, angle, radiusScale, scale] = rest[i].map((value,k) =>
    mix(value,mix(pose[i][k],counting[i][k],fanOut),t));
  const width = radiusScale * breadth;
  // The little finger curls first. Project the three phalanges separately,
  // preserving the rounded pad as the last joint turns toward the camera.
  const curl = grip + (.45 - .3*i)*grip*(1-grip);
  // In a conversational offer the outside fingers cup the palm even
  // before a full grip. Keep a pointing index and flat contacts straight.
  const cup = pose === open ? t*[.43,.285,.12,.04][i] : 0;
  const relaxed = (1-t)*[.3,.24,.12,.055][i];
  const bend = (.98-.114*i + relaxed)*curl + cup*(1-curl);
  const tuck = (1-raise)*smooth((t-.2-.03*i)/.47);
  // Resolve each phalanx along the palm and out of its plane. Depth
  // becomes visible sideways travel as the wrist turns into profile.
  const baseAngle = mix(.35*bend,1.34,tuck);
  const middleAngle = mix(bend,2.38,tuck);
  const tipAngle = mix(1.36*bend,2.97,tuck);
  const proximal = scale*4.6*Math.cos(baseAngle);
  const middle = proximal + scale*3.4*Math.cos(middleAngle);
  const distal = middle + scale*2.22*Math.cos(tipAngle);
  const baseDepth = scale*4.6*Math.sin(baseAngle);
  const jointDepth = baseDepth + scale*3.4*Math.sin(middleAngle);
  const tipDepth = jointDepth + scale*2.22*Math.sin(tipAngle);
  // As a fingertip folds back, the next joint takes over the outline.
  // Follow that joint in depth too, or a hidden tip pulls the silhouette
  // out past the knuckle during the turn into a pointing gesture.
  const padDepth = mix(tipDepth,jointDepth,smooth((tipAngle-1.12)/.76));
  const depth = mix(padDepth,baseDepth,smooth((middleAngle-1.12)/.76));
  const reach = envelope(distal+scale*1.03, envelope(middle+1.18*width, proximal+1.28*width));
  const spread = angle*Math.PI/180;
  const fan = pose === open ? 1 : pose === flat ? .52 : .08;
  const delta = [.58,.19,-.13,-.73][i]*mix(.08,fan,t)*curl;
  const dx = c*(delta-reach*Math.sin(spread)-.62*Math.sin(Math.PI*tuck)) - s*depth;
  const dy = reach*Math.cos(spread);
  const x = root*c - s*[.89,.11,-.57,-.39][i];
  const run = mix(dx,[.31,.095,-.13,0][i]*c,tuck);
  // The first joint sits outside the chord from the knuckle to the
  // tip. Measure its perpendicular distance in widths of this digit.
  const chord = Math.hypot(run,dy);
  const bow = s*(proximal*depth - reach*baseDepth)/(width*chord);
  const arc = (1-tuck)*(c*[-.33,-.09,.12,.29][i]*(.67+.33*t) + bow);
  const {axis,at:contour,length,normal} = bone(x,height,run,dy,width,arc);
  // The outer surface rolls over the middle joint when pointing.
  const radius = mix([.88,.92,.95,.92][i],1.28,tuck);
  const cap = 1 - radius*width/length;
  // Slightly asymmetric contours around the proximal and distal joints.
  // A bent fingertip foreshortens the last segment first.
  const round = smooth((tuck-.35)/.65);
  const dip = mix(Math.min(.78,Math.max(.63,middle/reach)),.71,round);
  // In a tight curl there is a single rounded knuckle above the web.
  // Compress the whole contour to its cap, keeping controls in order.
  const at = (u,r) => {
    if (u <= 0) return contour(u,r);
    return contour(u*Math.min(1,cap/.82),mix(r,Math.sign(r)*radius,round));
  };
  // A soft pad past each joint, with a narrower waist between the two.
  // Return the root inside the palm so a splayed digit never exposes
  // the square end of its first bone along the edge of the hand.
  const edge = 'M'+at(-.24,0)
    +'C'+at(-.18,1.24-.29*round)+at(-.04,1.52-.34*round)+at(.16,1.36)
    +'C'+at(.28,1.26)+at(.32,1.18)+at(.39,1.22)
    +'C'+at(.445,1.23)+at(.5,1.065)+at(.58,1.045)
    +'Q'+at(dip-.04,1.035)+at(dip,1.07)+'Q'+at(.78,1.02)+contour(cap,radius)
    +'C'+contour(1+.32*(1-cap),radius*.93)+contour(1+.38*(1-cap),-radius*.83)+contour(cap,-radius)
    +'Q'+at(.8,-1.02)+at(dip,-1.065)+'Q'+at(dip-.065,-1.03)+at(.52,-1.085)
    +'C'+at(.44,-1.14)+at(.41,-1.28)+at(.35,-1.23)
    +'C'+at(.21,-1.17)+at(.13,-1.45)+at(0,-1.355+.3*round)
    +'Q'+at(-.2,-1.31+.38*round)+at(-.24,0)+'Z';
  // Project the knuckles into the same frame as the painted surface.
  // A folded tip returns down the palm, outside the raised finger.
  const along = 11.25/reach;
  const sideways = s*run*(1-tuck)/(length*length);
  const joint = (y,z) => (y + sideways*(depth*y - z*reach))*along;
  const last = joint(middle,jointDepth);
  // Once a digit doubles back, its visible end is the knuckle. The
  // nail travels on a second axis from that knuckle down to the palm.
  // The folded fingertips angle gently together toward the thumb.
  const exposure = Math.max(0,-Math.cos(tipAngle));
  let folded;
  if (tuck > 0 && exposure > 0) {
    const drop = dy - distal + .23*scale*Math.cos(tipAngle);
    const inward = [.32,.22,-.03,-.5][i]*c;
    const across = (inward - s*(tipDepth-baseDepth)*.35)*exposure;
    const end = bone(x+run,height+dy,across,-drop,width,0,5.5);
    folded = {axis:end.axis, normal:end.normal, exposure};
  }
  return {axis,edge,tuck,length,arc,normal,contour, proximal:joint(proximal,baseDepth), distal:last,
    pad:Math.min(1,(11.25-last)/3.25), facing:Math.sin(tipAngle)*c, folded, x, height, tip:[x+run,height+dy]};
}

// Round each interdigital space into the palm, following the knuckles
// as they fold. A straight palm edge leaves slits behind the bent joints.
function web(a,b) {
  // Attach both lips *inside* their moving digits. A lip projected
  // straight up from the root can stick out when the finger inclines.
  const [left,right] = a.x < b.x ? [a,b] : [b,a];
  const inset = smooth((right.x-left.x)/2.4);
  const lip = (f,side) => f.contour(Math.min(.57,3.75/f.length),side*inset);
  const fold = (f,side) => f.contour(Math.min(.22,1.18/f.length),side*1.29*inset);
  return 'M'+right.contour(-.12,0)+'L'+lip(right,-1)
    +'C'+fold(right,-1)+fold(left,1)+lip(left,1)+'L'+left.contour(-.12,0)+'Z';
}

// Carry the sides of the palm into the knuckles, including the side
// revealed by an opposing thumb. In profile these joins turn inward.
function outerEdge(edge, finger, palm) {
  const heel = xy(.76*palm*edge,4.83);
  const side = xy(palm*edge,7.24);
  const base = finger.contour(-.23,(1.44+.12*finger.tuck)*edge);
  const end = finger.contour(.21,1.19*edge);
  const inner = finger.contour(.08,0);
  return edge>0 ? 'M'+heel+'C'+side+base+end+'L'+inner+'Z'
    : 'M'+inner+'L'+end+'C'+base+side+heel+'Z';
}

// The fold connecting the thumb and the index is a broad saddle. Its
// edge retreats into the palm in profile and when the thumb is tucked.
function thumbWeb(thumb, tip, index) {
  // The projecting thumb crosses the index after the palm turns
  // edge-on. Wind by the projected order or the web cuts out the skin.
  const gap = tip-index.x;
  const side = Math.sign(gap)*smooth(Math.abs(gap)/5.4);
  const start = thumb(.64,-1.08*side);
  const near = thumb(.39,-1.59*side);
  const far = index.contour(-.21,1.24*side);
  const end = index.contour(.24,1.07*side);
  const saddle = thumb(.21,0);
  const knuckle = index.contour(-.11,0);
  return gap>0 ? 'M'+saddle+'L'+start+'C'+near+far+end+'L'+knuckle+'Z'
    : 'M'+knuckle+'L'+end+'C'+far+near+start+'L'+saddle+'Z';
}

// Blend the exposed thumb muscle all the way into the wrist. Match
// the tangent at both ends, including on the way through a side view.
// When that side recedes inside the palm, close it at the hidden root.
function thumbHeel(position, side, turn, outside) {
  const shoulder = position(.3,side*2.22+.33*outside);
  const shaft = position(.42,side*1.87+.12*outside);
  const exposed = smooth((side*shoulder[0]-wrist+.55)/1.78);
  const blend = (a,b) => xy(mix(a[0],b[0],exposed),mix(a[1],b[1],exposed));
  const start = blend(position(-.33*(1-turn),0),[side*wrist,0]);
  const low = blend(position(-.2*(1-turn),side*1.52),[side*wrist,2.15]);
  const tangent = shoulder.map((v,i) => v + (v-shaft[i])*1.45);
  const high = blend(position(.11,side*2.97+.37*outside),tangent);
  return side > 0 ? 'M'+start+'C'+low+high+xy(...shoulder)+'C'+xy(...shaft)
    : xy(...shaft)+xy(...shoulder)+'C'+high+low+start+'Z';
}

// The thumb has a full heel and a tapered pad. Keep the nail and
// the contour in the same transverse scale as the wrist turns.
function thumb(pose,t,grip,c,s,count,index,breadth) {
  // The pad shows its full breadth as the thumb opens away from the index.
  const opening = pose === open ? smooth((t-.45)/.48) : 0;
  const girth = (.925 + .067*opening) * breadth;
  const folded = pose === point;
  const flat = pose === poses.flat;
  const turn = folded ? smooth((t-.39)/.6) : 0;
  const span = flat ? 10.43-1.3*grip : 12.65-1.47*grip;
  const base = (3.34+1.15*turn)*c - 1.57*s;
  // The pad slides across the folded digits to free the next one.
  // On three it holds the little finger down. On four it comes back
  // to the palm, leaving daylight around the little finger.
  const release = n => smooth((count-n)/.82);
  const middle = release(1), ring = release(2), little = release(3);
  const across = -1.53 - 1.24*middle - 1.76*ring + 1.24*little;
  const height = 12.93 - .22*middle - .96*ring - 1.42*little;
  // A loose beat draws the thumb in with the curled fingers.
  const opposition = folded ? 5.15-1.55*smooth(t/.55) : 5.15-3.12*smooth(c)-1.45*grip*s;
  // The thumb swings out of the plane of the palm. As the wrist
  // turns toward the viewer it leads the fingers into the open pose.
  const projected = c*mix(6.66-.21*grip,folded?6.3:span,t)-s*opposition;
  const tip = mix(mix(projected,span,.64*opening),across,turn);
  const y = mix(14.51,folded?height:flat?14.6+.37*grip:13.46+.24*grip,t);
  const {axis,normal} = bone(base,4.71,tip-base,y-4.71,girth);
  // The folded thumb lies on top of the palm. Its first metacarpal
  // recedes behind the heel, leaving a smooth outside contour.
  const joint = base - 2.1*turn;
  // When the thumb abducts, its last joint extends back slightly.
  // The web and the pad follow the same bow as the nail and its folds.
  const extension = folded ? 0 : t * (1-.57*grip);
  const arc = mix((.48-(flat ? .8 : 1.12)*extension)*c+.24*s,.36+.09*ring,turn);
  const {at,position,length} = bone(joint,4.71,tip-joint,y-4.71,girth*(1-.28*turn),arc);
  // The outer edge swells at the heel, dips beside the joint and
  // runs up the nail. The soft pad rounds over sooner on the inside.
  // Reverse this asymmetry continuously when the hand turns over.
  const outside = mix(c, .15, turn);
  const cap = 1-1.13*girth/length;
  const edge = thumbHeel(position,1,turn,outside)+at(.49,1.39)+at(.554,1.4)
    +'Q'+at(.61,1.54)+at(.67,1.28)
    +'C'+at(.741,1.12)+at(.812,1.32)+at(cap,1.065+.19*outside)
    +'C'+at(1+.29*(1-cap),.9+.41*outside)+at(1+.25*(1-cap),-.82+.41*outside)+at(cap,-1.065+.19*outside)
    +'C'+at(.812,-1.32)+at(.741,-1.12)+at(.67,-1.28)
    +'Q'+at(.61,-1.54)+at(.554,-1.4)
    +'C'+at(.49,-1.39)+thumbHeel(position,-1,turn,outside);
  // Keep the saddle until the thumb is safely inside the palm.
  const web = turn < .5 ? thumbWeb(at,tip,index) : '';
  return {axis,normal,edge:edge+web,turn,arc,outside,across:smooth((count-1)/3)};
}

export function handFrame(shape, grip, roll, count=1, breadth=1) {
  const pose = poses[shape];
  const t = pose === rest ? 0 : unit(roll);
  const angle = pose === flat ? 0 : Math.PI*t;
  // At half turn the thumb edge is nearest the camera. The palm
  // faces inward, so palmward depth projects onto -X, not +X.
  const c = -Math.cos(angle), s = Math.sin(angle);
  const palm = Math.hypot(mix(5.22,5.42,t)*c,2.54*s);
  const heel = Math.hypot(4.71*c,3.19*s);
  const fingers = pose.map((_,i)=>finger(pose,i,t,grip,c,s,count,breadth));
  const thumbFrame = thumb(pose,t,grip,c,s,count,fingers[3],breadth);
  // All sections have the same winding. Their union also clips the
  // moving grain, directional light and contact shadow of the cast.
  // Mirror the fullness of the thumb pad and the lower little-finger
  // knuckle as the hand turns. Keep the heel tangent to the wrist.
  const arch = 13.28-1.18*s*s;
  // The two pads of the heel fill out the palm right above the wrist: the
  // thumb's on its side of the hand, and a smaller one under the little finger.
  const pads = [heel+.83+.52*c, heel+.83-.52*c];
  const surface = 'M'+xy(wrist,0)+'C'+xy(wrist,2.12)+xy(pads[0],3.28)+xy(palm-.22,7.41)
    +'C'+xy(palm+.16,10.74)+xy(palm-.55,arch-.8-.32*c)+xy(0,arch)
    +'C'+xy(-palm+.55,arch-.8+.32*c)+xy(-palm-.16,10.74)+xy(-palm+.22,7.41)
    +'C'+xy(-pads[1],3.28)+xy(-wrist,2.12)+xy(-wrist,0)
    +'C'+xy(-wrist,-4.8)+xy(wrist,-4.8)+xy(wrist,0)+'Z';
  // The nearest and farthest roots trade places as the hand rolls.
  // Keep the two joins wound with the palm even in an edge-on view.
  const left = fingers.reduce((a,b) => a.x < b.x ? a : b);
  const right = fingers.reduce((a,b) => a.x > b.x ? a : b);
  const fill = surface+outerEdge(-1,left,palm)+outerEdge(1,right,palm)
    +fingers.map((f,i)=>f.edge+(i ? web(fingers[i-1],f) : '')).join('')+thumbFrame.edge;
  return {fill, fingers, thumb:thumbFrame, c, s, palm, t};
}

// Contact targets use the same extended fingertip as the silhouette.
export const indexTip = handFrame('point',0,1).fingers[3].tip.map(v => v*handScale);
