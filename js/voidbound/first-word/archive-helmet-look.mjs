import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { aroundLook } from './archive-around.mjs';
import { stuffPars } from './archive-stuff.mjs';

// What a helmet is made of, for three.js. How open a place lies, how much an edge stands out and an uneven tone come from the pictures that tools/helmet has baked. From these three the wear of this one day is worked out, the same on both helmets but in other places: white paint on grey primer on a dark
// shell, bare metal where fingers take hold, dust of this moon in every corner, and a little of it on whatever looked up.

/** The materials, in the order of STUFFS in tools/helmet/parts.py. The labels, which are printed on thin foil, come last. */
const stuffs = ['paint', 'metal', 'steel', 'rubber', 'gold', 'window', 'lens', 'cloth', 'mesh', 'plastic', 'red', 'light', 'label'];
const numbers = stuffs.map((name, i) => `of${name[0].toUpperCase()}${name.slice(1)}=${i}`).join(', ');

const surface = `
const int ${numbers};
uniform sampler2D form, skin, labels; uniform float whose, dusty, rings, dazzled;
varying vec2 vSheet; varying vec3 vPart, vThere; flat varying vec2 vOwn;
float hOpen, hRough, hMetal, hCoat; vec3 hLook, hGlow, hClimb;
vec3 helmetLook() {
  int kind=int(vOwn.x+.5); hLook=vec3(0.); hOpen=1.; hMetal=0.; hCoat=1.; hGlow=hClimb=vec3(0.); float edge=0., tone=.5;
  if (kind != ofLabel) { vec4 f=texture2D(form,vSheet); vec2 k=texture2D(skin,vSheet).rg; hOpen=f.a; hLook=f.rgb*2.-1.; edge=k.r; tone=k.g; }
  // The other helmet has been worn elsewhere: its tone comes from another place of the same picture.
  if (whose > .5) tone=texture2D(skin,vSheet.yx*.93+.03).g;
  float deep=1.-hOpen, rubbed=smoothstep(.40,.95,edge+.8*(tone-.5)); vec3 colour=vec3(.70,.685,.640);
  if (kind == ofPaint || kind == ofLabel) {
    // White paint over gray primer, which breaks out only at edges. Where a hand has often been it is polished. The two have worn theirs in other places.
    vec3 looks_=dot(hLook,hLook) > .1 ? normalize(hLook) : normalize(vPart-vec3(0.,.128,-.004)); Stuff s_=paint(vPart+whose*vec3(.37,.21,.53),looks_,kind == ofLabel ? 0. : clamp(1.5*edge+.9*(tone-.5),0.,.8),clamp(.10+.6*deep,0.,.7),vec3(.71,.695,.65));
    colour=s_.colour*(.96+.08*tone); hRough=mix(s_.rough,s_.rough*.8,smoothstep(.45,.70,tone)); hMetal=s_.metal; hClimb=s_.climb;
    if (kind == ofLabel) { float ink=texture2D(labels,vec2(vSheet.x,vSheet.y-(vOwn.y > .5 ? whose*${(200/760).toFixed(5)} : 0.))).r; colour=mix(colour,vec3(.055,.060,.075),ink*.88); hRough=mix(.34,.45,ink); }
  } else if (kind == ofMetal) { colour=mix(vec3(.052,.052,.057),vec3(.46,.45,.43),rubbed*.85); hMetal=mix(.70,1.,rubbed); hRough=mix(.42,.30,rubbed); }
  else if (kind == ofSteel) { colour=vec3(.52,.51,.49)*(.8+.4*tone); hMetal=1.; hRough=.34; }
  else if (kind == ofRubber) { colour=vec3(.014,.014,.015)*(.8+.5*tone); hRough=.66; hCoat=.4; }
  else if (kind == ofGold) { colour=vec3(1.,.69,.30); hMetal=1.; hRough=.20; }
  else if (kind == ofWindow) { colour=vec3(.02); hRough=.06; }
  else if (kind == ofLens) { colour=vec3(.62,.63,.66); hMetal=1.; hRough=.14; }
  else if (kind == ofCloth) { colour=vec3(.092,.094,.104)*(.75+.5*tone); hRough=.95; hCoat=0.; }
  else if (kind == ofMesh) { colour=vec3(.022,.022,.025); hRough=.9; hCoat=0.; }
  else if (kind == ofPlastic) { colour=vec3(.150,.150,.156); hRough=.48; }
  else if (kind == ofRed) { colour=mix(vec3(.36,.040,.024),vec3(.30,.29,.28),rubbed*.8); hRough=.44; }
  else { colour=vec3(.4); hRough=.5; hGlow=vPart.y > .10 ? vec3(.42,.70,1.) : vec3(1.,.84,.62)*(.10+2.*rings); }
  // Dirt sits in the corners, and dust of the moon, gray and without any shine, where nobody wipes it off.
  bool outside_=kind != ofCloth && kind != ofMesh && kind != ofLight; float sits=outside_ ? smoothstep(.30,.85,deep+.35*(tone-.45)) : 0.;
  colour*=mix(1.,.52,sits*(1.-hMetal*.5)); hRough=mix(hRough,.85,.8*sits); float dust=outside_ ? dusty*clamp(.75*sits+.10*smoothstep(.42,.62,tone),0.,1.) : 0.;
  colour=mix(colour,vec3(.335,.330,.325),.62*dust); hMetal*=1.-.8*dust; hRough=mix(hRough,1.,dust); hCoat*=1.-dust;
  return colour;
}`;
/** What comes from everywhere does not get into a corner. Beside the gold our eyes see next to nothing in the shade, as on the suits. */
const inCorners = `
  { float shade_=mix(1.,.22,dazzled); reflectedLight.directDiffuse*=mix(.45,1.,hOpen); reflectedLight.directSpecular*=mix(.25,1.,hOpen);
    reflectedLight.indirectDiffuse+=thrownBack*BRDF_Lambert(material.diffuseColor); reflectedLight.indirectDiffuse*=hOpen*shade_; reflectedLight.indirectSpecular*=0.; }`;
