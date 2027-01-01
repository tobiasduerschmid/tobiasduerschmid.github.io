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

test('Everyone at the pond travels from the bank into the water',()=>{
  const {all}=lastEvening([]);
  for(const one of all){
    if(one.carrier){assert.ok(one.carrier.course);continue;}
    assert.ok(one.course,one.name??String(one.number));
    assert.ok(one.course(229.3).place[1]>surface+.6,'before the evening begins everybody is above the ring');
    assert.ok(one.course(one.goes+3).place[1]<surface-1.2,`${one.name??one.number} does not arrive`);
  }
});

async function departure(){
  const T=await import('/three/three.module.js'), {parting}=await import('/js/film-farewell-lens.mjs'), {asSeen}=await import('/js/film-as-seen.mjs');
  const {parts,stationsOf,dive,leavingWhirl,whirl}=await import('/js/film-farewell-nearest-places.mjs');
  const mark=JSON.parse(readFileSync(new URL('../assets/clip5/sets/22.json',import.meta.url),'utf8')).cameras.A, world=new T.Matrix4().fromArray(mark.world);
  const seat={eye:new T.Vector3().setFromMatrixPosition(world).toArray(),aim:new T.Vector3(0,0,-mark.focus).applyMatrix4(world).toArray(),lens:{fov:mark.fov,focus:mark.focus,aperture:mark.aperture}};
  const seen=asSeen(camera=>parting(camera,seat));
  const near=Object.entries(parts).filter(([,part])=>part.way).map(([name,part])=>({...part,name,course:dive(part,stationsOf(part,seen))}));
  whirl.numbers.forEach((number,i)=>near.push({...leavingWhirl(i,seen),name:'partner '+number}));
  return {T,seat,near,crowd:lastEvening([]).all,parting};
}

test('The fleet starts together on the pickup and keeps swimming',async()=>{
  const {T,near,crowd}=await departure();
  const {crossing,fleetTime}=await import('/js/film-farewell-nearest-places.mjs');
  const divers=[...near,...crowd.filter(one=>one.course)];
  // Measured in the score, independent of the animation's timing marks.
  const hit=241.93;
  for(const one of divers) {
    const at=t=>new T.Vector3(...one.course(t).place);
    const before=at(hit);
    assert.ok(before.y>surface,`${one.name??one.number} left before the drum`);
    // The camera should find the fleet in position as it pulls back.
    for(let frame=1;frame<=60;frame++)
      assert.ok(before.distanceTo(at(hit-frame/24))<.06,`${one.name??one.number} rushed the rest`);
    const toEntry=new T.Vector3(one.into[0],surface,one.into[1]).sub(before).normalize();
    const progress=(t,dt)=>at(t+dt).sub(at(t)).dot(toEntry);
    assert.ok(progress(hit,.125)>.003,`${one.name??one.number} missed the first three frames`);
    for(let t=hit+.125;t<one.goes-.25;t+=.25)
      assert.ok(progress(t,.25)>.04,`${one.name??one.number} stalled at ${t} s`);
    const [x,z,t]=crossing(one);
    assert.ok(t>hit&&at(t).distanceTo(new T.Vector3(x,surface,z))<.04,'a ripple misses the swimmer');
  }
  for(const one of near){
    const {place,nose}=one.course(hit), [x,z]=one.into;
    const direction=new T.Vector3(x,surface,z).sub(new T.Vector3(...place));
    assert.ok(direction.angleTo(new T.Vector3(...nose))<.25,`${one.name} is not facing its way in`);
  }
  const entries=divers.map(one=>crossing(one,t=>one.course(fleetTime(t)).place)[2]).sort((a,b)=>a-b);
  assert.ok(entries[0]<hit+1.5 && entries.at(-1)>251.55,'the fleet should keep arriving through the camera move');
  for(let i=1;i<entries.length;i++)
    assert.ok(entries[i]-entries[i-1]<1,'no empty second between entries');
});

test('The crowd carries momentum through the brine after steering round neighbours',async()=>{
  const {T}=await import('./builders-on-paper.mjs');
  const {goodbyes}=await import('/js/film-goodbyes.mjs');
  const {watchers}=await import('/js/film-gallery-watchers.mjs');
  const {fromGallery}=await import('/js/film-goodbye-places.mjs');
  const {fleetTime}=await import('/js/film-farewell-nearest-places.mjs');
  const scene=new T.Scene(), crowd=goodbyes(scene);
  const gallery=watchers(scene,{departure:fromGallery,keepClear:a=>Math.cos(a)>.55});
  crowd.plan(gallery,[]);
  // Read the bodies as drawn. Their nominal courses alone miss the recoil.
  const swimmers=[],matrix=new T.Matrix4();
  crowd.root.traverse(mesh=>{
    if(mesh.isInstancedMesh)for(let i=0;i<mesh.count;i++)swimmers.push({mesh,i});
  });
  let entries=0;
  for(let frame=247*24;frame<=254*24;frame++){
    const t=frame/24;
    crowd.at(fleetTime(t));
    for(const one of swimmers){
      one.mesh.getMatrixAt(one.i,matrix);
      const place=new T.Vector3().setFromMatrixPosition(matrix);
      if(one.last){
        if(one.last.y>=surface&&place.y<surface)entries++;
        assert.ok(one.last.y>=surface||place.y<surface,'resurfaced at '+t);
        const velocity=place.clone().sub(one.last).multiplyScalar(24);
        if(Math.abs(place.y-surface)<1.4){
          const nose=new T.Vector3().setFromMatrixColumn(matrix,2).negate();
          assert.ok(velocity.dot(nose)>0,'reversed course at '+t);
          // Even a full stroke should not add half a metre per second in one frame.
          if(one.velocity)assert.ok(velocity.distanceTo(one.velocity)<.5,'abrupt impulse at '+t);
        }
        one.velocity=velocity;
      }
      one.last=place;
    }
  }
  assert.ok(entries>50,'the converging crowd must actually enter the pool');
});

