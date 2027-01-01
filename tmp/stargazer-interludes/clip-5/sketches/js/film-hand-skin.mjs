// Armatures use the same seated geometry and vertex IDs in every shot.
import * as T from '/three/three.module.js';

import {vertexNormals} from './crew/normals.mjs';
import {defaultLibrary} from './crew/library.mjs';

// A staged take can be looked at before it replaces the installed one:
// &takes=/assets/clip5/costumes/trial/ reads <name>.json and .bin from that folder.
const staged=new URLSearchParams(globalThis.location?.search??'').get('takes');

export async function motion(name,assets=defaultLibrary){
  const trial=staged&&name.endsWith('-hands')&&staged.replace(/\/?$/,'/')+name;
  const path=trial||assets.motion(name);
  return Promise.all([read(path,'.json','json'),read(path,'.bin','arrayBuffer')]);
}

async function read(path,extension,method){
  const reply=await fetch(path+extension);
  if(!reply.ok)throw new Error('Missing seated performance '+reply.status);
  return reply[method]();
}

export function sample(block,stride,i,weight,result){
  const k=stride*i;
  for(let n=0;n<stride;n++)result[n]=block[k+n]*(1-weight)+block[k+stride+n]*weight;
}

// Sparse weights preserve the separate twist bones and all fifteen articulated
// finger joints. Swap only the moving geometry, retaining the actor's materials.
function sleeve(geometry,ids){
  const covered=new Uint8Array(geometry.attributes.position.count);
  for(const i of ids)covered[i]=1;
  const faces=geometry.index.array,visible=[];
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i],b=faces[i+1],c=faces[i+2];
    if(!covered[a]&&!covered[b]&&!covered[c])visible.push(a,b,c);
  }
  geometry.setIndex(visible);
}

export function part(clothes,meta,bytes,covered){
  const mesh=clothes.getObjectByName(meta.name);
  const original=mesh.geometry,posed=original.clone();
  if(meta.name==='MetaHuman body'&&covered)sleeve(posed,new Uint16Array(bytes,...covered));
  const joint=new Uint8Array(bytes,...meta.joints);
  // A refitted garment must start from the same cut in every seated take.
  // The motion packet can contain just a subset of the garment's vertices.
  const cut=mesh.userData.recut;
  const ids=new Uint16Array(bytes,...meta.index);
  const base=cut?new Float32Array(ids.length*3):new Float32Array(bytes,...meta.rest);
  if(cut)for(let i=0;i<ids.length;i++){
    const start=ids[i]*3;
    base.set(cut.array.subarray(start,start+3),3*i);
  }
  const weights=new Float32Array(bytes,...meta.weights);
  const offsets=new Uint32Array(bytes,...meta.offsets);
  const fold=mesh.userData.fold?.seated(ids,base);
  const rest=fold?base.slice():base;
  const output=posed.attributes.position.setUsage(T.DynamicDrawUsage);
  const cull=mesh.frustumCulled;
  posed.attributes.normal.setUsage(T.DynamicDrawUsage);
  return {
    deform(palette){
      if(fold)fold(rest,clothes.userData.press??0);
      mesh.frustumCulled=false;
      mesh.geometry=posed;
      for(let n=0;n<ids.length;n++){
        const x=rest[3*n],y=rest[3*n+1],z=rest[3*n+2];
        let px=0,py=0,pz=0;
        for(let j=offsets[n];j<offsets[n+1];j++){
          const k=joint[j]*12,w=weights[j];
          px+=w*(palette[k]*x+palette[k+1]*y+palette[k+2]*z+palette[k+3]);
          py+=w*(palette[k+4]*x+palette[k+5]*y+palette[k+6]*z+palette[k+7]);
          pz+=w*(palette[k+8]*x+palette[k+9]*y+palette[k+10]*z+palette[k+11]);
        }
        output.setXYZ(ids[n],px,py,pz);
      }
      output.needsUpdate=true;
      vertexNormals(posed);
    },
    reset(){
      if(mesh.geometry!==posed)return;
      mesh.geometry=original;
      mesh.frustumCulled=cull;
    },
    dispose(){posed.dispose();}
  };
}
