import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {bitmap} from './assets.mjs';
export const tau=Math.PI*2;
export const vector=(...xyz)=>new T.Vector3(...xyz);
export const metal=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.39,metalness:.44,...options});
export const lit=(color,brightness=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(brightness)});
export function place(parent,geometry,material,at=[0,0,0]){
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(...at); parent.add(mesh);
  return mesh;
}
export function inGroup(parent, at=[0,0,0]){
  const group=new T.Group();
  group.position.set(...at); parent.add(group);
  return group;
}
export function copies(parent,geometry,material,count,setPose) {
  const all=new T.InstancedMesh(geometry,material,count);
  const pose=new T.Object3D();
  for (let i=0;i<count;i++) {
    setPose(pose,i,all);
    pose.updateMatrix();
    all.setMatrixAt(i,pose.matrix);
  }
  parent.add(all);
  return all;
}
export async function materialOf(name,repeat=1) {
  const map=await bitmap((fileRoot + '../')+name+'.webp',{color:true});
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(repeat,repeat);
  map.anisotropy=4;
  return map;
}
export function view(camera,at,target,roll=0){
  camera.position.set(...at);
  camera.lookAt(...target);
  camera.userData.focus=camera.position.distanceTo(vector(...target));
  camera.rotateZ(roll);
}
