// The light that goes round in the hall of glass. The star itself, the two lamps and their shadows are lights of three.js. What the hall makes of the gold, once it has fallen on the wall of her bay and into the gas, and how the night
// comes down through the eye, was worked out beforehand for a net of places, see tools/hall-light, and is looked up here for every place of a surface.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { copiesTurn } from './archive-hall-kit.mjs';
import { laysBays } from './archive-hall-set.mjs';
import { when } from './glass-scenes.mjs';
import { well, window_, eye, cleft, real } from './hall-measures.mjs';

/** The net: so many places across and down. Down it gets coarser, see `netAt`. */
export const net = { across:32, down:40, wide:46, fine:30 };
export const nightBlue = new T.Color(.030, .235, 1), moonSilver = new T.Color(.42, .70, 1), gold = new T.Color(1, .60, .24);

/** How much of the hall is mirrored by things that do not know its light, such as straps and plates. */
export const forOthers = .06;

export const hallLight = `
uniform highp sampler3D goldNet, nightNet, moonNet, hallNets; // each net alone, and all three in one, for shaders that have too many pictures already
const float GOLD=0., NIGHT=1., MOON=2.;
vec4 netOf(float which,vec3 at) { return texture(hallNets,vec3(at.xy,(clamp(at.z*${real(net.down)},.5,${real(net.down-.5)})+which*${real(net.down)})/${real(3*net.down)})); }
uniform vec3 goldLight, starLight, nightLight, moonLight, toStar, patchAt; // the light of the star that goes round in the hall, that which falls straight in, that of the night, the way to the star, and where its light meets the wall
const float wellRadius=${real(well.radius)}, wellTop=${real(well.top)}, cleftHalf=${real(cleft.half)}, cleftDeep=${real(cleft.deep)};
vec3 netAt(vec3 p) { float down=max(-p.y,0.); return vec3(p.x/${real(net.wide)}+.5,p.z/${real(net.wide)}+.5,down/(down+${real(net.fine)})); }
// What falls on a surface at P that looks N, of the gold, of the night and of the moonlight. In each net the first number is the mean from all sides and the others say from where most of it comes.
float fallsFrom(vec4 all_,vec3 n) { return max(all_.x+dot(all_.yzw,n),.12*all_.x); }
// Our film sees less than our eyes: what is a little darker than the middle of the hall becomes much darker.
float deeper(float bright,float middle) { float x=bright/middle; return x < 1. ? max(x*sqrt(x),.04) : (1.+.25*log(x))/x; }
// The beam grazes the edge of her cleft, so its wall throws most of the gold to one side, and the other side of the hall lies in the night. SIDEWAYS is the way from the dark side to the bright one.
uniform vec2 sideways;
float brightSide(vec3 p) { return mix(.09,1.45,smoothstep(-15.,13.,dot(p.xz,sideways))); }
vec3 goldFalls_(vec4 all_,vec3 n,vec3 p) { return goldLight*fallsFrom(all_,n)*deeper(all_.x,.00105)*brightSide(p); }
// Nobody ever sees the bottom of the well. The light gets weaker on its way down, and below the last storey archive-hall-deep.mjs goes on with what is left of it.
float inTheDeep(float height) { return mix(.55,1.,smoothstep(${real(well.top-well.storey*17)},${real(well.top-well.storey*5)},height)); }
// A film does not take in endless light. Without this a line that burns would be white even where it covers only a tenth of a pixel, and flicker as it moves.
vec3 softened(vec3 light) { float most=max(light.r,max(light.g,light.b)); return most > 1. ? light*(1.+(most-1.)/(1.+(most-1.)/1.7))/most : light; }
// Forty metres of gas: far things are a breath bluer and weaker than near ones. Whoever looks along the well has much more of it before him, and it holds the light of the night.
vec3 inTheAir(vec3 light,float far_) { float left=exp(-.011*far_); return light*mix(vec3(left*.94,left,sqrt(left)),vec3(1.),.15)+(nightLight*.0011*(1.+3.6*smoothstep(38.,105.,far_))+goldLight*vec3(.0000005))*(1.-left); }
vec3 hallFalls(vec3 p,vec3 n) { vec3 at=netAt(p+n*.35); return goldFalls_(netOf(GOLD,at),n,p)+nightLight*fallsFrom(netOf(NIGHT,at),n)+moonLight*fallsFrom(netOf(MOON,at),n); }
// How much of the star a place sees through the clear floor and the ring around it. The star is no point, so the shadow of the frame is SOFT.
float throughEye(vec3 p,float soft_) {
  if (p.y > -.1 || toStar.y <= 0.) return 0.;
  vec2 q=p.xz-toStar.xz/toStar.y*p.y, a=abs(q); float bars=min(abs(a.x-${real(window_.pane)}),abs(a.y-${real(window_.pane)})), ring=length(p.xz-toStar.xz/toStar.y*(p.y+1.2));
  return smoothstep(${real(window_.half)}+soft_,${real(window_.half)}-soft_,max(a.x,a.y))*mix(.25,1.,smoothstep(${real(window_.bar)}-soft_*.6,${real(window_.bar)}+soft_,bars))*smoothstep(${real(eye.ring-.55)}+soft_,${real(eye.ring-.85)},ring);
}
// Plates swing before the star, so now and then a soft shade goes across the window, and with it a darker way through the whole shaft, down to the wall that burns. A place P sees it where its look TOWARDS the star meets the window.
uniform float swingClock;
vec2 acrossWindow(vec3 p,vec3 towards) { vec2 q=p.xz-towards.xz/max(towards.y,.2)*p.y; return vec2(dot(q,vec2(.99,.14)),q.y); }
float shadeOf(float at,float every,float wide) { float off=mod(at,every)-.5*every; return exp(-off*off/(wide*wide)); }
float swings(vec3 p,vec3 towards,float clock) {
  // They go across as we see the shaft in the great pictures. Along our look they would lie behind each other and even each other out. The first one comes to the edge of the window just as the great picture begins to stand, and is on its way again after the cut to the one with the word.
  vec2 q=acrossWindow(p,towards); float since=clock-${real(when.stands-.5)};
  return (1.-.52*shadeOf(q.x-1.15*since+7.35,8.7,.80))*(1.-.36*shadeOf(q.x+.62*since+.3*sin(q.y*.6)+.95,7.1,.60));
}
float starAt(vec3 p) { return throughEye(p,.02+.0045*max(-p.y,0.)/max(toStar.y,.2))*swings(p,toStar,swingClock); }`;

