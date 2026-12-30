// Split a skinned mesh by its actual rig weights. Keep triangle topology
// across poses. Every vertex (including webbing) belongs to a region.
import {topology} from './surface.mjs';

export function partition(index,regions) {
  const parts=new Map();
  for (let i=0;i<index.length;i+=3) {
    const a=index[i], b=index[i+1], c=index[i+2];
    const owner=regions[b]===regions[c]?regions[b]:regions[a];
    if (!owner) throw Error('Unclassified skin triangle at '+i);
    if (!parts.has(owner)) parts.set(owner,[]);
    parts.get(owner).push(a,b,c);
  }
  return [...parts].map(([part,ids])=>({part,shape:topology(ids)}));
}

function strongest(bones,held,at){
  const regions=[];
  for (let i=0;i<bones.count;i++) {
    let weight=-1, bone;
    for (let j=0;j<4;j++) {
      const w=held.getComponent(i,j);
      if (w>weight) {
        weight=w;
        bone=Math.round(bones.getComponent(i,j)*(bones.normalized?255:1));
      }
    }
    regions.push(at(bone,i));
  }
  return regions;
}

export function swimmerParts(g) {
  const {bones,held,position}=g.attributes;
  return partition(g.index.array,strongest(bones,held,(bone,i)=>{
    const link=bone%25, side=bone>=25?'L':'R';
    if(link)return side+(link<3?' upper arm':link<5?' forearm':link<7?' palm':' digit '+Math.floor((link-7)/3));
    // The wings and tail flex in the shader without individual bones.
    // Classify them before the motion of the tail and the stroke.
    const x=position.getX(i),z=position.getZ(i);
    return Math.abs(x)>.16?(x<0?'L wing':'R wing'):z>.70?'tail':'trunk';
  }));
}

// A conventional Three.js rig can map its own bone names to limb
// regions. Everything else still belongs to the body and can be hit.
const rigged=new WeakMap();
export function skinnedParts(mesh){
  const {geometry:g,skeleton,userData:{contactRegions:map}}=mesh;
  const old=rigged.get(mesh);
  if(old?.g===g&&old.skeleton===skeleton&&old.map===map)return old.parts;
  const {skinIndex,skinWeight}=g.attributes;
  const regions=strongest(skinIndex,skinWeight,i=>map[skeleton.bones[i].name]??'trunk');
  const parts=partition(g.index?.array??regions.map((_,i)=>i),regions);
  if(!parts.some(p=>p.part!=='trunk'))throw Error('No mapped limb on '+mesh.name);
  rigged.set(mesh,{g,skeleton,map,parts});
  return parts;
}

function region(bone){
  const [part]=bone.split('_'), side=bone.endsWith('_l')?'L':'R';
  if (part==='upperarm') return side+' upper arm';
  if (part==='lowerarm') return side+' forearm';
  if (part==='hand') return side+' palm';
  if (['pinky','ring','middle','index','thumb'].includes(part)) return side+' digit '+part;
  if (['thigh','calf','foot'].includes(part)) return side+' '+part;
  return 'trunk';
}

export function humanParts(g,record,bytes,names) {
  const regions=Array(g.attributes.position.count).fill('trunk');
  if (record) {
    const indices=new Uint16Array(bytes,...record.index);
    const weights=new Float32Array(bytes,...record.weights);
    const joints=new Uint8Array(bytes,...record.joints);
    const offsets=new Uint32Array(bytes,...record.offsets);
    const labels=['trunk',...names.map(region)];
    for(let n=0;n<indices.length;n++){
      let peak=offsets[n];
      for(let j=peak+1;j<offsets[n+1];j++) if(weights[j]>weights[peak])peak=j;
      regions[indices[n]]=labels[joints[peak]];
    }
  }
  return partition(g.index.array,regions);
}
