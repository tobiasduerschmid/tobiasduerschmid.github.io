// The skin of a builder: pigment in several depths, light that comes through the wings, pits that see, and speech.
// tools/models/builder_skin.py paints the pictures and says what their colours mean.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture, masterTexture } from './assets.mjs';
import { bronze } from './materials.mjs';
import { film } from './light-fineness.mjs';
import { swimming, strokeTable } from './builder-stroke.mjs';

const [relief, flesh, pigment, fine] = await Promise.all(['relief', 'flesh', 'pigment', 'fine'].map(name => picture('builder-' + name)));
const pictures = { relief:{ value:relief }, flesh:{ value:flesh }, pigment:{ value:pigment }, fine:{ value:fine } };
const plates = await masterTexture('swimmer-scales');
if (plates) pictures.overlapMap = { value:plates };

const places = /* glsl */`
#if defined(DIGIT_RELIEF) && !defined(SIMPLE)
varying vec4 vFinger;
#endif
varying vec3 vRest;       // where a point lies on the resting animal
varying float vUp;        // 1 on the back, -1 on the belly
varying vec2 vSkin;
varying vec4 vVoice;      // strength, tone, phrase seconds, local blood pulse
`;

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

const surface = /* glsl */`
uniform sampler2D relief, flesh, pigment, fine;
#ifdef PLATELETS
  uniform sampler2D overlapMap;
#endif
uniform vec4 own;        // share of marbling, share of the net, darkness, warmth
uniform vec4 scar;       // where an old scar lies on a wing, and its direction
uniform vec3 individual; // three spots or not, own number, young
uniform vec3 palmAt;     // middle of the right palm on the resting animal
${speech}
float leadingEdge(float u) { return -.713 + 1.581*pow(u, 1.45); }
float rearEdge(float u) { return .713 + .155*u - .4185*sin(3.14159*u); }

struct Skin { vec3 colour, glow, through, reflection; float rough, open, pale; } skin;

// Three spots of ivory on the left wing, none of them round. Their border frays where single cells of pigment reach into them.
float spot(vec2 q, float size, vec3 own) {
  float a = atan(q.y, q.x);
  return length(q)/(size*(1. + .13*sin(2.*a + own.x) + .07*sin(3.*a + own.y) + .035*sin(5.*a + own.z)));
}
float spots(float fray) {
  vec2 q = vRest.xz;
  return min(min(spot(q - vec2(-.397,-.080), .083, vec3(.4,2.,1.)), spot(q - vec2(-.524,.107), .078, vec3(2.6,.3,4.))), spot(q - vec2(-.370,.207), .088, vec3(4.4,5.,2.))) + fray;
}

// Reads everything about one point of the skin and gives back which way it faces. EYE is its place before the camera, N the smooth normal.
vec3 readSkin(vec3 eye, vec3 n) {
  vec3 dx = dFdx(eye), dy = dFdy(eye);
  vec2 sx = dFdx(vSkin), sy = dFdy(vSkin);
  // One way across the square, one up, both lying in the skin.
  vec3 px = cross(dy, n), py = cross(n, dx), across = px*sx.x + py*sy.x, up = px*sx.y + py*sy.y;
  float scale = inversesqrt(max(max(dot(across, across), dot(up, up)), 1e-20));
  across *= scale; up *= scale;
  vec3 v = normalize(eye);
  float near = clamp(.9 + .5*log2(.0013/max(length(dx), 1e-6)), 0., 1.);

  vec4 dyes = texture2D(pigment, vSkin);
  vec3 folds = texture2D(relief, vSkin).xyz, inner = texture2D(flesh, vSkin).xyz, layers = dyes.xyz;
  #ifdef SIMPLE
    vec3 cells = vec3(.5,.5,.35), wide = cells, deep = layers;
  #else
  vec3 cells = texture2D(fine, vSkin*19.2).xyz, wide = texture2D(fine, vSkin.yx*7.3).xyz;
  // The deep pigment lies under clear skin: seen from the side it shifts against the pigment above it.
  vec2 below = vec2(dot(v, across), dot(v, up))/max(-dot(v, n), .35)*.0011;
  vec3 deep = texture2D(pigment, vSkin + below, 1.5).xyz;
  #endif

  float u = abs(vRest.x), limb = step(.634, vSkin.x), wing = (1. - limb)*smoothstep(.12, .26, u)*step(vRest.z, .95);
  float edgeA = leadingEdge(min(u, .99)), edgeB = rearEdge(min(u, .99)), chord = clamp((edgeB - vRest.z)/(edgeB - edgeA), 0., 1.);
  float drift = sin(7.1*vRest.x + 3.7*vRest.z + individual.y*1.7)*sin(4.3*vRest.z - 5.9*vRest.x + individual.y*2.9);
  float belly = (1. - smoothstep(-.42, .22, vUp + .22*(deep.g - .5) + .10*drift));

  // How near to the tips of the fingers.
  float tip = limb*smoothstep(.20, .37, length(vec3(u, vRest.yz) - palmAt))*step(vRest.z, palmAt.z + .05);
  float dark = mix(deep.r, .66, .6*limb) - .16*tip + own.z + (layers.g - .5)*own.x*(1. - .45*belly) + (layers.b - .5)*own.y + .10*drift;
  dark += (.42 - .30*cells.z - .26*wide.z)*-.42*near*(1. - .45*limb);
  vec3 ink = vec3(.0030,.0055,.0135), sea = vec3(.0062,.0190,.0480), slate = vec3(.0260,.0490,.0860);
  vec3 back = mix(slate, sea, smoothstep(.18, .52, dark));
  back = mix(back, ink, smoothstep(.48, .92, dark));
  vec3 breast = mix(vec3(.330,.285,.225), vec3(.105,.115,.135), smoothstep(.35, .95, dark + .55*wing*smoothstep(.55, 1., u) + .5*wing*(1. - smoothstep(0., .12, chord))));
  skin.colour = mix(back*mix(vec3(1), vec3(1.35,1.02,.78), own.w), breast, belly*(1. - .72*limb));
  // Hands and the tips of the fingers are paler and warmer than the arm.
  skin.colour = mix(skin.colour, vec3(.190,.180,.150), .55*tip);
  skin.colour *= mix(1., .55, inner.g*(1. - belly*.4)*wing*.6);

  // An old scar: smooth, paler, without pigment cells.
  vec2 s = mat2(scar.z, -scar.w, scar.w, scar.z)*(vRest.xz - scar.xy);
  float acrossScar = s.y/(.0045 + .003*sin(60.*s.x));
  float healed = step(0., vUp)*exp(-acrossScar*acrossScar)*(1.-smoothstep(.04,.11,abs(s.x)))*(1.-limb);
  skin.colour = mix(skin.colour, vec3(.170,.150,.125), .55*healed);

  float ivory = 0.;
  if (individual.x > .5 && vRest.x < -.2 && vRest.x > -.7) {
    float d = spots(.16*(deep.b - .5) + .10*(layers.g - .5) + (.08*(.35 - cells.z) + .13*(.30 - wide.z))*near);
    ivory = (1. - smoothstep(.84, 1.13, d))*smoothstep(-.1, .25, vUp);
    skin.colour = mix(skin.colour, ink, .55*(1. - smoothstep(1.05, 1.75, d))*(1. - ivory)*smoothstep(-.1, .25, vUp));
    skin.colour = mix(skin.colour, vec3(1.18,.97,.62)*(.74 + .26*layers.b)*(1. - .22*cells.z*near), ivory*(.86 + .14*(1. - smoothstep(.5, 1., d))));
  }

  float hollow = folds.z*(1. - .5*healed);
  skin.colour *= 1. - .82*hollow;
  skin.rough = mix(.55, .46, wide.z*near) + .10*belly - .20*hollow*near + .06*(1. - near) - .13*limb;
  skin.open = inner.b;
  skin.pale = ivory;
  vec2 slope = (folds.xy - .5)*1.45 + ((cells.xy - .5)*(.75 - .5*limb) + (wide.xy - .5)*.55*(1. - limb))*near*(1. - .6*healed);
  // Only the outer wings and the webs are thin enough for light. Trunk, arms and the root of the wings stay dark against it.
  // The very end of a finger is measured along the whole finger, so it is said to be thin here.
  float finger = max(smoothstep(.25, .75, inner.r), smoothstep(.75, .95, tip))*(tip + .5*smoothstep(.62, .85, inner.r));
  float thin = mix(smoothstep(.40, 1., inner.r), .45*finger, limb)*mix(smoothstep(.16, .72, u), 1., limb);
  // Light on its way through a wing takes the colour of the flesh, and the vessels stay dark in it.
  skin.through = thin*mix(vec3(1.00,.41,.080), vec3(.30,.050,.018), smoothstep(.03, .50, inner.g))*(1. - .80*smoothstep(.15, .85, layers.r + .5*(layers.g - .5) + .35*(layers.b - .5)) + .6*ivory)*(1. - .6*hollow);

  // Structural colour changes with the angle of the wing. Let the deep marbling show
  // through, but leave the three ivory marks and healed tissue free of colour cells.
  float clear = (1.-ivory)*(1.-healed)*(1.-hollow)*skin.open;
  float grazing = 1.-clamp(abs(dot(n,v)),0.,1.);
  float pearl = smoothstep(.16,.95,.69*grazing+.54*deep.b+.13*drift);
  vec3 sheen = mix(vec3(.006,.075,.093),vec3(.105,.038,.17),pearl);
  float scales = (.28+.72*layers.g)*clear*wing*(1.-.65*belly);
  skin.colour += sheen*scales*(.18+.80*grazing);
  skin.rough -= .11*scales;
  // Blood filling the fine vessels absorbs a little more of the blue light.
  // Iridescent platelets between them reflect the surrounding water.
  float vessels = smoothstep(.04,.45,inner.g)*wing*clear;
  skin.through *= 1. - vec3(.035,.084,.12)*vessels*vVoice.w;
  skin.reflection = sheen*scales*(.11+.24*grazing)*(1.-.65*vessels);
  // builder_photophores.py bakes the lens and its recessed pigment cup on
  // the same UV sheet as the marbling. Small lenses average away at distance.
  float profile = dyes.a > .99 ? 0. : (255.*dyes.a-160.)/90.;
  float lens = max(profile,0.)*clear;
  float cup = max(-profile,0.)*clear;
  skin.colour *= 1.-.92*cup;
  skin.colour += mix(vec3(.033,.14,.18),vec3(.16,.13,.26),pearl)*lens;
  skin.rough -= .17*lens;
  skin.glow = vec3(.005,.017,.021)*lens;
  #ifdef MICROSCOPIC
    // Short overlapping plates lie along the tendons. The cups and
    // unpigmented markings interrupt the reflective rows.
    float axis = 10.*chord-.55*sin(3.14159*u);
    float rib = axis*39.27+1.7*sin(43.*u)+2.3*layers.g;
    float thread = 781.*u+1.31*sin(rib*.51)+1.63*wide.g;
    float seen = 1.-smoothstep(.89,2.97,max(fwidth(rib),fwidth(thread)));
    float row = cos(rib), overlap = sin(thread), tile = smoothstep(.49,.98,.52*row+.48*overlap);
    float wingCells = seen*scales*(1.-cup)*(1.-.76*vessels);
    skin.reflection += wingCells*(.009+.046*tile)*mix(vec3(.28,.88,1.),vec3(1.,.51,.28),pearl);
    skin.rough -= wingCells*(.038*row+.074*tile);
    skin.through *= 1.-wingCells*.14*tile;
    slope += wingCells*vec2(.071*cos(thread),.046*sin(rib));
    #ifdef PLATELETS
      // The scale bed follows the chord in the relaxed wing, independent
      // of the current bend or the path of the swimming animal.
      vec2 folio=vec2(u*4.3,axis*.28)+individual.y*.713;
      vec4 cover=texture2D(overlapMap,folio);
      float exposed=scales*(1.-cup)*(1.-lens)*(1.-.55*vessels);
      float margin=exposed*(cover.b-.31);
      skin.colour*=1.+margin*vec3(.10,.22,.19);
      skin.reflection+=max(margin,0.)*mix(vec3(.024,.063,.075),vec3(.069,.044,.015),pearl);
      skin.rough-=margin*.13;
      slope+=exposed*(cover.rg-.5)*.33;
      skin.through*=1.-exposed*(cover.a-.43)*.18;
    #endif
  #endif
  #if defined(DIGIT_RELIEF) && !defined(SIMPLE)
    // The last two pads have a soft underside and a taut, cooler back.
    // Two shallower folds flank the deep crease over each hinge.
    float joint = vFinger.x, crossPad = vFinger.y, padBack = vFinger.z;
    float width = fwidth(joint);
    float digit = smoothstep(.36,.97,vFinger.w)*limb*(1.-smoothstep(.10,.29,width));
    float palmSide = 1.-smoothstep(-.007,.008,padBack);
    float bulge = smoothstep(1.85,2.62,joint);
    float fold = joint + 128.*crossPad*crossPad + .013*sin(441.*crossPad + 2.3*joint);
    float crease = abs(fract(fold+.5)-.5);
    float soft = max(.006,width*.52);
    float hollowLine = (1.-smoothstep(.007,.024+soft,crease))*.023/(.023+soft);
    hollowLine += (1.-smoothstep(.003,.013+soft,abs(crease-.058)))*.008/(.013+soft);
    hollowLine *= digit*(1.-smoothstep(2.14,2.42,joint));
    // Each print curves around the pad. Its high ridges disappear together
    // when the pixel footprint spans multiple ridges.
    vec2 pad = vec2(1.35*crossPad,(joint-2.61)*.057);
    float printArc = 2280.*length(pad)+1.28*sin(226.*crossPad+joint*5.)+1.2*wide.z;
    float ridges = digit*bulge*(.23+.77*palmSide)*(1.-smoothstep(.74,3.,fwidth(printArc)));
    float furrow = ridges*cos(printArc);
    float offset = (abs(crossPad)-.006)*420.;
    float seam = digit*exp(-offset*offset)*(1.-bulge)*(.35+.65*palmSide);
    skin.colour *= vec3(1.) + digit*bulge*vec3(.052,-.024,-.06)
                 - .34*hollowLine - .078*seam + .088*furrow;
    skin.through *= 1.-.36*hollowLine-.15*seam-.18*digit*bulge+.06*furrow;
    skin.rough += .082*hollowLine + .068*furrow - .045*digit*bulge;
    skin.reflection += digit*vec3(.009,.023,.028)*(.22+.78*grazing)*(1.-hollowLine);
    slope += vec2(.083,-.060)*ridges*sin(printArc);
  #endif
  #ifdef MATURE_DISPLAY
    // Permanent rows of lanterns on the returning astronomer. Use the resting
    // membrane so the fine branches bend with the ribs, even in a steep bank.
    float dorsal = clear*(1.-limb)*smoothstep(-.08,.32,vUp);
    float root = smoothstep(.086,.225,u);
    float fade = 1.-smoothstep(.43,.68,u);
    float canopy = dorsal*root*fade*smoothstep(.05,.17,chord)*(1.-smoothstep(.90,1.,chord));
    float vane = 10.*chord - .55*sin(3.14159*u) + .17*drift + .075*(deep.b-.5);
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
    float along = mix(vRest.z*.5+.5,u,wing) + .12*(deep.b-.5);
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
    float signal = clear*(1.-.72*limb)*(.33+.67*cellsOpen)*(1.-.65*inner.g);
    float tissue = (.075+.36*trace)*wing + .18*flank + .14*tip;
    vec3 hue = vVoice.y<.5 ? vec3(.032,1.,.81) : vVoice.y<1.5 ? vec3(1.,.38,.033) : vec3(.59,.16,1.);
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
  return normalize(n + across*slope.x + up*slope.y);
}
`;