/**
 * The great word that the plates of the burning wall write on the vault with the light of the star, see archive-hall-word.mjs: what arrives at a place AT, and the way TO where it comes from. The picture of it is what a lamp in the middle of that wall would throw. Whatever stands before a
 * place on this way throws its shade on it, a little softly, because the light on each place comes from several plates. To our eyes, which are used to the dark up there, it is so much brighter than to a lamp meter.
 */
const wordForOurEyes = 9;
export const wordLook = `
uniform sampler2D wordMap; uniform highp sampler2DShadow wordShade; uniform mat4 wordView; uniform vec3 wordAt, wordLight;
vec3 wordFalls(vec3 at,vec3 look_,out vec3 to) {
  to=normalize(wordAt-at); if (wordLight.r <= 0.) return vec3(0.);
  vec4 seen=wordView*vec4(at+look_*.03+to*.03,1.); vec3 on=seen.xyz/seen.w*.5+.5; if (seen.w <= 0. || max(abs(on.x-.5),abs(on.y-.5)) > .5) return vec3(0.);
  float much=texture2D(wordMap,on.xy).r; if (much < .002) return vec3(0.);
  // The plates that write on one place stand up to some metres apart, so behind a rib that is a hand's width away its shade is a few centimetres soft.
  float e=.0011, open_=0.; vec3 p=vec3(on.xy,on.z-.00002);
  open_+=texture(wordShade,p)*2.+texture(wordShade,p+vec3(e,.3*e,0.))+texture(wordShade,p+vec3(-e,-.3*e,0.))+texture(wordShade,p+vec3(-.3*e,e,0.))+texture(wordShade,p+vec3(.3*e,-e,0.))+texture(wordShade,p+vec3(.8*e,-1.6*e,0.))+texture(wordShade,p+vec3(-.8*e,1.6*e,0.));
  // It is not black in that shade: bronze and enamel throw the light to and fro between the ribs.
  return wordLight*much*(.45+.55*.125*open_)*${wordForOurEyes.toFixed(2)};
}`;
/** The light of the two lamps on whatever does without the shadows of three.js. */
export const lampLook = `
uniform vec3 lampAt[2], lampAim[2], lampLight[2]; uniform float lampCone[2];
vec3 lampOn(vec3 at,vec3 aim,vec3 shines,float cone,vec3 p,out vec3 to) {
  vec3 d=at-p; float far2=dot(d,d); to=d*inversesqrt(far2); return shines*(smoothstep(cone,mix(cone,1.,.35),dot(-to,aim))+.004)/(far2+.05);
}`;
// What the hall sends to a place, looked up once for all that needs it.
const looksUp = `
  vec3 hallNormal=inverseTransformDirection(geometryNormal,viewMatrix), hallNet=netAt(vHallAt+hallNormal*.2); vec4 hallGold=netOf(GOLD,hallNet), hallNight=netOf(NIGHT,hallNet), hallMoon=netOf(MOON,hallNet);`;