test('A swimmer yielding for more than three seconds still starts its wake at actual contact',async()=>{
  const {crossing}=await import('/js/film-farewell-nearest-places.mjs');
  const course=t=>[t-250,surface+.65*(251.35-t),2];
  const [x,,time]=crossing({goes:248,size:1},course,260);
  assert.ok(Math.abs(time-251.35)<1/24&&Math.abs(x-1.35)<.05,'early wake on a delayed lane');
});

test('The lamp bearer carries speed into the ring and crosses on the drum',async()=>{
  const {T}=await import('./builders-on-paper.mjs');
  const {bearer}=await import('/js/film-lamp-passage.mjs');
  const {swimmer}=await import('/js/film-swimmers.mjs');
  const {crookedLamp}=await import('/js/film-lamp.mjs');
  const {ring}=await import('/js/film-ring-flight.mjs');
  const scene=new T.Scene(), lamp=crookedLamp(scene,[-1.5,2.85,9]);
  const figure=await swimmer(scene,{number:3,kind:'architects',at:[0,3,10],size:1.26});
  const {course,dip}=bearer({lamp,cast:{figure},glow:new T.PointLight()},false);
  const at=t=>new T.Vector3(...course(t).place);
  const speed=t=>at(t).distanceTo(at(t+1/24))*24;
  const contact=new T.Vector3(-1.92,surface,2.98);
  assert.ok(at(246).distanceTo(contact)>5.6,'the run-up still starts too close to the pond');
  assert.ok(at(246).y>surface+2.4,'the run-up still starts too low over the pond');
  for(let t=246;t<ring.beat;t+=.125)
    assert.ok(at(t).distanceTo(at(t+.125))>.08,'lost the carry at '+t);
  assert.ok(speed(250.4)>speed(247.2)+.15,'the approach never gathers speed');
  assert.ok(speed(ring.beat)>speed(251.4)+.7,'the surge into the beat is missing');
  assert.ok(speed(ring.beat)>2.4,'the crossing itself still looks parked');
  assert.ok(Math.abs(speed(ring.beat)-speed(ring.beat-1/24))<.28,'speed jumps at the surface');
  assert.ok(Math.abs(dip[2]-ring.beat)<1/24,'surface hit missed the drum');
  assert.ok(at(dip[2]-1/24).y>surface&&at(dip[2]).y<=surface,'wake misses entry');
  assert.ok(at(247.2).y<3.85,'the lead still sits over the pond action');
  // Inspect the wing that is actually drawn. The frame of highest thrust
  // should be a downstroke, not a glide driven by a separate speed curve.
  const {ROUND,strokeTable}=await import('/js/pair-stroke.mjs');
  const {data,width}=strokeTable().image;
  const wing=t=>{
    figure.swim(course(t).swim.seconds);
    const middle=figure.skin.moving.swim.value.x-.25;
    return data[4*Math.floor((middle%ROUND)*width/ROUND)];
  };
  assert.ok(wing(ring.beat-.16)-wing(ring.beat+.06)>.55,'wings miss the drum');
  assert.ok(speed(ring.beat)>2.4*speed(ring.beat-.65),'missing the final push');
  assert.ok(speed(ring.beat+.25)>.7*speed(ring.beat),'momentum lost in the brine');
  for(let frame=246*24;frame<266*24;frame++){
    const t=frame/24;
    const rate=24*(course(t+1/24).swim.seconds-course(t).swim.seconds);
    assert.ok(rate>0&&rate<5,'wing clock jumps or runs backward at '+t);
    if(t>261.2)assert.ok(speed(t)<1.9,'the look back surges toward the lens at '+t);
  }
  let heading=null;
  for(let t=246;t<262.2;t+=1/24){
    const here=at(t), next=at(t+1/24), travel=next.clone().sub(here);
    const nose=new T.Vector3(0,0,-1).applyQuaternion(course(t).turn);
    assert.ok(travel.length()*24>.48,'the lead parks at '+t.toFixed(2));
    assert.ok(travel.dot(nose)>0,'the lead faces away from its swim at '+t.toFixed(2));
    if(heading)assert.ok(heading.angleTo(course(t).turn)<.18,'the body snaps at '+t.toFixed(2));
    heading=course(t).turn.clone();
  }
});

