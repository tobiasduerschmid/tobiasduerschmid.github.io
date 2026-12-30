// Every fastening opens at the nape. The membranes and shoots turn with
// the animal, independent of the camera, and are genuine two-sided surfaces.
import * as T from '/three/three.module.js';
import {grow,form,oval,put,skin,vec,tau,scatter} from './film-forms.mjs';
import {fanLeaf,seagrass} from './film-window-fibre.mjs';

function body(root,name,at){
  const group=put(root,new T.Group(),at);
  group.name=name;
  return group;
}

const gilt=new T.MeshStandardMaterial({color:0xf8c468,roughness:.29,metalness:.64,
  emissive:0xe69324,emissiveIntensity:.44});
const amber=fanLeaf();

function fan(root,{fold=.94,level=2}){
  const clasp=body(root,'Signal fan',[0,-.072,-.59]);
  const stalk=body(clasp,'Pleated sail',[0,0,0]);
  const bright=new T.MeshStandardMaterial({color:0xffe6c0,roughness:.21,emissive:0xffbb42,emissiveIntensity:2.51});
  // The gold sheet is folded twice at each rib. The crown points away from
  // the dorsal surface, leaving the head silhouetted against it.
  function leaf(s,t){
    const a=(s-.5)*2.46*fold+.022*t*Math.sin(8*s+.5);
    const waves=Math.cos(16*tau*s);
    const length=.475+.009*Math.sin(23*s)+.007*Math.sin(13.71*s+.2);
    const w=.016+length*t+.016*t*waves;
    const bend=.048*t*(t-1)+.017*t*t*Math.cos(4.5*a);
    return [w*Math.sin(a),bend-.26*w+(.013+.009*t)*waves*t,-w*Math.cos(a)];
  }
  const near=level===2;
  const pleats=form(stalk,skin(near?224:64,near?22:5,leaf),amber);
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
    grow(clasp,gilt,fork,u=>.006+.005*u,{steps:22,sides:8}).name='Fan clasp';
  }
  oval(clasp,gilt,[0,0,0],[.043,.027,.031],14).name='Anchor';
  if(near){
    oval(clasp,bright,[0,.205,.02],[.044,.012,.022],18).name='Listening pearl';
    // A curved joining thread ties the ribs together inside the hem.
    const seam=Array.from({length:161},(_,i)=>leaf(i/160,.93));
    grow(stalk,gilt,seam,.00157,{steps:214,sides:6}).name='Fan edging';
  }
  return {mount:clasp,fold:clasp,animate(t,surge,[yaw,pitch]){
    clasp.rotation.y=-.12*yaw;
    clasp.rotation.x=.14*pitch;
    stalk.rotation.x=.035*Math.sin(.92*t)+.11*surge;
    stalk.scale.x=.949+.049*surge+.022*Math.sin(.83*t);
    bright.emissiveIntensity=2.44+5.89*surge+.21*Math.sin(1.24*t);
    stalk.rotation.z=.031*Math.sin(1.19*t);
  }};
}

const crystal=new T.MeshPhysicalMaterial({color:0x876abe,metalness:.29,roughness:.16,
  clearcoat:.86,clearcoatRoughness:.088,emissive:0x6e2fb1,emissiveIntensity:.54});
const spark=new T.MeshStandardMaterial({color:0xd4d1ff,roughness:.19,metalness:.32,emissive:0x6851f2,emissiveIntensity:1.9});

// Slim gilt settings on either side of each crystal join the paired struts.
function settings(parent,frame){
  const rings=[],up=vec(0,1,0);
  for(let i=0;i<6;i++){
    const corner=vec(...frame(i));
    for(const d of [-1,1]){
      const axis=vec(...frame(i+d)).sub(corner).normalize();
      const q=new T.Quaternion().setFromUnitVectors(up,axis);
      for(const [at,radius,height] of [[.021,.0124,.012],[.036,.011,.0041]]){
        const centre=corner.clone().addScaledVector(axis,at);
        rings.push(new T.Matrix4().compose(centre,q,vec(radius,height,radius)));
      }
    }
  }
  scatter(parent,new T.CylinderGeometry(.94,1,1,10),gilt,rings).name='Prism settings';
}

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
  settings(neck,frame);
  return {mount:neck,animate(t,surge,[yaw,pitch]){
    neck.rotation.set(.49*pitch,-.49*yaw,.016*Math.sin(.86*t));
  }};
}

function ribbons(root){
  const knot=body(root,'Seagrass',[0,.096,-.59]);
  const leaves=[],woven=seagrass();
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
  for(const side of [-1,1]){
    const loop=Array.from({length:15},(_,i)=>{
      const a=i*tau/14;
      return [side*(.033+.037*Math.cos(a)),.047+.008*Math.sin(2*a),.024*Math.sin(a)-.002];
    });
    grow(knot,gilt,loop,u=>.004+.0012*Math.cos(4*tau*u),{steps:44,sides:7}).name='Woven loop';
  }
  oval(knot,gilt,[0,.049,-.008],[.028,.014,.022],24).name='Seagrass knot';
  oval(knot,new T.MeshStandardMaterial({color:0x305449,roughness:.24,metalness:.27}),
    [0,.061,-.008],[.019,.008,.014],18).name='Stone';
  return {mount:knot,animate(t){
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
