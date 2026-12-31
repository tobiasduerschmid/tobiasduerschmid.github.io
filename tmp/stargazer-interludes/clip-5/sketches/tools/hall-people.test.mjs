// The people of the great hall: node --test tools/hall-people.test.mjs
// Where they stand, when they go, and that the skin still has the places at
// which film-people.mjs gives everybody a head and arms of its own.
import './sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const {witnessesAt,looks}=await import('/js/film-witness-places.mjs');
const {lastEvening}=await import('/js/film-goodbye-places.mjs');
const {surface}=await import('/js/film-shore.mjs');
const {faceOf,individual,seams}=await import('/js/film-people-shader.mjs');
const apart=(a,b)=>a.place.distanceTo(b.place);
const occasions=['light','green'];

test('On both evenings a crowd stands round the ring, and nobody inside another',()=>{
  for(const occasion of occasions){
    const all=witnessesAt(occasion,[]);
    assert.ok(all.length>70,`${occasion}: only ${all.length} have come`);
    for(const [i,one] of all.entries())for(const other of all.slice(0,i)){
      if(one.partner===other||other.partner===one)continue;
      assert.ok(apart(one,other)>.85*(one.size+other.size),`${occasion}: two bodies share one place`);
    }
  }
});

test('A place that has to stay free stays free',()=>{
  const at=witnessesAt('light',[])[20].place, radius=3;
  assert.ok(witnessesAt('light',[{at,radius}]).every(one=>one.place.distanceTo(at)>=radius));
});

test('For the green world they stand elsewhere than for the first light',()=>{
  const [before,after]=occasions.map(occasion=>witnessesAt(occasion,[]));
  const same=after.filter(one=>before.some(other=>apart(one,other)<.3));
  assert.ok(same.length<.1*after.length,`${same.length} have not moved in all the years`);
});

test('On the last evening they go in one after another',()=>{
  const {staged,all}=lastEvening([]);
  const goes=all.map(one=>one.goes).filter(Boolean).sort((a,b)=>a-b);
  assert.ok(goes.length>25);
  // Never more than four within one second.
  for(let i=4;i<goes.length;i++)assert.ok(goes[i]-goes[i-4]>1,`five at once at ${goes[i].toFixed(1)} s`);
  for(const one of all.filter(({course})=>course)){
    assert.ok(one.course(229.3).place[1]>surface+.6,'before the evening begins everybody is above the ring');
    assert.ok(one.course(one.goes+3).place[1]<surface-1.2,`${one.name??one.number} does not arrive`);
  }
  assert.ok(staged.find(({name})=>name==='waits').goes===undefined,'the old one waits');
});

async function departure(){
  const T=await import('/three/three.module.js'), {parting}=await import('/js/film-farewell-lens.mjs'), {asSeen}=await import('/js/film-as-seen.mjs');
  const {parts,stationsOf}=await import('/js/film-farewell-nearest-places.mjs'), {swimCourse}=await import('/js/film-swim-course.mjs');
  const mark=JSON.parse(readFileSync(new URL('../assets/clip5/sets/22.json',import.meta.url),'utf8')).cameras.A, world=new T.Matrix4().fromArray(mark.world);
  const seat={eye:new T.Vector3().setFromMatrixPosition(world).toArray(),aim:new T.Vector3(0,0,-mark.focus).applyMatrix4(world).toArray(),lens:{fov:mark.fov,focus:mark.focus,aperture:mark.aperture}};
  const seen=asSeen(camera=>parting(camera,seat));
  const near=Object.entries(parts).filter(([,part])=>part.way).map(([name,part])=>({...part,name,course:swimCourse({number:part.number,size:part.size,stations:stationsOf(part,seen)})}));
  return {T,seat,near,crowd:lastEvening([],seen).all,parting};
}

test('The Architects hold for the drum and leave in a wave',async()=>{
  const {T,near,crowd}=await departure();
  const {crossing}=await import('/js/film-farewell-nearest-places.mjs');
  const divers=[...near,...crowd.filter(one=>one.course)];
  // Measured in the score, independent of the animation's timing marks.
  const hit=241.93;
  for(const one of divers) {
    const at=t=>new T.Vector3(...one.course(t).place);
    const before=at(hit);
    assert.ok(before.y>surface,`${one.name??one.number} left before the drum`);
    for(let frame=1;frame<=12;frame++)
      assert.ok(before.distanceTo(at(hit-frame/24))<.06,`${one.name??one.number} rushed the rest`);
    const [x,z,t]=crossing(one);
    assert.ok(t>hit&&at(t).distanceTo(new T.Vector3(x,surface,z))<.04,'a ripple misses the swimmer');
  }
  for(const one of near){
    const {place,nose}=one.course(hit), [x,z]=one.into;
    const direction=new T.Vector3(x,surface,z).sub(new T.Vector3(...place));
    assert.ok(direction.angleTo(new T.Vector3(...nose))<.25,`${one.name} is not facing its way in`);
  }
  for(const [name,beat] of [['child',0],['first',0],['catcher',1],['firstOfThree',1],['secondOfThree',3]]){
    const {course}=divers.find(one=>one.name===name), cue=hit+.4*beat;
    assert.ok(course(cue-.09).speed<.18 && course(cue+.12).speed>.24,`${name} missed beat ${beat}`);
  }
});

