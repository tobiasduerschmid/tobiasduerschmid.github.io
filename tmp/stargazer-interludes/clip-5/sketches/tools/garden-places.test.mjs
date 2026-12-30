// The contract of js/film-garden-places.mjs: node --test tools/garden-places.test.mjs
import './sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const {swimCourse}=await import('/js/film-swim-course.mjs');
const places=await import('/js/film-garden-places.mjs');
const {bearer,dayLooks,eveningLooks,follower,passing,rippleAt,skeptic,supper}=places;
const seconds=(from,until)=>Array.from({length:Math.round((until-from)*24)+1},(_,i)=>from+i/24);

test('Everybody has time enough for every way in the garden',()=>{
  const ways=[[bearer,1.08],[follower,.68],[skeptic,1.17],...passing.map(({way,size})=>[way,size])];
  ways.forEach(([stations,size],i)=>{
    for(let number=1;number<9;number++)assert.doesNotThrow(()=>swimCourse({number,size,stations}),`way ${i}`);
  });
});

test('Nobody looks at two things at once, and nobody looks away without looking elsewhere',()=>{
  for(const [name,rows] of Object.entries({...dayLooks,...eveningLooks}))for(let i=1;i<rows.length;i++)
    assert.equal(rows[i][0],rows[i-1][1],`${name}, look ${i+1}`);
});

test('The Skeptic is on its way up within a second of its line, and does not come down again before the record stops',()=>{
  const course=swimCourse({number:14,size:1.17,stations:skeptic}), height=t=>course(t).place[1];
  assert.ok(height(501.4)>height(500.3)+.15,'it has left');
  let high=height(500.6);
  for(const t of seconds(500.6,522.3)){
    assert.ok(height(t)>high-.02,`it sinks at ${t.toFixed(2)} s`);
    high=Math.max(high,height(t));
  }
  assert.ok(high>12,'it is far above the garden');
});

test('A bite is taken, offered and eaten before the next one, and a palm rests between two strokes over the sand',()=>{
  const times=supper.bites.flatMap(({takes,offers,gone})=>[takes,offers,gone]);
  for(const row of [times,rippleAt.strokes.flat()])assert.deepEqual(row,[...row].sort((a,b)=>a-b));
  assert.ok(supper.forgets>times.at(-1));
});
