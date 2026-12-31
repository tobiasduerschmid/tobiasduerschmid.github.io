// The skin of the builders for a light that comes from behind: every wing before their star is a stained-glass window, every hand glows at its edges, every back is night.
// It began as clip 4's js/swimmer-skin.mjs. What is new:
//   Colour of the light that comes through   No painted ramp. The light loses colour on its way through the flesh (Beer and Lambert), and the way is known: in the wings from the map
//                                            of film/assets/builders/wing.py (millimetres of flesh, blood, cartilage, cells of pigment), in arms, fingers and body from their roundness.
//                                            Thin is gold, thicker amber, then ruby, then dark. Seen at a flat angle the way is longer, so a wing changes its colour while it beats.
//   Lamps                                    js/pair-lamps.mjs
import * as T from '/three/three.module.js';
import { picture } from '/js/assets.mjs';
import { film } from '/js/light-fineness.mjs';
import { faceUniforms } from './pair-face.mjs';
import { eyeGlints, eyeLight, facePlaces, faceSkin } from './pair-face-skin.mjs';
import { halo, wonder } from './pair-lamps.mjs';
import { swimming, strokeTable } from './pair-stroke.mjs';

const [relief, flesh, pigment, fine] = await Promise.all(['relief', 'flesh', 'pigment', 'fine'].map(name => picture('builder-' + name)));
/** The recorder draws the wings from maps twice as fine, once tools/models/pair_wing.py has made them. */
const [wing, wingForm] = await Promise.all(['pair-wing', 'pair-wing-form'].map(name => film.ultra ? picture(name + '-master').catch(() => picture(name)) : picture(name)));
for (const map of [wing, wingForm]) { map.anisotropy = 16; map.wrapS = map.wrapT = T.ClampToEdgeWrapping; map.needsUpdate = true; }
const pictures = { relief:{ value:relief }, flesh:{ value:flesh }, pigment:{ value:pigment }, fine:{ value:fine }, wingInside:{ value:wing }, wingForm:{ value:wingForm } };

const places = /* glsl */`
varying vec3 vRest;       // where a point lies on the resting animal
varying float vUp;        // 1 on the back, -1 on the belly
varying vec2 vSkin;
varying vec2 vLeaf;       // on a wing: way outwards, and from the rear edge to the front
varying vec2 vWake;       // seconds, and seconds since the ripple reached this one
${facePlaces}`;

