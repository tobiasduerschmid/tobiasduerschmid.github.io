// In the realtime house the instrument maker batches the different moulds
// in one draw. Keep one copy per actual mould, plus each pearl's placement.
import * as T from '/three/three.module.js';
import {transfer} from './stage.mjs';

function mould(batch,id){
  const src=batch.geometry;
  const {vertexStart,vertexCount,indexStart,indexCount}=batch.getGeometryRangeAt(id);
  const g=new T.BufferGeometry();
  for(const name of ['position','normal','uv','color']){
    const a=src.attributes[name];
    if(!a)continue;
    const n=a.itemSize,values=a.array.slice(vertexStart*n,(vertexStart+vertexCount)*n);
    g.setAttribute(name,new T.BufferAttribute(values,n,a.normalized));
  }
  if(src.index){
    const ids=src.index.array.slice(indexStart,indexStart+indexCount).map(i=>i-vertexStart);
    if(Math.max(...ids.subarray(0,10000))>=vertexCount)throw Error('Invalid batch range '+id);
    g.setIndex(new T.BufferAttribute(ids,1));
  }
  return g;
}

function units(batch,parent){
  const groups=new Map();
  for(let i=0;i<batch.instanceCount;i++){
    if(!batch.getVisibleAt(i))continue;
    const id=batch.getGeometryIdAt(i);
    if(!groups.has(id))groups.set(id,[]);
    const m=new T.Matrix4();
    batch.getMatrixAt(i,m);
    groups.get(id).push(m);
  }
  for(const [id,positions] of groups){
    const part=new T.InstancedMesh(mould(batch,id),batch.material,positions.length);
    part.name='Timekeeper · '+id;
    part.applyMatrix4(batch.matrixWorld);
    for(const [i,pose] of positions.entries())part.setMatrixAt(i,pose);
    parent.add(part);
  }
}

export async function nursery(set){
  const house=set.scene.getObjectByName('rings-stand').parent;
  house.updateMatrixWorld(true);
  const root=new T.Group();
  root.name='Night watch';
  house.traverseVisible(part=>{
    if(part.isBatchedMesh)units(part,root);
  });
  if(!root.children.length)throw Error('No instruments found');
  const result=await transfer({scene:root,camera:set.camera},false);
  return {...result,moving:{blocks:0,bytes:0,parts:[]}};
}