// What the light does in flesh: it wraps softly round thick parts and shines through thin ones, most of all towards the light.
const bathed = /* glsl */`
  { float facing = dot(normal, directLight.direction), towards = saturate(dot(-geometryViewDir, directLight.direction));
    reflectedLight.directDiffuse += directLight.color*(skin.through*saturate(.15 - facing)*(.26 + 1.1*towards*towards*towards)
      + RECIPROCAL_PI*diffuseColor.rgb*vec3(.55,.36,.26)*max(saturate((facing + .22)/1.22) - saturate(facing), 0.)); }
  RE_Direct( directLight,`;

/** The part of the light that is lost on the way through the wing itself must not be taken for a shadow. */
const shineThrough = chunk => chunk
  .replaceAll('RE_Direct( directLight,', bathed)
  .replace('directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )', `directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ]
    - vec4(0., 0., step(dot(normal, directLight.direction), 0.)*.05*length(vec3(directionalShadowMatrix[ i ][0].z, directionalShadowMatrix[ i ][1].z, directionalShadowMatrix[ i ][2].z)), 0.) )`);

const shadowSizes = `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#endif
`;

export function livingSkin(matrices, { build, nicks, own, scar, individual }, palm) {
  const material = new T.MeshStandardMaterial({ metalness:0 });
  if (film.ultra) material.defines.MICROSCOPIC = 1;
  if (plates) material.defines.PLATELETS = 1;
  const moving = {
    strokes:{ value:strokeTable() }, bonesOf:{ value:matrices }, swim:{ value:new T.Vector4(0,1,0,0) }, laid:{ value:new T.Vector2() },
    build:{ value:build }, nicks:{ value:nicks },
  };
  const voice = { value:new T.Vector2() }, phraseTime = { value:-1 };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, moving, pictures, { own:{ value:own }, scar:{ value:scar }, individual:{ value:individual }, palmAt:{ value:palm }, voice, phraseTime });
    shader.vertexShader = swimming + places + `
      #if defined(DIGIT_RELIEF) && !defined(SIMPLE)
        attribute vec4 finger;
      #endif
      uniform float phraseTime;
      #ifdef USE_INSTANCING
        attribute vec2 voice;
      #else
        uniform vec2 voice;
      #endif
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 placeNow, objectNormal;
        pose(position, normal, placeNow, objectNormal);
        #if defined(DIGIT_RELIEF) && !defined(SIMPLE)
          vFinger = finger;
        #endif
        vRest = position; vUp = normal.y; vSkin = uv;
        vVoice = vec4(voice, phraseTime < 0. ? ownTime : phraseTime, 0.);
        #ifndef USE_INSTANCING
          // The pulse reaches the tips a little later than the shoulders.
          vVoice.w = sin(breathPhase() - .72 - 1.16*abs(position.x));
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = placeNow;');
    shader.fragmentShader = places + shadowSizes + shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + surface)
      .replace('#include <normal_fragment_maps>', `
        normal = readSkin(-vViewPosition, normal);
        diffuseColor.rgb = skin.colour;
        roughnessFactor = skin.rough;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = skin.glow;')
      // Skin under water mirrors less than skin in the air, because water and flesh bend light almost equally.
      // Thin layers in it send back gold where one looks along it.
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        {
          float flat_ = 1. - saturate(dot(normal, normalize(vViewPosition)));
          float gold = smoothstep(.16, .92, flat_*flat_)*(1. - .6*skin.pale);
          vec3 gleam = mix(vec3(.024,.029,.036) + skin.reflection, vec3(.33,.170,.045), gold);
          material.specularColor = gleam;
          material.specularColorBlended = gleam;
        }`)
      .replace('#include <lights_fragment_begin>', () => shineThrough(T.ShaderChunk.lights_fragment_begin))
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= skin.open; reflectedLight.indirectSpecular *= skin.open*skin.open;');
  };
  /** Without the second layer of pigment and the finest relief, for computers without a real graphics card. */
  function simple(yes) {
    if (yes === !!material.defines.SIMPLE) return;
    if (yes) material.defines.SIMPLE = 1; else delete material.defines.SIMPLE;
    material.needsUpdate = true;
  }
  return { material, moving, simple, ...shadowsOf(moving), swim:moving.swim.value, laid:moving.laid.value, voice:voice.value, phraseTime };
}

const movedOnly = '#include <begin_vertex>';
function shadowsOf(moving) {
  const depth = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking }), distance = new T.MeshDistanceMaterial();
  for (const pass of [depth, distance]) pass.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, moving);
    shader.vertexShader = swimming + shader.vertexShader.replace(movedOnly, 'vec3 transformed, unused;\npose(position, vec3(0,1,0), transformed, unused);');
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
