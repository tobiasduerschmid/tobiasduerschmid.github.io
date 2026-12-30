// How the builders of clip 5 move: clip 4's strokes (js/builder-stroke.mjs) with three additions: the form of a child, wings that bend round somebody, and the place of each point on the map of the wing.
import { ROUND, strokeTable } from '/js/builder-stroke.mjs';
export { ROUND, strokeTable };
const ROWS = 2048;

/** Vertex shader. flex(p) puts a point of the resting animal where the water and the muscles have it now. */
export const swimming = /* glsl */`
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

// Slope of the wing at S from the middle. The wave starts at the shoulder; the tip and the rear edge follow later.
float slope(float s, float z, float side) {
  float late = .62*s*s + .20*s + .30*(z + .3), still = max(swim.w, side < 0. ? laid.x : laid.y);
  float up = beat(ownTime - late - .06*side).x*(1. - still) + still*(.05*sin(.63*ownTime - 1.4*s + side) + .03*sin(1.07*ownTime + 2.*side));
  float turn = side*swim.z, holds = side < 0. ? cradle.x : cradle.y;
  // A wing that is laid round somebody hardly beats, and bends more and more towards its tip.
  up *= 1. - .85*smoothstep(0., .25, abs(holds));
  return holds*(.25*s + 1.1*s*s) + smoothstep(.03, .22, s)*((.16 + .86*s)*up*mix(swim.y, 1., still)*(1. + .22*turn) + .10 - .16*s + .24*swim.w*(1. - .6*s) + turn*.20*(1. - .4*s));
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
  float shoulder = smoothstep(0., .06, over)*smoothstep(-.69, -.53, p.z);
  return mix(p, vec3(side*(hinge + way.x), way.y, z), shoulder);
}

vec3 flex(vec3 p) {
  vec3 q = wings(p);
  float t = ownTime, strong = swim.y*(1. - .8*swim.w);
  float behind = max(0., p.z + .15), ahead = smoothstep(-.35, -.95, p.z), tail = max(0., p.z - .55);
  vec4 now = beat(t), then = beat(t - .42*behind);
  // The body goes up and down with every stroke. The head keeps its course better, the tail passes where the body has been.
  q.y += strong*(mix(then.y, .45*now.y, ahead) + .10*now.w*(p.z + .2)*(1. - ahead)*smoothstep(1.4, .4, p.z));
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
    q = mix(q, against(p, lay), smoothstep(0., .3, lay)*smoothstep(.08, .20, abs(p.x))*smoothstep(.95, .75, p.z));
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
  float head = smoothstep(-.30, -.74, p.z)*(1. - smoothstep(.16, .30, s)), front = clamp((-.62 - p.z)/.44, 0., 1.);
  p = mix(p, vec3(p.xy*vec2(1.95, 1.62)*(1. - .10*front), -.40 + (p.z + .40)*.86), head);
  float tail = max(0., p.z - .55);
  p.xy *= 1. + .55*smoothstep(0., .5, tail)*(1. - smoothstep(1.2, 2.2, tail));
  p.z -= .40*tail*tail/(tail + .25);
  return p;
}

vec3 grown(vec3 p, float arm) {
  float s = min(abs(p.x), .995), v = (rearEdge(s) - p.z)/(rearEdge(s) - leadingEdge(s));
  vec2 far = (abs(vec2(p.x) - nicks.xz)/vec2(.013, .020));
  p.z -= (1. - arm)*smoothstep(.20, 0., v)*smoothstep(.1, .2, s)*dot(nicks.yw, exp(-far*sqrt(far)));
  float head = smoothstep(-.42, -.62, p.z)*(1. - arm);
  p = mix(p, vec3(p.xy*build.x, -.5 + (p.z + .5)*build.x), head);
  p.z += max(0., p.z - .7)*(build.y - 1.);
  p.z = mix(p.z, p.z*build.z, smoothstep(.12, .4, abs(p.x))*(1. - arm)*(1. - head));
  if (child > 0.) p = mix(p, childlike(p), child*(1. - arm));
  return p;
}

// The blood in the translucent wing follows the same rhythm as the gills.
float breathPhase() { return 2.16*ownTime + .24*sin(.83*ownTime); }

// The five pairs of gills lie underneath the breast, from z=-.545 to -.321.
// The first opens a little before the last. Neither shoulder moves with them.
void breathe(inout vec3 p, inout vec3 n) {
  if (abs(p.x) >= .23 || p.z >= -.12) return;
  float centre = 1. - smoothstep(.105, .16, abs(p.x));
  float chest = centre*smoothstep(-.69, -.53, p.z)*(1. - smoothstep(-.33, -.12, p.z));
  float phase = breathPhase() - .72*smoothstep(-.545, -.321, p.z);
  float pulse = chest*sin(phase + .18*sin(phase));
  vec2 swell = vec2(1.) + pulse*vec2(.036, mix(.085, .029, smoothstep(-.06, .05, p.y)));
  p.xy *= swell;
  n.xy /= swell;

  // The crown leads changes of attention. Pivot at the collar, easing
  // the rotation into the neck so the badge stays seated. Suppress the
  // idle sampling motion at the glass. The same deformation moves the
  // luminous organs, the shaded skin and the shadow geometry.
  float neck = (1.-smoothstep(.145,.23,abs(p.x)))*(1.-smoothstep(-.811,-.603,p.z));
  float free = 1.-clamp(max(laid.x,laid.y),0.,1.);
  vec2 drift=vec2(.026*sin(1.09*ownTime + .38*sin(.57*ownTime)),.017*sin(phase-.42));
  vec2 tilt=neck*(clamp(cradle.zw,vec2(-.29),vec2(.29))+free*mix(1.,1.8,child)*drift);
  vec2 c=cos(tilt),s=sin(tilt);
  mat2 turn=mat2(c.x,s.x,-s.x,c.x),lift=mat2(c.y,s.y,-s.y,c.y);
  p.z+=.67;
  p.xz=turn*p.xz; p.yz=lift*p.yz;
  p.z-=.67;
  n.xz=turn*n.xz; n.yz=lift*n.yz;
  n = normalize(n);
}

/** A point of the resting body where it is now. */
vec3 put(vec3 rest) {
  vec3 p = grown(rest, 0.), unused = vec3(0.,1.,0.);
  #ifndef USE_INSTANCING
    breathe(p, unused);
  #endif
  return flex(p);
}

const vec3 shoulderAt = vec3(.225, -.03, -.275);
void pose(vec3 rest, vec3 straight, out vec3 place, out vec3 facing) {
  ownTime = swim.x;
  // Bone 0 is the body. What the others hold belongs to an arm.
  float arm = clamp(1. - dot(held, 1. - step(.002, bones)), 0., 1.);
  vec3 p = grown(rest, arm), n = straight;
  #ifndef USE_INSTANCING
    if (arm == 0.) breathe(p, n);
  #endif
  if (arm > 0.) {
    ivec4 b = ivec4(bones*255. + .5);
    mat4 m = bonesOf[b.x]*held.x + bonesOf[b.y]*held.y + bonesOf[b.z]*held.z + bonesOf[b.w]*held.w;
    p = (m*vec4(p, 1.)).xyz;
    // Adjacent bones can rotate about different axes and the two
    // thumbs are shorter and broader. Transform the normal by the
    // cofactor of the blended matrix, even over the soft thumb web.
    vec3 i=m[0].xyz, j=m[1].xyz, k=m[2].xyz;
    n = normalize(cross(j,k)*n.x+cross(k,i)*n.y+cross(i,j)*n.z);
  }
  if (arm < .999) {
    vec3 m = arm > 0. ? n : straight, u = abs(m.y) < .8 ? normalize(cross(m, vec3(0,1,0))) : normalize(cross(m, vec3(1,0,0))), v = cross(m, u);
    place = flex(p);
    if (arm > 0.) facing = normalize(cross(flex(p + .012*u) - flex(p - .012*u), flex(p + .012*v) - flex(p - .012*v)));
    else facing = normalize(cross(put(rest + .008*u) - put(rest - .008*u), put(rest + .008*v) - put(rest - .008*v)));
  }
  if (arm > 0.) {
    // An arm hangs on its shoulder and does not wave like the wing above it.
    vec3 o = vec3(sign(rest.x), 1., 1.)*shoulderAt, base = flex(o);
    vec3 z = normalize(flex(o*vec3(.2,1,1) + vec3(0,0,.05)) - flex(o*vec3(.2,1,1) - vec3(0,0,.05))), x = normalize(flex(o + vec3(.03,0,0)) - flex(o - vec3(.03,0,0)));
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
      hung = mix(hung, p, brace);
      stiff = stiff*(1.-brace) + mat3(brace);
    #endif
    place = arm < .999 ? mix(place, hung, arm) : hung;
    facing = arm < .999 ? normalize(mix(facing, stiff*n, arm)) : stiff*n;
  }
}
`;
