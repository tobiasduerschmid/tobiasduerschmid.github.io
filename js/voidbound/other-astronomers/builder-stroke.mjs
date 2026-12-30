// How a builder swims: a few strokes of different strength with glides between them, and what each stroke does to the body.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { faceForm, facePose, faceState } from './builder-face-form.mjs';
import { film } from './light-fineness.mjs';

/** After this many seconds the sequence of strokes begins again. */
export const ROUND = 27;
const ROWS = 2048;
// When a stroke begins, how long it takes, how strong it is. In the gaps the animal glides.
const strokes = [[0,3.5,1], [3.5,3.2,.72], [9.6,3.6,.92], [16.2,3.3,.78], [19.5,3.5,1], [23,2.9,.5]];

/** The angle of the wings: slowly up, down with force, softly back to the glide. */
function angles() {
  const keys = strokes.flatMap(([from, long, strong]) => [[from + .42*long, .95*strong], [from + .76*long, -.80*strong], [from + 1.02*long, .10]]);
  // The wings of a gliding animal rise a little until the next stroke begins.
  strokes.forEach(([from], i) => {
    const [began, long] = strokes.at(i - 1), before = began + long - (i ? 0 : ROUND);
    if (from - before > 1) keys.push([from + .02, .22]);
  });
  keys.sort((a, b) => a[0] - b[0]);
  return Float32Array.from({ length:ROWS }, (_, row) => {
    const t = row/ROWS*ROUND, next = keys.findIndex(([at]) => at > t);
    const [b, high] = next < 0 ? [keys[0][0] + ROUND, keys[0][1]] : keys[next];
    const [a, low] = next === 0 ? [keys.at(-1)[0] - ROUND, keys.at(-1)[1]] : keys.at(next < 0 ? -1 : next - 1);
    const k = (t - a)/(b - a);
    return low + (high - low)*k*k*(3 - 2*k);
  });
}
function softened(row, width) {
  const reach = Math.round(width/ROUND*ROWS);
  for (let pass = 0; pass < 3; pass++) {
    const from = row.slice();
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += from[(i + ROWS) % ROWS];
    for (let i = 0; i < ROWS; i++) {
      row[i] = sum/(2*reach + 1);
      sum += from[(i + reach + 1) % ROWS] - from[(i - reach + ROWS) % ROWS];
    }
  }
  return row;
}
/** The way of a heavy body that is pushed by PUSH, held by the water, and drawn back to its course. Going round four times leaves no trace of the start. */
function carried(push, drag, spring) {
  const way = new Float32Array(ROWS), dt = ROUND/ROWS;
  let at = 0, speed = 0;
  for (let i = 0; i < 4*ROWS; i++) {
    speed += (push[i % ROWS] - drag*speed - spring*at)*dt;
    at += speed*dt;
    way[i % ROWS] = at;
  }
  const middle = way.reduce((a, b) => a + b)/ROWS;
  return way.map(value => value - middle);
}

/** One row for each moment: angle of the wings, height, advance, and how far the nose points up. */
function rounds() {
  const angle = softened(angles(), .16), dt = ROUND/ROWS;
  const falling = angle.map((value, i) => (value - angle[(i + 1) % ROWS])/dt);
  const height = carried(falling.map(v => .155*v), 1.5, .55), advance = carried(falling.map(v => .06*Math.abs(v)), 1.1, .5);
  const nose = softened(height.map((_, i) => (height[(i + 6) % ROWS] - height[(i - 6 + ROWS) % ROWS])/(12*dt)), .12);
  const data = new Float32Array(4*ROWS);
  for (let i = 0; i < ROWS; i++) data.set([angle[i], height[i], advance[i], nose[i]], 4*i);
  return data;
}

let table;
export function strokeTable() {
  if (table) return table;
  table = new T.DataTexture(rounds(), ROWS, 1, T.RGBAFormat, T.FloatType);
  table.needsUpdate = true;
  return table;
}

