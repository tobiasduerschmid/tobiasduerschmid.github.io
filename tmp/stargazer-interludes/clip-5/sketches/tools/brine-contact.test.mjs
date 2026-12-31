// The crossing must agree for a single swimmer and a whole shoal, including on a seek.
import './sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const T=await import('/three/three.module.js');
const {currentMap}=await import('/js/film-brine-current.mjs');
const {surface}=await import('/js/film-shore.mjs');
const {belowView,entrySecond,fleetTime}=await import('/js/film-farewell-nearest-places.mjs');
const light=new T.Vector3(-8,14,-5);

function snapshot(field,swimmers){
  field.update(swimmers,light);
  return field.texture.image.data.slice();
}

const body=(x,h,z)=>({matrixWorld:new T.Matrix4().makeTranslation(x,surface+h,z)});
const channel=(data,c)=>data.filter((_,i)=>i%4===c);

test('entry pulses land at contact while the water keeps its own rate through the bass hit',()=>{
  // The departure planner stores marks on its accelerated clock.
  for(const second of [241.93,243.09,243.145,243.17,243.94,245.5,248.75,249.5,252.6]){
    const mark=fleetTime(second);
    assert.ok(Math.abs(entrySecond(mark)-second)<.001,'a wake starts out of time at '+second);
  }
});

test('a passing swimmer shades the pond before pushing its surface down and raising a rim',()=>{
  const field=currentMap();
  const clear=snapshot(field,[]);
  const high=snapshot(field,[body(0,2,0)]);
  assert.deepEqual(channel(high,0),channel(clear,0));
  assert.deepEqual(channel(high,1),channel(clear,1));
  assert.ok(channel(high,2).some(b=>b>0));
  const crossing=snapshot(field,[body(0,0,0)]);
  const middle=field.texture.image.width/2;
  assert.ok(crossing[4*middle*(2*middle+1)]<clear[0]);
  assert.ok(channel(crossing,0).some(r=>r>clear[0]));
  assert.ok(channel(crossing,1).some(g=>g>0));
  assert.ok(channel(crossing,3).some(a=>a>0));
  assert.deepEqual(snapshot(field,[body(0,-6,0)]),clear);
  assert.deepEqual(snapshot(field,[body(0,0,0)]),crossing);
});

test('pressure follows instanced swimmers in world space, excluding unused seats',()=>{
  const field=currentMap();
  const crowd=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial(),3);
  crowd.count=2;
  crowd.position.set(3,surface,-2);
  crowd.updateMatrixWorld();
  crowd.setMatrixAt(0,new T.Matrix4().makeTranslation(-2,0,0));
  crowd.setMatrixAt(1,new T.Matrix4().makeTranslation(1,0,2));
  const expected=snapshot(field,[body(1,0,-2),body(4,0,0)]);
  assert.deepEqual(snapshot(field,[crowd]),expected);
});

test('an adult and a child stay full size in view until the trailing tail is in the brine',()=>{
  for(const size of [.46,1]){
    assert.equal(belowView(surface-3*size,size),false);
    assert.equal(belowView(surface-6,size),true);
  }
});