test('The school swims faster through the hall approach',async()=>{
  const {T}=await import('./builders-on-paper.mjs');
  const {goodbyes}=await import('/js/film-goodbyes.mjs');
  const {watchers}=await import('/js/film-gallery-watchers.mjs');
  const {fromGallery}=await import('/js/film-goodbye-places.mjs');
  const {fleetTime}=await import('/js/film-farewell-nearest-places.mjs');
  const scene=new T.Scene(), crowd=goodbyes(scene);
  crowd.plan(watchers(scene,{departure:fromGallery,keepClear:a=>Math.cos(a)>.55}),[]);
  const bodies=[];
  crowd.root.traverse(mesh=>{
    if(mesh.isInstancedMesh)for(let i=0;i<mesh.count;i++)bodies.push({mesh,i});
  });
  const matrix=new T.Matrix4();
  const sample=t=>{
    crowd.at(fleetTime(t));
    return bodies.map(({mesh,i})=>{
      mesh.getMatrixAt(i,matrix);
      return new T.Vector3().setFromMatrixPosition(matrix);
    });
  };
  const before=sample(248), after=sample(248.1);
  const speeds=before.map((place,i)=>place.distanceTo(after[i])/.1).filter((_,i)=>before[i].lengthSq()>.01).sort((a,b)=>a-b);
  assert.ok(speeds[Math.floor(speeds.length/2)]>1.36,'the school is still cruising too slowly');
});

test('Far swimmers finish their turn before the sea is clear, each on its own clock',async()=>{
  const {T}=await import('./builders-on-paper.mjs');
  const {goodbyes}=await import('/js/film-goodbyes.mjs');
  const {watchers}=await import('/js/film-gallery-watchers.mjs');
  const {fromGallery}=await import('/js/film-goodbye-places.mjs');
  const {ring,intoSea}=await import('/js/film-ring-flight.mjs');
  const scene=new T.Scene(), crowd=goodbyes(scene);
  crowd.plan(watchers(scene,{departure:fromGallery,keepClear:a=>Math.cos(a)>.55}),[]);
  const bodies=[];
  crowd.root.traverse(mesh=>{
    if(mesh.isInstancedMesh)for(let i=0;i<mesh.count;i++)bodies.push({mesh,i});
  });
  const matrix=new T.Matrix4(), place=new T.Vector3(), turn=new T.Quaternion(), size=new T.Vector3();
  const sample=t=>{
    crowd.at(t,crowd.journey);
    return bodies.map(({mesh,i})=>{
      mesh.getMatrixAt(i,matrix);
      matrix.decompose(place,turn,size);
      const sea=new T.Object3D();
      sea.position.copy(place);
      intoSea(sea);
      return {reach:sea.position.length(),nose:new T.Vector3(0,0,-1).applyQuaternion(turn),size:size.x};
    });
  };
  const enter=sample(ring.enter), mid=sample(ring.enter+.55), clear=sample(ring.clear), later=sample(ring.clear+.8);
  const far=enter.map((one,i)=>one.size>.05&&one.reach>8?i:null).filter(i=>i!=null);
  assert.ok(far.length>40,'the far school is missing');
  const remain=far.map(i=>clear[i].nose.angleTo(later[i].nose));
  const settled=remain.filter(angle=>angle<.21).length;
  assert.ok(settled>.9*far.length,`${far.length-settled} far swimmers are still turning after the sea is clear`);
  const turned=far.map(i=>enter[i].nose.angleTo(mid[i].nose));
  const mean=turned.reduce((sum,angle)=>sum+angle,0)/turned.length;
  const spread=Math.sqrt(turned.reduce((sum,angle)=>sum+(angle-mean)**2,0)/turned.length);
  assert.ok(spread>.08,'the far school turned as one body');
});

test('three lead swimmers enter together and the largest change in speed lands on the bass attack',async()=>{
  const {T,near,crowd}=await departure();
  const {fleetTime}=await import('/js/film-farewell-nearest-places.mjs');
  const accent=243.145, frame=1/24;
  const swimmers=[...near,...crowd.filter(one=>one.course)];
  const entries=[];
  const leadFrames=34;
  const change=Array(leadFrames+12).fill(0);
  for(const one of swimmers){
    const point=t=>new T.Vector3(...one.course(fleetTime(t)).place);
    if(point(accent-frame/2).y>surface && point(accent+frame/2).y<surface)entries.push(point(accent));
    const delta=i=>point(accent+i*frame).distanceTo(point(accent+(i-1)*frame));
    for(let i=0;i<change.length;i++)change[i]+=delta(i-leadFrames+1)-delta(i-leadFrames);
  }
  assert.equal(entries.length,3,'three swimmers should cross within one frame centred on the bass hit');
  for(const [i,p] of entries.entries())for(const q of entries.slice(i+1))
    assert.ok(p.distanceTo(q)>1.5,'the first three entries need separate lanes');
  assert.equal(change.indexOf(Math.max(...change)),leadFrames);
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
