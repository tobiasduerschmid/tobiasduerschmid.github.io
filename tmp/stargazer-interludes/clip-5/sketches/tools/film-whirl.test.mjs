// The crew of the whirl and the pair before the window (shot 34): node --test tools/film-whirl.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bodies,gaps} from './film-whirl-touch.mjs';

const {crossings,lanes,together,whirlCourses}=await import('/js/film-whirl-courses.mjs');
const {school}=await import('/js/whirl-scene.mjs');
const {joint,withFreeWing}=await import('/js/film-free-wing.mjs');
const {swimming}=await import('/js/pair-stroke.mjs');
const {gazeOf}=await import('/js/film-glance.mjs');
const {neckFor,pointing}=await import('/js/film-neck.mjs');
const T=await import('/three/three.module.js');
const seconds=58, step=1/12, courses=whirlCourses({members:lanes(school.rows).map(row=>({row})),seconds});
const speed=(course,t)=>course(t+.05).place.distanceTo(course(t-.05).place)/.1;

test('Everybody pushes every two and a half to five and a half seconds, each at its own time',()=>{
  const all=courses.map(course=>{
    const pushes=[];
    let pushing=false;
    for(let t=0;t<seconds;t+=step){
      const {push}=course(t);
      if(push>.22&&!pushing)pushes.push(t);
      pushing=push>.22||pushing&&push>.1;
    }
    return pushes;
  });
  all.forEach((pushes,i)=>{
    if(crossings.some(({who})=>who===i))return;
    pushes.slice(1).forEach((at,k)=>assert.ok(at-pushes[k]>2.2&&at-pushes[k]<5.8,`${i} rests ${(at-pushes[k]).toFixed(1)} s at ${at.toFixed(1)} s`));
  });
  for(let t=2;t<seconds;t+=1){
    const together=all.filter(pushes=>pushes.some(at=>Math.abs(at-t)<.3)).length;
    assert.ok(together<30,`${together} of 60 push together at ${t} s`);
  }
});

test('the approaching school is already gliding when the hull comes into view',()=>{
  // The outside view sees the same swimmers before the cabin clock reaches zero.
  for(const [i,course] of courses.entries()){
    let before=course(-14);
    for(let frame=1;frame<=14*24;frame++){
      const t=-14+frame/24,now=course(t);
      assert.ok(before.place.distanceTo(now.place)>1e-5,'stalled swimmer '+i+' at '+t);
      assert.ok(before.nose.angleTo(now.nose)<.1,'heading snapped on swimmer '+i+' at '+t);
      before=now;
    }
  }
});

test('They surge with a push and slow in the glide, and never jump',()=>{
  courses.forEach((course,i)=>{
    const all=Array.from({length:seconds/step},(_,k)=>speed(course,k*step));
    assert.ok(Math.max(...all)>1.8*Math.min(...all),`${i} slides evenly`);
    all.slice(1).forEach((v,k)=>assert.ok(Math.abs(v-all[k])<.25,`${i} jerks at ${(k*step).toFixed(2)} s`));
  });
});

test('Two pairs stay side by side, and whoever crosses comes near the axis and arrives in the ring',()=>{
  for(const [a,b] of together)for(let t=0;t<seconds;t+=2){
    const d=courses[a](t).place.distanceTo(courses[b](t).place);
    assert.ok(d>2.1&&d<3.4,`${a} and ${b} are ${d.toFixed(2)} m apart at ${t} s`);
  }
  const radius=(who,t)=>{const {x,z}=courses[who](t).place;return Math.hypot(x,z);};
  for(const {who,from,until} of crossings){
    assert.ok(Math.min(...Array.from({length:20},(_,k)=>radius(who,from+k*(until-from)/20)))<2.4);
    assert.ok(radius(who,Math.min(seconds,until+5))>4);
  }
});

test('Nobody touches anybody (a few seconds; tools/film-whirl-touch.mjs looks at all of them)',()=>{
  for(const t of [5.5,9,24.5,35.5,45,50])assert.equal(gaps(bodies(courses,t),.08).size,0,`somebody touches at ${t} s`);
});

test('The free wing finds its place in the shader of the strokes, and says so if that has changed',()=>{
  assert.ok(withFreeWing(swimming).includes('swept(p, wings(p))'));
  assert.throws(()=>withFreeWing(swimming.replace(joint,'')),/does not find/);
});

test('A head turns to the side on which a thing is, only while the table says so',()=>{
  const body=new T.Matrix4(), rows=[[2,5,'lamp']], place=()=>new T.Vector3(2,0,-1);
  assert.ok(gazeOf(rows,3.5,body,place)[0]>.15);
  assert.deepEqual(gazeOf(rows,8,body,place),[0,0]);
});

test('A neck brings the nose to where it should point with the crown up in the picture, without a jump between close wishes',()=>{
  const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0), up=[0,0,-1];
  let last;
  for(let a=-1.2;a<=1.2;a+=.05){
    const nose=[Math.sin(a),.3,-Math.cos(a)], angles=neckFor(nose,up), now=pointing(angles);
    assert.ok(dot(now.nose,nose)/Math.hypot(...nose)>.5&&dot(now.crown,up)>-.1,`bad at ${a.toFixed(2)}`);
    if(last&&Math.abs(a)>.3)assert.ok(angles.every((x,i)=>Math.abs(x-last[i])<.35),`jumps at ${a.toFixed(2)}`);
    last=angles;
  }
});
