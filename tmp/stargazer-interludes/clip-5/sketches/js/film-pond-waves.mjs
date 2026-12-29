// Fifteen films of light, each with its own wave field and time of arrival.
// The sixteenth carries the number when the lens is ready to count.
import * as T from '/three/three.module.js';
import { firstLight } from './first-light.mjs';
import { vec, put, tau } from './film-forms.mjs';
import { surface, shore } from './film-pond.mjs';

export const spring=[-9.13,surface-.36,.18];

function reaches(x,z){
  const angle=Math.atan2(-z/.89,x/1.12);
  const [a,,b]=shore(angle);
  return Math.hypot(x,z)/Math.hypot(a,b);
}

// The stage exporter and both playback qualities now use physical positions.
// Keep the original path length along the wave, before folding it into the pool.
function atPool(geometry,source,rotation){
  const {position}=geometry.attributes;
  const metres=new Float32Array(position.count), reach=new Float32Array(position.count);
  const ray=vec(0,0,0);
  for(let i=0;i<position.count;i++){
    ray.fromBufferAttribute(position,i).sub(source);
    metres[i]=ray.length();
    ray.applyQuaternion(rotation);
    const x=spring[0]+ray.x*.853, y=spring[1]+ray.z*.042-.008*ray.x, z=spring[2]-ray.y*.747;
    reach[i]=reaches(x,z);
    position.setXYZ(i,x,Math.min(y,surface-.036),z);
  }
  position.needsUpdate=true;
  geometry.setAttribute('pathMetres',new T.BufferAttribute(metres,1));
  geometry.setAttribute('shoreRatio',new T.BufferAttribute(reach,1));
}

export async function pondWaves(parent,{capture,seconds=1.17,power=1,number=0}={}) {
  const light=await firstLight({size:capture?.width>=2560?'master':'live',power});
  const source=vec(...light.plan.source), axis=vec(...light.plan.axis);
  const rotation=new T.Quaternion().setFromUnitVectors(axis,vec(1,0,0));
  light.root.name='First light';
  for(const [i,sheet] of light.root.children.entries()) {
    sheet.name='Light wave '+i;
    sheet.userData.wave=i;
    const {material,geometry}=sheet;
    atPool(geometry,source,rotation);
    material.vertexShader=`
      attribute float arrives,pathMetres,shoreRatio;
      varying vec2 at;
      varying float arrival,metres,reach;
      void main(){
        at=uv;
        arrival=arrives;
        metres=pathMetres;
        reach=shoreRatio;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `;
    material.fragmentShader='varying float reach;\n'+material.fragmentShader
      .replace('power*share','power*share*(1.-smoothstep(.865,.992,reach))');
  }
  put(parent,light.root);
  light.show(seconds,{stands:1.5,number,counted:[1,1,1]});
  return light;
}

/** Mask the bank behind the emitter on the first light field. */
export function shelteredShore(scene) {
  const pool=scene.getObjectByName('Still water');
  pool.material.uniforms.spring.value.fromArray(spring);
}
