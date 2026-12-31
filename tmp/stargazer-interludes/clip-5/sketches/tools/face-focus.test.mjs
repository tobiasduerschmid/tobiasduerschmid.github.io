// The contract of js/film-face-focus.mjs: node --test tools/face-focus.test.mjs
import './sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const T=await import('/three/three.module.js');
const {eyeDistance,faceFocus,pull}=await import('/js/film-face-focus.mjs');
const {createFace,faceUniforms}=await import('/js/pair-face.mjs');

/** A being without a skin: a body that stands somewhere, and a face that can be told what to do. */
function being(z,{x=0}={}){
  const root=new T.Object3D(), of=value=>({value});
  root.position.set(x,0,z);
  root.rotation.y=Math.PI;        // it looks at the camera
  const moving={...faceUniforms(),cradle:of(new T.Vector4()),laid:of(new T.Vector2()),swim:of(new T.Vector4()),child:of(0)};
  return {root,skin:{moving},face:createFace(root,moving)};
}
function lens(focus){
  const camera=new T.PerspectiveCamera(40,16/9,.01,100);
  camera.userData.focus=focus;
  return camera;
}

test('The eyes are sharp, not the back',()=>{
  const one=being(-5), camera=lens(9);
  camera.updateMatrixWorld();
  const focus=faceFocus(camera,[[0,'one']],3,{one});
  assert.ok(Math.abs(focus-(5-.92))<.12,`focus at ${focus}`);
});

test('It follows somebody who comes nearer',()=>{
  const one=being(-5), camera=lens(9), read=()=>faceFocus(camera,[[0,'one']],3,{one});
  const far=read();
  one.root.position.z+=2;
  assert.ok(Math.abs(far-read()-2)<1e-6);
});

test('Two faces at different distances are equally blurred',()=>{
  const near=being(-3), far=being(-6), camera=lens(9);
  const focus=faceFocus(camera,[[0,['near','far']]],1,{near,far});
  const blur=one=>Math.abs(1/focus-1/eyeDistance(camera,one));
  assert.ok(Math.abs(blur(near)-blur(far))<1e-9);
});

test('Without a face the scene keeps its own focus',()=>{
  assert.ok(Math.abs(faceFocus(lens(7.5),[[0,null],[10,'one']],4,{one:being(-3)})-7.5)<1e-9);
});

test('The pull is soft: it starts at its second, never jumps or turns back, and arrives',()=>{
  const one=being(-3), rows=[[0,null],[10,'one']], at=t=>faceFocus(lens(8),rows,t,{one});
  assert.ok(Math.abs(at(10)-8)<1e-9);
  const end=at(10+pull), steps=Array.from({length:61},(_,i)=>at(10+pull*i/60));
  assert.ok(Math.abs(end-at(20))<1e-9);
  steps.slice(1).forEach((focus,i)=>{
    assert.ok(focus<=steps[i]+1e-9);
    assert.ok(steps[i]-focus<(8-end)*.08);
  });
});

test('A nod and a glance do not pump the focus',()=>{
  const one=being(-5), read=()=>faceFocus(lens(9),[[0,'one']],3,{one}), still=read();
  for(const feeling of [{lift:.2},{lift:-.2},{turn:.25},{tilt:.3}]){
    one.face(feeling);
    assert.ok(Math.abs(read()/still-1)<.03,JSON.stringify(feeling));
  }
});

test('A place in the world will do for somebody in a school',()=>{
  assert.ok(Math.abs(faceFocus(lens(9),[[0,'one']],3,{one:new T.Vector3(.4,.2,-6)})-6)<1e-9);
});

test('The last chord leaves the glass in focus until the Skeptic arrives',async()=>{
  const {sharp}=await import('/js/film-hall-focus.mjs');
  const camera=lens(12), lamp=new T.Vector3(-1,1,-7), skeptic=being(-4);
  const focus=t=>faceFocus(camera,sharp.alone,t,{lamp,skeptic});
  assert.ok(Math.abs(focus(275.55)-12)<1e-6);
  for(const t of [276.767,278,281.16])
    assert.ok(Math.abs(focus(t)-eyeDistance(camera,lamp))<.001,'lamp at '+t);
  assert.ok(Math.abs(focus(282.22)-eyeDistance(camera,skeptic))<.001);
});

test('A name that nobody has is reported',()=>{
  assert.throws(()=>faceFocus(lens(9),[[0,'nobody']],3,{}),/nobody/);
});
