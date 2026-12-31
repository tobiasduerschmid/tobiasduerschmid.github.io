// What somebody wears goes with the skin it lies on: the same strokes, the same breath, the same turning neck, worked out by the same words as the body (put() in js/pair-stroke.mjs).
// So give everything worn a place on the RESTING body, a finger's width above the skin, and it will lie there in every stroke.
//
//   rides(one, mount, { withHead })      WITHHEAD: it sits on the neck and turns with the head as a whole, as a collar does.  ONE of createBuilder(), MOUNT a group in one.root whose meshes are finished. Call it once, while MOUNT has its full size
import * as T from '/three/three.module.js';
import { swimming } from './pair-stroke.mjs';

export function rides(one, mount, { withHead = false } = {}) {
  one.root.updateWorldMatrix(true, true);
  const root = one.root.matrixWorld.clone().invert(), own = new Map();
  mount.traverse(mesh => {
    if (!mesh.isMesh) return;
    const toBody = { value:root.clone().multiply(mesh.matrixWorld) }, material = mesh.material.clone(), before = mesh.material.onBeforeCompile, key = mesh.material.customProgramCacheKey();
    const at = mesh.isInstancedMesh ? 'toBody*instanceMatrix' : 'toBody';
    const worn = `vec3 worn(vec3 p) { faceKnown = false; ${withHead ? 'ofHead = true; headTurns = .92;' : ''} return put(p); }`;
    // The collision pass needs exactly the same resting frame and neck
    // deformation as the material, including the clasp on a turning head.
    material.userData = { ...material.userData, rides:true,
      contactMount:()=>({wearer:one.mesh,uniforms:one.skin.moving,toBody:toBody.value,worn}) };
    material.customProgramCacheKey = () => key + ' rides' + withHead;
    material.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      Object.assign(shader.uniforms, one.skin.moving, { toBody });
      // The body has its own name for a school; a clasp in many copies is none.
      shader.vertexShader = '#ifdef USE_INSTANCING\n#define MANY\n#undef USE_INSTANCING\n#endif\n' + swimming + `
        #ifdef MANY
        #define USE_INSTANCING
        #endif
        uniform mat4 toBody;
        ${worn}
        ` + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `ownTime = swim.x;
          mat4 rests = ${at}, back_ = inverse(rests);
          vec3 onBody = (rests*vec4(position, 1.)).xyz, faces_ = normalize(mat3(rests)*normal), one_ = normalize(cross(faces_, abs(faces_.y) < .8 ? vec3(0,1,0) : vec3(1,0,0))), two_ = cross(faces_, one_);
          vec3 lies = worn(onBody), objectNormal = normalize(mat3(back_)*cross(worn(onBody + .004*one_) - lies, worn(onBody + .004*two_) - lies));`)
        .replace('#include <begin_vertex>', shader.vertexShader.includes('#include <beginnormal_vertex>') ? 'vec3 transformed = (back_*vec4(lies, 1.)).xyz;'
          : `ownTime = swim.x; mat4 rests = ${at}; vec3 transformed = (inverse(rests)*vec4(worn((rests*vec4(position, 1.)).xyz), 1.)).xyz;`);
    };
    own.set(mesh, material);
  });
  for (const [mesh, material] of own) { mesh.material = material; mesh.castShadow = false; mesh.frustumCulled = false; }
}
