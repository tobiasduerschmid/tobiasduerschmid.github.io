// The form of a builder's face, as words of a vertex shader: a round head with a short snout, sockets, lids, eyeballs and ears.
// Nothing is a separate object. scripts/voidbound-other-astronomers/builder_face.py puts more corners on the head and adds two eyeballs and two ears to the mesh of the body, so that a school of sixty,
// the shadows and the faction's colours get the face with everything else. The lids are the skin of the head itself, drawn over the ball: that is why there is no seam.
//
// The head is worked out for the side x >= 0 and mirrored. EYE_REST and EAR_REST are places on the resting skin; scripts/voidbound-other-astronomers/builder_face.py has the same numbers.
import { drives, look } from './builder-face.mjs';

const float = x => x.toFixed(4);
/** A sum of feelings as words of a shader: what each of them adds. */
const felt = { wonder:'faceLids.y', joy:'faceLids.z', laugh:'LAUGH', sorrow:'faceLids.w', love:'faceMood.x', fear:'faceMood.y', doubt:'abs(faceMore.x)' };
const driven = ({ rest = 0, ...parts }) => [float(rest), ...Object.entries(parts).map(([name, much]) => `(${float(much)}*${felt[name]})`)].join(' + ');
/** Shares of the look: the form of the head, the size of the eyes and of the ears. Eyes are there in every amount above 0. */
const amounts = `
const float LOOK = ${float(look)};
const float HEAD_SHARE = ${float(look**.6)};
const float EYE_SHARE = ${float(.80 + .20*look)};
const float EAR_SHARE = ${float(.50 + .50*look)};
`;

/** The line of the mouth on the snout: its height at X, for a smile (-1 to 1) and a crooked one. The fragment shader draws its shade with the same words. */
export const mouthLine = /* glsl */`
const float MOUTH = .66;       // half its length
float mouthAt(float x, vec3 how) { return -.36 + (.22 + .95*how.x)*x*x + .22*how.x*(sqrt(x*x + .012) - .11) - .07*how.x + .34*how.z*x; }
/** Half the height of its opening. */
float gapeAt(float x, vec3 how) { float t = x/(MOUTH*(.92 - .24*how.y)), k = max(1. - t*t, 0.); return .185*how.y*k*sqrt(k); }
`;
/** Height of the ridge over the eye at X, in radii of the ball. X runs towards the snout. */
export const browLine = /* glsl */`
float browAt(float x, vec3 brow) { return 1.13 + brow.x + brow.y*x + brow.z*(.35 - x*x); }
`;
/** A small soft mouth, a fold and no more. It smiles a little at rest. It can fall open, but it does not speak. */
const mouthForm = /* glsl */`
vec3 mouthHow;                 // worked out once for a corner by meetFace(), like the lids: every corner asks for its place several times
vec3 mouthNow() {
  float smile = faceMouth.x + ${driven(drives.smile)}, gape = faceMouth.y + ${driven(drives.gape)};
  return vec3(clamp(smile, -.85, 1.05), clamp(gape, 0., 1.), faceMouth.z + .55*faceMore.x + .035*sin(.31*ownTime));
}
/** What the mouth moves at a place of the snout, in half widths of the head. */
vec3 mouth(vec2 at) {
  vec3 how = mouthHow;
  float d = at.y - mouthAt(at.x, how), ends = 1. - smoothstep(MOUTH*(.72 - .16*max(how.x, 0.)), MOUTH*(1.08 - .20*max(how.x, 0.)), abs(at.x)), gape = gapeAt(at.x, how);
  float wide = gape/.185, lip = exp(-pow((abs(d) - .062)/.050, 2.)), fold = exp(-d*d/.00040);
  vec3 moves = vec3(0., 0., (.040*fold*(1. - wide) - (.028 + .022*wide)*lip)*ends);
  // The lips part and roll inwards: from outside to inside the skin first turns towards the throat and only then towards the other lip, so its edge is round.
  float a = clamp((.062 - abs(d))/.054, 0., 1.);
  mouthDeep = a*smoothstep(.0, .12, wide);
  moves.y += sign(d)*gape*(1. - a*a*a*a)*exp(-d*d*9.);
  moves.z += .34*wide*a*a*(1.6 - .6*a);
  // Small cushions where a smile ends.
  vec2 corner = vec2(abs(at.x) - MOUTH*1.10, at.y - mouthAt(sign(at.x)*MOUTH, how) - .02);
  moves += vec3(sign(at.x)*.4, .25, -.8)*.050*max(how.x, 0.)*exp(-dot(corner, corner)/.034);
  return moves;
}
`;