/** The blazing wall of her bay is one large lamp for all metal and stone across from it, so MUCH of it. */
const fromTheWall = (much, laid) => `
  { IncidentLight wall_; wall_.direction=normalize((viewMatrix*vec4(patchAt-vHallAt,0.)).xyz); wall_.color=goldLight*hallGold.x*deeper(hallGold.x,.00105)*brightSide(vHallAt)*${much.toFixed(2)}${laid ? '*shadeFrom(wall_.direction)' : ''}; wall_.visible=true;
    RE_Direct(wall_,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }`;
const goesRound = `
  irradiance=vec3(0.); iblIrradiance=goldFalls_(hallGold,hallNormal,vHallAt)+nightLight*fallsFrom(hallNight,hallNormal)+moonLight*fallsFrom(hallMoon,hallNormal);
  vec3 mirrored=reflect(-geometryViewDir,geometryNormal); mirrored=inverseTransformDirection(normalize(mix(mirrored,geometryNormal,pow4(material.roughness))),viewMatrix);`;
/** All lights for something far away: the star without the shadows of three.js, because the clear floor is worked out, and both lamps. The first lines are those of three.js, for everything that comes after them. */
const farLights = `
  // SHINING SURFACES FROM AFAR: by this line archive-shine.mjs knows that the window and the burning wall shine here, too.
  vec3 geometryPosition=-vViewPosition, geometryNormal=normal, geometryViewDir=normalize(vViewPosition), geometryClearcoatNormal=vec3(0.); IncidentLight directLight; vec3 irradiance=vec3(0.), iblIrradiance=vec3(0.), radiance=vec3(0.), clearcoatRadiance=vec3(0.), toLamp;
  ${looksUp}
  directLight.visible=true; directLight.direction=normalize((viewMatrix*vec4(toStar,0.)).xyz); directLight.color=starColour*starAt(vHallAt);
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  ${[0, 1].map(n => `directLight.color=lampOn(lampAt[${n}],lampAim[${n}],lampLight[${n}],lampCone[${n}],vHallAt,toLamp); directLight.direction=normalize((viewMatrix*vec4(toLamp,0.)).xyz); RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);`).join('\n  ')}`;
/**
 * A tube that is thinner than a pixel would be hit by one picture and missed by the next. So it is drawn as wide as a pixel, and as much weaker, which for a bright line before the dark comes to the same. Corners know how thick their tube is, and their
 * normal is the way out of it.
 */
