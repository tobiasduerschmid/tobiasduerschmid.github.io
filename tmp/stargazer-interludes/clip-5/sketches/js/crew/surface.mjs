// One deformable surface for the skin, mouth and both eyes. Its positions
// can also be inspected numerically without a texture or graphics context.
import * as T from '/three/three.module.js';
import {scattering} from './transport.mjs';
import {vertexNormals} from './normals.mjs';
import {deform} from './anatomy.mjs';
import {markLids} from '../film-crew-margin.mjs';
import {sophiaRelief} from './sophia-relief.mjs';

export function face(meta,buf,materials){
  const f32=p=>new Float32Array(buf,...p),u16=p=>new Uint16Array(buf,...p);
  const rest=f32(meta.position),posed=rest.slice();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(posed.slice(),3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('rest',new T.BufferAttribute(rest,3));
  geo.setAttribute('uv',new T.BufferAttribute(f32(meta.uv),2));
  geo.setAttribute('features',new T.BufferAttribute(f32(meta.tint),4));
  if(meta.pinna)geo.setAttribute('pinna',new T.BufferAttribute(f32(meta.pinna),1));
  if(meta.cartilage)geo.setAttribute('cartilage',new T.BufferAttribute(f32(meta.cartilage),2));
  if(meta.turning)geo.setAttribute('turning',new T.BufferAttribute(f32(meta.turning),3));
  // The baked skin map's chart places, one vec4 per point (see skin-map.mjs).
  if(materials.chart)geo.setAttribute('chart',new T.BufferAttribute(materials.chart,4));
  for(const name of ['reverse','complexionBase','albedoStops']){
    if(meta[name])geo.setAttribute(name,new T.BufferAttribute(f32(meta[name]),3));
  }
  const list=[],indices=[],base=f32(meta.skin),weights=new Float32Array(base.length/4*6);
  for(let i=0;i<rest.length/3;i++){
    for(let k=0;k<4;k++)weights[i*6+k]=base[i*4+k];
  }
  for(const [slot,block] of Object.entries(meta.components)){
    const faces=u16(block);
    geo.addGroup(indices.length,faces.length,list.length);
    for(const i of faces){
      indices.push(i);
      if(slot==='3'||slot==='4'){
        weights.fill(0,i*6,i*6+4);
        weights[i*6+(slot==='4'?4:5)]=1;
      }
    }
    list.push(materials[slot]);
  }
  geo.setIndex(indices);
  markLids(geo,meta);
  geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(rest.length),3).setUsage(T.DynamicDrawUsage));
  vertexNormals(geo);
  geo.setAttribute('bindNormal',geo.attributes.normal.clone());
  const shapes=Object.entries(meta.shapes).map(([control,[idx,delta]])=>
    ({control,pair:control.startsWith('blink.')?control.slice(6):null,
      indices:ArrayBuffer.isView(idx)?idx:u16(idx),delta:ArrayBuffer.isView(delta)?delta:new Int16Array(buf,...delta)}));
  const spread=scattering(geo,u16(meta.components[0]),meta.teeth[0]);
  const mesh=new T.Mesh(geo,list);
  mesh.frustumCulled=false;
  // How the rest shape moved after the hair was grown on it (crew/form.mjs).
  mesh.userData.sinceHair=meta.sinceHair;
  mesh.userData.sinceStrands=meta.sinceStrands;
  mesh.name=meta.name+' • Head';
  const relief=sophiaRelief(meta,geo.attributes);
  function finish(pose,frames,action){
    relief?.(pose,frames[3],action?.lids);
    vertexNormals(geo);
    spread();
  }
  function sculpt(pose,frames){
    posed.set(rest);
    // Roll over the globe between the two sculpted endpoints, including
    // numeric pose queries made without a renderer or a performance track.
    const blink=T.MathUtils.clamp(pose.blink??0,0,1);
    const arc=4*blink*(1-blink);
    for(const {control,pair,indices,delta} of shapes){
      const value=pair?blink*(pose[pair]??0):pose[control]??0;
      const gain=(control==='lidArc'?arc:value)*.000001;
      if(Math.abs(gain)<1.e-10)continue;
      for(let j=0;j<indices.length;j++){
        const a=3*indices[j],b=j*3;
        posed[a]+=gain*delta[b];
        posed[a+1]+=gain*delta[b+1];
        posed[a+2]+=gain*delta[b+2];
      }
    }
    deform(geo.attributes.position,posed,weights,frames,6);
    pose.shoulders?.(geo.attributes.position,posed);
  }
  return {mesh,finish,sculpt,update(pose,frames){
    sculpt(pose,frames);
    finish(pose,frames);
  }};
}