/** Goes before the strokes: what the face is told, and which part of the mesh a corner belongs to. */
export const faceState = /* glsl */`
${amounts}
uniform vec4 faceGaze, faceLids, faceMore, faceMood;      // faceMood: love, fear, excitement, how far the wing tips are lifted
uniform vec2 faceEars;                 // how far they have grown into those of a Listener, and how golden they are
uniform vec3 faceHead, faceMouth;      // the mouth: smile, how far it is open, how crooked
vec4 gazeHere;                         // what this one looks at, in the axes of its own body, and how much
#ifdef USE_INSTANCING
  #define NO_ARMS
#else
  uniform vec3 armsNow[6];
#endif
const vec3 EYE_REST = vec3(0.0663,0.0190,-0.9045), EAR_REST = vec3(.0722,.0310,-.7300);
/** A head with eyes is carried a little higher than one without: seen from behind, as this film mostly sees them, it shows its eyes. Not where a wing lies on a pane. */
const float CARRIED = .20*LOOK;
// The neck bends like a rod: from NECK_REAR, where it lies still between the wings, to NECK_FRONT, where the head begins. builder-face.mjs works out the same line for whatever goes with the head.
#ifdef FACES_US
  // Upright in a suit only the top of the neck bends, and it holds the head up and back, so that it stands in the middle of the water.
  const float NECK_REAR = -.46, NECK_FRONT = -.66; const vec3 HELD_UP = vec3(.075,.21,-.19);
#else
  const float NECK_REAR = -.28, NECK_FRONT = -.66; const vec3 HELD_UP = vec3(0.);
#endif
/** V after a turn to the side, a lift and a lean, as angles. */
vec3 bent(vec3 v, vec3 angles) {
  vec3 c = cos(angles), s = sin(angles);
  v.xz = vec2(c.x*v.x - s.x*v.z, s.x*v.x + c.x*v.z);
  v.yz = vec2(c.y*v.y - s.y*v.z, s.y*v.y + c.y*v.z);
  v.xy = vec2(c.z*v.x - s.z*v.y, s.z*v.x + c.z*v.y);
  return v;
}
float neckShare(float t) { return t*t*(3. - 2.*t); }
/** The middle of the neck at a share T of its length, when the head has turned by ANGLES: the sum of its small steps (Gauss, four places). */
vec3 neckLine(float t, vec3 angles) {
  const vec4 at = vec4(.0694318, .3300095, .6699905, .9305682), share = vec4(.1739274, .3260726, .3260726, .1739274);
  vec3 line = vec3(0., 0., NECK_REAR);
  for (int i = 0; i < 4; i++) line -= share[i]*t*(NECK_REAR - NECK_FRONT)*bent(vec3(0., 0., 1.), angles*neckShare(t*at[i]));
  return line + HELD_UP*neckShare(t);
}
const float PACKED = .02;      // the corners of eyeballs and ears lie in a small ball round these places; their own coordinates are the offsets divided by this
// The eye looks out to the side, up and ahead. OUTWARD, towards the crown, and along the lids towards the snout.
const vec3 EYE_OUT = vec3(0.4990,0.5389,-0.6786), EYE_UP = vec3(-0.2402,0.8384,0.4892), EYE_IN = vec3(-0.8326,0.0811,-0.5478);
const float SUNK = .36;        // how deep the middle of the ball lies under the skin, in its own radius
float headSkin = 0.;           // 1 for the skin of the head. A head turned far round lies beside the wings, and must not beat with them
vec3 restNow;                  // the place on the resting skin that grown() was last asked for
bool faceKnown = false;
vec3 eyeSkin, earSkin;         // where the eye and the ear sit on the head of this one
vec3 eyeBefore = vec3(9.);     // where the last corner asked for lies before the eye, see beforeEye()
vec2 eyeNow = vec2(9.);        // the same place after lids and brow have moved it
float eyeWide;                 // radius of the ball
float mouthDeep = 0.;
vec4 mouthMark;                // place on the snout, smile and opening
vec2 snoutAt;                  // where a corner lies on the snout seen from ahead: across and up, 1 at the widest place of the head

/** 0 body, 1 eyeball, 2 ear: written into a share of the bones that the body never uses. */
float partOf(vec4 bones_, vec4 held_) { return LOOK > 0. && held_.x > .99 && bones_.x < .002 ? floor(bones_.y*3.2) : 0.; }
`;