/** The same wrist constraint must reach the wearer, the water in the
 * sleeve, the metal fittings and their shadow passes. */
export function braceWrists(materials, side) {
  const direction = side ? (side === 'right' ? 1 : -1) : 0;
  for (const material of materials) {
    material.defines = { ...material.defines, BRACED_WRISTS:1, BRACED_SIDE:direction };
  }
}

/** For shaders: 1 up to A, 0 from B on. smoothstep() with its ends the wrong way round is left open by the language. */
export const smoothfall = '#ifndef smoothfall\n#define smoothfall(a, b, x) (1. - smoothstep(a, b, x))\n#endif\n';

/** Vertex shader. flex(p) puts a point of the resting animal where the water and the muscles have it now. */
export const swimming = /* glsl */`
${smoothfall}const bool TWO_PLACES = ${!film.ultra};
uniform sampler2D strokes;
uniform mat4 bonesOf[50];
// In a school every one has all of this for itself, as an attribute of its instance.
#ifdef USE_INSTANCING
  attribute vec4 swimOf, buildOf, nicksOf;
  #define swim swimOf
  #define build buildOf
  #define nicks nicksOf
  const vec2 laid = vec2(0.);
  const vec4 cradle = vec4(0.);
  const float child = 0.;
#else
  uniform vec4 swim;      // seconds, strength of the strokes, bend to the side, how attentively it looks
  uniform vec2 laid;      // left and right wing laid flat against a pane ahead
  uniform vec4 build;     // size of the head, length of the tail, depth of the wings, thickness of the limbs
  uniform vec4 nicks;     // two old notches in the rear edge: how far out, with the sign of the side, and how deep
  uniform vec4 cradle;    // xy cup the wings, zw turn and raise the crown about the nape
  uniform float child;    // 1: the form of a child
#endif
attribute vec4 bones;
attribute vec4 held;
float ownTime;
${faceState}

float leadingEdge(float u) { return -.713 + 1.581*pow(u, 1.45); }
float rearEdge(float u) { return .713 + .155*u - .4185*sin(3.14159*u); }
/** Where a point of the resting wing lies on the map of film/assets/builders/wing.py: way outwards, and from the rear edge (0) to the front (1). The edges are those of builder_form.py, with all their waves. */
vec2 leafOf(vec3 p) {
  float u = min(abs(p.x), .9995), rest = 1. - u;
  float a = leadingEdge(u) + .022*sin(3.1*u)*rest;
  float b = rearEdge(u) + .010*sin(23.*u + .6)*smoothstep(.12, .4, u)*rest + .006*sin(41.*u)*smoothstep(.2, .5, u)*rest;
  return vec2(u, (b - p.z)/max(b - a, 1e-4));
}

vec4 beat(float seconds) {
  float row = fract(seconds/${ROUND.toFixed(1)})*${ROWS.toFixed(1)}, low = floor(row);
  vec4 a = texelFetch(strokes, ivec2(int(low), 0), 0), b = texelFetch(strokes, ivec2((int(low) + 1) & ${ROWS - 1}, 0), 0);
  return mix(a, b, row - low);
}

#ifdef USE_INSTANCING
  const float LIFTED = 0.;
#else
  #define LIFTED faceMood.w
#endif
// Slope of the wing at S from the middle. The wave starts at the shoulder; the tip and the rear edge follow later.
float slope(float s, float z, float side) {
  float late = .62*s*s + .20*s + .30*(z + .3), still = max(swim.w, side < 0. ? laid.x : laid.y);
  float up = beat(ownTime - late - .06*side).x*(1. - still) + still*(.05*sin(.63*ownTime - 1.4*s + side) + .03*sin(1.07*ownTime + 2.*side));
  float turn = side*swim.z, holds = side < 0. ? cradle.x : cradle.y;
  // A wing that is laid round somebody hardly beats, and bends more and more towards its tip.
  up *= 1. - .85*smoothstep(0., .25, abs(holds));
  // Joy lifts the tips, sorrow and fear let them sink.
  return holds*(.25*s + 1.1*s*s) + LIFTED*s*s + smoothstep(.03, .22, s)*((.16 + .86*s)*up*mix(swim.y, 1., still)*(1. + .22*turn) + .10 - .16*s + .24*swim.w*(1. - .6*s) + turn*.20*(1. - .4*s));
}

// Middle of the wing between its two edges, and how far a point lies behind it.
float middle(float s) { float u = min(s, .99); return .5*(leadingEdge(u) + rearEdge(u)); }

// A wing that looks at something turns its hollow side to it and comes forward. The front half bends more than the rear half: that makes the hollow.
void turnForward(inout vec2 way, inout float z, float s) {
  float centre = middle(s), c = z - centre, outward = smoothstep(.10, .60, s), turn = .95*swim.w*outward*(1. + .30*s);
  z = centre*(1. - .60*swim.w) - .34*swim.w*s*s + c*cos(turn) - swim.w*.60*c*c*outward;
  way.y -= c*sin(turn);
}

// A wing laid against a pane: the body turns aside, so that nothing but the wing meets it, .6 units ahead of the shoulders.
const float aside = 1.08;
vec3 against(vec3 p, float lay) {
  float s = abs(p.x), side = sign(p.x), over = s - .05, outward = smoothstep(.10, .62, s), c = p.z - middle(s);
  // The strip of the wing first runs forward and then along the pane.
  vec4 at = clamp((over*vec4(.0694318, .3300095, .6699905, .9305682) - .02)/.72, 0., 1.), b = lay*1.42*(1. - at*at*(3. - 2.*at));
  const vec4 share = vec4(.1739274, .3260726, .3260726, .1739274);
  float q = clamp((over - .02)/.72, 0., 1.), end = lay*1.42*(1. - q*q*(3. - 2.*q)), turn = lay*1.5708*outward, yaw = lay*aside;
  vec2 way = vec2(-.05*cos(yaw) - middle(.1)*sin(yaw), -.05*sin(yaw) + middle(.1)*cos(yaw)) - over*vec2(dot(share, cos(b)), dot(share, sin(b)));
  vec2 rear = vec2(-sin(end), cos(end));
  way += rear*(c*cos(turn) + p.y*sin(turn) + (middle(s) - middle(.1))*(1. - lay));
  return vec3(-side*way.x, p.y*cos(turn) - c*sin(turn), way.y);
}

vec3 wings(vec3 p) {
  const float hinge = .05;
  float s = abs(p.x), side = sign(p.x), over = max(0., s - hinge);
  if (over <= 0.) return p;
  // The wing is a strip that bends and does not stretch: add up its small steps outwards (Gauss, four places).
  vec4 at = hinge + over*vec4(.0694318, .3300095, .6699905, .9305682), a;
  a.x = slope(at.x, p.z, side); a.y = slope(at.y, p.z, side); a.z = slope(at.z, p.z, side); a.w = slope(at.w, p.z, side);
  const vec4 share = vec4(.1739274, .3260726, .3260726, .1739274);
  float end = slope(s, p.z, side), rear = smoothstep(-.1, .55, p.z - .35*s);
  float ripple = .011*rear*smoothstep(.12, .4, s)*sin(15.*s - 1.9*ownTime + 3.*side)*(.4 + .6*swim.y);
  vec2 way = over*vec2(dot(share, cos(a)), dot(share, sin(a))) + (p.y + ripple)*vec2(-sin(end), cos(end));
  float z = p.z + .06*s*s*end;
  if (swim.w > 0.) turnForward(way, z, s);
  // Ease the full bend in at the shoulder. The snout moves with the
  // crown, even where a wider head extends past the wing hinge.
  #ifdef SUITED
    // The skin of a suit is wide at the neck. There it comes into the stroke over a longer way, without a step.
    float shoulder = smoothstep(0., .16, over)*smoothstep(-.86, -.36, p.z);
  #else
    float shoulder = smoothstep(0., .06, over)*smoothstep(-.69, -.53, p.z)*(1. - headSkin);
  #endif
  return mix(p, vec3(side*(hinge + way.x), way.y, z), shoulder);
}

float headTurns = 1.;
bool ofHead = false;          // an ear may reach back over the wings and still belongs to the head
vec3 flex(vec3 p) {
  vec3 q = ofHead ? p : wings(p);
  float t = ownTime, strong = swim.y*(1. - .8*swim.w);
  float behind = max(0., p.z + .15), ahead = smoothfall(-.95, -.35, p.z), tail = max(0., p.z - .55);
  vec4 now = beat(t), then = beat(t - .42*behind);
  // The body goes up and down with every stroke. The head keeps its course better, the tail passes where the body has been.
  q.y += strong*(mix(then.y, .45*now.y, ahead) + .10*now.w*(p.z + .2)*(1. - ahead)*smoothfall(.4, 1.4, p.z));
  q.z -= strong*now.z;
  float loose = tail*tail/(tail + .55);
  q.x += loose*(.085*sin(.71*t - 1.9*tail) + .050*sin(1.13*t - 3.1*tail + 1.3));
  q.y += loose*(.055*sin(.59*t - 2.2*tail + .8) + .030*sin(1.27*t - 3.6*tail)) - .035*loose;
  // In a curve the whole animal lies along an arc.
  float bend = swim.z*.30, along = p.z + .2, a = bend*along;
  q = vec3(q.x*cos(a) + bend*.5*along*along*(1. - a*a/12.), q.y, q.z - q.x*sin(a) - a*a*along/6.);
  if (laid.x + laid.y > 0.) {
    float yaw = (laid.x - laid.y)*aside, lay = p.x < 0. ? laid.x : laid.y;
    q.xz = vec2(q.x*cos(yaw) - q.z*sin(yaw), q.x*sin(yaw) + q.z*cos(yaw));
    // The wide head of the new look stays with the neck.
    float wing = LOOK > 0. ? smoothstep(-.78, -.66, p.z)*(1. - headSkin) : 1.;
    if (!ofHead) q = mix(q, against(p, lay), wing*smoothstep(0., .3, lay)*smoothstep(.08, .20, abs(p.x))*smoothfall(.75, .95, p.z));
  }
  return q;
}

// The form of a child, made of that of a grown one: a big round head, short round wings, a round body, a short tail that is still thick.
vec3 childlike(vec3 p) {
  float s = abs(p.x), u = min(s, .998), a = leadingEdge(u), b = rearEdge(u), across = (b - p.z)/max(b - a, .012);
  // The wing keeps its rays and gets a new outline, wide and round at the tip.
  float wide = (1.30 - .92*u)*sqrt(max(1. - pow(u, 4.6), 0.)), centre = -.02 + .27*pow(u, 1.7);
  float wing = smoothstep(.07, .30, s)*step(p.z, .95);
  p.z = mix(p.z, centre + wide*(.5 - clamp(across, -.02, 1.02)), wing);
  p.x *= 1. - .07*wing;
  p.y *= 1. - .25*smoothstep(.6, 1., s);
  float belly = smoothstep(-.62, -.25, p.z)*(1. - smoothstep(.25, .95, p.z))*(1. - smoothstep(.10, .26, s));
  p.xy *= 1. + vec2(.10, .16)*belly;
  // The head is as wide as it is long, and sits on a short neck.
  // Its short neck runs out into the front of the wings over a hand's breadth, so there is no shoulder between them.
  float head = smoothfall(-.80, -.45, p.z)*(1. - smoothstep(.10, .45, s)), front = clamp((-.62 - p.z)/.44, 0., 1.);
  p = mix(p, vec3(p.xy*vec2(1.95, 1.62)*(1. - .10*front), -.40 + (p.z + .40)*.86), head);
  float tail = max(0., p.z - .55);
  p.xy *= 1. + .55*smoothstep(0., .5, tail)*(1. - smoothstep(1.2, 2.2, tail));
  p.z -= .40*tail*tail/(tail + .25);
  return p;
}

vec3 grownBody(vec3 p, float arm) {
  float s = min(abs(p.x), .995), v = (rearEdge(s) - p.z)/(rearEdge(s) - leadingEdge(s));
  vec2 far = (abs(vec2(p.x) - nicks.xz)/vec2(.013, .020));
  p.z -= (1. - arm)*smoothfall(0., .20, v)*smoothstep(.1, .2, s)*dot(nicks.yw, exp(-far*sqrt(far)));
  float head = smoothfall(-.62, -.42, p.z)*(1. - arm);
  p = mix(p, vec3(p.xy*build.x, -.5 + (p.z + .5)*build.x), head);
  p.z += max(0., p.z - .7)*(build.y - 1.);
  p.z = mix(p.z, p.z*build.z, smoothstep(.12, .4, abs(p.x))*(1. - arm)*(1. - head));
  if (child > 0.) p = mix(p, childlike(p), child*(1. - arm));
  return p;
}

${faceForm}

// The blood in the translucent wing follows the same rhythm as the gills.
float breathPhase() { return 2.16*ownTime + .24*sin(.83*ownTime); }

/** How far the head has turned to the side, up and over. */
vec3 headAngles() {
  float free = 1. - clamp(max(laid.x, laid.y), 0., 1.);
  vec2 drift = vec2(.026*sin(1.09*ownTime + .38*sin(.57*ownTime)), .017*sin(breathPhase() - .42));
  vec3 angles = vec3(clamp(cradle.zw, vec2(-.29), vec2(.29)) + faceHead.xy + free*(vec2(0., CARRIED) + mix(1., 1.8, child)*drift), faceHead.z);
  // Worry looks to one side, waits, and looks to the other.
  angles.x += free*(1. - faceMore.w)*.17*faceMood.y*tanh(3.*sin(1.3*ownTime));
  return angles;
}

// The five pairs of gills lie underneath the breast, from z=-.545 to -.321.
// The first opens a little before the last. Neither shoulder moves with them.
void breathe(inout vec3 p, inout vec3 n) {
  float onHead = LOOK > 0. ? smoothfall(-.64, -.58, p.z) : 0.;
  #ifdef SUITED
    const float BESIDE = .75;
  #else
    const float BESIDE = .32;
  #endif
  if ((abs(p.x) >= BESIDE && onHead == 0. && !ofHead) || (p.z >= -.12 && !ofHead)) return;
  float centre = ofHead ? 0. : 1. - smoothstep(.105, .16, abs(p.x));
  float chest = centre*smoothstep(-.69, -.53, p.z)*(1. - smoothstep(-.33, -.12, p.z));
  float phase = breathPhase() - .72*smoothstep(-.545, -.321, p.z);
  float pulse = chest*sin(phase + .18*sin(phase));
  vec2 swell = vec2(1.) + pulse*vec2(.036, mix(.085, .029, smoothstep(-.06, .05, p.y)));
  p.xy *= swell;
  n.xy /= swell;

  // The crown leads changes of attention. The neck behind it bends evenly from the middle of the breast on, so there is neither a crease nor a hump, however far the head goes.
  // The wings beside it stay. Idle movements rest at the glass. The same deformation moves the luminous organs, the shaded skin and the shadow geometry.
  // Eyes and ears go with the place they grow from.
  float t = ofHead ? 1. : clamp((NECK_REAR - p.z)/(NECK_REAR - NECK_FRONT), 0., 1.);
  float middle_ = ofHead ? headTurns : max(1. - smoothstep(.06, .30, abs(restNow.x)), smoothfall(-.72, -.62, restNow.z));
  #ifdef SUITED
    // The suit is wide there. It follows over a longer way, so that neither its skin nor the straps get a kink.
    if (!ofHead) middle_ = max(1. - smoothstep(.20, .55, abs(restNow.x)), smoothfall(-.92, -.45, restNow.z));
  #endif
  if (t <= 0. || middle_ <= 0.) { n = normalize(n); return; }
  vec3 angles = headAngles()*middle_;
  p = neckLine(t, angles) + bent(p - vec3(0., 0., mix(NECK_REAR, NECK_FRONT, t)), angles*neckShare(t));
  n = normalize(bent(n, angles*neckShare(t)));
}

/** A point of the resting body where it is now. */
vec3 put(vec3 rest) {
  vec3 p = grown(rest, 0.), unused = vec3(0.,1.,0.);
  #ifndef USE_INSTANCING
    breathe(p, unused);
  #endif
  return flex(p);
}

${facePose}
const vec3 shoulderAt = vec3(.225, -.03, -.275);
/** Where a fold has no size, it faces as it did at rest. */
vec3 facingOf(vec3 way, vec3 before_) { float l = dot(way, way); return l > 1e-24 ? way*inversesqrt(l) : before_; }
void pose(vec3 rest, vec3 straight, out vec3 place, out vec3 facing) {
  ownTime = swim.x;
  gazeHere = faceGaze;
  #ifdef USE_INSTANCING
    if (faceGaze.w > 0.) gazeHere.xyz = (inverse(instanceMatrix)*vec4(faceGaze.xyz, 1.)).xyz;
  #endif
  mouthMark = vec4(9., -9., 0., 0.);
  #ifdef SUITED
    float part = 0.;
  #else
    float part = partOf(bones, held);
  #endif
  float side = rest.x < 0. ? -1. : 1.;
  // Bone 0 is the body. What the others hold belongs to an arm.
  float arm = part > .5 ? 0. : clamp(1. - dot(held, 1. - step(.002, bones)), 0., 1.);
  vec3 p = rest, n = straight, u, v, points[10], o = vec3(side, 1., 1.)*shoulderAt;
  // The skin of the head and the eyeballs also learn where the nose and the crown point, for what is seen from in front only. Three places more, from this one on, say it.
  #ifdef PLACE_ONLY
    bool aware = false;
  #else
  bool aware = LOOK > 0. && part < 1.5 && arm == 0. && rest.z < -.58;
  #endif
  int front = part > .5 ? 6 : 5;
  #ifdef SUITED
    aware = false;
  #endif
  if (part > .5) facePoints(part, rest, points);
  else {
    if (arm > 0.) {
      p = grownBody(rest, arm);
      ivec4 b = ivec4(bones*255. + .5);
      mat4 m = bonesOf[b.x]*held.x + bonesOf[b.y]*held.y + bonesOf[b.z]*held.z + bonesOf[b.w]*held.w;
      p = (m*vec4(p, 1.)).xyz;
      // Adjacent bones can rotate about different axes and the two
      // thumbs are shorter and broader. Transform the normal by the
      // cofactor of the blended matrix, even over the soft thumb web.
      vec3 i=m[0].xyz, j=m[1].xyz, k=m[2].xyz;
      n = normalize(cross(j,k)*n.x+cross(k,i)*n.y+cross(i,j)*n.z);
    }
    // The point itself, and four round it that say which way it faces.
    vec3 m = arm > 0. ? n : straight;
    float near = arm > 0. ? .012 : .008;
    u = abs(m.y) < .8 ? normalize(cross(m, vec3(0,1,0))) : normalize(cross(m, vec3(1,0,0))); v = cross(m, u);
    points[0] = p;
    points[1] = p + near*u; points[2] = p - near*u;
    points[3] = p + near*v; points[4] = p - near*v;
    // Where the arm hangs, and which way its shoulder is turned.
    points[5] = o;
    points[6] = o*vec3(.2,1,1) + vec3(0,0,.05); points[7] = o*vec3(.2,1,1) - vec3(0,0,.05);
    points[8] = o + vec3(.03,0,0); points[9] = o - vec3(.03,0,0);
  }
  if (aware) {
    #ifdef USE_INSTANCING
      vec3 angles = vec3(0.);
    #else
      vec3 angles = headAngles();
    #endif
    points[front] = neckLine(1., angles);
    points[front + 1] = points[front] + bent(vec3(0., 0., -.1), angles);
    points[front + 2] = points[front] + bent(vec3(0., .1, 0.), angles);
  }
  // Everything is moved in one loop. Written out, the words of grown() and flex() would stand here twenty times, and the compiler of some computers gives up on that.
  int many = arm > 0. ? 10 : part > .5 || aware ? front + (aware ? 3 : 0) : 5;
  for (int k = arm >= .999 ? 5 : 0; k < many; k++) {
    // Of an ear its middle comes first: the others have to know where it is.
    int i = part > 1.5 ? 5 - k : k;
    #ifdef PLACE_ONLY
      // A shadow has no use for which way a corner faces.
      if (i > 0 && i < 5) continue;
    #endif
    // Two places beside a corner are enough to say which way it faces. The recorder asks four, and so does everybody where the arm grows out of the body.
    if (TWO_PLACES && part < .5 && arm == 0. && (i == 2 || i == 4)) continue;
    if (part > 1.5 && (i == 3 || i == 4)) continue;
    #ifdef USE_INSTANCING
      if (part < .5 && (i == 2 || i == 4)) continue;
      // So far away nobody sees an ear give way.
      if (part > 1.5 && i > 2) continue;
    #endif
    vec3 q = points[i], unused = vec3(0.,1.,0.);
    if (part < .5 && arm == 0. && i < front) { q = grown(q, 0.); if (i == 0) markSkin(rest); }
    #ifndef USE_INSTANCING
      if (arm == 0. && i < front) breathe(q, unused);
    #endif
    #ifndef USE_INSTANCING
      if (part > 1.5) { if (k == 0) earAt = q; q = yields(q, faceMark.y); }
    #endif
    ofHead = ofHead || (aware && i >= front);
    points[i] = flex(q);
  }
  place = points[0];
  #ifdef PLACE_ONLY
    facing = straight;
    if (part > .5) return;
  #endif
  if (aware) { noseWay = points[front + 1] - points[front]; crownWay = points[front + 2] - points[front]; }
  if (part > .5) {
    facing = side*facingOf(cross(points[1] - place, points[2] - place), straight);
    if (part > 1.5) place += facing*earThick;
    if (part < 1.5) { irisAcross = points[4] - points[3]; irisUp = points[5] - points[3]; }
    return;
  }
  #if defined(PLACE_ONLY)
  #elif defined(USE_INSTANCING)
    facing = normalize(cross(points[1] - place, points[3] - place));
  #else
    if (TWO_PLACES && arm == 0.) facing = facingOf(cross(points[1] - place, points[3] - place), straight);
    else facing = facingOf(cross(points[1] - points[2], points[3] - points[4]), straight);
  #endif
  if (arm > 0.) {
    // An arm hangs on its shoulder and does not wave like the wing above it.
    vec3 base = points[5], z = normalize(points[6] - points[7]), x = normalize(points[8] - points[9]);
    vec3 y = normalize(cross(z, x));
    mat3 stiff = mat3(cross(y, z), y, z);
    vec3 hung = base + stiff*(p - o);
    #ifdef BRACED_WRISTS
      // When holding the camera or operating the glass, let the stroke
      // move the shoulder without prying the fingertips off the surface.
      // The end of a curled finger can be closer to the shoulder than
      // the wrist. Keep it locked by bone weight as the elbow flexes.
      vec4 link = mod(floor(bones*255.+.5),25.);
      float brace = max(smoothstep(.14,.59,length(p-o)),dot(held,smoothstep(2.,5.,link)));
      #if BRACED_SIDE != 0
        brace *= step(0., float(BRACED_SIDE)*rest.x);
      #endif
      hung = mix(hung, p, brace);
      stiff = stiff*(1.-brace) + mat3(brace);
    #endif
    place = arm < .999 ? mix(place, hung, arm) : hung;
    facing = arm < .999 ? normalize(mix(facing, stiff*n, arm)) : stiff*n;
  }
}
`;
