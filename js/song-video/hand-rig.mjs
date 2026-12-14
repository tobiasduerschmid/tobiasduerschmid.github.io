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
const rest = [[-4.22,11.18,-3.5,.87,.69], [-1.86,12.04,-1.8,1,.92], [.67,12.69,-.5,1.08,.99], [3.34,12.32,-4.6,1.03,.89]];
// A talking hand is relaxed: its fingers lie together and converge a little
// toward the middle one. Spread and straight, the same hand waves, and the
// gaps between its fingers make each finger look thin.
const flat = [[-4.3,11.36,2.9,.96,.78], [-1.86,12.2,.8,1.1,.957], [.98,12.82,-.3,1.15,1.058], [3.74,12.42,-3.3,1.13,.921]];
const open = [[-4.33,11.3,3.1,.97,.795], [-1.82,12.36,.9,1.1,.958], [.95,12.94,-.4,1.16,1.045], [3.78,12.56,-3.8,1.13,.94]];
const point = [[-4.42,11.25,4,.91,.71], [-1.94,11.91,3,1.04,.895], [.95,12.32,0,1.11,1], [4.12,13.03,1.4,1.16,.99]];
// Show numbers with the palm forward, straight fingers rising in a
// shallow fan. Count from the index, leaving the thumb across the palm.
const counting = [[-4.82,12.03,9.5,.99,.63],[-2.07,12.55,4.2,1.11,.83],[1.04,12.91,-.4,1.19,.95],[4.14,12.7,-8,1.15,.88]];
const poses = {rest, flat, open, point};

const mix = (a,b,t) => a+(b-a)*t;
const unit = t => Math.max(0,Math.min(t,1));
const smooth = t => unit(t)**2 * (3 - 2*unit(t));
const xy = (x,y) => Math.round(x*1000)/1000+' '+Math.round(y*1000)/1000+' ';

// Each digit has its own frame. Transform the solid, the surface details
// and the cast shadow from the same coordinates. In particular the
// transverse radius is perpendicular to the finger even in profile.
function bone(x,y,dx,dy,width,arc=0) {
  const length = Math.hypot(dx,dy);
  const nx = dy/length, ny = -dx/length;
  const at = (along,across) => {
    const offset = width*(across + arc*Math.max(0,4*along*(1-along)));
    return xy(x+dx*along+nx*offset, y+dy*along+ny*offset);
  };
  const axis = 'matrix('+xy(nx*width,ny*width)+xy(dx/11.25,dy/11.25)+xy(x,y)+')';
  return {at, axis, length, normal:[nx,ny]};
}

