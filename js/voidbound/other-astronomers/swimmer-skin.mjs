// The skin of a builder: pigment, light that comes through the wings, lamps, the face (builder-face-skin.mjs), and speech.
// It is the skin of clip 5 (js/pair-skin.mjs there), so that the same being looks the same in both films: no painted ramp for the light that comes through a wing.
// It loses colour on its way through the flesh (Beer and Lambert), and the way is known: in the wings from the map builder-wing (millimetres of flesh, blood, cartilage, cells of
// pigment), in arms, fingers and body from their roundness. Thin is gold, thicker amber, then ruby, then dark.
// This film adds what its story needs: speech in waves over the skin, the three ivory spots of one of them (MARKED), its lanterns when it is old (MATURE_DISPLAY), and a crowd that answers (COUNCIL).
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { bronze } from './materials.mjs';
import { film } from './light-fineness.mjs';
import { faceUniforms } from './builder-face.mjs';
import { eyeGlints, eyeLight, facePlaces, faceSkin } from './builder-face-skin.mjs';
import { halo, wonder } from './builder-lamps.mjs';
import { smoothfall, swimming, strokeTable } from './builder-stroke.mjs';

const [relief, flesh, pigment, fine] = await Promise.all(['relief', 'flesh', 'pigment', 'fine'].map(name => picture('builder-' + name)));
const small = film.best < 2 ? '-small' : '';
const [wing, wingForm] = await Promise.all(['builder-wing', 'builder-wing-form'].map(name => picture(name + small)));
for (const map of [wing, wingForm]) { map.anisotropy = 16; map.wrapS = map.wrapT = T.ClampToEdgeWrapping; map.needsUpdate = true; }
const pictures = { relief:{ value:relief }, flesh:{ value:flesh }, pigment:{ value:pigment }, fine:{ value:fine }, wingInside:{ value:wing }, wingForm:{ value:wingForm } };

const places = /* glsl */`
${smoothfall}varying vec3 vRest;       // where a point lies on the resting animal
varying float vUp;        // 1 on the back, -1 on the belly
varying vec2 vSkin;
varying vec2 vLeaf;       // on a wing: way outwards, and from the rear edge to the front
varying vec2 vWake;       // seconds, and seconds since the ripple reached this one
varying vec4 vVoice;      // strength, tone, phrase seconds, local blood pulse
${facePlaces}`;

// Speech runs along the rays of the wings and the flanks as slow waves: the pigment draws back, and rows of tiny organs light up in the pale band.
const speech = /* glsl */`
// The builder touching the stone uses the same waveform as the city.
#ifndef SKIN_WAVE
  #define SKIN_WAVE(along, ray) speaking(along, ray)
#endif
float swell(float t, float rise, float fall) { return smoothstep(0., rise, t)*(1. - smoothstep(rise, rise + fall, t)); }
float speaking(float u, float ray) {
  // One breath carries a phrase. Quiet between phrases keeps the reply distinct.
  float t = mod(vVoice.z, 3.8);
  if (vVoice.y < .5) return swell(t - 1.08*u - .024*ray, .39, .83);
  if (vVoice.y < 1.5) return swell(t - 1.14*(1.-u) - .09, .29, .72);
  // At a discovery the rays open like a fan, from the leading edge to the back.
  return swell(t - .13*(10.-ray) - .19*u, .32, .84);
}
`;

/** The three spots of ivory on the left wing of one of them, by which Sophia knows it again. Places and sizes on the resting body. */
const ivory = [{ at:[-.397,-.080], size:.083, frays:[.4,2,1] }, { at:[-.524,.107], size:.078, frays:[2.6,.3,4] }, { at:[-.370,.207], size:.088, frays:[4.4,5,2] }];
const inIvory = (x, z) => ivory.some(({ at, size }) => Math.hypot(x - at[0], z - at[1]) < 1.25*size);
const marks = /* glsl */`
#ifdef MARKED
// None of them is round. Their border frays where single cells of pigment reach into them.
float spot(vec2 q, float size, vec3 own) {
  float a = atan(q.y, q.x);
  return length(q)/(size*(1. + .13*sin(2.*a + own.x) + .07*sin(3.*a + own.y) + .035*sin(5.*a + own.z)));
}
float spots(float fray) {
  float nearest = 9.;
  ${ivory.map(({ at, size, frays }) => `nearest = min(nearest, spot(vRest.xz - vec2(${at.join()}), ${size}, vec3(${frays.map(f => f.toFixed(1)).join()})));`).join('\n  ')}
  return nearest + fray;
}
#endif
`;

