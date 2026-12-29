// New geometry for the cutting and its descendants. Architecture and the
// crowds' skin remain linked to the native sets for 14, 22 and 26.
import * as T from '/three/three.module.js';
import {forest} from '/js/film-seagrass.mjs';
import {find} from './cast.mjs';
import {components} from './pose.mjs';

function mesh(body,keep){
  const {attributes:a,index}=body.geometry;
  const out={name:body.name,matrix:body.matrix.elements.slice(),position:keep(components(a.position,3))};
  for(const attr of ['normal','uv','color','diameter','tint','boundary']){
    if(a[attr])out[attr]=keep(components(a[attr]));
  }
  if(index)out.index=keep(new Uint32Array(index.array));
  if(body.isInstancedMesh){
    out.instances=keep(body.instanceMatrix.array);
    if(body.instanceColor)out.colors=keep(body.instanceColor.array);
  }
  return out;
}

function light(body,path){
  const {color,intensity,distance,angle,penumbra}=body;
  return {path,type:body.type,name:body.name,matrix:body.matrix.elements.slice(),
    light:{color:color.toArray(),power:intensity,distance,angle,penumbra,size:body.userData.size,
      aim:body.target?.getWorldPosition(new T.Vector3()).toArray(),ground:body.groundColor?.toArray()}};
}

export function models(scene,key,keep){
  const lamps=scene.children.flatMap((o,i)=>o.isLight?[light(o,'s.'+i)]:[]);
  const model={lamps};
  if(key==='19'){
    const cutting=find(scene,'s.42');
    if(cutting.name!=='A cutting from home')throw Error('Cutting moved in scene tree');
    const meadow=new T.Scene();
    forest(meadow)(6.);
    meadow.updateMatrixWorld(true);
    model.sprig=cutting.children.map(o=>mesh(o,keep));
    model.forest=meadow.children.map(o=>mesh(o,keep));
  }
  if(key==='23'){
    model.particles=mesh(find(scene,'s.5'),keep);
    const visit=find(scene,'s.8');
    model.disc=mesh(visit.children[0],keep);
    model.beacon=mesh(visit.children.at(-1),keep);
  }
  const water=scene.children.find(o=>['Still water','Open water'].includes(o.name));
  if(water){
    const {spring,crossings}=water.material.uniforms;
    model.water={source:spring.value.toArray(),contacts:Array.from(crossings.value),
      path:'s.'+scene.children.indexOf(water)};
  }
  return model;
}