const neverThinner = { declares:'attribute float thick; uniform float pixelWide;\n', does:`
  { vec4 stands=vec4(transformed,1.);
  #ifdef USE_INSTANCING
    stands=instanceMatrix*stands;
  #endif
  float least=.62*pixelWide*distance((modelMatrix*stands).xyz,cameraPosition), grown=max(least-thick,0.); transformed+=objectNormal*grown; vThin=thick/(thick+grown); }` };

/** At the foot of a fan its ribs and the shafts of the pier stand so close together that the rock behind them lies in the shade. The quiet blue that comes from everywhere gets there, the gold of the burning wall and the pages of light hardly do. */
const behindFeet = `
  outgoingLight/=1.+14.*smoothstep(${real(well.top+4.6)},${real(well.top+2.6)},vHallAt.y)*max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)-.05);`;

/** What metal mirrors: the hall as it looks from its middle, but as bright as it is here. One picture holds it for the three kinds of light, each in a colour of its own: the gold in red, the night in green and the moonlight in blue. */
const mirrorsHall = (much, goldToo) => `
  #ifdef ENVMAP_TYPE_CUBE_UV
    vec3 brightAt=clamp(vec3(hallGold.x,hallNight.x,hallMoon.x)/middles,.02,1.5), hallSeen=textureCubeUV(hallMirror,mirrored,material.roughness).rgb*brightAt;
    radiance=(goldLight*hallSeen.r*brightSide(vHallAt)*${goldToo.toFixed(2)}+nightLight*hallSeen.g+moonLight*hallSeen.b)*${much.toFixed(2)};
  #endif`;

/**
 * What the bronze has of the glimmer in the dark: here and there, along a rib or a hoop, a fine line of moonlight, none as long as the next one, and they come out one after the other, the brightest first. It lies on edges that were rubbed bare and that stand so between the clear floor
 * and us that they throw its light to us. The parts of the kit know their edges, see archive-hall-bronze.mjs.
 */
const glimmers = `
  if (glimmer > 0. && kitKind == 0) {
    vec3 axis=turnedBy(normalize(vTurn),vec3(0.,1.,0.)), way=normalize(cameraPosition-vHallAt), half_=normalize(normalize(vec3(0.,-.4,0.)-vHallAt)+way), look=inverseTransformDirection(kitNormal,viewMatrix); float slants=dot(half_,axis);
    // Along the way of a bar it does not count how the light slants, as with every brushed metal.
    float faces=max(dot(look,normalize(half_-axis*slants)),0.), line=kitEdge*(.10+.90*pow(faces,14.))*(.35+.65*(1.-slants*slants));
    // Few of them, and as uneven as the stars: many faint ones for each bright one, long and short ones.
    vec3 cell=floor(vHallAt*1.3+abs(axis)*vec3(3.1,1.7,2.3)), h=fract(sin(vec3(dot(cell,vec3(12.7,31.1,7.3)),dot(cell,vec3(26.9,18.3,41.7)),dot(cell,vec3(7.1,51.7,23.9))))*43758.5453);
    float along=sin(dot(vHallAt,vec3(2.3,1.7,2.9))*1.7+2.2*sin(dot(vHallAt,vec3(.9,1.3,-1.1)))+dot(abs(axis),vec3(2.,5.,3.5))), short_=mix(.55,.96,sqrt(h.z)), here=smoothstep(short_,mix(short_,1.,.6),along)*step(h.y,.62);
    outgoingLight+=vec3(.66,.83,1.)*line*here*smoothstep(.72*sqrt(h.x),.72*sqrt(h.x)+.26,glimmer)*min(.20*pow(max(h.x,.002),-.72),7.);
  }`;