/** Goes after the form of the body (grownBody) and gives grown(), what everybody asks for. */
export const faceForm = /* glsl */`
#define LAUGH smoothstep(.50, 1., faceLids.z)      // laughOf() in builder-face.mjs
float lot1(float n) { return fract(sin(n*12.9898 + 4.137)*43758.5453); }

${mouthLine}
${browLine}
${mouthForm}
// The same skin on a round head. Its way from the tip of the snout to the neck becomes the way over an egg, so nothing folds.
vec3 roundHead(vec3 p) {
  float y = p.y + .012, back = smoothstep(-.90, -.62, p.z);
  vec2 half_ = mix(vec2(.079,.057), vec2(.092,.072), back);
  if (y < 0.) half_.y *= .80;
  vec2 e = vec2(p.x, y)/half_;
  float r = length(e), a = p.z < -.90 ? atan(r, (-.90 - p.z)/.158)/1.5708 : 1.;
  e /= max(r, 1e-4);
  float way = .4*a + .6*clamp((p.z + .90)/.28, 0., 1.25), at = way*2.45, s = sin(at), c = cos(at);
  float front = smoothstep(.1, 1., c), nape = smoothfall(-.85, .0, c);
  // Half its width, its height above and below, half its length, and where its middle lies.
  vec4 size = mix(vec4(.158,.142,.112,.200), vec4(.240,.218,.166,.236), child);
  float middle_ = mix(-.850, -.800, child);
  // The snout is short and a little flat, the crown high and far back.
  float wide = size.x*(1. - .10*front - .10*nape), high = (y < 0. ? size.z*(1. - .10*front) : size.y*(1. - .20*front + .06*(1. - front)));
  float out_ = s*mix(1., r, smoothstep(-.78, -.64, p.z));
  vec3 q = vec3(e.x*wide*out_, e.y*high*out_ - .012 - .020*front*size.x/.16, middle_ - size.w*c*(1. + .05*front));
  // Full cheeks under and behind the eyes.
  float cheek = exp(-dot(vec2(at - 1.45, e.y + .30), vec2(at - 1.45, e.y + .30))/.20);
  q += vec3(.10*e.x, -.03, 0.)*size.x*cheek;
  mouthDeep = 0.;
  snoutAt = c > 0. ? s*e : vec2(9., -9.);      // so far off that nothing between here and there crosses the mouth
  if (abs(snoutAt.x) < .85 && snoutAt.y < .50) q += mouth(snoutAt)*size.x;
  return q;
}
/** The head of this one without its lids. */
vec3 headForm(vec3 rest) {
  vec3 p = grownBody(rest, 0.);
  if (LOOK <= 0. || rest.z > -.58) return p;
  vec3 q = roundHead(rest);
  // The stalk of the ear grows out of the skin.
  vec3 off = vec3(abs(rest.x), rest.yz) - EAR_REST;
  q += vec3(sign(rest.x)*.80,.40,.30)*mix(.020, .030, child)*(.62*exp(-dot(off, off)/.00055) + .55*exp(-dot(off, off)/.0021));
  q = vec3(q.xy*build.x, -.5 + (q.z + .5)*build.x);
  return mix(p, q, HEAD_SHARE*smoothfall(-.73, -.58, rest.z));
}
vec3 gazeNow;                  // where the eye of this side looks
vec4 lidsNow;                  // how its lids stand
vec3 browNow;                  // how the ridge over this eye stands: raised, slanted, arched
vec3 gazeOf(float side);
vec4 lidsOf(float side);
vec3 browOf(float side);
/** Works out once what the face of this one does on the side of X. */
void meetFace(float x) {
  if (faceKnown) return;
  faceKnown = true;
  float side = x < 0. ? -1. : 1.;
  mouthHow = mouthNow();
  // In a loop, so that the long words of headForm() stand in the program once.
  for (int i = 0; i < 2; i++) { vec3 at = headForm(i == 0 ? EYE_REST : EAR_REST); if (i == 0) eyeSkin = at; else earSkin = at; }
  eyeWide = mix(.0690, .1020, child)*EYE_SHARE*build.x*(1. + .12*faceLids.y + .10*faceMood.y + .05*faceMood.x - .04*faceLids.z);
  gazeNow = gazeOf(side);
  lidsNow = lidsOf(side);
  browNow = browOf(side);
}

/** Its own blink: every few seconds, never at the same time as the others, because everybody's clock starts somewhere else. */
float ownBlink(float t) {
  float k = floor(t/4.7), x = t - 4.7*(k + .12 + .70*lot1(k));
  float once = smoothstep(0., .15, x)*(1. - smoothstep(.20, .52, x));
  // Now and then a second one follows.
  x -= .62;
  return max(once, step(.72, lot1(k + 91.))*smoothstep(0., .14, x)*(1. - smoothstep(.18, .46, x)));
}
/** Small quick glances with rests between them, as angles along and across the lids. */
vec2 ownGlance(float t) {
  float k = floor(t/1.9), x = smoothstep(0., .11, t - 1.9*k - .9*lot1(k + 7.));
  vec2 before = vec2(lot1(k + 40.), lot1(k + 70.)), after_ = vec2(lot1(k + 41.), lot1(k + 71.));
  return (mix(before, after_, x) - .5)*vec2(.34,.20) + .012*vec2(sin(2.3*t), sin(3.1*t + 1.));
}
/** Where an eye looks, along the lids, towards the crown and outwards. */
vec3 gazeOf(float side) {
  vec2 aim = vec2(.18, -.02);      // at rest each looks out to its side and a little ahead: so the pupils show from behind as well
  if (gazeHere.w > 0.) {
    // The head has turned already; the eyes do what is left. So undo what breathe() does to the head.
    vec3 h = faceHead + vec3(clamp(cradle.zw, vec2(-.29), vec2(.29)) + vec2(0., CARRIED*(1. - clamp(max(laid.x, laid.y), 0., 1.))), 0.), off = gazeHere.xyz - neckLine(1., h);
    vec3 to = vec3(dot(off, bent(vec3(1.,0.,0.), h)), dot(off, bent(vec3(0.,1.,0.), h)), dot(off, bent(vec3(0.,0.,1.), h)) + NECK_FRONT);
    to = normalize(vec3(to.x*side, to.yz) - eyeSkin);
    vec3 own = vec3(dot(to, EYE_IN), dot(to, EYE_UP), dot(to, EYE_OUT));
    // Behind the eye there is only the edge of what it can reach.
    vec2 flat_ = own.xy/max(length(own.xy), 1e-4)*(own.z > 0. ? length(own.xy) : 1.);
    aim = mix(aim, flat_, gazeHere.w);
  }
  // Whoever is worried cannot keep its eyes in one place.
  aim += ownGlance(ownTime)*(1. + 1.5*faceMood.y)*(1. - faceMore.w)*(1. - .75*gazeHere.w);
  aim /= max(1., length(aim/vec2(.62,.50)));
  return vec3(aim, sqrt(1. - dot(aim, aim)));
}
/** How far the lids stand open now: upper, lower, slant of the outer corner, and how far they are shut. */
vec4 lidsOf(float side) {
  float open = faceLids.x, wonder = faceLids.y, joy = faceLids.z, sorrow = faceLids.w;
  float narrow = clamp(faceMore.x*side, 0., 1.), lifted = clamp(-faceMore.x*side, 0., 1.);
  float love = faceMood.x, fear = faceMood.y;
  float up = .82 + .15*wonder - .02*joy - .34*sorrow - .66*narrow + .11*lifted + .11*max(open, 0.) - .18*love + .08*fear;
  float low = .76 + .14*wonder - .16*joy - .40*LAUGH + .02*sorrow - .52*narrow + .14*max(open, 0.) - .50*love + .10*fear;
  // Left and right are never quite alike, and never quite still.
  up += side*(.022 + .016*sin(.43*ownTime)) - .012*sin(2.16*ownTime);
  low += side*.014*sin(.37*ownTime + 1.) - .05*side*joy;
  // The lids go with the eye: down when it looks down.
  float down = gazeNow.y;
  up += .34*down; low -= .22*down;
  float shut = max(max(faceMore.z, ownBlink(ownTime)*(1. - faceMore.w)), max(-open, 0.));
  // Even at rest the outer corner lies a little lower than the inner one: that is what makes a kind eye.
  return vec4(min(up, .97), min(low, .90), .10 + 1.05*sorrow + .40*fear - .55*narrow, clamp(shut, 0., 1.));
}
/** The ridge over the eye. It carries a row of lights, so one reads it from far away and from behind. */
vec3 browOf(float side) {
  float narrow = clamp(faceMore.x*side, 0., 1.), lifted = clamp(-faceMore.x*side, 0., 1.);
  float raised = .34*faceLids.y + .20*faceLids.z + .10*faceMood.x + .26*faceMood.y - .02*faceLids.w - .34*narrow + .34*lifted + .10*faceLids.x;
  float slant = .04 + .52*faceLids.w + .44*faceMood.y + .06*faceMood.x - .42*narrow;
  float arched = .16 + .22*faceLids.y + .26*faceLids.z + .12*faceMood.x - .14*faceLids.w - .12*narrow + .10*lifted;
  raised += side*(.030 + .025*sin(.29*ownTime + 2.)) + .018*sin(2.16*ownTime - .6);
  return vec3(raised*(1. + .10*side), slant, arched);
}
/** A place on the edge of the lids, in radii of the ball: at the angle whose cosine and sine are C, S. */
vec2 lidEdge(float c, float s, vec4 lids) {
  // Pointed at the corners, round between them. The outer corner is the one with c < 0.
  float arch = 1.25*s*s/(abs(s) + .25), closed = -.30;
  float up = mix(lids.x*(1. + .55*lids.z*c), closed, lids.w), low = mix(-lids.y, closed - .02, lids.w);
  return vec2(.93*c, arch*(s > 0. ? up : low) + .40*lids.z*c*(1. - .5*lids.w));
}
/** Where a point of the head lies before the eye: along the lids, towards the crown, outwards, in radii of the ball. */
vec3 beforeEye(vec3 p) { vec3 d = (vec3(abs(p.x), p.yz) - eyeSkin)/eyeWide; return vec3(dot(d, EYE_IN), dot(d, EYE_UP), dot(d, EYE_OUT)); }

const float FAR_ = 1.95, EDGE = .62, UNDER = .36;      // the skin takes part from here; it is the edge of the lid here, and has gone round it here
/** Where the skin at Q (r from the middle) goes when the edge of the lid stands at EDGE_. */
vec2 drawn(vec2 q, float r, vec2 edge_) { float t = clamp((r - EDGE)/(FAR_ - EDGE), 0., 1.); return mix(edge_, q, t*(.75 + t*(1.5 - 1.25*t))); }
/** The same place on a face at rest: here the lights of the cheek sit, and they move with the skin. */
vec2 atRest(vec2 q) { float r = length(q); vec2 way = q/max(r, 1e-4); return r < EDGE ? q : drawn(q, r, lidEdge(way.x, way.y, vec4(.90, .78, .14, 0.))); }
vec3 overEye(vec3 head) {
  vec3 q = beforeEye(head);
  eyeBefore = q;
  eyeNow = q.xy;
  float r = length(q.xy);
  // Far down the cheek the skin turns away from the eye and lies still.
  // Along the middle of the face both sides meet, so there it lies still as well.
  float takes = smoothstep(-3.0, -1.0, q.z)*smoothstep(.0, .10, abs(head.x));
  if (r > FAR_ || takes <= 0.) return head;
  float side = head.x < 0. ? -1. : 1.;
  vec2 way = q.xy/max(r, 1e-4), edge = lidEdge(way.x, way.y, lidsNow), on;
  float z;
  if (r > EDGE) {
    // From the edge the lid lies on the ball and then runs out into the head.
    float t = (r - EDGE)/(FAR_ - EDGE);
    on = drawn(q.xy, r, edge);
    // Skin that is drawn along a round cheek also goes up or down with it. Kept at its old depth it would lie in a groove.
    float lies = q.z + sqrt(max(5.8 - dot(on, on), .3)) - sqrt(max(5.8 - r*r, .3));
    // A ball that runs out into a cone: a ball alone would end in a step.
    float far_ = length(on), ball = (far_ < .85 ? sqrt(1.16 - far_*far_) : .6614 - (far_ - .85)*(1.285 + 1.7*(far_ - .85))) - SUNK, k = .62, h = max(k - abs(ball - lies), 0.)/k;
    float skin = max(ball, lies) + h*h*k*.25;
    // The brow and the soft lower lid.
    float brow = exp(-pow((on.y - browAt(on.x, browNow))/.25, 2.) - on.x*on.x*on.x*on.x/1.1);
    float pouch = exp(-dot(on - vec2(0., -.98), (on - vec2(0., -.98))*vec2(1.6, 7.)));
    // What the ball lifts is gone where the skin lies still again.
    skin = lies + (skin - lies)*(1. - smoothstep(.95, FAR_, r));
    skin += (1. - smoothstep(1.5, FAR_, r))*(brow*(.17 + .06*abs(browNow.y) + .04*abs(browNow.x)) + pouch*(.05 + .15*faceLids.z + .08*faceMood.x));
    z = mix(sqrt(max(1.15 - dot(edge, edge), .02)) - SUNK, skin, smoothstep(0., .42, t));
  } else if (r > UNDER) {
    // Round the edge: a lid has a thickness.
    float a = 3.14159*(EDGE - r)/(EDGE - UNDER);
    on = edge*(1. - .055*sin(a));
    z = sqrt(max(mix(1.15, .93, .5 - .5*cos(a)) - dot(on, on), .01)) - SUNK;
  } else {
    on = edge*.94*r/UNDER;
    z = sqrt(max(.80 - dot(on, on), 0.)) - SUNK - .04;
  }
  eyeNow = mix(q.xy, on, takes);
  vec3 p = eyeSkin + eyeWide*(EYE_IN*on.x + EYE_UP*on.y + EYE_OUT*z);
  return mix(head, vec3(p.x*side, p.yz), takes);
}
#ifdef SUITED
/** The clear skin of a suit is one piece from the snout to the tail. It keeps the same hand's breadth from the head as from the body: over the ears it is a little wider, before the eyes it draws in to the snout.
 *  It bends with the neck (breathe() in builder-stroke.mjs), so the head always lies in the middle of it. */
vec3 roomForHead(vec3 rest, float arm) {
  // The size of the head is not that of its suit: its share in grownBody() is taken back.
  float size = 1. + (1. - arm)*smoothfall(-.62, -.42, rest.z)*(build.x - 1.);
  vec3 p = grownBody(rest, arm);
  p = vec3(p.xy/size, (p.z + .5)/size - .5);
  float ears = smoothfall(-.66, -.10, rest.z)*(1. - smoothstep(.26, .50, abs(rest.x))), snout = smoothfall(-1.14, -.76, rest.z);
  p.xy *= mix(vec2(1.), (1. + ears*vec2(HEAD_ROOM))*(1. - snout*vec2(HEAD_TAPER)), 1. - arm);
  float before_ = -.78 - rest.z;
  p.z += (1. - arm)*.40*.5*(before_ + sqrt(before_*before_ + .006));
  return p;
}
#endif
vec3 grown(vec3 rest, float arm) {
  restNow = rest;
  headSkin = LOOK > 0. ? smoothfall(-.73, -.64, rest.z) : 0.;
  #ifdef SUITED
    return roomForHead(rest, arm);
  #endif
  if (LOOK <= 0. || arm > 0. || rest.z > -.58) return grownBody(rest, arm);
  meetFace(rest.x);
  return overEye(headForm(rest));
}
/** 1 where the corner that grown() was last asked for lies in the opening of an eye or close round it: no lamp sits there, it would outshine the eye. */
float byTheEye(vec3 rest) { return LOOK > 0. && rest.z < -.58 && eyeBefore.z > -1.6 ? 1. - step(1.9, length(eyeBefore.xy)) : 0.; }

/** The corner of the ball that lies in the direction D of the eye's own axes. The cornea stands out a little and turns with the gaze. */
float ballHidden = 0.;         // 1 where the lids cover the ball: there it draws back, so that a large eye never comes through the cheek
vec3 eyeball(vec3 d, vec3 gaze) {
  float bulge = .045*smoothstep(.70, .98, dot(d, gaze));
  d *= (1. + bulge)*(1. - .34*ballHidden);
  return eyeSkin + eyeWide*(EYE_IN*d.x + EYE_UP*d.y + EYE_OUT*(d.z - SUNK));
}

/** Whether the ears wave just now, 0 to 1. Joy of .7 and .8: one or two flaps every few seconds; .9: bursts; from .97 on without stopping. */
float waving() {
  float high = faceLids.z + .10*faceMood.z, x = 3.6*fract(ownTime/3.6 + .37), lasts = mix(.32, 2.0, smoothstep(.66, .93, high));
  float burst = smoothstep(0., .14, x)*(1. - smoothstep(lasts, lasts + .22, x));
  return smoothstep(.60, .70, high)*max(burst, smoothstep(.92, .98, high));
}
/** How the ears of this side stand. Tobias's scale: 1 raised and open (glad, curious), EARS_REST a little back (nothing special),
 *  EARS_WORRIED the fold of the worried gardeners (the strongest concern, worry, fear or sorrow). They never fold flatter than that. */
const float EARS_REST = -.15, EARS_WORRIED = -.60;
float earsOf(float side) {
  float joy = faceLids.z, wonder = faceLids.y, sorrow = faceLids.w, love = faceMood.x, fear = faceMood.y, doubt = faceMore.x;
  float flick = lot1(floor(ownTime/3.3) + 17.), x = ownTime - 3.3*(floor(ownTime/3.3) + .6*flick);
  float own = .06*sin(.63*ownTime + side) + step(.55, flick)*step(.5, fract(flick*7. + .25*side))*.26*smoothstep(0., .12, x)*(1. - smoothstep(.16, .8, x));
  float concern = clamp(${driven(drives.concern)} + .35*max(doubt*side, 0.), 0., 1.);
  float lifted = ${driven(drives.lifted)};
  // A Listener's open towards what it attends to.
  lifted += faceEars.x*(.60*gazeHere.w*(1. - concern) + .30*love);
  float stands = mix(EARS_REST, EARS_WORRIED, concern) + lifted + faceMore.y + own*(1. - faceMore.w)*(1. - .7*concern);
  // The highest happiness waves both of them, the left a little behind the right. Two clocks of fixed speed are mixed, because a clock whose speed changes would jump.
  float high = waving(), size_ = mix(.52, .84, smoothstep(.65, 1., joy)), faster = smoothstep(.86, 1., joy)*step(.5, faceMood.z), late = ownTime - .045*side;
  float wave = mix(sin(14.*late), sin(19.*late), faster);
  return clamp(mix(stands, .26 + size_*wave, high), EARS_WORRIED, 1.1);
}
/** A point of an ear: U from the root to the rim, V across from -1 to 1, W 1 on its upper and -1 on its lower face. */
vec4 lately, earlier;          // the stroke a moment ago, and before that
float earStands, earThick = 0.;
vec3 ear(vec3 d, float side) {
  float u = d.x, v = d.y, stands = earStands, up = max(stands, 0.), back = max(-stands, 0.);
  // A child's round head stands in their way: its ears grow further out and back and lie open upwards, so that nobody sees them on their edge.
  float lifts = up*mix(1., .35, child);
  vec3 along = normalize(mix(vec3(.80,.68,-.16), vec3(.85,.36,.45), child) + faceEars.x*vec3(.02,.10,.26) + lifts*vec3(-.30,.42,-.30) + back*vec3(-.44,-.30,1.15));
  // In sorrow it hangs.
  float hangs = faceLids.w*(1. - faceMood.y);
  along = normalize(along + hangs*vec3(.10,-1.15,.38));
  vec3 facing = normalize(mix(vec3(-.38,.62,-.68), vec3(-.35,.90,.15), child) + lifts*vec3(.05,-.30,-.40) + back*vec3(.30,.45,.55) + hangs*vec3(.55,.25,.10));
  vec3 across = normalize(cross(facing, along));
  facing = cross(along, across);
  float long_ = mix(.235, .335, child)*EAR_SHARE*build.x*(1. + .36*faceEars.x), spread = (1.06 + .14*up - .52*back - .34*faceEars.x)*smoothstep(-.38, .45, u);
  // A Listener's are slender like leaves and stand further back: as wide as the others and longer, the near one would lie round the neck like a ruff.
  float turn = v*spread + mix(.24, .02, faceEars.x)*smoothstep(0., .5, u)*(1. - back), excited = clamp(faceMood.z + .55*faceLids.z, 0., 1.), reach = u*(1. - .10*v*v + .040*u*u*cos(15.*v + 1.)), t = ownTime;
  vec3 p = along*(.10*u + cos(turn)*reach) + across*(sin(turn)*reach + .26*v*(1. - u)*(1. - u));
  // Hollow like a hand that listens, frilled along the rim, and never quite still.
  float frill = u*u*(.060*sin(8.*v + .8) + .045*u*sin(17.*v - .5) + .030*sin(6.*v - 1.7*t + side) + .085*excited*sin(5.*v - 17.*t + 2.*side));
  // A Listener's are pleated along their rays, as the sign in the window frame is.
  frill = mix(frill, .45*frill + u*(.012 + .014*u)*cos(26.7*v), faceEars.x);
  p += facing*(mix(.30, .06, child)*u*v*v*(1. - .5*back) - .03*u*u*(1. - up) + frill);
  // The water holds the rim back when the body goes on.
  vec3 drag = swim.y*vec3(0., (earlier.y - lately.y), (lately.z - earlier.z))*vec3(1.,3.2,3.2);
  drag.x = -.22*side*swim.z*(.5 + .5*side*sign(swim.z));
  p += clamp(drag, vec3(-.3), vec3(.3))*u*u*(.6 + .4*u);
  float edge = (1. - v*v)*(1. - smoothstep(.86, 1., u));
  // Only its middle is bent by all that follows. The two faces are laid on it at the very end (pose() in builder-stroke.mjs): bent one by one they would come to lie in each other.
  earThick = long_*sqrt(max(edge, 0.))*mix(.115, .0055, smoothstep(0., .42, u));
  p = earSkin - along*.012 + p*long_;
  // Where the fin reaches back over the shoulder it lies on top of it.
  float over = (.23 + .06*back)*smoothstep(-.74, -.56, p.z)*smoothstep(.05, .5, u)*(1. - smoothstep(.27, .40, p.x)), near_ = max(.12 - abs(over - p.y), 0.)/.12;
  p.y = max(p.y, over) + near_*near_*.03*step(.001, over);
  return p;
}
`;

