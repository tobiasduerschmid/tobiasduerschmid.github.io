// Exercise the scene adapter with actual Three.js skinning and transforms.
// No renderer, recordings or local studio are needed for this fixture.
import './sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {motion} from './contacts/motion.mjs';
import {examine} from './contacts/contacts.mjs';
import {surface} from './contacts/surface.mjs';

const T=await import('/three/three.module.js');
const {inspect}=await import('./contacts/inspect.mjs');
const {finParts}=await import('./contacts/glider.mjs');
const {movingProp}=await import('./contacts/moving-prop.mjs');

function pane(z=0){
  return new T.Float32BufferAttribute([-2,-2,z, 2,-2,z, 0,2,z],3);
}

function recording(){
  const composite=new T.Scene(), solid=new T.Scene(), glass=new T.Scene();
  const window=new T.Mesh(new T.BufferGeometry().setAttribute('position',pane()));
  window.name='Glass';
  glass.add(window);
  const finger=new T.Bone(),root=new T.Bone();
  finger.name='tip';
  root.name='body';
  root.add(finger);
  const skin=new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute([
    -.2,0,-1, .2,0,-1, .05,0,1, ...pane(6).array
  ],3));
  skin.setAttribute('skinIndex',new T.Uint16BufferAttribute([1,1,1,0,0,0].flatMap(i=>[i,0,0,0]),4));
  skin.setAttribute('skinWeight',new T.Float32BufferAttribute(Array(6).fill([1,0,0,0]).flat(),4));
  const actor=new T.SkinnedMesh(skin);
  actor.name='Reader';
  actor.add(root);
  actor.bind(new T.Skeleton([root,finger]));
  actor.userData.contactRegions={tip:'R digit 2'};
  solid.add(actor);
  composite.userData.contactLayers=()=>[solid,glass];
  const path=motion();
  return {actor,finger,window,glass,frame:()=>inspect(composite,{},null,{},path)};
}

test('a hand and a pane in separate passes of one lens collide between poses',async()=>{
  const {finger,frame}=recording();
  finger.position.z=-3;
  assert.deepEqual((await frame()).hits,[]);
  finger.position.z=3;
  const {hits}=await frame();
  assert.equal(hits.length,1);
  assert.match(hits[0].a,/Reader.*R digit 2/);
  assert.equal(hits[0].b,'Glass');
  assert.ok(Math.abs(hits[0].fraction-1/3)<1e-6);
});

test('a rail crossing the body between frames is caught even with both hands clear',async()=>{
  const {finger,window,frame}=recording();
  finger.position.z=-4;
  window.position.z=5;
  assert.deepEqual((await frame()).hits,[]);
  window.position.z=7;
  const {hits}=await frame();
  assert.equal(hits.length,1);
  assert.match(hits[0].a,/Reader.*trunk/);
  assert.equal(hits[0].b,'Glass');
  assert.ok(Math.abs(hits[0].fraction-.5)<1e-6);
});

test('a limb cannot fold into its own body after the glass leaves the shot',async()=>{
  const {finger,glass,frame}=recording();
  glass.visible=false;
  finger.position.z=6;
  const {hits}=await frame();
  assert.equal(hits.length,1);
  assert.match(hits[0].a,/R digit 2/);
  assert.match(hits[0].b,/trunk/);
});

test('replacing a prop position attribute preserves the swept path of its surface',async()=>{
  const {window,frame}=recording();
  window.geometry.setAttribute('position',pane(-3));
  assert.deepEqual((await frame()).hits,[]);
  window.geometry.setAttribute('position',pane(3));
  const {hits}=await frame();
  assert.equal(hits.length,1);
  assert.equal(hits[0].b,'Glass');
  assert.ok(Math.abs(hits[0].fraction-1/3)<1e-6);
});

// The two triangles are the root and the free end of a fin. Both can
// pass through the mantle in the posed mesh, but only the root is sewn in.
function gliderPose(){
  const fish=new T.Group();
  function member(name,ribs,points){
    const geometry=new T.BufferGeometry().setAttribute('position',points);
    geometry.setIndex(Array.from({length:points.count},(_,i)=>i));
    const mesh=new T.Mesh(geometry);
    mesh.name=name;
    mesh.material.defines={RIB_COUNT:ribs};
    fish.add(mesh);
    return mesh;
  }
  const mantle=member('Mantle',0,pane());
  const root=[-.25,0,-1, .25,0,-1, 0,0,1];
  const wing=member('Wing R',20,new T.Float32BufferAttribute([...root,-.25,.4,2, .25,.4,2, 0,.4,4],3));
  wing.geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0, 1,0, .5,.1, 0,.7, 1,.7, .5,1],2));
  function parts(mesh,points){
    return finParts(mesh).map(part=>({
      ...part,...surface(part.shape,points),label:mesh.name,limb:true,owner:fish,skin:mesh
    }));
  }
  const [body]=parts(mantle,mantle.geometry.attributes.position.array);
  return {body,fin:parts(wing,new Float32Array([...root,-.25,.4,-1, .25,.4,-1, 0,.4,1]))};
}

test('the sewn edge is permitted but a folded fin piercing its own mantle fails',()=>{
  const {body,fin}=gliderPose();
  const hits=examine([body,...fin],[]);
  assert.equal(hits.length,1);
  const hit=hits[0];
  const wingVertices=hit.triangles[hit.a==='Wing R'?0:1];
  assert.deepEqual(wingVertices.slice().sort(),[3,4,5]);
});

test('a sewn fin root still collides with a second fish or a prop',()=>{
  const {body,fin}=gliderPose();
  const other={...body,owner:'another fish'};
  assert.equal(examine([other,...fin],[]).length,2);
  assert.equal(examine(fin,[{extent:body.extent,resolve:()=>({...body,owner:null})}]).length,2);
});

test('a bent prop can reach beyond the rest mesh along a compressed axis',()=>{
  const leaves=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),2);
  leaves.material.userData.contactMotion={seconds:{value:4},worldMargin:.3,localMargin:.1};
  const root=new T.Matrix4().makeRotationZ(.7).scale(new T.Vector3(.25,2,1));
  leaves.setMatrixAt(1,root);
  const {box}=movingProp(leaves,1,[-.5,-.5,-.5,.5,.5,.5]);
  // A 30 cm push in the world is a 1.2-unit sweep on the short axis.
  assert.ok(box.containsPoint(new T.Vector3(1.799,0,0)));
  assert.ok(box.containsPoint(new T.Vector3(-1.799,0,0)));
});
