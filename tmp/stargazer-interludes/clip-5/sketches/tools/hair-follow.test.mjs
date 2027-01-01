// Loose hair after a turn of the head (js/crew/follow.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import './sets/lounge/modules.mjs';

const T=await import('/three/three.module.js');
const {trailing,followsAt}=await import(new URL('../js/crew/follow.mjs',import.meta.url));

const turned=degrees=>new T.Matrix4().makeRotationY(T.MathUtils.degToRad(degrees));
// Forty degrees in eight tenths of a second.
const turn=t=>turned(40*T.MathUtils.smootherstep(t,1,1.8));
const yawOf=m=>T.MathUtils.radToDeg(Math.atan2(m.elements[8],m.elements[0]));
const behind=t=>yawOf(turn(t))-yawOf(trailing(turn,t));

test('Hair rests on a head that rests, wherever the head points',()=>{
  const {elements}=trailing(()=>turned(23),7);
  turned(23).elements.forEach((v,i)=>assert.ok(Math.abs(v-elements[i])<1e-9));
});

test('Hair comes late in a turn, passes the mark a little and is at rest within seven tenths of a second',()=>{
  assert.equal(Math.abs(behind(.99))<1e-9,true);
  assert.ok(behind(1.4)>4,`only ${behind(1.4)} degrees late`);
  const after=Array.from({length:60},(_,i)=>behind(1.8+i*.025));
  assert.ok(Math.min(...after)<0&&Math.min(...after)>-3);
  after.slice(28).forEach(v=>assert.ok(Math.abs(v)<.05,`still ${v} degrees off`));
});

test('Hair moves without steps and the same way however a moment is reached',()=>{
  let last=behind(.9);
  for(let t=.9;t<2.6;t+=1/480){
    const now=behind(t);
    assert.ok(Math.abs(now-last)<.35);
    last=now;
  }
  const once=trailing(turn,1.37).elements.slice();
  trailing(turn,2.9);
  assert.deepEqual(trailing(turn,1.37).elements,once);
});

test('A tip goes at most about a centimetre and never towards the head; a root stays',()=>{
  const centre=new T.Vector3(0,1.5,0),place=new T.Vector3(.07,1.4,.04);
  for(const degrees of [-60,-9,9,60]){
    const trail=turned(degrees);
    for(const i of [0,5,10,15])trail.elements[i]--;
    const go=loose=>{const p=place.clone();followsAt(p,...place,trail,loose,centre);return p;};
    assert.ok(go(0).equals(place));
    const tip=go(.8);
    assert.ok(tip.distanceTo(place)<.0145);
    assert.ok(Math.hypot(tip.x,tip.z)>=Math.hypot(place.x,place.z)-.0015);
  }
});