/** An ear gives way. What it would meet on its way bends it: the trunk pushes it outwards, the front edge of a wing that comes past pushes it forwards, so it folds round the edge, and a raised arm pushes it to the side
 *  on which it already is. Q is a place of the ear after the neck has moved it and before the strokes, U the way from its root. */
const earYields = /* glsl */`
float more(float x, float soft_) { return .5*(x + sqrt(x*x + soft_*soft_)); }
float frontOf(float s) {
  float u = min(s, .99), centre = -.02 + .27*pow(u, 1.7), wide = (1.30 - .92*u)*sqrt(max(1. - pow(u, 4.6), 0.));
  return mix(leadingEdge(u)*mix(1., build.z, smoothstep(.12, .4, s)), centre - .5*wide, child*smoothstep(.07, .30, s));
}
vec3 earAt = vec3(0.);         // the middle of this ear
/** The trunk, or the neck with its collar, as a tube along z: whatever lies in it is pushed out. */
void besideTube(inout vec3 q, vec2 half_, float share) {
  float r = length(q.xy/half_);
  q.xy *= mix(1., (r + more(1.04 - r, .22))/max(r, .08), share);
}
vec2 neckTube(float y) { float up = smoothstep(-.08, .08, y); return mix(vec2(.180, mix(.102, .118, up)), vec2(.318, mix(.150, .190, up)), child); }
/** Before the neck turns: the ear keeps clear of the neck, which turns with it. */
vec3 besideNeck(vec3 q, float u) {
  besideTube(q, neckTube(q.y), smoothstep(.02, .26, u)*smoothstep(-.80, -.68, q.z)*(1. - smoothstep(-.56, -.44, q.z)));
  return q;
}
vec3 yields(vec3 q, float u) {
  float takes = smoothstep(.08, .38, u), side = q.x < 0. ? -1. : 1.;
  float above = smoothstep(-.08, .08, q.y);
  vec2 half_ = mix(vec2(.166, mix(.092, .108, above)), vec2(.285, mix(.125, .235, above)), child);
  besideTube(q, half_, takes*smoothstep(-.76, -.65, q.z));
  float s = abs(q.x), front = frontOf(s), z = max(q.z, front + .03);
  vec3 w = wings(vec3(side*s, .035, z));
  // The same place on the wing once more, now that is known how far the stroke has carried it sideways, forwards and back.
  float s2 = min(s*s/max(abs(w.x), .05), .95), broad = 1. + 2.2*swim.w;
  z = max(z + (q.z - w.z)*step(w.z, q.z), front);
  w = wings(vec3(side*s2, .035, z));
  float close_ = (1. - smoothstep(.075*broad, .20*broad, abs(q.y - w.y)))*smoothstep(.09, .18, s)*(1. - clamp(max(laid.x, laid.y), 0., 1.));
  // It rises along the wing towards the crown; forwards it goes only a little, never over an eye.
  float lacks = takes*close_*more(q.z - (wings(vec3(side*s2, .035, front)).z - .040 - .05*swim.w), .03);
  q.y += .95*lacks; q.x -= side*.25*lacks; q.z -= .18*lacks;
  // Pushed forwards it may have come to the back of its own head.
  besideTube(q, half_, close_*takes*smoothstep(-.90, -.70, q.z));
  #ifndef NO_ARMS
    // Where the shoulder carries the arm now, as in pose().
    if (dot(armsNow[1], armsNow[1]) > 0.) for (int k = 0; k < 2; k++) {
    float hand_ = k == 0 ? side : -side;
    vec3 o = vec3(hand_*.225, -.03, -.275), base = wings(o), x = normalize(wings(o + vec3(.03,0.,0.)) - wings(o - vec3(.03,0.,0.)));
    mat3 stiff = mat3(x, vec3(-x.y, x.x, 0.), vec3(0.,0.,1.));
    // Shoulder, elbow, wrist, fingers.
    vec3 at[4]; at[0] = base;
    for (int i = 1; i < 4; i++) {
      vec3 p = armsNow[hand_ > 0. ? i - 1 : i + 2];
      at[i] = base + stiff*(p - o);
      #ifdef BRACED_WRISTS
        at[i] = mix(at[i], p, smoothstep(.14, .59, length(p - o)));
      #endif
    }
    for (int j = 0; j < 6; j++) {
      int i = j % 3;
      vec3 along = at[i + 1] - at[i]; float long2 = max(dot(along, along), 1e-6);
      vec3 from = earAt - at[i] - along*clamp(dot(earAt - at[i], along)/long2, 0., 1.), d = q - at[i] - along*clamp(dot(q - at[i], along)/long2, 0., 1.);
      from.z = max(from.z, 0.); from.y = max(from.y, 0.) + .02;      // up and back, not forwards
      float far = length(from), wide = i == 2 ? .135 : .080; from /= max(far, 1e-4);
      float beyond = dot(d, from);
      q += from*takes*smoothstep(0., .04, far)*(1. - smoothstep(wide, wide + .10, length(d - from*beyond)))*smoothstep(-.30, -.16, beyond)*more(wide - beyond, .03);
    }
    }
  #endif
  return q;
}
`;

