// From crew-check, node --test eyes/sophia-contact.test.mjs
// Apply only the lid corrective to Sophia's actual rest surface. Head and
// globe motion, expression targets and lashes must remain independent.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {heads,T} from '../rig/tools/heads.mjs';
const {sophiaRelief}=await import('../../../sketches/js/crew/sophia-relief.mjs');

const {meta,rest,head}=await heads();
const original=new T.BufferAttribute(rest,3);
const vertices=head.mesh.geometry.index.array;
const marks=meta.rings.slice(0,2).flat();
const controls=side=>({['mouthCornerPull'+side]:.41,['eyeCheekRaise'+side]:.45});

function deform(pose,frame=new T.Matrix4()){
  const position=original.clone().applyMatrix4(frame);
  const {lidRegion}=head.mesh.geometry.attributes;
  const apply=sophiaRelief(meta,{rest:original,position,lidRegion});
  apply(pose,frame);
  return position.applyMatrix4(frame.clone().invert());
}

function distance(point,i){
  const a=new T.Vector3().fromBufferAttribute(original,i);
  return a.distanceTo(new T.Vector3().fromBufferAttribute(point,i))*1000;
}

test('The unposed face stays in bind and the lid response stays attached through a turn',()=>{
  const back=new T.Matrix4().makeRotationFromEuler(new T.Euler(-.19,.42,.11)).setPosition(.7,1.32,-.13);
  const pose={wide:.55,eyeYaw:12,controls:controls('R'),restLids:1};
  const neutral=deform({}),front=deform(pose),turned=deform(pose,back);
  const a=new T.Vector3(),b=new T.Vector3();
  let worst=0;
  for(let i=0;i<original.count;i++){
    assert.ok(distance(neutral,i)<.001,'neutral point '+i);
    worst=Math.max(worst,a.fromBufferAttribute(front,i).distanceTo(b.fromBufferAttribute(turned,i))*1000);
  }
  assert.ok(worst<.001,'head-relative change of '+worst+' mm');
});

test('Either cheek recruits its own lower lid without dragging the other side',()=>{
  for(const [side,sign] of [['L',1],['R',-1]]){
    const pose=deform({controls:controls(side)});
    const peak=[0,0];
    for(let i=0;i<meta.teeth[0];i++){
      const s=sign*original.getX(i)>0?0:1;
      peak[s]=Math.max(peak[s],distance(pose,i));
    }
    assert.ok(peak[0]>.2&&peak[0]<2,side+' raised cheek '+peak[0]+' mm');
    assert.ok(peak[1]<.001,side+' also moved the opposite lid '+peak[1]+' mm');
  }
});

test('Gaze and blink keep the lash roots and the orientation of the skin they border',()=>{
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),before=a.clone(),after=a.clone();
  function area(points,i,out){
    a.fromBufferAttribute(points,vertices[i]);
    b.fromBufferAttribute(points,vertices[i+1]);
    c.fromBufferAttribute(points,vertices[i+2]);
    return out.crossVectors(b.sub(a),c.sub(a));
  }
  for(const eyeYaw of [-18,0,18]){
    for(const blink of [0,.25,.5,.75,1]){
      const pose=deform({wide:.58,eyeYaw,blink,restLids:1,controls:{...controls('R'),...controls('L')}});
      for(const i of marks)assert.ok(distance(pose,i)<.001,'detached lash '+i);
      const changed=new Set();
      for(let i=0;i<meta.teeth[0];i++)if(distance(pose,i)>.001)changed.add(i);
      for(let i=0;i<vertices.length;i+=3){
        if(!changed.has(vertices[i])&&!changed.has(vertices[i+1])&&!changed.has(vertices[i+2]))continue;
        area(original,i,before);
        if(before.lengthSq()<1e-22)continue;
        area(pose,i,after);
        assert.ok(before.dot(after)>0,'flipped triangle '+i/3+' at '+eyeYaw+'°, closure '+blink);
      }
    }
  }
});
