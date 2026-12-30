// Use the same sparse bone weights as the deformed uniform, with the
// original controls named by Blender. The carry has its own palette.
import {humanParts} from './skin.mjs';
import {surface} from './surface.mjs';
import {worldPoints} from './contacts.mjs';

const tracks=new Map(), groups=new WeakMap();

async function load(id,assets) {
  const file=assets.motion(id==='carry'?id:id+'-hands');
  const [meta,bytes]=await Promise.all(['.json','.bin'].map(async extension=>{
    const response=await fetch(file+extension);
    if(!response.ok)throw Error('Missing crew animation '+id);
    return extension==='.json'?response.json():response.arrayBuffer();
  }));
  return {meta,bytes};
}

export function crewOwner(clothes) {
  let station=clothes.parent;
  while(station&&!station.name.endsWith(' • Chair'))station=station.parent;
  if(!station)throw Error('Missing station for '+clothes.name);
  return station.name.split(' • ')[0];
}

export async function crew(clothes,frame,palettes,owner=crewOwner(clothes)) {
  const key=frame.number===75&&owner==='sophia'?'carry':owner;
  if(!tracks.has(key))tracks.set(key,load(key,clothes.userData.assets));
  const {meta,bytes}=await tracks.get(key);
  const names=palettes[key];
  if(!names || meta.stride!==12*(names.length+1))throw Error('Missing joint names for '+key);
  const surfaces=[];
  for (const mesh of clothes.children) {
    if(!mesh.isMesh||!mesh.visible)continue;
    const g=mesh.geometry;
    let variants=groups.get(g);
    if(!variants)groups.set(g,variants=new Map());
    if(!variants.has(key)) {
      const part=meta.parts.find(part=>part.name===mesh.name);
      variants.set(key,humanParts(g,part,bytes,names));
    }
    const xyz=worldPoints(g.attributes.position.array,mesh.matrixWorld);
    for(const {part,shape} of variants.get(key))surfaces.push({
      ...surface(shape,xyz),part,owner,skin:mesh,key:'suit '+mesh.id+' '+part,
      label:owner+' '+mesh.name+' '+part,limb:part!=='trunk'
    });
  }
  return surfaces;
}
