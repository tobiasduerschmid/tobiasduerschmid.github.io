// Both heads without a page: heads() gives the shared one and the own one of a person, both posed with the same numbers.
import {readFileSync} from 'node:fs';
import '../../../../sketches/tools/sets/lounge/modules.mjs';
export const T=await import('/three/three.module.js');
const S=new URL('../../../../sketches/',import.meta.url),F=new URL('assets/clip5/faces/',S);
const buffer=u=>{const b=readFileSync(u);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
globalThis.fetch=async u=>({ok:true,json:async()=>JSON.parse(readFileSync(new URL(u))),arrayBuffer:async()=>buffer(new URL(u))});
const {face}=await import('../../../../sketches/js/crew/surface.mjs'),{reform}=await import('../../../../sketches/js/crew/form.mjs');
const {Rig}=await import('../../../../sketches/js/rig/rig.mjs'),{drive}=await import('../../../../sketches/js/rig/face.mjs');
export const {articulate}=await import('../../../../sketches/js/crew/anatomy.mjs');
export const {followLids,restPose}=await import('../../../../sketches/js/crew/acting.mjs');
export const {restingExpression,portraitGaze}=await import('../../../../sketches/js/crew/portraits.mjs');
export async function heads(key='sophia'){
  const make=async()=>{const meta=JSON.parse(readFileSync(new URL(key+'.json',F))),buf=buffer(new URL(key+'.bin',F));await reform(key,meta,buf,{face:f=>new URL(f,F).href});return {meta,buf};};
  const a=await make(),b=await make(),mat=()=>new T.MeshBasicMaterial();
  const shared=face(a.meta,a.buf,[mat(),mat(),,mat(),mat()]),own=drive(face(b.meta,b.buf,[mat(),mat(),,mat(),mat()]),b.meta,b.buf,new Rig(JSON.parse(readFileSync(new URL('rig/'+key+'.json',F))),buffer(new URL('rig/'+key+'.bin',F))));
  const pose=(head,meta,p)=>{const q=restPose({...p});if(p.follow!==false)followLids(q);const frames=articulate(meta,q);head.update(q,frames);return {p:head.mesh.geometry.attributes.position.array.slice(),frames};};
  return {meta:a.meta,rest:shared.mesh.geometry.attributes.rest.array,rig:own.rig,head:own,shared:p=>pose(shared,a.meta,p),own:p=>pose(own,b.meta,p)};
}
