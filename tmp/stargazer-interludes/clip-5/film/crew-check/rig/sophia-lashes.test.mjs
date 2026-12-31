// Run from film/crew-check with node --test rig/sophia-lashes.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {heads,T,articulate,restPose,followLids,restingExpression} from './tools/heads.mjs';

const {eyelashes}=await import('../../../sketches/js/film-eyelids.mjs');
const groom=readFileSync(new URL('../../../sketches/assets/clip5/faces/sophia-lashes.bin',import.meta.url));
const packet=new Float32Array(groom.buffer,groom.byteOffset,groom.byteLength/4);
const {head,meta}=await heads();
const row=eyelashes(meta,true,head.mesh,'sophia',packet);

// The two sides of a ribbon share a centreline until projection in the shader.
function sample(blink,controls){
  const p=restPose({...restingExpression('sophia','front'),blink,controls,restLids:1,yaw:-14,nod:8});
  followLids(p);
  const bones=articulate(meta,p);
  head.update(p,bones);
  row.follow(head.mesh.geometry.attributes.position,bones[3],blink,head.turnOf,controls);
  const {position,strand}=row.mesh.geometry.attributes;
  const skull=bones[3].clone().invert(),shafts=[];
  let hair;
  for(let i=0;i<strand.count;i+=2){
    const point=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(skull).multiplyScalar(1000);
    if(strand.getZ(i)===0){
      hair={root:point,tip:point,length:0};
      shafts.push(hair);
    }
    hair.length+=point.distanceTo(hair.tip);
    hair.tip=point;
  }
  return shafts;
}

const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
const rest=sample(0);
const upper=meta.eyes.map(([x,y])=>rest.flatMap(({root,length},i)=>
  Math.abs(1000*x-root.x)<7&&root.y>1000*y+1&&length>3?[i]:[]));

test('Long upper lashes turn down over the closed eye, including the far eye',()=>{
  const closed=sample(1);
  for(const ids of upper){
    assert.ok(ids.length>0);
    const drop=frame=>median(ids.map(i=>frame[i].root.y-frame[i].tip.y));
    assert.ok(drop(closed)>2,'tips point down past the wet margin in mm');
    assert.ok(drop(closed)>drop(rest)+1.5,'the row turns as the eye closes');
  }
});

test('Lid motion preserves hair length and replays the same paths after a seek',()=>{
  const keys=[0,.08,.25,.5,.75,.95,1];
  const forward=keys.map(value=>sample(value));
  for(let i=keys.length-1;i>=0;i--){
    const pose=sample(keys[i]);
    assert.equal(pose.length,rest.length);
    for(const [j,hair] of pose.entries()){
      assert.ok(Math.abs(rest[j].length-hair.length)<.003,'hair length in mm');
      assert.ok(hair.tip.distanceTo(forward[i][j].tip)<.001,'tip after a seek in mm');
    }
  }
});

test('A small change at the start of a blink cannot snap the tips by a millimetre',()=>{
  for(const controls of [undefined,{eyeWidenR:.23,eyeWidenL:.2,browRaiseInR:.6}]){
    let previous=sample(0,controls);
    for(let i=1;i<=16;i++){
      const pose=sample(i/64,controls);
      const step=Math.max(...pose.map((hair,j)=>hair.tip.distanceTo(previous[j].tip)));
      assert.ok(step<.75,'tip moved '+step.toFixed(3)+' mm at '+i+'/64 of a blink');
      previous=pose;
    }
  }
});