/** In the clefts a little blue comes from the windows at their ends, see endFragment in archive-hall-vault.mjs, so that whatever stands in them has an edge from behind. And through glass one sees such a window, dimmer and a little greener. */
const fromTheEnds = `
  { float far_=length(vHallAt.xz), deep=far_-wellRadius; if (deep > .15) {
    // The middle of the bay in whose cleft this is.
    float turn=(floor(atan(vHallAt.z,vHallAt.x)/.52359878+.5))*.52359878; vec3 into=vec3(cos(turn),0.,sin(turn)), toEnd=into*(wellRadius+cleftDeep)+vec3(0.,vHallAt.y+1.5,0.)-vHallAt, window_=nightLight*.0145+moonLight*.0065; float away=length(toEnd);
    IncidentLight end_; end_.direction=normalize((viewMatrix*vec4(toEnd,0.)).xyz); end_.color=window_*36./(18.+away*away)*mix(.2,1.,kitOpen); end_.visible=true; RE_Direct(end_,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
    if (kitKind == 5) { vec3 way=normalize(vHallAt-cameraPosition); float ahead=dot(way,into); vec3 there=vHallAt+way*(wellRadius+cleftDeep-dot(vHallAt,into))/max(ahead,.05); totalEmissiveRadiance+=window_*vec3(.36,.50,.47)*(.18+.82*step(.05,ahead)*(1.-smoothstep(.9,1.25,abs(dot(there,vec3(-into.z,0.,into.x))))))*(.55+.45*kitOpen); } } }`;
/**
 * The great word on something that is LAID. Bronze mirrors it, dull and warm, with glints on its edges. The enamel is cloudy glass, so the light goes a little way into it and comes out again to all sides, soft and still golden, whatever the hammered metal under it does. And on everything lies a
 * film of dust, so thin that one does not see it but in such a light.
 */
const theWord = `
  { vec3 toWord, falls=wordFalls(vHallAt,inverseTransformDirection(geometryNormal,viewMatrix),toWord); if (falls.r > 0.) {
    vec3 to_=normalize((viewMatrix*vec4(toWord,0.)).xyz); bool cloudy=kitKind == 3; falls*=mix(cloudy ? .62 : .35,1.,kitOpen);
    float flat_=saturate(dot(geometryNormal,to_)), into=saturate(.25+.75*dot(normalize(vNormal)*faceDirection,to_));
    if (!cloudy) { IncidentLight word_; word_.direction=to_; word_.color=falls; word_.visible=true; RE_Direct(word_,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
    reflectedLight.directDiffuse+=falls*RECIPROCAL_PI*(cloudy ? into*vec3(.40,.335,.235)*(.86+.28*kitCloud) : flat_*vec3(.105,.084,.058)); } }`;

/**
 * Adds the light of the hall to a MATERIAL of three.js, after whatever it does already. UNIFORMS are those of createHallLight. MORE says how much of the lit wall falls on it, `fromWall`, how much it `mirrors`, of the gold `goldToo` as a share of that, and whether it is only seen from
 * FAR away: then it has no shadows, and costs a small part of it. What GROWS never gets thinner than a pixel, see neverThinner, and what lies BEHIND the ribs, see behindFeet, hardly gets any bright light down where they begin. What is LAID is a part of the kit, bent along the plan,
 * see archive-hall-set.mjs.
 */
