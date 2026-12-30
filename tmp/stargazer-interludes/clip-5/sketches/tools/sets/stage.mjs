// Snapshot of the modelling data for one set. A matrix always remains local
// to its parent. Repeated objects share their prototype in the editor.
import * as T from '/three/three.module.js';
import { components, swimmer, galaxy } from './pose.mjs';

function geometryBlocks(){
  const bytes=[], records=new Map();
  let total=0;
  function keep(buffer) {
    if(records.has(buffer))return records.get(buffer);
    const data=new Uint8Array(buffer.buffer,buffer.byteOffset,buffer.byteLength);
    const part=[total,data.length]; total+=data.length;
    bytes.push(data); records.set(buffer,part);
    return part;
  }
  function prepare(){
    const blob=new Blob(bytes), size=1024*1024*2;
    window.readStageBlock=async i=>{
      const item=blob.slice(i*size,(i+1)*size);
      return encode(item);
    };
    return {blocks:Math.ceil(total/size),bytes:total};
  }
  return {keep,prepare};
}

function encode(item) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(item);
    });
}

function describe(scene) {
  const counts=new Map();
  scene.traverseVisible(o=>{
    if(!o.geometry||o.name?.startsWith('Garden |'))return;
    const g=o.geometry, a=g.attributes;
    const label=[o.name||o.parent.name||'·',o.type,g.type,a.position?.count||0,
      Object.keys(a).join(','),o.material?.customProgramCacheKey?.()?.slice(0,26).split('\n')[0],
      o.count??''].join(' ');
    counts.set(label,(counts.get(label)??0)+1);
  });
  let mesh=0,copies=0,cost=0;
  const known=new Set();
  scene.traverseVisible(o=>{
    if(!o.geometry||o.name?.startsWith('Garden |'))return;
    copies+=o.isInstancedMesh?o.count:1;
    if(!known.has(o.geometry)){
      mesh++; known.add(o.geometry);
      cost+=o.geometry.attributes.position.count*32+4*(o.geometry.index?.count||0);
    }
  });
  return {list:['Summary '+mesh+' shapes '+copies+' copies '+Math.round(cost/1e6)+'MB',
    ...[...counts].map(([type,n])=>n+' × '+type)]};
}

async function dyes(uniforms,kind,keep,organs){
  if(!uniforms.organs || organs[kind])return;
  const file=await uniforms.organs.value.image.convertToBlob({type:'image/png'});
  organs[kind]=keep(new Uint8Array(await file.arrayBuffer()));
}

function finish(material) {
  const key=material.customProgramCacheKey?.()??'';
  const isCoating=key.startsWith('stuff ') || key.startsWith('painted ');
  const growth=key.endsWith('-lagoon');
  const young=key==='young-skin';
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
  if(growth || material.userData.faction || young || /^stuff [a-z]+$/.test(key))material.onBeforeCompile(shader);
  const u=shader.uniforms;
  const spec={name:material.name,kind:material.userData.faction||young?'organ':growth?'living':isCoating?key.split(' ')[1]:
    key==='glass'?'glass':material.type,
    faction:material.userData.faction,tint:u.organTint?.value.toArray(),young:u.child?.value,
    membraneTransmission:u.thicknessTint?.value,
    meters:u.stuffScale?.value,wear:u.stuffWear?.value,silt:u.stuffSilt?.value,
    base:material.color?.toArray(),light:material.emissive?.clone().multiplyScalar(material.emissiveIntensity).toArray(),
    rough:material.roughness,metal:material.metalness,opacity:material.opacity,
    transparent:material.transparent,side:material.side,vertexColors:material.vertexColors};
  if(growth)Object.assign(spec,{species:key.split('-')[0],root:u.rootTint.value.toArray(),
    tip:u.tipTint.value.toArray(),secondary:u.secondTint.value.toArray()});
  if(material.uniforms?.illumination)spec.beam=material.uniforms.illumination.value.toArray();
  return {spec,uniforms:u};
}

function lamp(object) {
  const {color,intensity,distance,angle,penumbra}=object;
  return {color:color.toArray(),power:intensity,distance,angle,penumbra,size:object.userData.size,
    aim:object.target?.getWorldPosition(new T.Vector3()).toArray(),ground:object.groundColor?.toArray()};
}