const surface = /* glsl */`
uniform sampler2D relief, flesh, pigment, fine, wingInside, wingForm;
// three.js tells only the vertex shader of instances. Without the name that a school gives itself everybody in it had the skin and the eyes of one.
#ifdef USE_INSTANCING_SCHOOL
  varying vec4 vOwn, vScar, vBody;
  #define own vOwn
  #define scar vScar
  #define body vBody
#else
  uniform vec4 own;        // share of marbling, share of the net, darkness, warmth
  uniform vec4 scar;       // where an old scar lies on a wing, and its direction
  uniform vec4 body;       // how much flesh the light meets (1: a grown one), pigment in the wings, blood, own number
#endif
uniform vec3 palmAt;     // middle of the right palm on the resting animal
uniform sampler2D lampLight;  // what the lamps throw on the back, see halo() in pair-lamps.mjs
uniform float lampStrength;
${wonder}

struct Skin { vec3 colour, glow, through, reflection; float rough, open, deep, eye, sharp; vec3 bowl, iris, mirror; } skin;      // deep: metres of flesh behind this point; eye: 1 on an eyeball, and what its iris and its cornea do with a lamp, see readEye()
vec3 glints = vec3(0.);

// What a millimetre of flesh, a full vessel, a full ray and a cell of pigment take of red, green and blue.
const vec3 FLESH = vec3(.058,.168,.520), BLOOD = vec3(.38,1.75,2.4), GRISTLE = vec3(.95,1.55,2.1), INK = vec3(.60,1.15,1.6);

${faceSkin}
/** Small light organs in the same tissue as the wings. Use a volume in the rested body:
 *  no UV seam, no sliding when the creature blinks or its throat rolls into the light. */
float plankton(vec3 position, float seed) {
  vec3 p = position*vec3(1.24, 1.62, 1.) + seed;
  vec3 cell = floor(p), delta = fract(p) - .5;
  vec3 hash = fract(cell*vec3(.1031,.1030,.0973));
  hash += dot(hash, hash.yzx + 33.33);
  vec3 place = fract((hash.xxy + hash.yzz)*hash.zyx);
  delta -= (place - .5)*.63;
  float a = fract(dot(place, vec3(17.31,47.17,23.16)));
  float r = .038 + .086*a*a, footprint = dot(fwidth(p), fwidth(p))*.065, width = r*r + footprint;
  float d = dot(delta, delta);
  return (exp(-d/width) + .089*exp(-d/(width*4.)))*(r*r/width)*smoothstep(.16, .86, a);
}
/** Grain for the head, laid on from the sides, from above and from the front, by the place on the resting body. The square of the skin is drawn out long where back and belly meet, and grain laid on by it would be hairs. */
vec3 headGrain(float often) {
  vec3 at = often*vRest, w = vec3(vRest.x*vRest.x, 1.6*(vRest.y + .012)*(vRest.y + .012), 0.);
  w = w/max(w.x + w.y, 1e-6)*smoothstep(-1.04, -.97, vRest.z); w.z = 1. - w.x - w.y;
  return texture2D(fine, at.zy).xyz*w.x + texture2D(fine, at.zx + .37).xyz*w.y + texture2D(fine, at.xy + .71).xyz*w.z;
}
// Reads everything about one point of the skin and gives back which way it faces. EYE is its place before the camera, N the smooth normal.
vec3 readSkin(vec3 eye, vec3 n) {
  skin.eye = 0.;
  skin.bowl = skin.iris = vec3(0.);
  skin.mirror = vec3(0.);
  skin.sharp = .98;
  if (vFace.x > .5) return vFace.x < 1.5 ? readEye(eye, n) : readEar(eye, n);
  // The skin of the round head is stretched over more room, so its grain is laid on once more, finer; its old rows of pits fade.
  float head = min(1., 1.5*LOOK_)*(1. - smoothstep(-.76, -.60, vRest.z))*step(vSkin.x, .634);
  vec3 dx = dFdx(eye), dy = dFdy(eye);
  vec2 sx = dFdx(vSkin), sy = dFdy(vSkin);
  // One way across the square, one up, both lying in the skin.
  vec3 px = cross(dy, n), py = cross(n, dx), across = px*sx.x + py*sy.x, up = px*sx.y + py*sy.y;
  float scale = inversesqrt(max(max(dot(across, across), dot(up, up)), 1e-20));
  across *= scale; up *= scale;
  vec3 v = normalize(eye);
  float near = clamp(.9 + .5*log2(.0013/max(length(dx), 1e-6)), 0., 1.), towards = max(abs(dot(n, v)), .02);

  vec4 dyes = texture2D(pigment, vSkin);
  vec3 folds = texture2D(relief, vSkin).xyz, inner = texture2D(flesh, vSkin).xyz, layers = dyes.xyz;
  #ifdef SIMPLE
    vec3 cells = vec3(.5,.5,.35), wide = cells;
  #else
    vec3 cells = texture2D(fine, vSkin*19.2).xyz, wide = texture2D(fine, vSkin.yx*7.3).xyz;
    if (head > 0.) { cells = mix(cells, headGrain(21.), head); wide = mix(wide, headGrain(8.), head); }
  #endif

  folds = mix(folds, vec3(.5,.5,0.), .97*head);
  // Back and belly lie on two sheets of the map that do not match in tone where they meet. On a face that would be a line, so its tones come from the fine grain alone.
  layers = mix(layers, vec3(.60 + .10*(wide.x - .5), .45 + .5*(cells.z - .4), .5 + .4*(wide.y - .5)), .90*head);
  float u = abs(vRest.x), limb = step(.634, vSkin.x), wing = (1. - limb)*smoothstep(.10, .24, u)*step(vRest.z, .95), outer = (1. - limb)*smoothstep(.16, .36, u);
  float drift = sin(7.1*vRest.x + 3.7*vRest.z + body.w*1.7)*sin(4.3*vRest.z - 5.9*vRest.x + body.w*2.9);
  float belly = smoothstep(.22, -.42, vUp + .22*(layers.g - .5) + .10*drift);
  // On a face the light skin of the throat comes up softly. A sharp border would read as a mouth.
  // On the head it goes by the height on the round skull, not by the way the old flat snout faced: that turned from back to belly along one edge.
  vec2 skull = vec2(vRest.x/.0855, (vRest.y + .012)/(vRest.y < -.012 ? .052 : .0645));
  float high = skull.y/max(length(skull), .85);
  belly = mix(belly, .41*(1. - smoothstep(-.92, .62, high + .10*(layers.g - .5))), head);

  // ---- what the light meets inside
  // No two wings are alike: a slow bend of the map moves its vessels by a finger's width, and each side has its own.
  float side = sign(vRest.x)*1.7 + body.w;
  float deep_ = .713 + .155*vLeaf.x - .4185*sin(3.14159*vLeaf.x) + .713 - 1.581*pow(vLeaf.x, 1.45);      // from the front to the rear edge
  vec2 leaf = vLeaf + outer*vec2(deep_*(.014*sin(9.*vLeaf.y + side) + .007*sin(19.*vLeaf.y - 2.*side)), .011*sin(8.*vLeaf.x + 2.3*side)*vLeaf.y*(1. - vLeaf.y)*4.);
  vec2 on = vec2((leaf.x - .06)/.94, (leaf.y + .015)/1.03);
  vec4 inside = texture2D(wingInside, on);
  vec3 form = texture2D(wingForm, on).xyz;
  float mm = 42.*inside.r*inside.r, ink = 1. - inside.a;
  // A sheet is crossed on a slant, a round limb by a chord that ends at its outline.
  float slant = 1./max(towards, .28), through_ = (5. - 32.9*log(max(inner.r, .003)));
  vec3 sheet = (mm*body.x*FLESH + inside.g*body.z*BLOOD + inside.b*GRISTLE*mix(1., body.x, .5) + ink*body.y*INK)*slant;
  vec3 round_ = through_*body.x*towards*FLESH*1.15 + .35*INK*(1. - .5*layers.g);
  skin.through = exp(-mix(round_, sheet, wing));
  skin.deep = mix(.001*mix(through_, mm, wing), .087, head);
  // The translucent fin meets thick cheek tissue. A grazing ray should not go through
  // the whole skull as though it passed through the edge of the membrane.
  skin.through *= mix(vec3(1.), vec3(.16,.36,.61), head);

  // ---- what lies on the surface, seen by the light of the night and of their own lamps
  float tip = limb*smoothstep(.20, .37, length(vec3(u, vRest.yz) - palmAt))*step(vRest.z, palmAt.z + .05);
  float dark = mix(layers.r, .66, .6*limb) - .16*tip + own.z + (layers.g - .5)*own.x*(1. - .45*belly) + (layers.b - .5)*own.y + .10*drift;
  dark += (.42 - .30*cells.z - .26*wide.z)*-.42*near*(1. - .45*limb);
  vec3 ink_ = vec3(.0030,.0055,.0135), sea = vec3(.0062,.0190,.0480), slate = vec3(.0260,.0490,.0860);
  vec3 back = mix(slate, sea, smoothstep(.18, .52, dark));
  back = mix(back, ink_, smoothstep(.48, .92, dark));
  vec3 breast = mix(vec3(.330,.285,.225), vec3(.105,.115,.135), smoothstep(.35, .95, dark + .55*wing*smoothstep(.55, 1., u)));
  skin.colour = mix(back*mix(vec3(1), vec3(1.35,1.02,.78), own.w), breast, belly*(1. - .72*limb));
  skin.colour = mix(skin.colour, vec3(.190,.180,.150), .45*tip);
  // Round fingers carry thicker tissue around the bone than the broad
  // translucent web. Retain a thin warm edge under strong backlighting
  // without letting the whole hand turn red against a cool sky.
  float pad = limb*mix(.57,1.,smoothstep(.06,.57,towards));
  skin.through *= mix(vec3(1.),vec3(.43,.78,.94),pad);
  skin.colour += limb*vec3(.009,.019,.029)*(.47+.53*layers.g);

  // Hands are soft and smooth, in the blue of the head, with paler pads.
  float hand = LOOK_*limb*(1. - smoothstep(.26, .40, length(vec3(u, vRest.yz) - palmAt)));
  folds = mix(folds, vec3(.5,.5,0.), .75*hand);
  skin.colour = mix(skin.colour, mix(vec3(.024,.066,.092), vec3(.120,.135,.140), smoothstep(.25, -.7, vUp))*(.8 + .4*cells.z), .62*hand);

  // Velvet: a very fine nap that is pale where one looks along it, and specks as small as dust.
  vec3 stars = vec3(0.);
  if (head > 0.) {
    vec3 nap = headGrain(38.);
    float along_ = 1. - towards;
    skin.colour *= 1. + head*near*(.34*(nap.z - .5) + .22*(cells.z - .5));
    skin.colour += head*vec3(.020,.050,.062)*along_*along_*(.55 + .9*nap.z);
    skin.colour += head*near*vec3(.030,.075,.080)*smoothstep(.70, .92, nap.x*cells.y*1.7)*smoothstep(-.5, .3, vUp);
    float crest = smoothstep(-.49, .43, high + .20*(layers.g - .5));
    float blue = .001 + .88*plankton(vRest*92., body.w*.73);
    #ifndef SIMPLE
      blue += .24*plankton(vRest*203., 17. + body.w*.93);
    #endif
    stars = vec3(.034,.79,.89)*blue*head*(.12 + .88*crest)*(.40 + .60*layers.g);
    skin.colour += head*vec3(.004,.013,.016)*(.66 + .55*crest)*(.52 + .93*nap.z);
    cells = mix(cells, nap, .40*head);
  }

  // An old scar: smooth, paler, without pigment cells, and thinner than the flesh round it.
  vec2 s = mat2(scar.z, -scar.w, scar.w, scar.z)*(vRest.xz - scar.xy);
  float acrossScar = s.y/(.0045 + .003*sin(60.*s.x)), healed = exp(-acrossScar*acrossScar)*(1. - smoothstep(.04, .11, abs(s.x)))*(1. - limb);
  skin.colour = mix(skin.colour, vec3(.170,.150,.125), .55*healed*step(0., vUp));
  skin.through = mix(skin.through, sqrt(skin.through)*vec3(1.,.86,.74), .7*healed*outer);

  float hollow = folds.z*(1. - .5*healed)*(1. - .7*outer);
  skin.colour *= (1. - .82*hollow)*(1. - .5*outer*smoothstep(.55, .95, form.z));
  skin.rough = mix(.55, .46, wide.z*near) + .10*belly - .20*hollow*near + .06*(1. - near) - .13*limb - .06*outer;
  skin.rough += (.045 + .065*(wide.z - .5))*head;
  skin.open = mix(inner.b, .98, head);
  // The light of the lamps on the skin round them. It shows the grain of the skin and nothing else of the back.
  vec3 shine = texture2D(lampLight, vec2(vRest.x*.5 + .5, (vRest.z + 1.1)/2.6)).rgb;
  float crest = wonderAt(vRest, vWake.y);
  shine = vec3(shine.r*.10, shine.g, shine.b)*(1. + 1.5*crest) + shine.r*crest*vec3(.25, 1.5, 1.7);
  skin.glow = moodGlow(vWake.x)*lampStrength*shine*shine*mix(step(0., vUp), smoothstep(-.05, .55, vUp), head)*(1. - limb)*(1. - .55*head)*(.35 + 1.1*layers.g)*(.55 + .9*cells.z)*(1. - .7*hollow)*mix(1., .35, wing);
  vec2 slope = (folds.xy - .5)*1.45*(1. - .75*outer) + ((cells.xy - .5)*(.75 - .5*limb) + (wide.xy - .5)*.55*(1. - limb))*near*(1. - .6*healed)*(1. - .55*outer);

  // Structural colour in thin layers of the skin: it changes with the angle of the wing.
  float clear = (1. - healed)*(1. - hollow)*skin.open, grazing = 1. - towards, pearl = smoothstep(.16, .95, .69*grazing + .54*layers.b + .13*drift), scales = (.28 + .72*layers.g)*clear*wing*(1. - .65*belly);
  vec3 sheen = mix(vec3(.006,.075,.093), vec3(.105,.038,.17), pearl);
  skin.colour += sheen*scales*(.10 + .45*grazing);
  skin.reflection = sheen*scales*(.08 + .18*grazing);
  // A thin film breaks into short glints over the ridges. Fade the
  // fine lobe with footprint just as the underlying relief fades.
  float ridge=clear*mix(.49,1.,near)*smoothstep(.28,.84,layers.g+.18*drift);
  skin.rough-=ridge*(.064+.047*wing);
  skin.reflection+=ridge*mix(vec3(.004,.008,.012),sheen*.084,wing);
  // The cups of the lamps are dark, their lenses clear. What shines in them is drawn by pair-lamps.mjs.
  float profile = dyes.a > .99 ? 0. : (255.*dyes.a - 160.)/90., cup = max(-profile, 0.)*(1. - wing)*(1. - head), lens = max(profile, 0.)*(1. - wing)*(1. - head);
  skin.colour *= 1. - .92*cup;
  skin.colour += vec3(.020,.075,.095)*lens*clear;
  skin.rough = clamp(skin.rough-.17*lens*clear,.22,.75);

  // The lights of the brows and cheeks fall on the face between them. Without that a face in front of a lamp would be a black shape.
  skin.glow += skin.colour*vec3(.75,1.,1.05)*.50*min(moodGlow(vWake.x), 1.2)*LOOK_*(1. - smoothstep(-.86, -.70, vRest.z))*step(vSkin.x, .634);
  skin.glow += stars*min(1.55, moodGlow(vWake.x))*(.52 + .48*min(lampStrength, 1.36));
  readCheek(vFace.yz);
  if (head > 0.) { readBrow(); readMouth(); }

  if (head > 0.) { vec3 a = normalize(cross(n, vec3(.31,.93,.19))); across = mix(across, a, head); up = mix(up, cross(a, n), head); slope *= 1. - .50*head; }
  vec3 turned = n + across*slope.x + up*slope.y;
  // The relief of the wings is measured along the wing itself: x outwards, z to the rear.
  vec2 rx = dFdx(vRest.xz), ry = dFdy(vRest.xz);
  float area = rx.x*ry.y - rx.y*ry.x;
  if (abs(area) > 1e-14) {
    vec3 alongX = (dx*ry.y - dy*rx.y)/area, alongZ = (dy*rx.x - dx*ry.x)/area;
    vec2 tilt = (form.xy*2. - 1.)*.9*outer*(vUp > 0. ? 1. : -1.);
    turned -= (normalize(alongX)*tilt.x*sign(vRest.x) + normalize(alongZ)*tilt.y)*(vUp > 0. ? 1. : -1.);
  }
  return normalize(turned);
}
`;

