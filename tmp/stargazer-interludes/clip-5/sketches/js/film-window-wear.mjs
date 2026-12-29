// Every fastening opens at the nape. The membranes and shoots turn with
// the animal, independent of the camera, and are genuine two-sided surfaces.
import * as T from '/three/three.module.js';
import {grow,form,oval,put,skin,vec,tau} from './film-forms.mjs';

function body(root,name,at){
  const group=put(root,new T.Group(),at);
  group.name=name;
  return group;
}

const gilt=new T.MeshStandardMaterial({color:0xf8c468,roughness:.29,metalness:.64,
  emissive:0xe69324,emissiveIntensity:.44});
const paper=new T.MeshStandardMaterial({color:0xcd7826,roughness:.49,metalness:.28,
  emissive:0x9e4208,emissiveIntensity:.51,side:T.DoubleSide});

function fan(root,{fold=.94,level=2}){
  const stalk=body(root,'Signal fan',[0,-.072,-.59]);
  const bright=new T.MeshStandardMaterial({color:0xffe6c0,roughness:.21,emissive:0xffbb42,emissiveIntensity:2.51});
  // The gold sheet is folded twice at each rib. The crown points away from
  // the dorsal surface, leaving the head silhouetted against it.
  function leaf(s,t){
    const a=(s-.5)*2.46*fold;
    const waves=Math.cos(16*tau*s);
    const w=.016+.466*t+.021*t*waves;
    return [w*Math.sin(a),-.26*w+(.013+.009*t)*waves*t,-w*Math.cos(a)];
  }
  const near=level===2;
  const pleats=form(stalk,skin(near?128:64,near?17:5,leaf),paper);
  pleats.name='Golden folds';
  const ends=[];
  for(let i=0;i<=16;i++){
    const ray=Array.from({length:6},(_,j)=>leaf(i/16,j*.208));
    if(near||i%2===0)grow(stalk,gilt,ray,u=>.0049-.0036*u,{steps:near?9:4,sides:near?7:4}).name='Signal rib';
    if(i%2===0)ends.push(ray.at(-1));
  }
  const tips=new T.InstancedMesh(new T.SphereGeometry(.0074,near?14:7,near?10:4),bright,ends.length);
  tips.name='Amber at the ends of the ribs';
  for(const [i,at] of ends.entries())tips.setMatrixAt(i,new T.Matrix4().makeTranslation(...at));
  stalk.add(tips);
  if(near)for(const side of [-1,1]){
    const fork=[[0,0,0],[side*.063,.031,.004],[side*.097,.098,.008],[side*.078,.165,.02],[0,.196,.024]];
    grow(stalk,gilt,fork,u=>.006+.005*u,{steps:22,sides:8}).name='Fan clasp';
  }
  oval(stalk,gilt,[0,0,0],[.043,.027,.031],14).name='Anchor';
  return {fold:stalk,animate(t,surge){
    stalk.rotation.x=.02*Math.sin(.92*t);
    bright.emissiveIntensity=2.44+5.89*surge+.21*Math.sin(1.24*t);
    stalk.rotation.z=.031*Math.sin(1.19*t);
  }};
}

const crystal=new T.MeshPhysicalMaterial({color:0x876abe,metalness:.29,roughness:.16,
  clearcoat:.86,clearcoatRoughness:.088,emissive:0x6e2fb1,emissiveIntensity:.54});
const spark=new T.MeshStandardMaterial({color:0xd4d1ff,roughness:.19,metalness:.32,emissive:0x6851f2,emissiveIntensity:1.9});

function diadem(root){
  const neck=body(root,'The six-sided frame',[0,.036,-.709]);
  const frame=(i,s=1)=>{const a=tau*i/6;return [.205*s*Math.sin(a),-.073+.134*Math.cos(a),-.204*s*Math.cos(a)];};
  for(let i=0;i<6;i++){
    for(const radius of [1,.90]){
      const beam=[frame(i,radius),frame(i+1,radius)];
      grow(neck,crystal,beam,radius===1?.0093:.0037,{steps:3,sides:6}).name='Prism';
    }
    const place=frame(i);
    const cut=put(neck,new T.Mesh(new T.IcosahedronGeometry(.0194,0),spark),place);
    cut.rotation.y=tau*i/6;
    cut.name='Window in the frame';
    const socket=[place,frame(i,.87)];
    grow(neck,crystal,socket,.011,{steps:2,sides:6}).name='Setting';
  }
  for(const side of [-1,1]){
    const arc=[frame(side,1),[.132*side,.057,-.012],[side*.105,.091,.083],[.06*side,.112,.12],[0,.132,.135]];
    grow(neck,crystal,arc,u=>.006+.0021*u,{steps:32,sides:5}).name='Yoke';
  }
  oval(neck,spark,[0,.132,.135],[.021,.012,.021],14).name='Crystal tongue';
  return {animate(t){neck.rotation.z=.016*Math.sin(.86*t);}};
}

function ribbons(root){
  const knot=body(root,'Seagrass',[0,.096,-.59]);
  const leaves=[];
  for(const side of [-1,1])for(const rank of [0,1]){
    const baseAt=(u,v)=>{
      const span=(v-.5)*2;
      const width=(rank?.017:.033)*Math.pow(Math.sin(.52+u*2.62),.46);
      const twist=.82*Math.sin(8*u+2*rank)+u*.81;
      const z=u*(1.64-.28*rank+.18*side)-.017*rank;
      const x=.016+.166*(1-Math.exp(-10*u))+.24*u+.016*rank+.104*u*Math.sin(5.91*u+rank);
      const y=.043+.118*(1-Math.exp(-13*u))-.026*u+.056*rank;
      const fold=.005*Math.cos(3*span)-.012*span*span;
      return [side*(x+width*span*Math.cos(twist)),y+width*span*Math.sin(twist)+fold,z];
    };
    const woven=new T.MeshStandardMaterial({color:0x638c69,vertexColors:true,roughness:.44,
      emissive:0x052d10,emissiveIntensity:.31,side:T.DoubleSide,metalness:.13});
    const geom=skin(82,12,baseAt);
    const pos=geom.attributes.position;
    const colour=new T.BufferAttribute(new Float32Array(pos.array.length),3);
    for(let i=0;i<pos.count;i++){
      const inner=Math.abs((i%13)-6);
      const k=inner===0?.93:inner===6?.72:inner%2?.33:.45;
      colour.setXYZ(i,k*.52,k*1.15,k*.879);
    }
    geom.setAttribute('color',colour);
    form(knot,geom,woven).name=rank?'Inner blade':'Trailing blade';
    leaves.push({geom,side,rank,rest:pos.array.slice()});
  }
  oval(knot,gilt,[0,.048,-.008],[.036,.009,.021],16).name='Seagrass knot';
  return {animate(t){
    for(const {geom,side,rank,rest} of leaves){
      const pos=geom.attributes.position;
      for(let i=0;i<pos.count;i++){
        const u=Math.floor(i/13)/82;
        const a=u*9.79-rank*1.9+side*.43-2.37*t;
        const x=rest[3*i]+u*(.063*Math.sin(a)+.093*u*Math.cos(.7*a+.172*t));
        const y=rest[3*i+1]+u*(.046*Math.cos(a)-.076*u*Math.sin(.9*a+.96));
        pos.setXYZ(i,x,y,rest[3*i+2]-.02*u*Math.sin(a));
      }
      pos.needsUpdate=true;
      geom.computeVertexNormals();
    }
  }};
}

export function attire(one,shape){
  return ({architects:diadem,listeners:fan,skeptics:ribbons})[shape.kind](one.root,shape);
}