// What this film lets a skin say, over all that it is at rest.
const display = /* glsl */`
  float chord = clamp((rearEdge_(min(u, .99)) - vRest.z)/(rearEdge_(min(u, .99)) - leadingEdge_(min(u, .99))), 0., 1.);
  #ifdef MATURE_DISPLAY
    // Permanent rows of lanterns on the returning astronomer. Use the resting
    // membrane so the fine branches bend with the ribs, even in a steep bank.
    float dorsal = clear*(1.-limb)*(1.-head)*smoothstep(-.08,.32,vUp);
    float root = smoothstep(.086,.225,u);
    float fade = 1.-smoothstep(.43,.68,u);
    float canopy = dorsal*root*fade*smoothstep(.05,.17,chord)*(1.-smoothstep(.90,1.,chord));
    float vane = 10.*chord - .55*sin(3.14159*u) + .17*drift + .075*(layers.b-.5);
    float spiral = 18.3*u + .21*sin(8.3*chord+5.*u) + .34*cos(3.14159*vane);
    // The pearls break up into smaller cells along each branch. At a distance
    // their light merges into the tissue rather than winking on and off.
    float pitch = max(fwidth(vane),fwidth(spiral));
    float separate = 1.-smoothstep(.19,.68,pitch);
    float branch = fract(vane)-.5;
    float bud = fract(spiral)-.5;
    float seed = 106.*branch*branch + 62.*bud*bud;
    float bead = mix(.039,exp(-seed),separate);
    float filament = branch-.17-.095*bud;
    float sideBuds = mix(.018,exp(-188.*filament*filament-172.*bud*bud),separate);
    float line = mix(.22,exp(-64.*branch*branch),separate);
    float veil = mix(.43,exp(-16.*branch*branch),separate);
    float path = .5+.5*cos(10.*u-3.6*chord+.82*drift-.7*vVoice.w);
    float tide = .74+.19*vVoice.w+.22*path;
    vec3 marine = mix(vec3(.18,.18,1.),vec3(.003,.86,.89),smoothstep(.01,.76,path+.12*chord));
    float granules = .67+.33*smoothstep(.21,.64,wide.b+.28*(cells.b-.5));
    vec3 current = mix(marine,vec3(.51,1.,.94),.45);
    skin.glow += canopy*tide*granules*(1.-.60*inner.g)*
      (marine*(.049*veil+.123*line)+current*bead*(.53+1.56*path) + mix(marine,vec3(.62,.76,1.),.39)*sideBuds*(.59+.27*drift));

    // The real recessed lenses flank the spine, all the way to the crown.
    // Leave their dark rims and the ivory marks intact during the greeting.
    float trail = dorsal*(1.-smoothstep(.61,.89,vRest.z))*fade;
    float pulse = .5+.5*sin(6.9*vRest.z-.83*vVoice.w+.38*drift);
    skin.glow += trail*lens*mix(vec3(.14,.35,1.),vec3(.12,1.,.88),pulse)
      *(.94+1.13*pulse+.28*vVoice.w);
  #endif
  if (vVoice.x > .001) {
    float ray = chord*10. - .55*sin(3.14159*u) + .42*(layers.g-.5) + .19*drift;
    // How much light a wing lets through at all: the wave shines through it, too.
    float snout = head*smoothfall(-.985,-.865,vRest.z);
    float thin = wing*smoothstep(.40,1.,inner.r)*smoothstep(.16,.72,u);
    float along = mix(vRest.z*.5+.5,u,wing) + .12*(layers.b-.5);
    along = clamp(along,0.,1.);
    float crest = vVoice.x*SKIN_WAVE(along, mix(5., clamp(ray,0.,10.), wing));
    float row = 2.*fract(ray)-1., trace = exp(-row*row*6.);
    // Keep the average light of a row once the lens can no longer separate it.
    trace = mix(trace,.362,smoothstep(.22,.85,fwidth(ray)));
    // Pigment contracts around each luminous organ. Blood vessels interrupt the
    // light, so even the brightest part of the wave keeps its fine structure.
    float cellsOpen = smoothstep(.30,.77,.54*layers.b+.24*wide.b+.22*layers.g+.21*crest);
    float organs = smoothstep(.34,.63,wide.b+.19*(cells.b-.5))*near*trace;
    float side = (abs(vUp)-.12)/.24;
    float flank = exp(-side*side)*(1.-wing);
    // The wave runs on over the neck and the crown, and fades before the face.
    float signal = clear*(1.-.70*snout)*(1.-.72*limb)*(.33+.67*cellsOpen)*(1.-.65*inner.g);
    // The neck and the crown carry the wave on.
    #ifdef COUNCIL
      const float CROWN = .15;
    #else
      const float CROWN = .07;
    #endif
    float tissue = (.075+.36*trace)*wing + .18*flank + .14*tip + CROWN*smoothfall(-.62,-.42,vRest.z)*(1.-limb);
    #ifdef SCHOOL_SIGN
      vec3 hue = normalize(signTint);
    #else
      vec3 hue = vVoice.y<.5 ? vec3(.032,1.,.81) : vVoice.y<1.5 ? vec3(1.,.38,.033) : vec3(.59,.16,1.);
    #endif
    vec3 glint = mix(hue,vec3(1.,.96,.87),.42+.27*pearl);
    float voice = signal*(.13*vVoice.x+.87*crest);
    skin.colour += hue*voice*(.055+.42*tissue);
    // As the pigment draws back the same colour catches on the tissue
    // between the lamps, including on the animal answering the display.
    skin.reflection += .024*hue*voice*wing;
    skin.rough -= .044*min(voice,1.)*wing;
    skin.through = mix(skin.through,thin*hue*.52,clamp(.78*voice,0.,1.));
    // The crown answers along its length. The wing lenses turn pearly at the
    // crest, while the surrounding cells carry the broader, slower colour.
    skin.glow += hue*voice*(.032+tissue) + glint*voice*(wing*(.89*organs+.10*trace*trace)
      + lens*(.88+.34*wing+.67*trace));
    #ifdef COUNCIL
      // Even between phrases the rows of light on a wing remain visible
      // across the square. The narrow white centres mark a spoken word.
      skin.glow += hue*signal*(.31*vVoice.x+.87*crest)*(.015+1.55*tissue)
        + glint*(.13*vVoice.x+.64*voice)*(organs*wing+.44*lens);
    #endif
  }
`;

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
uniform sampler2D lampLight;  // what the lamps throw on the back, see halo() in builder-lamps.mjs
uniform float lampStrength;
${wonder}
${speech}
${marks}
struct Skin { vec3 colour, glow, through, reflection; float rough, open, deep, eye, sharp, above, gloss, velvet, fan, nape, limb; vec3 bowl, iris, mirror; } skin;      // deep: metres of flesh behind this point; eye: 1 on an eyeball, and what its iris and its cornea do with a lamp, see readEye()
vec3 glints = vec3(0.); float brightest = 0.;