// What the light does in flesh: it wraps softly round thick parts and shines through thin ones, spread to all sides, but most of all straight on.
const bathed = /* glsl */`
  ${eyeLight}
  { float facing = dot(normal, directLight.direction), smooth_ = dot(plain, directLight.direction), ahead = saturate(dot(-geometryViewDir, directLight.direction));
    float comes = saturate(-.55*smooth_ - .45*facing + .08), lobe = ahead*ahead*ahead;
    reflectedLight.directDiffuse += directLight.color*(skin.through*comes*(.27 + .20*lobe + .26*lobe*lobe*lobe)
      + RECIPROCAL_PI*diffuseColor.rgb*vec3(.55,.36,.26)*max(saturate((facing + .22)/1.22) - saturate(facing), 0.)); }
  RE_Direct( directLight,`;

// The star is no point but a disc. An arm close behind a wing throws a clear shadow on it, somebody three metres behind only a dim one.
// A few rays go to different places on the disc. Each is asked in four layers of distance whether something stands in it: the map of shadows only answers "nearer than this", so a layer is the difference of two answers.
const golden = 2.399963, layers = [[0, .22], [.22, .8], [.8, 3], [3, 26]], tangent = .158;
const ask = ([from, to], i) => { const at = Math.max(.6*from + .4*to, .1).toFixed(3); return `texture(map, vec3(p.xy + way*${at}*wide.xy, p.z - (${to.toFixed(2)} + own)*wide.z)) - texture(map, vec3(p.xy + way*${at}*wide.xy, p.z - (${from.toFixed(2)} + own)*wide.z))`; };
const rays = many => Array.from({ length:many }, (_, i) => { const r = tangent*Math.sqrt((i + .5)/many), a = i*golden; return `blocked += ${(1/many).toFixed(5)}*blockedOn(map, p, wide, turned*vec2(${(r*Math.cos(a)).toFixed(4)},${(r*Math.sin(a)).toFixed(4)}), own);`; }).join('\n      ');
// Asked when the shader is built, because the recorder is switched on after this file has been read.
const starShadow = () => /* glsl */`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
  float blockedOn(sampler2DShadow map, vec3 p, vec3 wide, vec2 way, float own) {
    return clamp(max(max(${ask(layers[0])}, ${ask(layers[1])}), max(${ask(layers[2])}, ${ask(layers[3])})), 0., 1.);
  }
  /** OWN: metres of flesh before which nothing counts, because they belong to the skin itself. ROUND: what the water throws round everything that stands in the light. */
  float fromStar(sampler2DShadow map, vec4 place, mat4 m, float own, float round_) {
    vec3 p = place.xyz/place.w, wide = vec3(length(vec3(m[0].x, m[1].x, m[2].x)), length(vec3(m[0].y, m[1].y, m[2].y)), length(vec3(m[0].z, m[1].z, m[2].z)));
    if (min(p.x, p.y) < 0. || max(p.x, max(p.y, p.z)) > 1.) return 1.;
    float turn = 6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), c = cos(turn), s = sin(turn), blocked = 0.;
    mat2 turned = mat2(c, s, -s, c);
    // In a school three rays have to do; nobody looks at one shadow among sixty swimmers.
    #if defined(USE_INSTANCING_SCHOOL)
      ${rays(film.ultra ? 24 : 3)}
    #else
      ${rays(film.ultra ? 24 : 6)}
    #endif
    return mix(1., round_, blocked);
  }
#endif
`;
/** The part of the light that is lost on the way through the wing itself must not be taken for a shadow. */
const ownShadow = /getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/;
const shineThrough = chunk => {
  if (!ownShadow.test(chunk)) throw Error('The light loop of three.js has changed');
  return chunk.replaceAll('RE_Direct( directLight,', bathed)
    .replace(ownShadow, 'fromStar( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ], directionalShadowMatrix[ i ], dot(plain, directLight.direction) < .05 ? skin.deep + .03 : .012, dot(plain, directLight.direction) < .05 ? .11 : 0. )');
};

