// The contract of js/film-swim-course.mjs: node --test tools/swim-course.test.mjs
import './sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const {strokePace,swimCourse}=await import('/js/film-swim-course.mjs');
const picture=1/24, size=1.25, back=[0,0,1];
const apart=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const angle=(a,b)=>Math.acos(Math.min(1,Math.max(-1,a.reduce((sum,v,i)=>sum+v*b[i],0))));

// The ways that the film asks for: a turn, a long way, a climb, a rest, a quarter turn on the spot.
const stations=[
  {at:10,place:[0,0,8],nose:[1,0,0],back},
  {leave:12,at:15,place:[.6,.8,8],nose:[0,1,0],back},
  {leave:17,at:29,place:[14,2,6]},
  {leave:29,at:35,place:[14,7,6],nose:[0,1,.1],back},
  {leave:41,at:43.4,place:[14,7,6],nose:[1,0,0],back}
];
const pictures=(course,from,until)=>Array.from({length:Math.round((until-from)/picture)},(_,i)=>({t:from+i*picture,...course(from+i*picture)}));
const crowd=Array.from({length:12},(_,number)=>swimCourse({number,size,stations}));

test('It arrives where it was sent, facing as it was told, and stays there',()=>{
  for(const course of crowd){
    stations.forEach(({at,place,nose},i)=>{
      const way=i?Math.max(size,apart(place,stations[i-1].place)):size, now=course(at);
      assert.ok(apart(now.place,place)<.07*way,`station ${i}: ${apart(now.place,place).toFixed(3)} away`);
      if(nose)assert.ok(angle(now.nose,nose.map(v=>v/Math.hypot(...nose)))<.12,`station ${i} faces wrong`);
    });
    assert.ok(apart(course(60).place,stations.at(-1).place)<.01);
    assert.ok(apart(course(2).place,stations[0].place)<1e-6);
  }
});

test('Its speed never jumps between two pictures',()=>{
  for(const course of crowd){
    const all=pictures(course,8,48), top=Math.max(...all.map(one=>one.speed));
    for(let i=1;i<all.length;i++){
      assert.ok(Math.abs(all[i].speed-all[i-1].speed)<.2*top,`speed jumps at ${all[i].t.toFixed(2)} s`);
      assert.ok(angle(all[i].nose,all[i-1].nose)<.14,`the nose jumps at ${all[i].t.toFixed(2)} s`);
    }
  }
});

test('No body travels far without a stroke: it only gains speed while its wings push, and slows in the glide',()=>{
  for(const course of crowd){
    let way=0;
    const all=pictures(course,8,48);
    for(let i=1;i<all.length;i++){
      way=all[i].push>.05?0:way+apart(all[i].place,all[i-1].place);
      assert.ok(way<2*2*size,`${way.toFixed(2)} units without a stroke at ${all[i].t.toFixed(2)} s`);
      if(all[i].push<.002&&all[i-1].push<.002)assert.ok(all[i].speed<=all[i-1].speed+.01,`faster without a push at ${all[i].t.toFixed(2)} s`);
    }
  }
});

test('Wings come down in the body of the drawn builder when the course says that they push',async()=>{
  const {strokeTable,ROUND}=await import('/js/pair-stroke.mjs');
  const {data}=strokeTable().image, rows=data.length/4;
  const wing=own=>data[4*(Math.floor(((own/ROUND)%1+1)%1*rows))];
  for(const course of crowd)for(const now of pictures(course,10,44))if(now.push>.3)
    assert.ok(wing(now.own-.35)>wing(now.own-.15),`the wing does not fall at ${now.t.toFixed(2)} s`);
});

test('Between the strokes the wings neither race nor stand still',()=>{
  for(const course of crowd){
    const all=pictures(course,8,48);
    for(let i=1;i<all.length;i++){
      const rate=(all[i].own-all[i-1].own)/picture;
      assert.ok(rate>.35&&rate<3.6,`the wings beat ${rate.toFixed(2)} times as fast as they do by themselves at ${all[i].t.toFixed(2)} s`);
    }
  }
});

