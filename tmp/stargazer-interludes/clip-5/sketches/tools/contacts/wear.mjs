import * as T from '/three/three.module.js';
import {swimming} from '/js/pair-stroke.mjs';
import {components} from '../sets/pose.mjs';
import {worldPoints} from './contacts.mjs';
import {poseReader} from './swimmer.mjs';

// Batch the beads, mounts and ribbons by pose. The shader places vertices
// in body space. Each piece retains its own indices for swept contacts.
const readers=new Map();
function reader(worn,size,uniforms){
  const key=worn+size;
  if(!readers.has(key)){
    const g=new T.BufferGeometry(),xyz=new Float32Array(size);
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    const source='#define attribute in\nin vec3 position; out vec3 place;\n'+swimming+worn+
      '\nvoid main(){ownTime=swim.x;place=worn(position);gl_Position=vec4(place,1.);}';
    readers.set(key,{xyz,pose:poseReader(g,uniforms,source,[])});
  }
  return readers.get(key);
}

export function* wornParts(mounts){
  const groups=new Map();
  for(const part of mounts){
    const key=part.wearer.id+part.worn;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(part);
  }
  for(const group of groups.values()){
    const {wearer,uniforms,worn}=group[0];
    const size=group.reduce((n,p)=>n+3*p.ob.geometry.attributes.position.count,0);
    const run=reader(worn,size,uniforms);
    let offset=0;
    for(const p of group){
      const rest=p.toBody.clone();
      if(p.ob.isInstancedMesh){
        const instance=new T.Matrix4();
        p.ob.getMatrixAt(p.i,instance);
        rest.multiply(instance);
      }
      const points=worldPoints(components(p.ob.geometry.attributes.position),rest);
      run.xyz.set(points,offset);
      p.start=offset;
      offset+=points.length;
      p.end=offset;
      p.matrix.multiply(rest.invert());
    }
    const posed=run.pose(uniforms,1);
    for(const {ob,i,matrix,start,end} of group){
      const xyz=posed.subarray(start,end);
      yield {ob,i,matrix,pose:{wearer,box:new T.Box3().setFromArray(xyz),points:()=>xyz}};
    }
  }
}