// What a millimetre of flesh, a full vessel, a full ray and a cell of pigment take of red, green and blue.
const vec3 FLESH = vec3(.058,.168,.520), BLOOD = vec3(.38,1.75,2.4), GRISTLE = vec3(.95,1.55,2.1), INK = vec3(.60,1.15,1.6);

${faceSkin}
/** Grain for the head, laid on from the sides, from above and from the front, by the place on the resting body. The square of the skin is drawn out long where back and belly meet, and grain laid on by it would be hairs. */
vec3 headGrain(float often) {
  vec3 at = often*vRest, w = vec3(vRest.x*vRest.x, 1.6*(vRest.y + .012)*(vRest.y + .012), 0.);
  w = w/max(w.x + w.y, 1e-6)*(1. - smoothfall(-1.04, -.97, vRest.z)); w.z = 1. - w.x - w.y;
  return texture2D(fine, at.zy).xyz*w.x + texture2D(fine, at.zx + .37).xyz*w.y + texture2D(fine, at.xy + .71).xyz*w.z;
}
float leadingEdge_(float u) { return -.713 + 1.581*pow(u, 1.45); }
float rearEdge_(float u) { return .713 + .155*u - .4185*sin(3.14159*u); }
// Reads everything about one point of the skin and gives back which way it faces. EYE is its place before the camera, N the smooth normal.
vec3 readSkin(vec3 eye, vec3 n) {
  skin.eye = 0.;
  skin.bowl = skin.iris = vec3(0.);
  skin.mirror = vec3(0.);
  skin.sharp = .98;
  skin.above = 0.;
  skin.gloss = skin.velvet = 1.;
  skin.fan = skin.nape = skin.limb = 0.;
  if (vFace.x > .5) return vFace.x < 1.5 ? readEye(eye, n) : readEar(eye, n);
  // The skin of the round head is stretched over more room, so its grain is laid on once more, finer; its old rows of pits fade.
  float head = min(1., 1.5*LOOK_)*smoothfall(-.76, -.60, vRest.z)*step(vSkin.x, .634);
  // Back and crown keep the relief, the rings and the marbling of the body. They get finer towards the snout and the cheeks, and only the face itself is smooth.
  vec2 skull = vec2(vRest.x/.0855, (vRest.y + .012)/(vRest.y < -.012 ? .052 : .0645));
  float high = skull.y/max(length(skull), .85), calm = head*max(max(smoothfall(-.945, -.845, vRest.z), smoothfall(.05, .60, high)), vBrow.z*smoothfall(1.3, 2.3, length(vBrow.xy)));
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
    if (head > 0.) { cells = mix(cells, headGrain(21.), calm); wide = mix(wide, headGrain(8.), calm); }
  #endif

  folds = mix(folds, vec3(.5,.5,0.), .97*calm);
  // Back and belly lie on two sheets of the map that do not match in tone where they meet. On a face that would be a line, so its tones come from the fine grain alone.
  layers = mix(layers, vec3(.60 + .10*(wide.x - .5), .45 + .5*(cells.z - .4), .5 + .4*(wide.y - .5)), .90*calm);
  float u = abs(vRest.x), limb = step(.634, vSkin.x), wing = (1. - limb)*smoothstep(.10, .24, u)*step(vRest.z, .95), outer = (1. - limb)*smoothstep(.16, .36, u);
  float drift = sin(7.1*vRest.x + 3.7*vRest.z + body.w*1.7)*sin(4.3*vRest.z - 5.9*vRest.x + body.w*2.9);
  float belly = smoothfall(-.42, .22, vUp + .22*(layers.g - .5) + .10*drift);
  // On a face the light skin of the throat comes up softly. A sharp border would read as a mouth.
  // On the head it goes by the height on the round skull, not by the way the old flat snout faced: that turned from back to belly along one edge.
  belly = mix(belly, .52*smoothfall(-.92, .62, high + .08*(layers.g - .5)), head);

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
  // The trunk is too thick for any light. Its gills are thin in the map, but the breast lies before them.
  skin.through *= mix(mix(wing*smoothstep(.18, .36, u), .10, head), 1., limb);
  #ifdef COAT
    // Its pigment lets light through at the thin tips only, and there between the cells.
    float edgeLight = smoothstep(.52, .95, u + .1*drift - .13*inside.r), cellsLeave = 1. - .8*smoothstep(.15, .85, layers.r + .5*(layers.g - .5) + .35*(layers.b - .5));
    // In lamplight and sunlight the thin edges glow amber, like horn before a flame; the vessels stay dark in them.
    vec3 horn = smoothstep(.40, 1., inner.r)*smoothstep(.16, .72, u)*mix(vec3(1.,.41,.080), vec3(.30,.050,.018), smoothstep(.03, .50, inner.g));
    skin.through = mix(skin.through, cellsLeave*(.55*horn + skin.through*mix(.02, .75, edgeLight)), wing);
  #endif
  skin.deep = .001*mix(through_, mm, wing);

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
  // An arm stays dark before a light. Only the ends of the fingers and the webs between them are thin enough to glow, amber, and the vessels stay dark in them.
  float finger = max(smoothstep(.25, .75, inner.r), smoothstep(.75, .95, tip))*(tip + .5*smoothstep(.62, .85, inner.r));
  skin.through = mix(skin.through, .45*finger*mix(vec3(1.,.41,.080), vec3(.30,.050,.018), smoothstep(.03, .50, inner.g)), limb);
  // Round fingers carry thicker tissue around the bone than the broad
  // translucent web. Retain a thin warm edge under strong backlighting
  // without letting the whole hand turn red against a cool sky.
  float pad = limb*mix(.57,1.,smoothstep(.06,.57,towards));
  skin.through *= mix(vec3(1.),vec3(.43,.78,.94),pad);
  skin.colour += limb*vec3(.009,.019,.029)*(.47+.53*layers.g);

  // Hands are soft and smooth, in the blue of the head, with paler pads.
  float hand = LOOK_*limb*(1. - smoothstep(.26, .40, length(vec3(u, vRest.yz) - palmAt)));
  folds = mix(folds, vec3(.5,.5,0.), .75*hand);
  skin.colour = mix(skin.colour, mix(vec3(.010,.032,.064), vec3(.040,.056,.080), smoothfall(-.7, .25, vUp))*(.8 + .4*cells.z), .55*hand*(1. - .8*tip));

  // Velvet: a very fine nap that is pale where one looks along it, and specks as small as dust.
  if (head > 0.) {
    vec3 nap = headGrain(52.);
    float along_ = 1. - towards;
    skin.colour *= 1. + head*near*(.34*(nap.z - .5) + .22*(cells.z - .5));
    skin.colour += head*vec3(.020,.050,.062)*along_*along_*(.55 + .9*nap.z);
    skin.colour += head*near*vec3(.030,.075,.080)*smoothstep(.70, .92, nap.x*cells.y*1.7)*smoothstep(-.5, .3, vUp);
    cells = mix(cells, nap, .40*calm);
  }

  // An old scar: smooth, paler, without pigment cells, and thinner than the flesh round it.
  vec2 s = mat2(scar.z, -scar.w, scar.w, scar.z)*(vRest.xz - scar.xy);
  float acrossScar = s.y/(.0045 + .003*sin(60.*s.x)), healed = exp(-acrossScar*acrossScar)*(1. - smoothstep(.04, .11, abs(s.x)))*(1. - limb);
  skin.colour = mix(skin.colour, vec3(.170,.150,.125), .55*healed*step(0., vUp));
  skin.through = mix(skin.through, sqrt(skin.through)*vec3(1.,.86,.74), .7*healed*outer);

  float ivoryHere = 0.;
  #ifdef MARKED
  if (vRest.x < -.2 && vRest.x > -.7 && limb < .5) {
    float d = spots(.16*(layers.b - .5) + .10*(layers.g - .5) + (.08*(.35 - cells.z) + .13*(.30 - wide.z))*near);
    ivoryHere = (1. - smoothstep(.84, 1.13, d))*smoothstep(-.1, .25, vUp);
    skin.colour = mix(skin.colour, ink_, .55*(1. - smoothstep(1.05, 1.75, d))*(1. - ivoryHere)*smoothstep(-.1, .25, vUp));
    skin.colour = mix(skin.colour, vec3(1.18,.97,.62)*(.74 + .26*layers.b)*(1. - .22*cells.z*near), ivoryHere*(.86 + .14*(1. - smoothstep(.5, 1., d))));
    // No pigment holds the light back there.
    skin.through = mix(skin.through, max(skin.through, vec3(.36,.22,.095)*exp(-1.6*inside.b - 1.2*inside.g)), .6*ivoryHere);
    skin.colour *= 1. - ivoryHere*(.45*inside.b + .30*inside.g);
  }
  #endif

  skin.velvet = 1. - .6*ivoryHere;
  skin.limb = limb;
  float hollow = folds.z*(1. - .5*healed)*(1. - .7*outer);
  skin.colour *= (1. - .82*hollow)*(1. - .5*outer*smoothstep(.55, .95, form.z));
  skin.rough = mix(.55, .46, wide.z*near) + .10*belly - .20*hollow*near + .06*(1. - near) - .13*limb - .06*outer;
  skin.rough += .09*head;
  skin.open = inner.b;
  // The light of the lamps on the skin round them. It shows the grain of the skin and nothing else of the back.
  vec3 shine = texture2D(lampLight, vec2(vRest.x*.5 + .5, (vRest.z + 1.1)/2.6)).rgb;
  float crest = wonderAt(vRest, vWake.y);
  shine = vec3(shine.r*.10, shine.g, shine.b)*(1. + 1.5*crest) + shine.r*crest*vec3(.25, 1.5, 1.7);
  skin.glow = moodGlow(vWake.x)*lampStrength*shine*shine*mix(step(0., vUp), smoothstep(-.05, .55, vUp), head)*(1. - limb)*(1. - .55*head)*(.35 + 1.1*layers.g)*(.55 + .9*cells.z)*(1. - .7*hollow)*mix(1., .35, wing)*(1. - ivoryHere);
  vec2 slope = (folds.xy - .5)*1.45*(1. - .75*outer) + ((cells.xy - .5)*(.75 - .5*limb) + (wide.xy - .5)*.55*(1. - limb))*near*(1. - .6*healed)*(1. - .55*outer);

  // Structural colour in thin layers of the skin: it changes with the angle of the wing.
  float clear = (1. - ivoryHere)*(1. - healed)*(1. - hollow)*skin.open, grazing = 1. - towards, pearl = smoothstep(.16, .95, .69*grazing + .54*layers.b + .13*drift), scales = (.28 + .72*layers.g)*clear*wing*(1. - .65*belly);
  vec3 sheen = mix(vec3(.006,.075,.093), vec3(.105,.038,.17), pearl);
  skin.colour += sheen*scales*(.10 + .45*grazing);
  #ifdef COAT
    // Whoever has not chosen a group has scattered blue-green organs, and pale bands along its wings.
    float bands = pow(abs(sin(18.*leaf.x + 6.*leaf.y + drift*1.31)), 3.), lightness = .38 + wing*mix(.13, 1.65, bands)*smoothstep(.14, .34, u);
    skin.colour += vec3(.003,.018,.030)*lightness*(.4 + inside.r + layers.g)*(.57 + .6*cells.z)*(1. - limb)*smoothstep(.02, .28, vUp)*(1. - ivoryHere);
  #endif
  skin.reflection = sheen*scales*(.08 + .18*grazing);
  // A thin film breaks into short glints over the ridges. Fade the
  // fine lobe with footprint just as the underlying relief fades.
  float ridge=clear*mix(.49,1.,near)*smoothstep(.28,.84,layers.g+.18*drift);
  skin.rough-=ridge*(.064+.047*wing);
  skin.reflection+=ridge*mix(vec3(.004,.008,.012),sheen*.084,wing);
  // The cups of the lamps are dark, their lenses clear. What shines in them is drawn by builder-lamps.mjs.
  float profile = dyes.a > .99 ? 0. : (255.*dyes.a - 160.)/90., cup = max(-profile, 0.)*(1. - wing)*(1. - calm), lens = max(profile, 0.)*(1. - wing)*(1. - calm);
  skin.colour *= 1. - .92*cup;
  skin.colour += vec3(.020,.075,.095)*lens*clear;
  skin.rough = clamp(skin.rough-.17*lens*clear,.22,.75);

  ${display}

  // The lights of the brows and cheeks fall on the face between them, a breath of light and only where they shine.
  skin.glow += seenAsFace()*skin.colour*vec3(.75,1.,1.05)*.12*min(moodGlow(vWake.x), 1.2)*LOOK_*smoothfall(-.86, -.70, vRest.z)*step(vSkin.x, .634);
  readCheek(vFace.yz, near);
  if (head > 0.) { readBrow(); readMouth(); }

  if (head > 0.) { vec3 a = normalize(cross(n, vec3(.31,.93,.19))); across = mix(across, a, calm); up = mix(up, cross(a, n), calm); slope *= 1. - .50*calm; }
  vec3 turned = n + across*slope.x + up*slope.y;
  // The relief of the wings is measured along the wing itself: x outwards, z to the rear.
  vec2 rx = dFdx(vRest.xz), ry = dFdy(vRest.xz);
  float area = rx.x*ry.y - rx.y*ry.x;
  if (abs(area) > 1e-14) {
    vec3 alongX = (dx*ry.y - dy*rx.y)/area, alongZ = (dy*rx.x - dx*ry.x)/area;
    vec2 tilt = (form.xy*2. - 1.)*.9*outer*(vUp > 0. ? 1. : -1.);
    turned -= (safely(alongX)*tilt.x*sign(vRest.x) + safely(alongZ)*tilt.y)*(vUp > 0. ? 1. : -1.);
  }
  // The nape is a shallow fold behind a lifted head. Its soft skin fills with the light that falls on head and back, so it never lies there like a dark collar.
  // A child carries its head higher on a shorter neck, so the fold is deep there and shallow with a grown one.
  #ifdef YOUNG
    const float FOLD = 1.;
  #else
    const float FOLD = .22;
  #endif
  skin.nape = FOLD*(1. - limb)*smoothstep(-.92, -.76, vRest.z)*smoothfall(-.60, -.40, vRest.z)*smoothstep(-.35, .25, vUp);
  skin.colour *= 1. + .35*skin.nape;
  turned = mix(safely(turned), (viewMatrix*vec4(0.,1.,0.,0.)).xyz, .60*skin.nape*(1. - smoothstep(.10, .22, u)));
  return safely(turned);
}
`;

// What the light does in flesh: it wraps softly round thick parts and shines through thin ones, spread to all sides, but most of all straight on.
const bathed = /* glsl */`
  ${eyeLight}
  { float facing = dot(normal, directLight.direction), smooth_ = dot(plain, directLight.direction), ahead = saturate(dot(-geometryViewDir, directLight.direction));
    float comes = saturate(-.55*smooth_ - .45*facing + .08), lobe = ahead*ahead*ahead;
    reflectedLight.directDiffuse += directLight.color*(skin.through/(1. + skin.fan*max(directLight.color.r, directLight.color.g))*comes*(.27 + .20*lobe + .26*lobe*lobe*lobe)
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
    // In a school three rays have to do; nobody looks at one shadow among sixty swimmers. Behind the water of a suit they are soft anyway.
    #if defined(USE_INSTANCING_SCHOOL) || defined(IN_WATER_SUIT)
      ${rays(film.ultra ? 24 : 3)}
    #else
      ${rays(film.ultra ? 24 : film.best < 2 ? 3 : 6)}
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
    .replace(ownShadow, 'fromStar( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ], directionalShadowMatrix[ i ], dot(plain, directLight.direction) < .05 ? skin.deep + .03 : .012 + .24*skin.nape, dot(plain, directLight.direction) < .05 ? .11 : 0. )');
};

const instanced = `
  #ifdef USE_INSTANCING
    attribute vec4 ownOf, scarOf, bodyOf; attribute vec2 voice;
    varying vec4 vOwn, vScar, vBody;
    const float wake = -1.;
  #else
    uniform float wake; uniform vec2 voice;
  #endif
  uniform float phraseTime;
`;

/** The rest says what makes this one different from others, see being() in swimmer.mjs. PALM: middle of the right palm on the resting body. MARKED: with the three ivory spots. SCHOOL: many in one draw. */
export function livingSkin(matrices, { number, young, build, nicks, own, scar, body, marked, gold, coat }, palm, school) {
  const material = new T.MeshStandardMaterial({ metalness:0 }), bare = marked ? inIvory : undefined;
  Object.assign(material.defines, marked && { MARKED:1 }, coat && { COAT:1 }, school && { USE_INSTANCING_SCHOOL:1 });
  const moving = {
    strokes:{ value:strokeTable() }, bonesOf:{ value:matrices }, swim:{ value:new T.Vector4(0,1,0,0) }, laid:{ value:new T.Vector2() },
    build:{ value:build }, nicks:{ value:nicks }, cradle:{ value:new T.Vector4() }, child:{ value:young }, ...faceUniforms(),
  };
  const wake = { value:-1 }, voice = { value:new T.Vector2() }, phraseTime = { value:-1 };
  const look = { own:{ value:own }, scar:{ value:scar }, body:{ value:body }, palmAt:{ value:palm }, lampLight:{ value:halo(number, young, bare) }, lampStrength:{ value:1 }, irisGold:{ value:Number(gold) }, wake, voice, phraseTime };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, moving, pictures, look);
    shader.vertexShader = swimming + places + instanced + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 placeNow, objectNormal;
        pose(position, normal, placeNow, objectNormal);
        vRest = position; vUp = normal.y; vSkin = uv; vLeaf = leafOf(position);
        vWake = vec2(ownTime, wake);
        vVoice = vec4(voice, phraseTime < 0. ? ownTime : phraseTime, 0.);
        #ifndef USE_INSTANCING
          // The pulse reaches the tips a little later than the shoulders.
          vVoice.w = sin(breathPhase() - .72 - 1.16*abs(position.x));
        #endif
        vFace = faceMark; vFaceDeep = faceDeep; vBrow = browMark; vBrowHow = browHow; vMouth = mouthMark; vSkew = mouthSkew;
        #ifdef USE_INSTANCING
          noseWay = mat3(instanceMatrix)*noseWay; crownWay = mat3(instanceMatrix)*crownWay;
          irisAcross = mat3(instanceMatrix)*irisAcross; irisUp = mat3(instanceMatrix)*irisUp;
        #endif
        vNose = normalMatrix*noseWay; vCrown = normalMatrix*crownWay;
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
          // Velvet: along its curves the skin sends warm light back warm, whatever its own blue would make of it. The band is as wide as the curve, so it is a soft rim and never a line.
          float flat_ = 1. - saturate(dot(normal, normalize(vViewPosition))), velvet = smoothstep(.14, .90, flat_*flat_)*(1. - smoothstep(.25, .9, length(fwidth(normal))));
          vec3 gleam = (vec3(.016,.020,.026) + skin.reflection + velvet*skin.velvet*vec3(.30,.155,.042))*skin.gloss;
          // Arms and hands are taut and wet, and catch a thin line of whatever light stands behind them.
          gleam = mix(gleam, mix(vec3(.024,.029,.036), vec3(.33,.170,.045), smoothstep(.16, .92, flat_*flat_)), skin.limb);
          material.specularColor = gleam;
          material.specularColorBlended = gleam;
          // Seen along its surface wet skin in water throws back a part of the light, not all of it: a full mirror there would draw a white line round everybody.
          material.specularF90 = mix(.14, 1., skin.limb)*skin.gloss;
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
  return { material, moving, look, simple, bare, ...shadowsOf(moving), swim:moving.swim.value, laid:moving.laid.value, voice:voice.value, phraseTime };
}

const movedOnly = '#include <begin_vertex>';
function shadowsOf(moving) {
  const depth = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking }), distance = new T.MeshDistanceMaterial();
  for (const pass of [depth, distance]) pass.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, moving);
    shader.vertexShader = '#define PLACE_ONLY\n' + swimming + shader.vertexShader.replace(movedOnly, 'vec3 transformed, unused;\npose(position, vec3(0,1,0), transformed, unused);');
  };
  return { depth, distance };
}

/** Lets a material of something that the animal wears move with its body. */
function worn(material, moving) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ' worn';
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, moving);
    shader.vertexShader = swimming + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 placeNow, objectNormal;\npose(position, normal, placeNow, objectNormal);')
      .replace(movedOnly, 'vec3 transformed = placeNow;');
  };
  return material;
}
/** Metal and lens of the band. The lens is dark glass that mirrors the light above it. */
export const wornBy = moving => ({
  metal:worn(bronze({ silt:0, scale:.22, wear:1.2 }), moving),
  lens:worn(new T.MeshPhysicalMaterial({ color:0x0b2a26, roughness:.06, metalness:0, ior:1.6, emissive:0x2c8a6c, emissiveIntensity:.03 }), moving),
});
