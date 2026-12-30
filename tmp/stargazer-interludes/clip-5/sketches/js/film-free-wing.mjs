// One wing that acts by itself. The strokes of js/pair-stroke.mjs move both wings alike, and `lean` turns the whole body with the
// wing. Somebody who points at something with a wing sweeps that one forward from the shoulder and keeps the body where it is.
//
//   const wing=freeWing(pair.little,'left');        a builder of js/pair-builder.mjs, after everything that shines on it has been added
//   wing(sweep,bow);        SWEEP in radians: 0 is the wing as it swims, about 1 points past the head. BOW: how far the tip comes up from the back, in half wing spans
import * as T from '/three/three.module.js';

/** This line of flex() in js/pair-stroke.mjs hands over the wing. If it changes there, freeWing() says so instead of silently doing nothing. */
export const joint='vec3 q = ofHead ? p : wings(p);';
const sweeping=`
uniform vec3 freeWing;
// The front edge folds and the skin behind it follows from the shoulder outwards, so nothing tears where the wing grows from the trunk.
vec3 swept(vec3 p, vec3 q) {
  float s = p.x*freeWing.z;
  if (s <= .04 || ofHead) return q;
  // The head, its eyes and the tail stay out of it.
  float share = smoothstep(.04, .52, s)*smoothstep(-.70, -.46, p.z)*smoothstep(1.3, .8, p.z), turn = -freeWing.z*freeWing.x*share;
  vec2 hinge = vec2(.13*freeWing.z, -.22), d = q.xz - hinge;
  q.xz = hinge + vec2(d.x*cos(turn) - d.y*sin(turn), d.x*sin(turn) + d.y*cos(turn));
  q.y += freeWing.y*share*s*s;
  return q;
}
`;

/** The shader of a moving skin with a wing that can be swept. */
export function withFreeWing(shader) {
  if(!shader.includes(joint))throw Error('film-free-wing.mjs does not find the place at which flex() in pair-stroke.mjs moves the wings.');
  return shader.replace('vec3 flex(vec3 p) {',sweeping+'vec3 flex(vec3 p) {').replace(joint,'vec3 q = ofHead ? p : swept(p, wings(p));');
}

export function freeWing(one,side) {
  const state={value:new T.Vector3(0,0,side==='left'?-1:1)};
  const {mesh}=one;
  for(const material of [mesh.material,mesh.customDepthMaterial,mesh.customDistanceMaterial]) {
    const before=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+' free wing';
    material.onBeforeCompile=function(shader,renderer) {
      before.call(this,shader,renderer);
      shader.uniforms.freeWing=state;
      shader.vertexShader=withFreeWing(shader.vertexShader);
    };
    material.needsUpdate=true;
  }
  // The lamps sit in the skin and go with it.
  one.root.traverse(({material})=>{
    if(!material?.isShaderMaterial||!material.vertexShader.includes(joint))return;
    material.uniforms.freeWing=state;
    material.vertexShader=withFreeWing(material.vertexShader);
    material.needsUpdate=true;
  });
  return (sweep,bow=0)=>{state.value.x=sweep;state.value.y=bow;};
}
