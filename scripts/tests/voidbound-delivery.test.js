const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const drill = require('../../assets/voidbound/metahuman/drill.json');
const voice = require('../../assets/voidbound/metahuman/voice.json');
const interviews = import('../../js/voidbound/performance.mjs');

test('the local editor offers each recorded human performance with its spoken transcript',async()=>{
  const { recordings } = await import('../tools/voidbound-audition/catalog.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { clips } = require('../../assets/voidbound/metahuman/index.json');
  const expected = new Set(clips);
  const portraits = require('../../assets/voidbound/opening-performances.json');
  const cutaways = require('../../assets/voidbound/opening-cutaways.json');
  for (const shot of prologue) {
    for (const [i, line] of shot.lines.entries()) {
      const id = shot.id+'-'+i;
      if (line.person==='kite') continue; // The ship computer has no human face.
      if (!(id in portraits || id in cutaways)) continue;
      expected.add(id);
      assert.equal(recordings.get(id)?.transcript, line.words, id);
      assert.equal(recordings.get(id)?.person, line.person, id);
    }
  }
  assert.deepEqual(new Set(recordings.keys()),expected);
  for (const clip of clips) assert.ok(recordings.get(clip).transcript.trim(),clip);
});

test('every bridge and interview solve belongs to its current MP3, including same-length retakes',()=>{
  const assets = path.resolve(__dirname,'../../assets/voidbound');
  const { clips } = require(path.join(assets,'metahuman/index.json'));
  const stale = clips.filter(clip=>{
    const track = require(path.join(assets,'metahuman',clip+'.json'));
    const recording = readFileSync(path.join(assets,'speech',clip+'.mp3'));
    return track.sourceSha256 !== createHash('sha256').update(recording).digest('hex');
  });
  assert.deepEqual(stale,[],'Rebuild these facial performances from the current recordings');
});

async function stageFor(track, person, tracks = new Map([[track.clip,track]])) {
  const { createPerformance } = await interviews;
  const audio = { currentSrc:track.clip+'.mp3', duration:track.duration,
    paused:false, ended:false, hasAttribute: key => key === 'src' };
  const dataset = { person, speaking:'stakeholder', reply:track.clip };
  const play = createPerformance({ dataset,
    querySelector: selector => selector === '[data-stage-audio]' ? audio : null,
  },null,tracks);
  return { audio, dataset, at(seconds,wallTime=seconds*1000) {
    audio.currentTime=seconds;
    return play(wallTime);
  }};
}

test('officers meet the interviewer’s eyes, check the evidence and reconnect', async () => {
  // Times inside the opening statement, the look at the panel and the
  // conclusion of each answer. Allow a change of fixation across the face.
  for (const [person, clip, lookAway, back] of [
    ['engineer','drill',2.8,6.5], ['captain','air-need',3.6,5.8], ['pilot','orders',3.2,6.1],
  ]) {
    const reply = await stageFor(require('../../assets/voidbound/metahuman/'+clip+'.json'),person);
    const onListener = ({gazeX,gazeY}) => Math.hypot(gazeX+.26,gazeY-.14)<.14;
    assert.ok(onListener(reply.at(.25)),person+' addresses the student');
    assert.ok(reply.at(lookAway).gazeY>.45,person+' checks the panel');
    assert.ok(onListener(reply.at(back)),person+' returns to the student');
  }
});

for (const [person,track,time] of [['engineer',drill,4.56],['captain',voice,3.25]]) {
  test(person+' reaches the same expression on the word after a skip, stall or paused seek',async()=>{
    const live = await stageFor(track,person);
    const direct = await stageFor(track,person);
    for (let i=0; i<time*60; i++) live.at(i/60);
    const target = live.at(time);
    assert.ok(target.inner>.35,'the admission should register in the inner brows');
    assert.deepEqual(direct.at(time,0),target);
    delete live.dataset.speaking;
    assert.deepEqual(live.at(time,8000),target,'buffering holds the face');
    live.dataset.speaking='stakeholder';
    live.at(time+.35,8500);
    live.audio.paused=true;
    delete live.dataset.speaking;
    assert.deepEqual(live.at(time,9100),target,'paused seek on the same recording');
    assert.deepEqual(live.at(time,9200),target);
    assert.deepEqual(live.at(0,9300),direct.at(0,9300),'seek all the way to the start');
    live.audio.paused=false;
    live.dataset.speaking='stakeholder';
    for (const speed of [.5,1.75]) {
      const replay = await stageFor(track,person);
      for (let frame=0; frame*speed/24<time; frame++) replay.at(frame*speed/24,frame*1000/24);
      assert.deepEqual(replay.at(time,time*1000/speed),target);
    }
  });
}

test('Sophia keeps the viewer in sight as pride gives way to worry in the introductions',async()=>{
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { portraitCuts, performanceAt, openingTracks } = await import('../../js/voidbound/opening-acting.mjs');
  const shot = prologue.find(s=>s.id==='preface');
  for (const takes of [{},require('../../assets/voidbound/opening-cutaways.json')]) {
    const cut = portraitCuts(shot,openingTracks(shot,takes)).find(c=>c.person==='hana');
    const at = (i,word)=>performanceAt(shot,cut,
      cut.lines[i].start+openingPerformances['preface-'+i][1][word]/100+.45);
    const proud=at(0,'father'), anxious=at(0,'danger');
    assert.ok(proud.smile>anxious.smile+.22 && anxious.inner>proud.inner);
    for (const pose of [proud,anxious,at(1,'paradise'),at(2,'curious')]) {
      assert.ok(Math.hypot(pose.gazeX+.60,pose.gazeY-.49)<.18);
    }
  }
});

test('an expression starts around the eyes, can hold to another word and releases to the underlying thought', async()=>{
  const { createEmotionTrack }=await import('../../js/face-engine/index.mjs');
  const base={brow:0,smile:-.1,blink:1,jaw:0,mandible:.28,gazeX:.1};
  const cue={at:'first',until:'second',emotion:'joy',intensity:.8,attack:.3,release:.4};
  const at=createEmotionTrack({ words:{first:2,second:4}, cues:[cue] });
  const soft=createEmotionTrack({ words:{first:2,second:4}, cues:[cue], intensity:.5 });
  assert.deepEqual(at(2,base),base);
  assert.ok(at(2.05,base).brow>0 && at(2.05,base).smile===base.smile);
  const held=at(3.8,base);
  assert.ok(held.smile>soft(3.8,base).smile && soft(3.8,base).smile>0);
  assert.equal(held.blink,1);
  assert.equal(held.gazeX,.1);
  assert.deepEqual([held.jaw,held.mandible],[0,.28]);
  assert.deepEqual(at(4.7,base),base);
  assert.deepEqual(at(3.8,base),held);
});

test('overlapping emotions share available motion and leave missing words silent',async()=>{
  const { createEmotionTrack }=await import('../../js/face-engine/index.mjs');
  const cues=[{at:0,emotion:'regret'},{at:.1,emotion:'joy'},{at:'cut',emotion:'alarm'}];
  const first=createEmotionTrack({cues});
  const reverse=createEmotionTrack({cues:cues.toReversed()});
  assert.deepEqual(first.missing,['cut']);
  assert.deepEqual(first(.6),reverse(.6));
  assert.ok(Object.values(first(.6)).every(x=>x>=-1 && x<=1));
  assert.ok(first(.6).smile>-.38 && first(.6).smile<.68);
  for (const emotion of ['missing',{jaw:.4},{blink:1},{inner:NaN}]) {
    assert.throws(()=>createEmotionTrack({cues:[{at:0,emotion}]}));
  }
});

test('a mood is on the face before the first word',async()=>{
  const { createEmotionTrack, emotions }=await import('../../js/face-engine/index.mjs');
  const words={ hey:.06, beautiful:1 };
  const at=createEmotionTrack({ words, mood:['joy',.5] });
  for (const t of [-.5,0,words.hey]) for (const [key,value] of Object.entries(emotions.joy)) {
    assert.ok(Math.abs(at(t)[key]-.5*value)<=.02,`${key} is ${at(t)[key]} at ${t} s`);
  }
  assert.deepEqual(at(60),at(0),'a line without a cue keeps its mood');
  assert.throws(()=>createEmotionTrack({ mood:['longin',.5] }),/longin/);
  assert.throws(()=>createEmotionTrack({ mood:['joy',1.5] }));
});

test('the last feeling of a line stays or lets go, as the line asks',async()=>{
  const { createEmotionTrack }=await import('../../js/face-engine/index.mjs');
  const words={ hey:.06, beautiful:1 };
  const line=end=>createEmotionTrack({ words, mood:['joy',.5], end,
    cues:[{ at:'beautiful', emotion:'joy', intensity:.8 },{ at:'hey', emotion:'interest', intensity:.3 }] });
  const held=line('hold'), eased=line('ease');
  const before=held(.9).smile, raised=held(1.6).smile;
  assert.ok(raised>before+.15,`“beautiful” raises the smile from ${before} to ${raised}`);
  assert.equal(held(6.5).smile,raised,'still there five seconds later');
  assert.equal(eased(1.6).smile,raised);
  const left=eased(3).smile;
  assert.ok(raised-left>=.8*(raised-before),`${left} is left of the smile after two seconds`);
  assert.equal(eased(5).smile ?? 0,0,'the mood goes with the last feeling');
});

test('a cue that never lets go holds under everything that follows',async()=>{
  const { createEmotionTrack }=await import('../../js/face-engine/index.mjs');
  const at=createEmotionTrack({ cues:[{ at:0, emotion:'concern', hold:Infinity },{ at:2, emotion:'interest', intensity:.4 }] });
  assert.ok(at(3600).inner>0);
  assert.deepEqual(at(3600),at(1),'the second feeling has come and gone');
  assert.throws(()=>createEmotionTrack({ cues:[{ at:0, emotion:'concern', hold:-1 }] }),/hold/);
  assert.throws(()=>createEmotionTrack({ cues:[{ at:0, emotion:'concern', hold:NaN }] }),/hold/);
});

test('fear and alarm open the eyes',async()=>{
  const { emotions }=await import('../../js/face-engine/index.mjs');
  const { alarm, danger }=await import('../../js/voidbound/poses.mjs');
  for (const [name,{ squint }] of Object.entries({ 'the emotion alarm':emotions.alarm, 'the pose alarm':alarm })) {
    assert.ok(squint<0,`${name} has a squint of ${squint}`);
  }
  assert.ok(danger.squint<=0,'nobody narrows the eyes at a danger that comes closer');
});

test('each shipped performance cue resolves against its own recording',async()=>{
  const { deliveries }=await import('../../js/voidbound/delivery-cues.mjs');
  const { planLine }=await import('../../js/voidbound/delivery.mjs');
  for (const clip of Object.keys(deliveries)) {
    assert.deepEqual(planLine({clip,end:12}).missing,[],clip);
  }
});

test('the notes of an answer name words that its recording says',async()=>{
  const { notedWords }=await import('../../js/voidbound/acting.mjs');
  const { performances }=await import('../../js/voidbound/speech-cues.mjs');
  const { clips }=require('../../assets/voidbound/metahuman/index.json');
  // The crew's lines on a board have their notes by line, not by clip (board-crew-acting.mjs), and
  // stargazer-crew-acting.test.js checks those against the words of each recording.
  for (const clip of clips.filter(name=>!name.startsWith('crew-'))) {
    const words=notedWords(clip);
    assert.ok(words.length,clip+' has no notes');
    // Without its word a look comes at an arbitrary moment and an accent never.
    assert.deepEqual(words.filter(word=>!Object.hasOwn(performances[clip][1],word)),[],clip);
  }
});

test('replacing the delivery leaves contacts and mouth timing intact, with or without a solve',async()=>{
  const { auditionLine }=await import('../../js/voidbound/delivery.mjs');
  for (const track of [drill,null]) {
    const play=settings=>auditionLine('engineer','drill',drill.duration,track,settings);
    const at=emotion=>play({cues:[{at:'primary',emotion,attack:.12,hold:.8}]});
    const joy=at('joy'), alarm=at('alarm');
    assert.ok(joy(.97).smile>alarm(.97).smile+.5);
    for(let frame=38;frame<=95;frame++) {
      const a=joy(frame/60), b=alarm(frame/60);
      for (const key of ['jaw','mandible','tongue','round','pucker','raise','dental','compression','blink','gazeX','gazeY']) {
        assert.equal(a[key],b[key],key);
      }
    }
    const strong=play({speech:{jaw:1.3,lips:1.3}});
    const soft=play({speech:{jaw:.7,lips:.7}});
    assert.ok(strong(.97).jaw<.04 && strong(.97).mandible>.1);
    assert.ok(strong(1.07).jaw>soft(1.07).jaw);
    assert.ok(strong(1.07).wide>soft(1.07).wide);
    assert.throws(()=>play({speech:{lead:.2}}),/lead/);
    assert.throws(()=>play({speech:{jaw:NaN}}),/jaw/);
    const early=play({speech:{lead:.04}});
    assert.equal(early(1.03).jaw,joy(1.07).jaw);
    assert.equal(early(0).jaw,0);
  }
});

test('a stall never trades a phonetic performance for a downloaded solve halfway through a reply',async()=>{
  const tracks=new Map();
  const live=await stageFor(drill,'engineer',tracks);
  const local=await stageFor(drill,'engineer',new Map());
  const before=live.at(2);
  delete live.dataset.speaking;
  tracks.set('drill',drill);
  assert.deepEqual(live.at(2,5500),before);
  live.dataset.speaking='stakeholder';
  assert.deepEqual(live.at(2.24,5740),local.at(2.24));
});
