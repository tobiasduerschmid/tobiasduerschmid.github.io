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

test('the gate opens on the drum attack and the swimmer visibly passes the same mark in both worlds',async()=>{
  await import('./builders-on-paper.mjs');
  const {brineMix,gateView,followDive,intoSea,threshold}=await import('/js/film-ring-flight.mjs');
  const {drum}=await import('/js/film-farewell-nearest-places.mjs');
  assert.equal(gateView(239),0,'the original Paradise view must still establish the planet');
  assert.equal(gateView(drum(0)-1/24),1,'the destination should settle before push-off');
  const attack=252.759, frame=Math.round(attack*24);
  assert.equal(brineMix(frame/24-.001),0,'no opening before the snout touches');
  const opening=Array.from({length:10},(_,i)=>brineMix((frame+i)/24));
  assert.ok(opening[0]>0&&opening[0]<.1,'first contact should be local');
  assert.ok(opening[4]>.35&&opening[4]<.65,'the wave should still be travelling at mid-stroke');
  assert.ok(opening[6]<1&&opening.at(-1)===1,'clear just after the shoulders cross');
  for(let i=1;i<opening.length;i++){
    const step=opening[i]-opening[i-1];
    assert.ok(step>=0&&step<.2,'opening jumps or reverses at frame '+i);
  }

  // A constant-speed dive must travel across the picture even when the
  // camera is in pursuit. The change of coordinates must add no motion.
  const diver=new T.Object3D(), camera=new T.PerspectiveCamera(50,16/9,.03,200);
  camera.userData.aperture=0;
  const screen=[];
  for(let i=-7;i<=7;i++){
    const t=(frame+i)/24;
    diver.position.fromArray(threshold).addScaledVector(new T.Vector3(0,-2,-2),t-253.04);
    followDive(camera,diver.position,t);
    const before=diver.position.clone().project(camera);
    intoSea(diver);
    followDive(camera,diver.position,t,true);
    const after=diver.position.clone().project(camera);
    assert.ok(before.distanceTo(after)<1e-6,'doubled swimmer at '+t);
    screen.push(before.x);
  }
  assert.ok(Math.abs(screen.at(-1)-screen[0])>.18,'camera pinned the swimmer to the frame');
});

test('the bearer banks toward the far shore and the nose reaches the gate before the tail',async()=>{
  const {bodyOf,shape}=await import('./builders-on-paper.mjs');
  const {bearer}=await import('/js/film-lamp-passage.mjs');
  const {swimmer}=await import('/js/film-swimmers.mjs');
  const {crookedLamp}=await import('/js/film-lamp.mjs');
  const {firstTouch}=await import('/js/film-ring-flight.mjs');
  const scene=new T.Scene(), lamp=crookedLamp(scene,[-1.5,2.85,9]);
  const figure=await swimmer(scene,{number:3,kind:'architects',at:[0,3,10],
    size:1.26,build:[1.07,1.04,.92,1],phase:3.79});
  const lead=bearer({lamp,cast:{figure},glow:new T.PointLight()},false);
  function lowest(t){
    lead.at(fleetTime(t));
    const {points}=bodyOf(figure,shape.near1);
    const vertex=new T.Vector3(), bottom=new T.Vector3(0,Infinity,0);
    for(let i=0;i<points.length;i+=3){
      vertex.fromArray(points,i).applyMatrix4(figure.mesh.matrixWorld);
      if(vertex.y<bottom.y)bottom.copy(vertex);
    }
    return bottom;
  }
  for(let t=243.25;t<=246;t+=.25){
    assert.ok(lowest(t).y>surface+.15,'a limb touches the swells during the bank at '+t);
    const heading=new T.Vector3(0,0,-1).applyQuaternion(figure.root.quaternion);
    assert.ok(heading.z<0,'the swimmer turns back toward the rail at '+t);
  }
  const beat=Math.round(252.759*24)/24;
  const mark=new T.Vector3(...firstTouch);
  assert.ok(lowest(beat-1/24).y>mark.y,'the swimmer enters before the beat');
  assert.ok(lowest(beat).distanceTo(mark)<.065,'the opening misses the nose');
  assert.ok(lowest(beat+1/24).y<mark.y,'the swimmer stops at the surface');
});

test('each tail trails its own turn, stays attached and settles even after a seek',async()=>{
  const {bodyOf,shape}=await import('./builders-on-paper.mjs');
  const {withCurrent}=await import('/js/film-tail-current.mjs');
  const {swimmer}=await import('/js/film-swimmers.mjs');
  const group=new T.Group();
  const pair=await Promise.all([1,2].map(number=>swimmer(group,{kind:'architects',number,at:[0,0,0],size:1})));
  // Same stroke, opposite turns. Both are straight ahead from time zero.
  const pose=withCurrent(group,t=>pair.forEach((one,i)=>{
    one.root.rotation.y=(i?1:-1)*T.MathUtils.smoothstep(-t,0,.54);
  }));
  const geometry=shape.near1;
  const rest=geometry.attributes.position;
  let tip=0,base=0;
  const distance=j=>Math.hypot(rest.getX(j),rest.getZ(j)-.71);
  for(let i=0;i<rest.count;i++){
    if(rest.getZ(i)>rest.getZ(tip))tip=i;
    if(distance(i)<distance(base))base=i;
  }
  const skin=pair.map(one=>{
    const shader={vertexShader:'// draw\n#include <begin_vertex>',fragmentShader:'',uniforms:{}};
    one.mesh.customDepthMaterial.onBeforeCompile(shader);
    const rig={...one,skin:{moving:{...one.skin.moving,...shader.uniforms}}};
    const source=shader.vertexShader.split('// draw')[0];
    return ()=>bodyOf(rig,geometry,source).points;
  });
  function sample(t){
    pose(t);
    return skin.map(draw=>{
      const p=draw();
      return [p[base*3],p[tip*3]];
    });
  }
  const turn=sample(.04),lag=sample(.3),straight=sample(.7);
  for(const i of [0,1]){
    const drift=sample=>(sample[i][1]-straight[i][1])*(i?1:-1);
    assert.ok(drift(turn)>.2,'tip must trail the original heading');
    assert.ok(drift(lag)>.04&&drift(lag)<drift(turn),'tip must ease back toward the stroke');
    assert.equal(turn[i][0],straight[i][0],'the mantle must stay attached');
  }
  assert.deepEqual(sample(1.2),straight);
  assert.deepEqual(sample(.04),turn);
});