test('A turn: the head first, a bank of 30 to 40 degrees into it, the tail last',()=>{
  for(const course of crowd){
    const all=pictures(course,11.5,15), from=course(11).nose;
    const share=now=>angle(now.nose,from)/(Math.PI/2), half=all.find(now=>share(now)>.5).t;
    const extreme=read=>all.reduce((a,b)=>Math.abs(read(b))>Math.abs(read(a))?b:a);
    const bank=extreme(now=>now.bank);
    assert.ok(Math.abs(bank.bank)>.5&&Math.abs(bank.bank)<.7,`bank ${bank.bank}`);
    // It turns from +x to +y seen from its back: to its left. The left wing dips, the head looks left (−x of the body).
    assert.ok(bank.bank>0&&extreme(now=>now.swim.gaze[0]).swim.gaze[0]<0&&extreme(now=>now.swim.bank).swim.bank<0);
    assert.ok(extreme(now=>now.swim.gaze[0]).t<bank.t+.05&&extreme(now=>now.swim.bank).t>bank.t+.1&&half<14.2);
  }
});

test('Any second can be opened directly, and a crowd does not beat in step',()=>{
  const course=swimCourse({number:3,size,stations}), again=swimCourse({number:3,size,stations});
  course(40);
  assert.deepEqual(course(13.1),again(13.1));
  for(let t=16;t<48;t+=picture){
    const down=crowd.filter(one=>one(t).push>.4).length;
    assert.ok(down<=.75*crowd.length,`${down} of ${crowd.length} beat together at ${t.toFixed(2)} s`);
  }
});

test('A way without time to glide is refused in words',()=>{
  assert.throws(()=>swimCourse({number:1,size,stations:[{at:0,place:[0,0,0],nose:[0,0,-1]},{at:.4,place:[3,0,0]}]}),/more time/);
});

test('The three friends at the window reach every one of their places without a jump',async()=>{
  const {courses}=await import('/js/film-window-places.mjs');
  for(const [name,stations] of Object.entries(courses)){
    const course=swimCourse({number:name.length,size,stations}), all=pictures(course,26.9,94.8);
    stations.forEach(({at,place})=>assert.ok(apart(course(at).place,place)<.12,`${name} is late at ${at} s`));
    for(let i=1;i<all.length;i++)
      assert.ok(Math.abs(all[i].speed-all[i-1].speed)<.35&&angle(all[i].nose,all[i-1].nose)<.17,`${name} jumps at ${all[i].t.toFixed(2)} s`);
  }
});

test('Whoever swims on and on surges with every push, glides, and slows until the next one',()=>{
  const at=[3,6.4,10.9,14.5,19], pace=strokePace({number:7,pushes:at.map(at=>({at,effort:1.3})),from:-4,until:26});
  const speed=t=>{const [a,b]=[t-.04,t+.04].map(s=>pace(s).shares.reduce((x,y)=>x+y,0));return (b-a)/.08;};
  at.forEach((push,i)=>{
    const next=at[i+1]??25, before=speed(push-.9), surge=Math.max(...Array.from({length:20},(_,k)=>speed(push-.4+.07*k)));
    assert.ok(pace(push).push>.25,`the wings do not push at ${push} s`);
    assert.ok(surge>1.5*before&&speed(next-.9)<.6*surge,`no surge and glide at ${push} s`);
    assert.ok(pace(push-1).shares[i]<.1,`push ${i} moves the body before it happens`);
    if(push+7<26)assert.ok(pace(push+7).shares[i]>.9,`push ${i} never gives its whole way`);
  });
  assert.deepEqual(pace(12.3),strokePace({number:7,pushes:at.map(at=>({at,effort:1.3})),from:-4,until:26})(12.3));
  assert.throws(()=>strokePace({number:7,pushes:[{at:3},{at:3.5}],from:0,until:9}),/too close/);
});
