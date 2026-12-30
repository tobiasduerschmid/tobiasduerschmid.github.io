// The collision sweep catches a crossing. Measure the other failure too:
// a cutting can clear all six fingers by a centimetre and appear to float.
import './sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const T=await import('/three/three.module.js');
const {arms}=await import('/js/pair-arms.mjs');
const {offering,palmUp,cast,release,entry,nodeCentre,nodeRadii}=await import('/js/film-offering.mjs');

function gesture(time){
  const body=new T.Group();
  body.scale.setScalar(1.26);
  body.position.set(.32,3.7-.12*(time-release),6.17);
  body.rotation.set(-.32,.21,.07);
  const hold=offering(body,time,{present:1,show:1,talk:0});
  return {...hold,body};
}

function read(file){
  return readFileSync(new URL('../../borrowed/clip-4/assets/models/'+file,import.meta.url));
}

test('the skinned thumbs and opposing digits actually meet the node',()=>{
  const {bones}=JSON.parse(read('builder.json'));
  const {attributes}=JSON.parse(read('recording-swimmer.json')).meshes[0];
  const data=read('recording-swimmer.bin');
  const {body,seat,upright,...pose}=gesture(release-1);
  const rig=arms(bones);
  rig.pose(0,{held:pose},{reach:0,spread:1,point:0,palm:0});
  palmUp(bones)(rig.matrices);
  const root=new T.Group();
  cast(gesture,1.58)(root,release-1,{seat,upright});
  body.updateMatrixWorld();
  root.updateMatrixWorld();
  const inNode=root.matrixWorld.clone().invert().multiply(body.matrixWorld);
  const gaps=Array(6).fill(Infinity);
  const p=new T.Vector3(),v=new T.Vector3(),link=new T.Vector3();
  for(let i=0;i<attributes.position.count;i++){
    const weight=attributes.held.offset+4*i, bone=attributes.bones.offset+4*i;
    let main=0;
    for(let j=1;j<4;j++)if(data[weight+j]>data[weight+main])main=j;
    const digit=Math.floor((data[bone+main]-7)/3);
    if(digit<0||digit>=6)continue;
    const at=attributes.position.offset+12*i;
    v.set(data.readFloatLE(at),data.readFloatLE(at+4),data.readFloatLE(at+8));
    p.setScalar(0);
    for(let j=0;j<4;j++){
      if(data[weight+j])p.addScaledVector(link.copy(v).applyMatrix4(rig.matrices[data[bone+j]]),data[weight+j]/255);
    }
    p.applyMatrix4(inNode);
    p.y-=nodeCentre;
    const radial=Math.hypot(p.x/nodeRadii[0],p.y/nodeRadii[1],p.z/nodeRadii[2]);
    gaps[digit]=Math.min(gaps[digit],p.length()*(1-1/radial)*root.scale.x);
  }
  for(const [i,metres] of gaps.entries()){
    assert.ok(metres>=-.0001&&metres<.001,'digit '+i+' has '+metres*1000+' mm radial gap');
  }
});

test('the forearm keeps both pivots and rolls continuously through the throw',()=>{
  const {bones}=JSON.parse(read('builder.json'));
  const rig=arms(bones),support=palmUp(bones);
  const on=(bone,slot)=>new T.Vector3(...bones[bone].at).applyMatrix4(rig.matrices[slot]);
  let previous;
  for(let i=-150;i<=180;i++){
    const t=release+i/120;
    const held=gesture(t);
    rig.pose(t,{held},{reach:0,spread:1,point:0,palm:0});
    const palm=rig.matrices[6].clone();
    support(rig.matrices);
    assert.ok(on(1,2).distanceTo(on(1,4))<.0001,'elbow separated at '+t);
    assert.ok(on(2,4).distanceTo(held.wrist)<.0001,'wrist separated at '+t);
    assert.ok(rig.matrices[6].equals(palm),'palm moved at '+t);
    const fore=new T.Quaternion().setFromRotationMatrix(rig.matrices[4]);
    if(previous)assert.ok(previous.angleTo(fore)<.1,'forearm flipped at '+t);
    previous=fore;
  }
});

test('hand, free drift and dense liquid share position and velocity at both transfers',()=>{
  const motion=cast(gesture,1.58);
  function at(t){
    const root=new T.Group();
    motion(root,t,gesture(t));
    return root;
  }
  const h=.0001;
  for(const t of [release,entry]){
    const left=at(t-h),mid=at(t),right=at(t+h);
    const arriving=mid.position.clone().sub(left.position).divideScalar(h);
    const leaving=right.position.clone().sub(mid.position).divideScalar(h);
    assert.ok(arriving.distanceTo(leaving)<.015,'velocity jump at '+t);
    assert.ok(left.quaternion.angleTo(right.quaternion)<.001,'rotation jump at '+t);
  }
  assert.equal(at(release).position.distanceTo(gesture(release).seat),0);
  assert.ok(at(entry-.05).position.y>1.58&&at(entry+.05).position.y<1.58);
  assert.equal(at(entry+.35).scale.x,at(release).scale.x,'visible shrinkage at the boundary');
  const past=at(release+.24);
  at(entry+2);
  const again=at(release+.24);
  assert.deepEqual(again.position,past.position);
  assert.deepEqual(again.quaternion.toArray(),past.quaternion.toArray());
});
