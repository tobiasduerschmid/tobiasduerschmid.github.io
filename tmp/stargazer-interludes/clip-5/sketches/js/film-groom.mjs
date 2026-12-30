// The same cast-space guide files drive editable Blender curves. Place the
// returned group under the posed head multiplied by its inverse rest matrix.
import * as T from '/three/three.module.js';
import {defaultLibrary} from './crew/library.mjs';
import {coatFor} from './film-facial-fibres.mjs';
import {strands} from './film-groom-strands.mjs';
import {dressingLight,keratin,windowLight} from './film-groom-light.mjs';
import {attachedToSkin} from './film-groom-binding.mjs';

const cast=new Set(['sophia','mara','malik','captain']);

function coating(data,part,uniforms){
  const [color,roughness,metalness,power]=part.finish==='Hair'
    ? [data.keyColor,.72,.0,.0] : data.finishes[part.finish];
  const colour=new T.Color(...color);
  const mat=new T.MeshStandardMaterial({
    color:colour, roughness, metalness, emissive:colour, emissiveIntensity:power,
    side:T.DoubleSide,flatShading:!part.smooth
  });
  mat.name=part.finish;
  if(part.finish!=='Hair')mat.onBeforeCompile=shader=>windowLight(shader,uniforms);
  return mat;
}

function fit(meta,part,buffer,materials,uniforms){
  const raw=new Uint16Array(buffer,part.xyz,part.n*3);
  const p=new Float32Array(raw.length);
  const [x,y,z]=meta.origin,d=meta.step;
  for(let i=0;i<p.length;i+=3){
    p[i]=x+d*raw[i];
    p[i+1]=z+d*raw[i+2];
    p[i+2]=-y-d*raw[i+1];
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(p,3));
  geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer,part.index,part.count).slice(),1));
  geo.computeVertexNormals();
  if(!materials.has(part.finish))materials.set(part.finish,coating(meta,part,uniforms));
  const obj=new T.Mesh(geo,materials.get(part.finish));
  obj.name=part.name+' • '+part.finish;
  return obj;
}

async function read(path,mode){
  const res=await fetch(path);
  if(!res.ok)throw new Error('Cannot load groom '+path+' ('+res.status+')');
  return res[mode]();
}

export async function groom(key,{master=false,light}={},assets=defaultLibrary){
  if(!cast.has(key))throw new Error('No groom for '+key);
  const stem=assets.groom(key,master);
  const [meta,bytes]=await Promise.all([read(stem+'.json','json'),read(stem+'.bin','arrayBuffer')]);
  if(meta.key!==key||meta.live===!!master)throw new Error('Inconsistent groom for '+key);
  const group=new T.Group();
  group.name='Groom • '+key;
  group.userData.keyColor=new T.Color(...meta.keyColor);
  const {uniforms,dim}=dressingLight(light||{lamp:new T.Vector3(.46,1.51,.46),power:.8},meta.origin);
  const hair=keratin(uniforms,key);
  const beard=keratin(uniforms,key,true);
  const coats={hair,beard};
  group.userData.dim=dim;
  const materials=new Map();
  const skin=attachedToSkin();
  group.userData.express=skin.express;
  function add(obj,record){
    skin.bind(obj,record,bytes);
    group.add(obj);
  }
  for(const part of meta.hardware)add(fit(meta,part,bytes,materials,uniforms),part);
  for(const lock of meta.locks){
    const material=coatFor(lock,coats,uniforms);
    add(strands(meta,lock,bytes,material),lock);
  }
  return group;
}