/** Paint, metal and gold mirror what is around, the smoother they are the clearer. */
const mirrors = `
  { vec3 toUs_=normalize(cameraPosition-vThere), n_=inverseTransformDirection(normal,viewMatrix), ray_=reflect(-toUs_,n_); float faces_=max(dot(n_,toUs_),0.), blur_=clamp(10.2+2.*log2(max(roughnessFactor,.03)),0.,9.); vec3 straight_=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
    vec3 thrown_=straight_+(max(vec3(1.-roughnessFactor),straight_)-straight_)*pow(1.-faces_,5.);
    outgoingLight+=mix(hallSeen(ray_,blur_),craterSeen(ray_,min(blur_,5.)),outside)*thrown_*mix(hOpen*hOpen,1.,.15)*mix(hCoat,1.,metalnessFactor)*.85+hGlow*.55;
    // What blue there is goes through the thin gold of the shield instead of coming back from it.
    if (metalnessFactor > .5 && diffuseColor.r > .8) outgoingLight=mix(outgoingLight,dot(outgoingLight,vec3(.4,.45,.15))*vec3(1.75,1.0,.36),.75);
    if (isInside()) outgoingLight+=diffuseColor.rgb*fromTheRing()*hOpen; }`;

/** The two small lamps on the ring, left and right under the chin, as tools/helmet/parts.py has them, light the cushions, warm and weak. Their windows glow, and so does the thin cold line in the duct over the brow. */
const ringAt = [Math.sin(38*Math.PI/180)*.100, .024, -Math.cos(38*Math.PI/180)*.100].map(v => v.toFixed(4));
const ringLamps = `
vec3 fromTheRing() {
  vec3 sum=vec3(0.); for (int side=-1;side<=1;side+=2) { vec3 d=vec3(${ringAt[0]}*float(side),${ringAt[1]},${ringAt[2]})-vPart; float far2=dot(d,d); sum+=max(dot(hLook,d)*inversesqrt(far2),0.)*.0068/(far2+.0006); }
  return sum*vec3(1.,.86,.66)*rings;
}
bool isInside() { return length((vPart-vec3(0.,.128,-.004))/vec3(.134,.148,.150)) < .955; }`;
const lines = T.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight );\n  directLight.color*=mix(1.,.22,goldAround);');

/**
 * The material of one helmet. MODEL is that of archive-helmet-model.mjs, AROUND the panoramas of archive-around.mjs, STUFF the surfaces of archive-stuff.mjs, WHOSE 0 for her and 1 for him. `lit({ gold, night, outside, thrownBack, dusty, rings, dazzled })` says how much of both is in the hall, whether it stands out in the crater, the light that comes back from everything around that
 * is lit, how much dust lies on it, how bright its own small lamps are, and how far our eyes are still dazzled by the gold, see archive-dazzled.mjs.
 */
export function createHelmetLook({ form, skin, labels }, around, stuff, whose) {
  const uniforms = { form:{ value:form }, skin:{ value:skin }, labels:{ value:labels }, whose:{ value:whose }, dusty:{ value:1 }, rings:{ value:0 }, dazzled:{ value:0 }, ...around.shared, ...stuff.uniforms, goldAround:{ value:0 }, nightAround:{ value:.6 }, outside:{ value:0 }, thrownBack:{ value:new T.Color(0, 0, 0) } };
  const material = new T.MeshStandardMaterial({ roughness:1, metalness:1, envMapIntensity:0 });
  material.customProgramCacheKey = () => 'helmet';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute vec2 sheetAt; attribute vec4 own; varying vec2 vSheet; varying vec3 vPart, vThere; flat varying vec2 vOwn;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSheet=sheetAt; vPart=position; vOwn=vec2(own.x,own.w/255.);').replace('#include <project_vertex>', '#include <project_vertex>\n  vThere=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform mat3 normalMatrix; uniform float outside; uniform vec3 thrownBack;\n${stuffPars}\n${surface}\n${ringLamps}\n${aroundLook}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb=helmetLook();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=hRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=hMetal;')
      // The picture knows where an edge is round and how the cloth is woven. On large smooth faces the net itself is finer than its numbers.
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (dot(hLook,hLook) > .1) { vec3 baked_=normalize(normalMatrix*hLook); normal=normalize(mix(normal,baked_,smoothstep(.00025,.0014,1.-dot(normal,baked_)))); }
        if (dot(hClimb,hClimb) > 0.) normal=stuffNormal(normal,hClimb,normalMatrix);`)
      .replace('#include <lights_fragment_begin>', () => lines).replace('#include <aomap_fragment>', inCorners).replace('#include <opaque_fragment>', `${mirrors}\n#include <opaque_fragment>`);
  };
  return {
    material,
    lit({ gold, night, thrownBack, ...more }) {
      uniforms.goldAround.value = gold;
      uniforms.nightAround.value = night;
      uniforms.thrownBack.value.set(...thrownBack);
      for (const name of ['outside', 'dusty', 'rings', 'dazzled']) uniforms[name].value = more[name];
    },
    dispose() { material.dispose(); },
  };
}
