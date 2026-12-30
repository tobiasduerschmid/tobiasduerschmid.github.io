import assert from 'node:assert/strict';
import {test} from 'node:test';
import './sets/lounge/modules.mjs';

const T=await import('/three/three.module.js');
const {wardrobeView}=await import('../js/crew/wardrobe-view.mjs');

function fixture({origins=[3],weights=[1],hem=false,fold=false}={}){
  const camera=new T.PerspectiveCamera(60,16/9,.1,50);
  const actor={clothes:new T.Group(),skull:new T.Group()};
  actor.skull.visible=false;
  const geometry=new T.BufferGeometry();
  const positions=[0,0,-2];
  if(hem)positions.push(.1,0,-2);
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const sleeve=new T.Mesh(geometry,new T.MeshBasicMaterial());
  sleeve.name='Sleeve';
  if(fold)sleeve.userData.fold={};
  actor.clothes.add(sleeve);
  const record={
    name:sleeve.name,index:[0,1],offsets:[4,2],rest:[12,3],
    joints:[24,weights.length],weights:[32,weights.length]
  };
  const bytes=new ArrayBuffer(64);
  new Uint32Array(bytes,...record.offsets).set([0,weights.length]);
  new Float32Array(bytes,...record.rest).set(positions.slice(0,3));
  new Uint8Array(bytes,...record.joints).set(weights.map((_,i)=>i));
  new Float32Array(bytes,...record.weights).set(weights);
  const palette=new Float32Array(origins.flatMap(x=>[1,0,0,x,0,1,0,0,0,0,1,0]));
  let location;
  const piece={deform(m){location=weights.reduce((sum,w,j)=>sum+w*m[12*j+3],0);}};
  const view=wardrobeView(actor,camera,[record],bytes,[piece]);
  return {actor,camera,sleeve,view,palette,position:()=>location,
    update(changed=true){
      camera.updateMatrixWorld();
      view.update(palette,changed);
    }};
}

test('a hidden sleeve catches up on a camera change during a held pose',()=>{
  const f=fixture();
  f.update();
  assert.equal(f.sleeve.visible,false);
  f.palette[3]=4;
  f.update();
  f.camera.position.x=4;
  f.update(false);
  assert.equal(f.sleeve.visible,true);
  assert.equal(f.position(),4);
  f.camera.position.x=0;
  f.update(false);
  assert.equal(f.sleeve.visible,false);
  f.camera.position.x=4;
  f.palette[3]=3;
  f.update();
  assert.equal(f.position(),3);
});

test('handoff restores mesh visibility and returning to a previous hold restores the pose',()=>{
  const f=fixture();
  f.update();
  assert.equal(f.sleeve.visible,false);
  f.view.restore();
  assert.equal(f.sleeve.visible,true);
  f.camera.position.x=3;
  f.update(false);
  assert.equal(f.position(),3);
});

test('a visible head or an explicit shadow caster keeps out-of-frame gestures current',()=>{
  const f=fixture();
  f.actor.skull.visible=true;
  f.update();
  assert.equal(f.sleeve.visible,true);
  assert.equal(f.position(),3);
  f.actor.skull.visible=false;
  f.sleeve.castShadow=true;
  f.palette[3]=-4;
  f.update();
  assert.equal(f.sleeve.visible,true);
  assert.equal(f.position(),-4);
});

test('a blend of two off-camera bones can land directly in view',()=>{
  const f=fixture({origins:[-3,3],weights:[.5,.5]});
  f.update();
  assert.equal(f.sleeve.visible,true);
  assert.equal(f.position(),0);
});

test('a fixed hem and the possible range of collar corrections contribute to visibility',()=>{
  for(const options of [{hem:true},{fold:true,origins:[2.076]}]){
    const f=fixture(options);
    f.update();
    assert.equal(f.sleeve.visible,true);
  }
});

test('unsupported influence weights always take the full animation path',()=>{
  for(const weights of [[.5],[-.25,1.25]]){
    const f=fixture({weights,origins:[4,5]});
    f.update();
    assert.equal(f.sleeve.visible,true);
    assert(Number.isFinite(f.position()));
  }
});
