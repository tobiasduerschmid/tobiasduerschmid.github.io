// From beside the telescope, two fast lines cross the approach at
// different depths. The carriages and the rail share one space curve.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { observatory } from './launch-channel.mjs';
import { amber, bronze, fibre, foil, foundry, grille, lantern, nacre, turn } from './launch-yard-metal.mjs';

function coach() {
  const hull=foundry(24);
  hull.lens(grille,[0,0,0],[2.89,.84,.95],28,14);
  hull.lens(nacre,[0,.08,0],[2.68,.82,.95],28,14);
  for (const side of [-1,1]) {
    const edge=(t,level)=>[2.84*Math.cos(Math.PI*t),level*Math.sin(Math.PI*t),side*.94*Math.sin(Math.PI*t)];
    hull.strand(foil,.075,24,5,t=>edge(t,.22));
    hull.strand(fibre,.104,24,5,t=>edge(t,-.17));
    for (let k=0;k<5;k++) {
      const a=(k-2)*.45, cross=Math.sqrt(1-(a/2.68)**2);
      hull.lens(lantern,[a,.46*cross,side*.85*cross],[.178,.23,.107],10,6);
    }
    hull.lens(amber,[2.72,.1,side*.23],[.18,.14,.18],10,6);
    hull.lens(bronze,[side*2.98,0,0],[.43,.27,.27],10,6);
  }
  for(const x of [-1.36,1.36]) {
    hull.strand(bronze,.18,2,7,t=>[x,.62+t*.5,0]);
    hull.lens(grille,[x,1.18,0],[.49,.16,.46],12,8);
  }
  return hull.geometry();
}

function bridge(kit,[a,b,c]) {
  const curve=new T.QuadraticBezierCurve3(a,b,c);
  const side=new T.Vector3(c.z-a.z,0,a.x-c.x).normalize();
  const at=(u,h=0,offset=0)=>{
    const p=curve.getPointAt(u).addScaledVector(side,offset);
    return [p.x,p.y+h,p.z];
  };
  for(const hand of [-1,1]){
    kit.strand(bronze,.23,72,7,t=>at(t,0,.36*hand));
    kit.strand(fibre,.11,72,6,t=>at(t,0,.58*hand));
    const rail=(t)=>at(t,1.4+1.34*(2*t-1)**2,.46*hand);
    kit.strand(foil,.13,64,6,rail);
    for(let k=0;k<32;k++){
      const start=at(k/32,0,.36*hand), top=rail((k+.5)/32), end=at((k+1)/32,0,.36*hand);
      kit.strand(bronze,.067,2,5,t=>t===0?start:t===1?end:top);
      if(k%3===1) kit.lens(amber,top,[.18,.19,.18],8,5);
    }
  }
  return curve;
}

const up=new T.Vector3(0,1,0);

// The railway docks at a lower gallery grown round the old telescope.
// Small bronze knees carry the rail load into a socket under the cap.
function landing(kit) {
  const [x,y,z]=observatory;
  const at=(a,r,h)=>[x+r*Math.cos(a),y+h,z+r*Math.sin(a)];
  const rim=(skin,h,r,w)=>kit.strand(skin,w,96,6,t=>at(turn*t,r,h),true);
  kit.lens(grille,[x,y-10.8,z],[4.7,1.45,4.7],36,16);
  kit.lens(grille,[x,y-9.41,z],[2.48,.82,2.48],28,10);
  for (const level of [-11.13,-10.49,-9.32]) rim(foil,level,level>-10?2.21:4.63,.15);
  rim(fibre,-10.84,4.67,.083);
  rim(bronze,-4.07,9.01,.105);
  rim(fibre,-4.17,9.06,.056);
  rim(foil,-3.39,8.74,.057);
  for (let j=0;j<36;j++){
    const a=turn*j/36;
    kit.strand(bronze,.054,5,5,t=>at(a+.014*t,8.84-.1*t,-4.01+.62*t));
    if(j%3) continue;
    kit.lens(amber,at(a+.014,8.74,-3.38),[.095,.112,.095],9,5);
    kit.strand(bronze,t=>.10+.13*t,12,5,t=>at(a+.09*t,2.17+2.46*t*t,-8.72-1.97*t));
    kit.lens(foil,at(a-.01,4.69,-10.83),[.18,.27,.18]);
  }
  return new T.Vector3(x,y-11,z);
}

export function express(root,material,[west,east]) {
  const kit=foundry(32);
  const station=([x,z,scale])=>new T.Vector3(x,43.6*scale,z);
  const near=bridge(kit,[landing(kit),new T.Vector3(-28,57,219),station(east[3])]);
  const far=bridge(kit,[station(west[1]),new T.Vector3(-12,-4,147),station(east[1])]);
  root.add(new T.Mesh(kit.geometry(),material));
  const lines=[
    {curve:near,count:4,speed:13.8,passes:.34},
    {curve:far,count:5,speed:-16.4,passes:2.06},
  ];
  const cars=lines.reduce((n,line)=>n+line.count,0), shape=coach();
  const seeds=Array.from({length:cars},(_,i)=>[0,12.14*i+50]);
  shape.setAttribute('target',new T.InstancedBufferAttribute(new Float32Array(seeds.flat()),2));
  const train=new T.InstancedMesh(shape,material,cars);
  train.instanceMatrix.setUsage(T.DynamicDrawUsage);
  train.frustumCulled=false;
  root.add(train);
  const side=new T.Vector3(), top=new T.Vector3(), matrix=new T.Matrix4();
  return seconds=>{
    // The camera has already cleared the far shore by the time either
    // train reaches the end of the line. Never wrap it across the frame.
    train.visible=seconds<3.28;
    if(!train.visible) return;
    let i=0;
    for(const {curve,count,speed,passes} of lines){
      for(let car=0;car<count;car++){
        const length=speed*(seconds-passes)+(car-(count-1)/2)*6.35;
        const u=T.MathUtils.clamp(.5+length/curve.getLength(),0,1);
        const tangent=curve.getTangentAt(u).multiplyScalar(Math.sign(speed));
        side.crossVectors(tangent,up).normalize();
        top.crossVectors(side,tangent);
        const p=curve.getPointAt(u).addScaledVector(top,-1.39);
        train.setMatrixAt(i++,matrix.makeBasis(tangent,top,side).setPosition(p));
      }
    }
    train.instanceMatrix.needsUpdate=true;
  };
}