export function inHall(material, uniforms, { fromWall = 1, mirrors = 1, far = false, grows = false, behindRibs = false, laid = false, goldToo = 1 } = {}) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => ['in the hall', key, fromWall, mirrors, far, grows, behindRibs, laid, goldToo].join(' ');
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vHallAt; varying float vThin;\n'+(grows ? neverThinner.declares : '')+(laid ? laysBays+copiesTurn+'\n' : '')+shader.vertexShader.replace('#include <beginnormal_vertex>', laid ? `layBay(position,vChance,vField); vTurn=${far ? 'bayTurn' : 'copyTurn(bayTurn,own)'}; vec3 objectNormal=turnedBy(bayTurn,normal);` : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n'+(laid ? 'transformed=bayPlace;\n' : '')+(grows ? neverThinner.does+(laid ? '\nvBroad=thick;' : '') : 'vThin=1.;')).replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 hallAt=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        hallAt=instanceMatrix*hallAt;
      #endif
      vHallAt=(modelMatrix*hallAt).xyz; }`);
    // The hemisphere and the lamp with which the stage stands for the light of the hall are for whoever does not know the net. Here they would count twice.
    const begin = far ? farLights : T.ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_POINT_LIGHTS > 0 \)[\s\S]*?#pragma unroll_loop_end\s*#endif/, '')+looksUp;
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', (laid ? begin.replaceAll('RE_Direct( directLight,', 'directLight.color*=shadeFrom(directLight.direction); RE_Direct( directLight,') : begin)+fromTheWall(fromWall, laid)+(laid ? fromTheEnds+theWord : ''))
      .replace('#include <common>', '#include <common>\nvarying vec3 vHallAt; varying float vThin; uniform sampler2D hallMirror; uniform vec3 middles, starColour; uniform float glimmer;\n'+hallLight+(laid ? wordLook : '')+(far ? lampLook : ''))
      .replace('#include <lights_fragment_maps>', goesRound+mirrorsHall(mirrors, goldToo))
      .replace('#include <opaque_fragment>', (laid ? glimmers : '')+(behindRibs ? behindFeet : '')+'\noutgoingLight=inTheAir(softened(outgoingLight)*inTheDeep(vHallAt.y)*vThin,length(vViewPosition));\n#include <opaque_fragment>');
  };
  return material;
}

/** The places of the net that lie in the well, for one height, as numbers in a layer. The file holds only these. */
const inWell = (() => { const all = []; for (let i = 0; i < net.across**2; i++) if (farOf(i) <= well.radius+1.6) all.push(i); return all; })();
function farOf(i) { const at = n => ((n+.5)/net.across-.5)*net.wide; return Math.hypot(at(i%net.across), at(Math.floor(i/net.across))); }
/** Which place of the well stands for one that lies in the rock: the next one on the way to the middle. */
const standsFor = Array.from({ length:net.across**2 }, (_, i) => {
  const far = farOf(i), share = far > well.radius+1.6 ? well.radius/far : 1, middle = (net.across-1)/2, nearer = n => Math.round(middle+(n-middle)*share);
  return nearer(Math.floor(i/net.across))*net.across+nearer(i%net.across);
});
/** The nets of a file, { night, gold, moon }, each as a texture and with what it has `at` a height in the middle of the hall, and `all` of them in one texture, the gold first, then the night and the moon. */
export function netsOf(file) {
  const kept = new Uint16Array(file), layer = 4*inWell.length, size = net.across**2;
  const inOne = new Uint16Array(3*4*size*net.down), order = ['gold', 'night', 'moon'], textureOf = (numbers, down) => Object.assign(new T.Data3DTexture(numbers, net.across, net.across, down), { format:T.RGBAFormat, type:T.HalfFloatType, minFilter:T.LinearFilter, magFilter:T.LinearFilter, unpackAlignment:1, needsUpdate:true });
  const each = Object.fromEntries(['night', 'gold', 'moon'].map((name, n) => {
    const numbers = new Uint16Array(4*size*net.down);
    for (let k = 0; k < net.down; k++) {
      const from = (n*net.down+k)*layer, to = 4*size*k;
      inWell.forEach((place, i) => numbers.set(kept.subarray(from+4*i, from+4*i+4), to+4*place));
      standsFor.forEach((place, i) => { if (place !== i) numbers.copyWithin(to+4*i, to+4*place, to+4*place+4); });
    }
    inOne.set(numbers, order.indexOf(name)*numbers.length);
    const middle = 4*(size/2+net.across/2);
    return [name, { texture:textureOf(numbers, net.down), at:height => T.DataUtils.fromHalfFloat(numbers[4*size*Math.floor(-height/(net.fine-height)*net.down)+middle]) }];
  }));
  return { ...each, all:textureOf(inOne, 3*net.down) };
}
