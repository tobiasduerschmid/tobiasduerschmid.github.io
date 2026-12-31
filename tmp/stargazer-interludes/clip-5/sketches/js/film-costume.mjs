// The full MetaHuman body and the individual garments in their fitted arm pose.
// Every triangle and material comes from the editable cast files in film/blender.
import * as T from '/three/three.module.js';
import {vertexNormals} from './crew/normals.mjs';
import { deform } from './crew/anatomy.mjs';
import { pressure, fitting } from './film-collar.mjs';
import { fabric, finish, releaseFabric } from './film-fabric.mjs';
import { defaultLibrary } from './crew/library.mjs';

const cast=new Set(['sophia','mara','malik','captain']);

async function read(url,method){
  const reply=await fetch(url);
  if(!reply.ok)throw new Error('Missing costume asset '+url+' ('+reply.status+')');
  return reply[method]();
}

function geometry(points,indices){
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.BufferAttribute(points,3));
  mesh.setIndex(new T.BufferAttribute(indices,1));
  mesh.computeVertexNormals();
  return mesh;
}

function garment(part,bytes,master,light,fabrics,key,skin){
  const raw=new Uint16Array(bytes,...part.position);
  const points=new Float32Array(raw.length);
  for(let i=0;i<points.length;i++)points[i]=part.origin[i%3]+raw[i]*part.scale[i%3];
  const cloth=geometry(points,new Uint16Array(bytes,...part.triangles));
  const contact=part.ambient?new Uint8Array(bytes,...part.ambient):new Uint8Array(raw.length/3).fill(255);
  cloth.setAttribute('contact',new T.BufferAttribute(contact,1,true));
  cloth.setAttribute('cut',new T.BufferAttribute(points.slice(),3));
  const mesh=new T.Mesh(cloth,finish(part,master,light,fabrics.tile,key,skin,fabrics.yarn));
  if(part.collar)mesh.userData.fold=fitting(part.collar,bytes,cloth.attributes.cut.array);
  mesh.name=part.name;
  return mesh;
}

// The neck itself belongs to the head. All four current FBXs end the body
// at the shoulders. Retain any non-root influences if a future cut reaches higher.
function movingSkin(mesh,rest,meta,bytes){
  const ids=new Uint16Array(bytes,...meta.moving);
  if(!ids.length)return null;
  const target=mesh.attributes.position;
  target.setUsage(T.DynamicDrawUsage);
  const weights=new Float32Array(bytes,...meta.skin);
  const points=new Float32Array(3*ids.length);
  for(let j=0;j<ids.length;j++)points.set(rest.subarray(3*ids[j],3*ids[j]+3),3*j);
  const animated=new T.BufferAttribute(points.slice(),3);
  return frames=>{
    deform(animated,points,weights,frames);
    for(let j=0;j<ids.length;j++){
      target.setXYZ(ids[j],animated.getX(j),animated.getY(j),animated.getZ(j));
    }
    target.needsUpdate=true;
    vertexNormals(mesh);
  };
}

function body(meta,bytes,skin){
  const rest=new Float32Array(bytes,...meta.position);
  const raw=new Uint16Array(bytes,...meta.uv);
  const uv=new Float32Array(raw.length);
  const count=rest.length/3;
  const features=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    features[i*4+1]=1;
    uv[i*2]=1+raw[i*2]/65535;
    uv[i*2+1]=raw[i*2+1]/65535;
  }
  const geometry3D=geometry(rest.slice(),new Uint16Array(bytes,...meta.triangles));
  geometry3D.setAttribute('rest',new T.BufferAttribute(rest,3));
  // Keep the same rest-space epidermis through the head/body join.
  geometry3D.setAttribute('bindNormal',geometry3D.attributes.normal.clone());
  geometry3D.setAttribute('uv',new T.BufferAttribute(uv,2));
  geometry3D.setAttribute('features',new T.BufferAttribute(features,4));
  const mesh=new T.Mesh(geometry3D,skin);
  mesh.name='MetaHuman body';
  return {mesh,move:movingSkin(geometry3D,rest,meta,bytes)};
}

export async function costume(key,{master=false,light,skin,seated=false,assets=defaultLibrary}={}){
  if(!cast.has(key))throw new Error('Unknown costume for '+key);
  // &wardrobe=/assets/clip5/costumes/trial/ shows staged costume packets before they are installed.
  const staged=new URLSearchParams(globalThis.location?.search??'').get('wardrobe');
  const path=staged?staged.replace(/\/?$/,'/')+(seated?'seated/':'')+key:assets.costume(key,seated);
  const textile=light?fabric(assets):null;
  let yarn,pattern;
  const dispose=()=>{
    if(yarn)releaseFabric(yarn,assets,pattern);
    if(textile)releaseFabric(textile,assets);
  };
  try{
    const [meta,bytes,tile]=await Promise.all([
      read(path+'.json','json'),read(path+'.bin','arrayBuffer'),textile
    ]);
    // Earlier cast libraries have just the broad dye and wear tile.
    pattern=meta.yarns;
    if(pattern&&light)yarn=fabric(assets,pattern);
    const fabrics={tile,yarn:await yarn};
    const group=outfit(key,meta,bytes,{master,light,skin,seated,fabrics});
    group.userData.assets=assets;
    let held=true;
    group.userData.dispose=()=>{
      if(held)dispose();
      held=false;
    };
    return group;
  }catch(error){
    dispose();
    throw error;
  }
}

// The neutral performer has no shoulder bias. When a dressed character
// relaxes, the clavicles also affect the upper side of the FBX seam.
export function standingShoulders([indices,shift],bytes){
  const ids=new Uint16Array(bytes,...indices);
  const offsets=new Float32Array(bytes,...shift);
  return position=>{
    const target=position.array;
    for(let i=0;i<ids.length;i++){
      const a=3*ids[i],b=3*i;
      target[a]+=offsets[b];
      target[a+1]+=offsets[b+1];
      target[a+2]+=offsets[b+2];
    }
    position.needsUpdate=true;
  };
}

function outfit(key,meta,bytes,{master,light,skin,seated,fabrics}){
  const group=new T.Group();
  group.name=meta.name+' • Uniform';
  if(seated)group.userData.seating=meta.seating;
  const material=skin||new T.MeshStandardMaterial({color:new T.Color(...meta.tone),roughness:.52});
  const {mesh,move}=body(meta.body,bytes,material);
  const uniforms=meta.wardrobe.map(part=>garment(part,bytes,master,light,fabrics,key,skin));
  group.add(mesh,...uniforms);
  const collar=meta.roll?pressure(meta.roll):null;
  const lip=skin?.uniforms?.collarEdge?.value;
  const height=lip?.x;
  const standing=meta.standing&&standingShoulders(meta.standing,bytes);
  group.userData.pose=(frames,pose)=>{
    if(standing&&pose&&!pose.torso)pose.shoulders??=standing;
    if(move)move(frames);
    if(collar){
      const amount=collar(frames);
      group.userData.press=amount;
      if(lip)lip.x=height-amount*(meta.roll[2]??0);
      if(!group.userData.torso)for(const layer of uniforms){
        const {geometry,userData}=layer;
        if(!userData.fold?.standing(geometry.attributes.position.array,amount))continue;
        geometry.attributes.position.needsUpdate=true;
        vertexNormals(geometry);
      }
    }
    if(light)for(const part of uniforms){
      const fields=part.material.uniforms;
      (fields.warmth??fields.power).value=light.power;
      if(fields.star)fields.star.value=light.star??1;
      fields.ambient.value=light.ambient??1;
      fields.practical.value=light.practical??1;
    }
  };
  return group;
}