function extract(object,uniforms,keep) {
  const g=object.geometry, a=g.attributes;
  const data={};
  if(object.name==='Spiral stars'){
    const {centres,power,sizes}=galaxy(object);
    return {position:keep(centres),tint:keep(power),diameter:keep(sizes)};
  }
  if(a.bones&&a.held&&uniforms.bonesOf) {
    const {position,normal}=swimmer(object,uniforms);
    data.position=keep(position); data.normal=keep(normal);
    data.rest=keep(components(a.position,3));
    data.up=keep(components(a.normal,3));
  } else {
    data.position=keep(components(a.position,3));
    if(a.normal) data.normal=keep(components(a.normal,3));
  }
  for(const [key,width] of [['uv',2],['tint',3],['diameter',1],['color',3],['spectrum',3],['scaleOf',3]]) {
    if(a[key] && a[key].itemSize>=width)data[key]=keep(components(a[key],width));
  }
  if(object.userData.wave!==undefined){
    // The cloth is already in the basin. Transfer its clock, original optical
    // distance and the fraction of the pond crossed at each of its vertices.
    for(const attr of ['arrives','pathMetres','shoreRatio'])data[attr]=keep(components(a[attr],1));
  }
  if(a.life&&a.light){ data.life=keep(components(a.life,4));data.light=keep(components(a.light,4)); }
  if(g.index)data.index=keep(new Uint32Array(g.index.array));
  data.draw=[g.drawRange.start,Number.isFinite(g.drawRange.count)?g.drawRange.count:null];
  return data;
}

export async function transfer({scene,camera},inspect){
  if(inspect)return describe(scene);
  scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const {keep,prepare}=geometryBlocks();
  const lens={fov:camera.fov,aspect:camera.aspect,near:camera.near,far:camera.far,world:camera.matrixWorld.elements,
    focus:camera.userData.focus,aperture:camera.userData.aperture};
  const items=[], meshes=[], materials=[], organs={};
  const seen=new Map(), coatings=new Map();
  async function walk(o,parent,path){
    // Some meshes exist only after the vertex shader places their copies.
    // A set can supply static geometry for that instant, or omit a lens pass.
    if(typeof o.userData.onStage==='function'){
      o=await o.userData.onStage(o);
      if(!o)return;
    }
    if(o.name?.startsWith('Garden |') || !o.visible || o.isSprite || o.isCamera || (o.geometry&&!o.geometry.attributes.position))return;
    const item={type:o.type,name:o.name||o.userData.part,matrix:o.matrix.elements,parent,path};
    if(o.isLight)item.light=lamp(o);
    if(o.userData.firstLight){
      // Keep the computed photon densities projected by the actual spotlight.
      const {data,width,height}=o.map.image;
      item.light.caustic={width,height,rgba:keep(data)};
    }
    if(o.geometry) {
      const mat=Array.isArray(o.material)?o.material[0]:o.material;
      if(!mat?.visible||o.count===0)return;
      if(!coatings.has(mat)){
        const {spec,uniforms}=finish(mat);
        if(o.userData.wave!==undefined){
          spec.wave=o.userData.wave;
          for(const name of ['moment','stands','goes','power','melt','top','quiet','number']){
            spec[name]=mat.uniforms[name].value;
          }
        }
        await dyes(uniforms,spec.faction,keep,organs);
        coatings.set(mat,{id:materials.length,uniforms}); materials.push(spec);
      }
      const {id,uniforms}=coatings.get(mat);
      item.material=id;
      const key=o.geometry.attributes.bones?o:o.geometry;
      if(!seen.has(key)){
        seen.set(key,meshes.length);
        meshes.push(extract(o,uniforms,keep));
      }
      item.mesh=seen.get(key);
      if(o.isInstancedMesh){
        item.instances=keep(o.instanceMatrix.array.subarray(0,16*o.count));
        if(o.instanceColor)item.colors=keep(o.instanceColor.array);
      }
    }
    const idx=items.length;
    items.push(item);
    for(let i=0;i<o.children.length;i++)await walk(o.children[i],idx,path+'.'+i);
  }
  await walk(scene,-1,'s');
  const report={lens,items,meshes,materials,organs,back:scene.background?.isColor?scene.background.toArray():null,
    fog:scene.fog?.color.toArray(),density:scene.fog?.density};
  return {report,...prepare()};
}