const instanced = `
  #ifdef USE_INSTANCING
    attribute float wake; attribute vec4 ownOf, scarOf, bodyOf;
    varying vec4 vOwn, vScar, vBody;
  #else
    uniform float wake;
  #endif
`;

/** LOOK says what makes this one different from others, see being() in pair.mjs. PALM: middle of the right palm on the resting animal. */
export function livingSkin(matrices, { build, nicks, own, scar, body, young }, palm) {
  const material = new T.MeshStandardMaterial({ metalness:0 });
  const moving = {
    strokes:{ value:strokeTable() }, bonesOf:{ value:matrices }, swim:{ value:new T.Vector4(0,1,0,0) }, laid:{ value:new T.Vector2() },
    build:{ value:build }, nicks:{ value:nicks }, cradle:{ value:new T.Vector4() }, child:{ value:0 }, ...faceUniforms(),
  };
  const wake = { value:-1 };
  const look = { own:{ value:own }, scar:{ value:scar }, body:{ value:body }, palmAt:{ value:palm }, lampLight:{ value:halo(body.w, young) }, lampStrength:{ value:1 }, irisGold:{ value:0 }, wake };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, moving, pictures, look);
    shader.vertexShader = swimming + places + instanced + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 placeNow, objectNormal;
        pose(position, normal, placeNow, objectNormal);
        vRest = position; vUp = normal.y; vSkin = uv; vLeaf = leafOf(position);
        vWake = vec2(faceClock(), wake);
        vFace = faceMark; vFaceDeep = faceDeep; vBrow = browMark; vBrowHow = browHow; vMouth = mouthMark; vSkew = mouthSkew;
        #ifdef USE_INSTANCING
          irisAcross = mat3(instanceMatrix)*irisAcross; irisUp = mat3(instanceMatrix)*irisUp;
        #endif
        vAcross = normalMatrix*irisAcross; vHigh = normalMatrix*irisUp;
        if (faceMark.x > .5) { vRest = vec3(faceMark.x > 1.5 ? .20 + .42*faceMark.y : 0., 0., -1.09); vUp = 0.; vSkin = vec2(faceMark.x > 1.5 ? .5 : .99, .99); vLeaf = vec2(.5); }
        #ifdef USE_INSTANCING
          vOwn = ownOf; vScar = scarOf; vBody = bodyOf;
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = placeNow;');
    shader.fragmentShader = places + starShadow() + shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + surface)
      .replace('#include <normal_fragment_maps>', `
        vec3 plain = normal;
        normal = readSkin(-vViewPosition, normal);
        diffuseColor.rgb = skin.colour;
        roughnessFactor = skin.rough;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = skin.glow;')
      // Skin under water mirrors little, because water and flesh bend light almost equally.
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        {
          vec3 gleam = vec3(.016,.020,.026) + skin.reflection;
          material.specularColor = gleam;
          material.specularColorBlended = gleam;
        }`)
      .replace('#include <lights_fragment_begin>', () => shineThrough(T.ShaderChunk.lights_fragment_begin) + eyeGlints)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= skin.open; reflectedLight.indirectSpecular *= skin.open*skin.open;');
  };
  /** Without the finest relief, for small computers and for those far away. */
  function simple(yes) {
    if (yes === !!material.defines.SIMPLE) return;
    if (yes) material.defines.SIMPLE = 1; else delete material.defines.SIMPLE;
    material.needsUpdate = true;
  }
  return { material, moving, look, wake, simple, ...shadowsOf(moving) };
}

const movedOnly = '#include <begin_vertex>';
export function shadowsOf(moving) {
  const depth = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking }), distance = new T.MeshDistanceMaterial();
  for (const pass of [depth, distance]) pass.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, moving);
    shader.vertexShader = swimming + shader.vertexShader.replace(movedOnly, 'vec3 transformed, unused;\npose(position, vec3(0,1,0), transformed, unused);');
  };
  return { depth, distance };
}
