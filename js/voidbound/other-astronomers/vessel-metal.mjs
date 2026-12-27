// The bronze of the vessel and of its cradle: the bronze of the builders, with the darkness between its limbs that was counted when it was made,
// and with the light of the long lamp that stands in the middle of the vessel. That lamp is a line, so its light has a closed form and costs next to nothing.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bronze } from './materials.mjs';

/** The long lamp on the axis of a vessel. AXIS turns places of the world into places of the vessel. */
export const lampInside = () => ({ axis:{ value:new T.Matrix4() }, lampLight:{ value:new T.Color(1, .66, .34) }, lampEnds:{ value:new T.Vector2(-1, 32) } });

export const lineLamp = /* glsl */`
  uniform mat4 axis; uniform vec3 lampLight; uniform vec2 lampEnds;
  // Light of the line on a place P of the vessel whose surface looks along N; HARD is how much of a mirror it is.
  vec3 fromLamp(vec3 p, vec3 n, vec3 eye, float rough) {
    float r=max(length(p.xz),.3); vec3 in_=vec3(-p.x,0.,-p.z)/r;
    float low=(lampEnds.x-p.y)/r, high=(lampEnds.y-p.y)/r, a=low/sqrt(1.+low*low), b=high/sqrt(1.+high*high);
    float flat_=max(dot(n,in_),0.)*(b-a)*.5, up=n.y*.25*(1./sqrt(1.+low*low)-1./sqrt(1.+high*high));
    vec3 h=reflect(-eye,n); float t=clamp(p.y+h.y*r/max(length(h.xz),.1),lampEnds.x,lampEnds.y);
    vec3 to=normalize(vec3(0.,t,0.)-vec3(p.x,p.y,p.z)); float gloss=2./(rough*rough+.01);
    return lampLight*(max(flat_+up,0.)*vec3(1.)+.5*pow(max(dot(h,to),0.),gloss)*sqrt(gloss)*.35)/r;
  }`;

/** LAMP is what lampInside() gave. */
export function grownBronze(lamp, options = {}) {
  const material = bronze({ silt:0, ...options }), before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ' of the vessel';
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, lamp);
    shader.vertexShader = 'attribute vec4 tint, surface; varying vec4 vShut; varying vec3 vLampAt, vLampN; uniform mat4 axis;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q=vec4(transformed,1.); vec3 m=objectNormal;
          #ifdef USE_INSTANCING
            q=instanceMatrix*q; m=mat3(instanceMatrix)*m;
          #endif
          vLampAt=(axis*modelMatrix*q).xyz; vLampN=mat3(axis)*mat3(modelMatrix)*m; vShut=surface; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec4 vShut; varying vec3 vLampAt, vLampN;\n' + lineLamp)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 toEye=normalize(mat3(axis)*(transpose(mat3(viewMatrix))*normalize(vViewPosition)));
          vec3 m=normalize(mix(normalize(vLampN),mat3(axis)*(transpose(mat3(viewMatrix))*normal),.7));
          reflectedLight.directSpecular+=fromLamp(vLampAt,m,toEye,roughnessFactor)*mix(vec3(.05),diffuseColor.rgb*1.6+.02,metalnessFactor)*vShut.x; }
        reflectedLight.indirectSpecular*=vShut.x; reflectedLight.indirectDiffuse*=vShut.x;`);
  };
  return material;
}