test('Close to the lens nobody swims through anybody',async()=>{
  const {T,seat,near,crowd,parting}=await departure();
  const all=[...near,...crowd.filter(one=>one.name&&one.course&&!one.carrier)];
  // Whoever is not there from the beginning comes from outside the picture, wing tips and all.
  const lens=new T.PerspectiveCamera(40,16/9,.1,200), move=parting(lens,seat);
  for(const one of all.filter(({from})=>from)){
    move(one.from);
    const {place,turn}=one.course(one.from);
    for(const point of [[-1,0,0],[1,0,0],[0,0,-1.05],[0,0,0]]){
      const at=new T.Vector3(...point).multiplyScalar(one.size).applyQuaternion(turn).add(new T.Vector3(...place)).project(lens);
      assert.ok(Math.abs(at.x)>1||at.z>1,`${one.name} appears inside the picture at ${one.from} s`);
    }
  }
  // The trunk, from the head to the root of the tail.
  const trunk=(one,t)=>{const {place,turn}=one.course(t);return [-1,-.5,0,.6].map(z=>new T.Vector3(0,0,z*one.size).applyQuaternion(turn).add(new T.Vector3(...place)));};
  for(let t=229.5;t<250;t+=.25){
    const here=all.filter(one=>t>=(one.from??0)).map(one=>({one,points:trunk(one,t)})).filter(({points})=>points[2].y>surface);
    for(const [i,a] of here.entries())for(const b of here.slice(0,i)){
      const apart=Math.min(...a.points.flatMap(p=>b.points.map(q=>p.distanceTo(q))));
      assert.ok(apart>.15*(a.one.size+b.one.size),`${a.one.name} and ${b.one.name} at ${t} s: ${apart.toFixed(2)}`);
    }
  }
});

test('Who looks at what is told without a gap or an overlap inside a shot',()=>{
  for(const [who,rows] of Object.entries(looks))for(const [i,[from,until,what]] of rows.entries()){
    assert.ok(until>from&&typeof what==='string',`${who}, row ${i}`);
    if(i)assert.ok(from>=rows[i-1][1],`${who} looks at two things at ${from} s`);
  }
});

test('The skin of the builders still has every place that a crowd changes',()=>{
  const read=name=>readFileSync(new URL(`../js/${name}.mjs`,import.meta.url),'utf8');
  const skin=read('pair-stroke')+read('pair-skin')+read('pair-face-form');
  for(const seam of Object.values(seams))assert.ok(skin.includes(seam),seam);
  for(const name of ['faceLids','faceMood','faceMouth','faceHead'])assert.match(faceOf(skin).single,new RegExp(`uniform [^;]*\\b${name}\\b`));
  assert.throws(()=>individual('void main(){}',{skin:true}),/has changed/);
});

test('The face block is found with other conditions inside it',()=>{
  const text=`before
#ifdef USE_INSTANCING
  const vec4 faceGaze = vec4(0.);
  #ifdef EARS
    const vec2 faceEars = vec2(1.);
  #else
    const vec2 faceEars = vec2(0.);
  #endif
#else
  uniform vec4 faceGaze;
#endif
after`;
  const {whole,single}=faceOf(text);
  assert.equal(single.trim(),'uniform vec4 faceGaze;');
  assert.equal(text.replace(whole,'').replace(/\s+/g,' '),'before after');
  assert.throws(()=>faceOf('void main(){}'),/has changed/);
});

test('Every pull of the focus in the hall has time to arrive',async()=>{
  const {sharp}=await import('/js/film-hall-focus.mjs'), {pull}=await import('/js/film-face-focus.mjs');
  for(const [scene,rows] of Object.entries(sharp))for(const [i,[from]] of rows.entries())
    if(i)assert.ok(from-rows[i-1][0]>=pull,`${scene}: the focus sets out again at ${from} s before it has arrived`);
});
