// Listening marks from the v3 mix. Test what a viewer sees after rounding
// each boundary to the first frame of the incoming shot at 24 fps.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {planRolls} from './camera-roll.mjs';
import {timelineOf,currentCut} from '../js/clip5-script.mjs';

const read = path => JSON.parse(readFileSync(new URL('..'+path,import.meta.url),'utf8'));
const script = read('/assets/clip5/'+currentCut+'.json');
const board = read(script.lines);
const film = timelineOf(script,board);
const shot = number => film.scenes.find(scene => scene.number === number);
const fps = 24;

test('The musical trims leave all 76 pictures in dialogue order with no gaps', () => {
  assert.deepEqual(film.problems, []);
  assert.equal(film.scenes.length,76);
  let previous = 0;
  for (const [index, scene] of film.scenes.entries()) {
    assert.equal(scene.number,index+1);
    assert.ok(Math.abs(previous-scene.from) < 1e-6, scene.name);
    assert.ok(scene.duration > 0, scene.name);
    previous = scene.from + scene.duration;
  }
  assert.ok(Math.abs(previous-700.69) < 1e-6);
});

test('The incoming image lands within a frame of each measured attack', () => {
  // The flute is preceded by a breath. Time the cut to the pitch.
  for (const [number,attack] of [
    [10,94.517], [12,104.582], [14,129.652],
    [20,209.527], [21,223.877],
    [24,261.162], [25,270.757],
    [35,406.197], [37,436.687], [41,464.412], [42,470.422]
  ]) {
    const {name,from} = shot(number);
    const first = Math.ceil(from*fps);
    assert.ok(Math.abs(first-attack*fps) <= 1, name+' is '+(first-attack*fps).toFixed(2)+' frames off');
  }
});

test('The last adjustment and the dive follow the words in the recorded take',()=>{
  const spoken=word=>{
    const line=board.lines.find(l=>l.timing?.some(([w])=>w===word)&&l.start>157&&l.start<176);
    return line.start+line.timing.find(([w])=>w===word)[1];
  };
  const {cues}=shot(16),paradise=shot(17);
  for(const [cue,word] of [['adjust','adjusted'],['until','Until'],['perfect','perfect']])
    assert.ok(Math.abs(cues[cue]-spoken(word))<1/fps,word);
  assert.equal(paradise.cues.perfect,cues.perfect);
  // The lens is on its way in during “perfect for them”. The next
  // scene takes over before the word “ocean”, on the same moving lens.
  assert.ok(paradise.from>spoken('them.') && paradise.from<spoken('ocean'));
});

test('The lone window holds from “It knew” through “It did it anyway”', () => {
  const line = board.lines.find(line => line.text.includes('did it anyway'));
  const start = word => line.start+line.timing.find(mark => mark[0] === word)[1];
  assert.ok(shot(41).from > start('home.') && shot(41).from <= start('knew'));
  assert.ok(shot(42).from > line.start+line.length);
});

test('The garden captions follow the spoken phrases while the viewer counts the years', () => {
  for (const [n, starts] of [[39,['This','That']], [40,['everything','could']], [42,['Nobody',"They're"]]]) {
    const line = board.lines.find(l => l.n === n);
    const captions = film.lines.filter(c => c.at >= line.start && c.at < line.start + line.length);
    assert.equal(captions.map(c => c.words).join(' '), line.text);
    assert.equal(captions[0].at, line.start);
    for (const [i, c] of captions.entries()) {
      assert.equal(c.speaker, line.speaker);
      assert.equal(c.until, captions[i+1]?.at ?? line.start + line.length);
    }
    for (const start of starts) {
      const spoken = line.start + line.timing.find(([word]) => word === start)[1];
      assert.ok(captions.some(c => c.words.startsWith(start+' ') && Math.abs(c.at-spoken) < 1/fps), start);
    }
  }
});

test('The banquet holds in silence before the glass returns', () => {
  const supper = shot(44);
  assert.equal(supper.cues.stops,522.3);
  assert.ok(shot(45).from - supper.cues.stops >= 2);
});

const planned = edit=>planRolls(edit,{folder:'takes',fps}).rolls;
test('The offline cut follows the approved dialogue through every frame', () => {
  assert.equal(script.lines,'/assets/clip5/ember-dialogue-v3-board.json');
  assert.equal(film.sound,'/assets/clip5/ember-dialogue-v3.m4a');
  const rolls=planned(film);
  let frame=0;
  for(const r of rolls){
    assert.equal(r.first,frame);
    assert.ok(r.last>r.first);
    assert.equal(r.id,film.scenes.findLast(s=>s.from<=r.first/fps).number);
    assert.equal(r.id,film.scenes.findLast(s=>s.from<=(r.last-1)/fps).number);
    frame=r.last;
  }
  assert.equal(frame,Math.round(film.length*fps));
});

test('Even a cut just after an exposure uses the same angle as the live player',()=>{
  for(const [offset,first] of [[0,24],[1e-9,25],[-1e-9,24]]){
    const edit={length:2,scenes:[{from:0},{from:1+offset}]};
    const [outgoing,incoming]=planned(edit);
    assert.equal(outgoing.last,first);
    assert.equal(incoming.first,first);
  }
});

test('Trimming the flute entrance refreshes both sides but preserves unrelated takes',()=>{
  const trimmed=structuredClone(script);
  trimmed.shots.find(s=>s.name==='garden').offset+=.1;
  const before=planned(film), after=planned(timelineOf(trimmed,board));
  const changed=after.filter((r,i)=>before[i].final!==r.final);
  assert.deepEqual(changed.map(r=>r.id),[34,35]);
  assert.equal(changed[0].last,changed[1].first);
});

test('Moving an action within a shot invalidates the take even at identical length',()=>{
  const later=structuredClone(script);
  later.shots.find(s=>s.name==='garden').cues.flowers.offset=.08;
  const [a,b]=[film,timelineOf(later,board)].map(edit=>planned(edit).find(r=>r.id===35));
  assert.equal(a.first,b.first);
  assert.equal(a.last,b.last);
  assert.notEqual(a.final,b.final);
});

test('The earlier working edit still finds its numbered reels',()=>{
  const old=read('/assets/clip5/working.json');
  const legacy=planned(timelineOf(old,read(old.lines)));
  assert.equal(basename(legacy[0].final),'01.mp4');
  assert.equal(basename(legacy.at(-1).final),'76.mp4');
  assert.notEqual(legacy[0].final,planned(film)[0].final);
});
