// Every fastening opens at the nape. The membranes and shoots turn with
// the animal, independent of the camera, and are genuine two-sided surfaces.
import * as T from '/three/three.module.js';
import {grow,form,oval,put,skin,vec,tau,scatter} from './film-forms.mjs';
import {seagrass} from './film-window-fibre.mjs';
import {rides} from './pair-worn.mjs';

function body(root,name,at){
  const group=put(root,new T.Group(),at);
  group.name=name;
  return group;
}

const gilt=new T.MeshStandardMaterial({color:0xf8c468,roughness:.29,metalness:.64,
  emissive:0xe69324,emissiveIntensity:.44});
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

// rides gives each wearer private materials. Restore opaque depth ordering
// once the fastening has settled, including on a direct seek.
function setBlending(material,enabled){
  if(material.transparent===enabled)return;
  material.transparent=enabled;
  material.depthWrite=!enabled;
  material.needsUpdate=true;
}

function fadeParts(parts,opacity){
  for(const {material} of parts){
    material.opacity=opacity;
    setBlending(material,opacity<1);
  }
}

function diadem(root){
  const neck=body(root,'The six-sided frame',[0,.036,-.709]);
  const frame=(i,s=1)=>{const a=tau*i/6;const y=Math.cos(a);return [.172*s*Math.sin(a),-.036+s*y*(y>0?.112:.096),.104-.020*y];};
  for(let i=0;i<6;i++){
    for(const radius of [1,.90]){
      const beam=[frame(i,radius),frame(i+1,radius)];
      grow(neck,crystal,beam,radius===1?.0093:.0037,{steps:3,sides:6}).name='Prism';
    }
    const place=frame(i);
    const cut=put(neck,new T.Mesh(new T.IcosahedronGeometry(.0155,0),spark),place);
    // The faceted crown faces forward. Seat its flat back inside the
    // frame so a wing can sweep past the setting as the neck turns.
    cut.rotation.z=tau*i/6;
    cut.position.z-=.007;
    cut.scale.z=.57;
    cut.name='Window in the frame';
    const socket=[place,frame(i,.87)];
    grow(neck,crystal,socket,.011,{steps:2,sides:6}).name='Setting';
  }
  for(const side of [-1,1]){
    const arc=[frame(side,1),[.118*side,.063,.118],[side*.088,.069,.150],[.048*side,.077,.176],[0,.082,.190]];
    grow(neck,crystal,arc,u=>.006+.0021*u,{steps:32,sides:5}).name='Yoke';
  }
  oval(neck,spark,[0,.082,.190],[.021,.012,.021],14).name='Crystal tongue';
  settings(neck,frame);
  function reveal(fraction){
    neck.visible=fraction>.4;
    fadeParts(neck.children,T.MathUtils.smoothstep(fraction,.4,.97));
  }
  return {mount:neck,animate(){},reveal};
}

const rows=82,columns=12,tipLength=.14;

function unroll(blade,fraction){
  const lag=.036*blade.rank+.016*blade.side;
  const front=(1+tipLength)*T.MathUtils.smoothstep(fraction,.46+lag,.918+lag);
  if(front===blade.front)return;
  blade.front=front;
  setBlending(blade.mesh.material,front<1+tipLength);
  const {geom}=blade;
  geom.setDrawRange(0,Math.ceil(rows*Math.min(1,front))*columns*6);
  const {color,uv}=geom.attributes;
  for(let i=0;i<color.count;i++){
    color.setW(i,T.MathUtils.smoothstep(front-uv.getX(i),0,.08));
  }
  color.needsUpdate=true;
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
      const x=.016+.120*(1-Math.exp(-10*u))+.07*u+.016*rank+.045*u*Math.sin(5.91*u+rank);
      const y=.012+.030*(1-Math.exp(-13*u))+.012*rank+.15*T.MathUtils.smoothstep(u,.35,.85);
      const fold=.005*Math.cos(3*span)-.012*span*span;
      return [side*(x+width*span*Math.cos(twist)),y+width*span*Math.sin(twist)+fold,z];
    };
    const geom=skin(rows,columns,baseAt);
    const pos=geom.attributes.position;
    const colour=new T.BufferAttribute(new Float32Array(pos.count*4),4);
    for(let i=0;i<pos.count;i++){
      const inner=Math.abs((i%(columns+1))-columns/2);
      const k=inner===0?.93:inner===6?.72:inner%2?.33:.45;
      colour.setXYZW(i,k*.52,k*1.15,k*.879,1);
    }
    geom.setAttribute('color',colour);
    const mesh=form(knot,geom,woven);
    mesh.name=rank?'Inner blade':'Trailing blade';
    leaves.push({mesh,geom,side,rank,rest:pos.array.slice(),front:1+tipLength});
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
  const fastenings=knot.children.slice(leaves.length);
  function reveal(fraction){
    knot.visible=fraction>.4;
    fadeParts(fastenings,T.MathUtils.smoothstep(fraction,.4,.59));
    for(const blade of leaves)unroll(blade,fraction);
  }
  return {mount:knot,reveal,animate(t){
    for(const {geom,side,rank,rest,front} of leaves){
      const pos=geom.attributes.position;
      for(let i=0;i<pos.count;i++){
        const u=Math.floor(i/(columns+1))/rows;
        const a=u*9.79-rank*1.9+side*.43-2.37*t;
        const x=rest[3*i]+u*(.040*Math.sin(a)+.035*u*Math.cos(.7*a+.172*t));
        // On the back it only ever lifts; behind the body it swings freely.
        const free=T.MathUtils.smoothstep(u,.62,.95), y=rest[3*i+1]+u*(.030*(1-free)*(1+Math.cos(a))+.046*free*Math.cos(a)-.076*free*u*Math.sin(.9*a+.96));
        // A small travelling curl lifts the loose tip while the root stays pinned.
        const curl=T.MathUtils.smoothstep(u,0,.12)*(1-T.MathUtils.smoothstep(front-u,0,tipLength));
        pos.setXYZ(i,x,y+.045*curl,rest[3*i+2]-.02*u*Math.sin(a)-.055*curl);
      }
      pos.needsUpdate=true;
      geom.computeVertexNormals();
    }
  }};
}

export function attire(one,shape){
  // A Listener wears nothing: its ears are its sign (film-listener-sign.mjs).
  if(shape.kind==='listeners')return {mount:body(one.root,'Nothing worn'),animate(){}};
  const worn=({architects:diadem,skeptics:ribbons})[shape.kind](one.root,shape);
  // What is fastened to the neck and the back goes with their skin.
  rides(one,worn.mount,{withHead:shape.kind==='architects'});
  return worn;
}