/** Goes after flex(): what a corner of an eyeball or an ear asks pose() to move, and what it says to the picture's shader. */
export const facePose = /* glsl */`
${earYields}
vec4 faceMark = vec4(0.);      // 0 skin, 1 eyeball, 2 ear; and what belongs to it
vec3 browMark = vec3(9., 9., 0.), browHow = vec3(0.);    // where a corner lies before the eye now, and how the ridge over it stands
float faceDeep = 0.;           // see vFaceDeep in builder-face-skin.mjs
vec2 mouthSkew = vec2(0.);     // how crooked the mouth is, and how deep inside it a corner lies
vec3 noseWay = vec3(0.), crownWay = vec3(0.);        // for the skin of the head: where its nose and its crown point on the moving body
vec3 irisAcross = vec3(0.), irisUp = vec3(0.);       // for an eyeball: two axes of the iris on the moving body

/** The skin of the head: what grown() has just found out about this corner. */
void markSkin(vec3 rest) {
  if (LOOK <= 0. || rest.z > -.60) return;
  faceMark = vec4(0., atRest(eyeBefore.xy), smoothstep(-3.0, -2.2, eyeBefore.z));
  browMark = vec3(eyeNow, smoothstep(-1.5, -.8, eyeBefore.z));
  browHow = browNow;
  faceDeep = min(eyeBefore.z, 0.);
  mouthMark = vec4(snoutAt, mouthHow.xy);
  mouthSkew = vec2(mouthHow.z, mouthDeep);
}
/** The corner itself and two places beside it on the same surface; for an eyeball also the middle of its iris and two places beside that. */
void facePoints(float part, vec3 rest, out vec3 points[10]) {
  meetFace(rest.x);
  ofHead = true;
  float side = rest.x < 0. ? -1. : 1.;
  vec3 mirror = vec3(side, 1., 1.), root = part < 1.5 ? eyeSkin : earSkin;
  headTurns = 1.;
  if (part < 1.5) {
    vec3 d = normalize((vec3(abs(rest.x), rest.yz) - EYE_REST)/PACKED), gaze = gazeNow;
    vec3 u = normalize(cross(abs(d.y) < .8 ? vec3(0,1,0) : vec3(1,0,0), d)), v = cross(d, u);
    vec3 across = normalize(cross(vec3(0,1,0), gaze)), up = cross(gaze, across), centre = eyeball(gaze, gaze);
    // How near the edge of the lids it lies: 0 there, below 0 under them.
    vec4 lids = lidsNow;
    float mid = -.30*lids.w + .40*lids.z*d.x, high = d.y - mid;
    float room = .93*.93 - d.x*d.x, rise = sqrt(max(room, 0.)/.865), arch = 1.25*rise*rise/(rise + .25);
    float top = arch*mix(lids.x*(1. + .55*lids.z*d.x), 0., lids.w), low = arch*mix(lids.y, .02, lids.w);
    float under = min(top - high, high + low);
    // So does its back, which nobody ever sees.
    ballHidden = max(smoothfall(-.34, -.05, under), 1.6*smoothfall(.02, .32, d.z));
    points[0] = eyeball(d, gaze);
    points[1] = eyeball(normalize(d + .03*u), gaze);
    points[2] = eyeball(normalize(d + .03*v), gaze);
    points[3] = centre;
    points[4] = centre + .2*eyeWide*(EYE_IN*across.x + EYE_UP*across.y + EYE_OUT*across.z);
    points[5] = centre + .2*eyeWide*(EYE_IN*up.x + EYE_UP*up.y + EYE_OUT*up.z);
    faceMark = vec4(1., dot(d, across), dot(d, up), clamp(under, -1., 1.));
  } else {
    vec3 d = (vec3(abs(rest.x), rest.yz) - EAR_REST)/PACKED, at[5];
    lately = beat(ownTime - .10); earlier = beat(ownTime - .24); earStands = earsOf(side);
    points[5] = ear(vec3(.62, 0., 0.), side);
    // The place itself comes last, so that earThick is its own. Two places beside it are enough, but for the recorder.
    for (int i = 4; i >= 0; i--) if (!TWO_PLACES || i % 2 == 1 || i == 0) at[i] = ear(d + (i == 0 ? vec3(0.) : (i < 3 ? vec3(.02,0.,0.) : vec3(0.,.02,0.))*(i % 2 == 1 ? 1. : -1.)), side);
    #ifndef USE_INSTANCING
      for (int i = 0; i < 5; i++) if (!TWO_PLACES || i % 2 == 1 || i == 0) at[i] = besideNeck(at[i], d.x);
    #endif
    if (TWO_PLACES) { at[2] = at[0]; at[4] = at[0]; }
    vec3 u = normalize(at[1] - at[2]), n = normalize(cross(u, at[3] - at[4]))*(d.z < 0. ? -1. : 1.);
    points[0] = at[0];
    points[1] = at[0] + .01*u;
    points[2] = at[0] + .01*cross(n, u);
    points[3] = points[4] = at[0];
    faceMark = vec4(2., d.x, d.y, 1. + faceEars.y);
  }
  for (int i = 0; i < 6; i++) points[i] *= mirror;
}
`;
