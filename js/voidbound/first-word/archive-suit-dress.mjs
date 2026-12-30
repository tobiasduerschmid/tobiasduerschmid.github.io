import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { aroundLook } from './archive-around.mjs';
import { ownShade } from './archive-suit-shade.mjs';
import { suitNumbers } from './archive-suit-kinds.mjs';
import { clothLight } from './archive-suit-light.mjs';
import { look } from './archive-suit-look.mjs';
import { dressed } from './archive-suit-standing.mjs';
import { bendsFingers } from './archive-suit-fingers.mjs';

// The materials of the new suit for three.js: one for the hard parts and one for each piece of cloth, all with the uniforms of one person, see archive-suit.mjs.

const inPlace = `
attribute vec4 surface; attribute vec3 moved;
uniform mat4 bones[8];
mat4x3 boneAt(int i) { return mat4x3(bones[i]); }
uniform vec3 limbs[16];
uniform vec2 build; // how tall and how broad
uniform vec3 late;  // how far the gas holds back what hangs loosely
${bendsFingers}
${dressed}
const vec3 ours=vec3(1.,1.,-1.);`;
const seen = 'varying vec3 vFacing, vAlong, vAround, vLocal, vOwn; varying vec2 vSheet; varying float vSteps, vOpen, vEdge, vKind, vSoil;';

const surface = `
  vec3 made_, shines_; float matt_, metal_; vec2 bumps_=madeOf(made_,matt_,metal_,shines_);
  if (vSoil > .01) underDust(made_,matt_,metal_,bumps_);
  vec3 plain_=normalize(vFacing), along_=normalize(vAlong), around_=normalize(vAround); broad_=plain_;
  normal=normalize(plain_-along_*bumps_.x-around_*bumps_.y);
  // Nothing that one sees looks away from us: what a fold turns too far stands at the horizon.
  vec3 toUs_=normalize(vViewPosition); float away_=dot(normal,toUs_); if (away_ < .02) normal=normalize(normal+toUs_*(.02-away_));
  diffuseColor.rgb=made_; roughnessFactor=clamp(matt_,.06,1.); metalnessFactor=metal_;`;
/** What shines by itself, and what metal, glass and paint mirror of the hall. Only cloth mirrors nothing. */
const mirrors = `
  outgoingLight+=fuzz*woven*open_*diffuseColor.rgb*.45+shines_;
  #ifndef CLOTH
    vec3 looks_=inverseTransformDirection(normal,viewMatrix), from_=inverseTransformDirection(-normalize(vViewPosition),viewMatrix), back_=reflect(from_,looks_); float once_=pow(1.-clamp(-dot(from_,looks_),0.,1.),5.), blur_=2.+6.*sqrt(roughnessFactor);
    vec3 face_=mix(vec3(.04),diffuseColor.rgb,metalnessFactor); face_+=(1.-roughnessFactor)*(1.-face_)*once_; outgoingLight+=face_*mix(hallSeen(back_,blur_),craterSeen(back_,blur_),outside)*open_*open_*inShade();
  #endif`;

/** What a part has in common with others: everything but the hard parts is cloth, and shoulders, arms, legs and the waist are sleeves. */
const families = { HARD:{}, TORSO:{ CLOTH:1 }, CAP:{ CLOTH:1, SLEEVE:1 }, ARM:{ CLOTH:1, SLEEVE:1 }, LEG:{ CLOTH:1, SLEEVE:1 }, WAIST:{ CLOTH:1, SLEEVE:1 }, FINGER:{ CLOTH:1, GLOVE:1 }, PALM:{ CLOTH:1, GLOVE:1 } };
/** The material for a part, `HARD` or the name of a piece of cloth, with the UNIFORMS of its owner and OWN ones, and what its shadow is made with. */
export function dress(part, uniforms, own) {
  const all = { ...uniforms, ...own }, defines = { [part]:1, ...families[part] }, material = new T.MeshStandardMaterial({ roughness:.9, metalness:0, envMapIntensity:0, side:T.FrontSide }), shades = new T.MeshDepthMaterial({ side:T.DoubleSide });
  Object.assign(material.defines, defines);
  shades.defines = { ...defines };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, all);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${inPlace}\n${seen}`)
      .replace('#include <beginnormal_vertex>', 'Dressed here=dressed(); vec3 objectNormal=here.facing*ours;')
      .replace('#include <begin_vertex>', `vec3 transformed=here.at*ours; mat3 toView_=mat3(modelViewMatrix);
        vFacing=toView_*objectNormal; vAlong=toView_*(here.along*ours); vAround=toView_*(here.around*ours); vLocal=here.local; vOwn=normal; vSheet=here.sheet; vSteps=here.steps; vOpen=here.open; vEdge=moved.z; vKind=surface.x; vSoil=soiled(here);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${seen}
        uniform vec3 owner, thrownBack; uniform float nearLamp, outside, dazzled;
        ${suitNumbers}
        float woven=0., open_=1.; vec3 fuzz=vec3(0.), whole=vec3(0.), broad_=vec3(0.), facing_=vec3(0.);
        ${look}
        ${aroundLook}
        ${ownShade}
        // Beside the gold our eyes see next to nothing in the shade of a body, so it stands dark before the light.
        float inShade() { return mix(1.,.22,dazzled); }
        // In the dark hall one hard light falls on the two, moon or lamp. Our eyes are wide open then and see how the white cloth lights itself, so that no fold is black.
        float quiet() { return (1.-smoothstep(0.,.4,goldAround))*(1.-nearLamp)*(1.-outside); }`)
      .replace('#include <normal_fragment_maps>', surface)
      .replace('#include <lights_fragment_begin>', () => clothLight)
      .replace('#include <aomap_fragment>', `float folds_=mix(open_,max(open_,((1.137*open_-2.811)*open_+2.674)*open_),woven);
        reflectedLight.indirectDiffuse+=thrownBack*BRDF_Lambert(material.diffuseColor); reflectedLight.indirectDiffuse*=folds_*inShade(); reflectedLight.indirectSpecular*=open_*inShade();`)
      .replace('#include <opaque_fragment>', `${mirrors}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `suit ${part}`;
  shades.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, all);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${inPlace}`).replace('#include <begin_vertex>', `Dressed here=dressed();
      // In a shadow map the nets are coarser than in the picture, so they stand a little deeper, or a bend would throw bands of shade on itself.
      vec3 transformed=(here.at-here.facing*.0012)*ours;`);
  };
  shades.customProgramCacheKey = () => `shade of suit ${part}`;
  return { material, shades, dispose() { material.dispose(); shades.dispose(); } };
}