function finger(pose, i, t, grip, c, s, count) {
  const countingHand = pose === point;
  const raise = countingHand ? smooth(count - (3-i)) : 1;
  const fanOut = countingHand ? smooth(count-1)*raise : 0;
  const [root, height, angle, width, scale] = rest[i].map((value,k) =>
    mix(value,mix(pose[i][k],counting[i][k],fanOut),t));
  // The little finger curls first. Project the three phalanges separately,
  // preserving the rounded pad as the last joint turns toward the camera.
  const curl = grip + (.45 - .3*i)*grip*(1-grip);
  // In a conversational offer the outside fingers cup the palm even
  // before a full grip. Keep a pointing index and flat contacts straight.
  const cup = pose === open ? t*[.43,.285,.12,.04][i] : 0;
  const relaxed = (1-t)*[.3,.24,.12,.055][i];
  const bend = (.98-.114*i + relaxed)*curl + cup*(1-curl);
  const tuck = (1-raise)*smooth((t-.21-.048*i)/.48);
  // The middle and distal bones travel back over the palm when making
  // a fist. The outermost joint, rather than the returning fingertip,
  // then determines the silhouette. Skin folds follow the actual joints.
  const proximal = scale*4.6*Math.cos(mix(.4*bend,.91,tuck));
  const middle = proximal + scale*3.4*Math.cos(mix(bend,2.38,tuck));
  const tipAngle = mix(1.31*bend,2.97,tuck);
  const distal = middle + scale*2.22*Math.cos(tipAngle);
  const reach = Math.max(distal+scale*1.03, middle+1.18*width, proximal+1.33*width);
  const spread = angle*Math.PI/180;
  const fan = pose === open ? 1 : pose === flat ? .52 : .08;
  const delta = [.58,.19,-.13,-.73][i]*mix(.08,fan,t)*curl;
  const dx = c*(delta-reach*Math.sin(spread)-.62*Math.sin(Math.PI*tuck))
    - s*(reach*.57*Math.sin(bend)+1.58*Math.sin(Math.PI*tuck));
  const dy = reach*Math.cos(spread);
  const x = root*c - s*[.89,.11,-.57,-.39][i];
  // The outside fingers bow away from the middle ray, then converge
  // through the tips. In profile a flexed finger curves palmward.
  const arc = (1-tuck)*(c*[-.29,-.11,.067,.25][i]*(.67+.33*t) + s*1.21*bend);
  const run = mix(dx,[.35,.11,-.12,0][i]*c,tuck);
  const {axis,at:contour,length,normal} = bone(x,height,run,dy,width,arc);
  // The outer surface rolls over the middle joint when pointing.
  const radius = mix([.87,.93,.96,.95][i],1.33,tuck);
  const cap = 1 - radius*width/length;
  // Slightly asymmetric contours around the proximal and distal joints.
  // A bent fingertip foreshortens the last segment first.
  const round = smooth((tuck-.35)/.65);
  const dip = mix(Math.min(.78,Math.max(.63,middle/reach)),.71,round);
  // In a tight curl there is a single rounded knuckle above the web.
  // Compress the whole contour to its cap, keeping controls in order.
  const at = (u,r) => {
    if (u <= 0 || u >= .8) return contour(u,r);
    return contour(u*Math.min(1,cap/.82),mix(r,Math.sign(r)*radius,round));
  };
  // A soft pad past each joint, with a narrower waist between the two.
  // Return the root inside the palm so a splayed digit never exposes
  // the square end of its first bone along the edge of the hand.
  const edge = 'M'+at(-.24,0)
    +'C'+at(-.18,1.24)+at(-.04,1.52)+at(.16,1.36)
    +'C'+at(.28,1.27)+at(.32,1.15)+at(.39,1.24)
    +'C'+at(.46,1.29)+at(.49,1.03)+at(.58,1.02)
    +'Q'+at(dip-.04,1.01)+at(dip,1.08)+'Q'+at(.78,.99)+contour(cap,radius)
    +'C'+at(1+.29*(1-cap),radius*.96)+at(1+.37*(1-cap),-radius*.9)+contour(cap,-radius)
    +'Q'+at(.8,-1.02)+at(dip,-1.055)+'Q'+at(dip-.065,-.98)+at(.52,-1.06)
    +'C'+at(.44,-1.14)+at(.41,-1.32)+at(.35,-1.24)
    +'C'+at(.21,-1.17)+at(.13,-1.45)+at(0,-1.355)
    +'Q'+at(-.2,-1.31)+at(-.24,0)+'Z';
  const along = 11.25/reach;
  return {axis,edge,tuck,length,arc,normal,contour, proximal:proximal*along, distal:middle*along,
    pad:(reach-middle)*along/3.25, nail:(distal-.23*scale*Math.cos(tipAngle))*along,
    exposure:Math.max(0,-Math.cos(tipAngle)), x, height, tip:[x+run,height+dy]};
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

// The outside edge of the palm flows into the little finger. Follow
// the actual root as the hand cups, tapering the join away in profile.
function outerEdge(c, finger) {
  // Inside the palm's depth this edge is fully occluded.
  if (Math.abs(c) < .4) return '';
  const edge = -Math.sign(c)*smooth(Math.abs(c));
  const heel = xy(4.34*edge,4.83);
  const side = xy(5.64*edge,7.24);
  const base = finger.contour(-.28,1.45*edge);
  const end = finger.contour(.23,1.19*edge);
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
  const start = thumb(.71,-.93*side);
  const near = thumb(.36,-1.42*side);
  const far = index.contour(-.17,1.25*side);
  const end = index.contour(.24,1.07*side);
  const saddle = thumb(.21,0);
  const knuckle = index.contour(-.11,0);
  return gap>0 ? 'M'+saddle+'L'+start+'C'+near+far+end+'L'+knuckle+'Z'
    : 'M'+knuckle+'L'+end+'C'+far+near+start+'L'+saddle+'Z';
}

// A thumb is broader than any finger.
const girth = 1.12;

function thumb(pose,t,grip,c,s,count,index) {
  const folded = pose === point;
  const flat = pose === poses.flat;
  const turn = folded ? smooth((t-.49)/.49) : 0;
  const span = flat ? 10.27-1.24*grip : 10.7-1.3*grip;
  const base = (3.47+1.23*turn)*c - 1.65*s;
  const cross = smooth((count-1)/3);
  // Oppose the thumb in depth during the turn, then uncurl it toward
  // the listener. Its pad clears the index in a three-quarter view.
  const opposition = pose === open ? 5.15-3.12*smooth(c) : 5.15;
  const tip = mix(c*mix(6.66-.21*grip,folded?6.3:span,t)-s*opposition,-1.69+.3*grip-1.55*cross,turn);
  const y = mix(14.51,folded?12.28-1.32*cross:flat?14.52+.42*grip:14.2+.5*grip,t);
  const {axis,normal} = bone(base,4.71,tip-base,y-4.71,girth);
  // The folded thumb lies on top of the palm. Its first metacarpal
  // recedes behind the heel, leaving a smooth outside contour.
  const joint = base - 2.1*turn;
  const arc = (1-turn)*(.68*c+.24*s);
  const {at,length} = bone(joint,4.71,tip-joint,y-4.71,girth*(1-.28*turn),arc);
  const cap = 1-1.25*girth/length;
  // Bury the root in the rounded heel, not a cut end across the wrist.
  const edge = 'M'+at(-.33,0)+'C'+at(-.2,1.43)+at(.07,2.41)+at(.31,1.96)
    +'C'+at(.48,1.6)+at(.45,1.45)+at(.58,1.53)+'C'+at(.68,1.56)+at(.73,1.22)+at(cap,1.29)
    +'C'+at(1+.41*(1-cap),1.12)+at(1+.27*(1-cap),-1.16)+at(cap,-1.19)
    +'C'+at(.73,-1.22)+at(.7,-1.54)+at(.6,-1.43)+'C'+at(.45,-1.34)+at(.39,-2.19)+at(.19,-2.22)
    +'C'+at(-.04,-2.26)+at(-.19,-1.51)+at(-.33,0)+'Z';
  return {axis,normal,edge:folded ? edge : edge+thumbWeb(at,tip,index),turn,arc,across:cross};
}

export function handFrame(shape, grip, roll, count=1) {
  const pose = poses[shape];
  const t = pose === rest ? 0 : unit(roll);
  const angle = pose === flat ? 0 : Math.PI*t;
  // At half turn the thumb edge is nearest the camera. The palm
  // faces inward, so palmward depth projects onto -X, not +X.
  const c = -Math.cos(angle), s = Math.sin(angle);
  const palm = Math.hypot(mix(5.45,5.71,t)*c,2.66*s);
  const heel = Math.hypot(4.98*c,3.36*s);
  const fingers = pose.map((_,i)=>finger(pose,i,t,grip,c,s,count));
  const thumbFrame = thumb(pose,t,grip,c,s,count,fingers[3]);
  // All sections have the same winding. Their union also clips the
  // moving grain, directional light and contact shadow of the cast.
  // Mirror the fullness of the thumb pad and the lower little-finger
  // knuckle as the hand turns. Keep the heel tangent to the wrist.
  const arch = 13.28-1.18*s*s;
  // The two pads of the heel fill out the palm right above the wrist: the
  // thumb's on its side of the hand, and a smaller one under the little finger.
  const pads = [heel+.575+.325*c, heel+.575-.325*c];
  const surface = 'M'+xy(wrist,0)+'C'+xy(wrist,1.9)+xy(pads[0],2.9)+xy(palm-.22,7.41)
    +'C'+xy(palm+.16,10.74)+xy(palm-.55,arch-.8-.32*c)+xy(0,arch)
    +'C'+xy(-palm+.55,arch-.8+.32*c)+xy(-palm-.16,10.74)+xy(-palm+.22,7.41)
    +'C'+xy(-pads[1],2.9)+xy(-wrist,1.9)+xy(-wrist,0)
    +'C'+xy(-wrist,-4.8)+xy(wrist,-4.8)+xy(wrist,0)+'Z';
  const fill = surface+outerEdge(c,fingers[0])
    +fingers.map((f,i)=>f.edge+(i ? web(fingers[i-1],f) : '')).join('')+thumbFrame.edge;
  return {fill, fingers, thumb:thumbFrame, c, s, palm, t};
}

// Contact targets use the same extended fingertip as the silhouette.
export const indexTip = handFrame('point',0,1).fingers[3].tip.map(v => v*handScale);
