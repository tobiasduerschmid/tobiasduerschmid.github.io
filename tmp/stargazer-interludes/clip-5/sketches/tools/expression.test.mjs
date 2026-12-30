// Portable expression controls and Clip 5's real dialogue.
// Run with node --test sketches/tools/expression.test.mjs from the clip folder.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance,followLids} from '../js/crew/acting.mjs';
import {expressive} from '../js/crew/expression.mjs';
import {loungeActing} from '../js/film-lounge-acting.mjs';
import {margins} from '../js/film-lounge-margins.mjs';
import {rests} from '../js/film-lounge-rests.mjs';

const score=options=>performance({...options,...expressive(options)});
const read=name=>JSON.parse(readFileSync(new URL('../assets/clip5/'+name+'.json',import.meta.url),'utf8'));
const dialogue=read('faces/dialogue');
const nearly=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`Expected ${a} to match ${b}`);

test('A listener can lead with either side, hold a thought and release the cheeks later',()=>{
  const beats=[[1,1.4,2.1,2.6,{question:.32,cheek:.45,lift:.4,nod:-1.2}]];
  for(const bias of [.22,-.22]){
    const act=score({beats,bias});
    const lead=bias>0?'L':'R',other=bias>0?'R':'L';
    assert.equal(act(1).liftL,0);
    const opening=Array.from({length:120},(_,i)=>act(1+i*.002));
    assert.ok(opening.some(p=>p['lift'+lead]>0&&p['lift'+other]===0&&p['cheek'+lead]===0));
    const hold=act(1.75);
    nearly(hold.nod,-1.2);
    assert.ok(hold['forehead'+lead]>hold['forehead'+other]);
    assert.ok(hold['crow'+lead]>hold['crow'+other]);
    const release=Array.from({length:100},(_,i)=>act(2.6+i*.004));
    assert.ok(release.some(p=>p['cheek'+lead]>0&&p['lift'+lead]===0));
    assert.equal(act(3).cheekR,0);
    assert.deepEqual(act(1.75),hold);
  }
});

test('An explicit one-sided action stays one-sided and compensations stay on the recording',()=>{
  const beats=[[1,1.35,2.1,2.5,{knitR:.5,liftL:-.2,lean:.74}]];
  const options={beats,bias:.23,baseline:{liftL:.32}};
  const act=score(options),reference=performance(options);
  for(const t of [1.1,1.6,2.36,2.72]){
    const pose=act(t);
    assert.equal(pose.knitL,0);
    assert.equal(pose.liftL,reference(t).liftL);
    assert.equal(pose.lean,reference(t).lean);
  }
  assert.ok(act(1.6).furrowR>0);
});

function reading(start,conditions={}){
  // A second of speaking with one rounded vowel followed by a wide vowel.
  const cue={actor:'mara',duration:1,rate:10,
    round:[0,0,55,100,100,100,80,5,0,0,0,0,0,0,0],
    open: [0,0,0,0,0,0,10,70,100,100,100,50,0,0,0]};
  const take={start,fps:20,speaker:'Mara',n:303,onset:start+.2,end:start+1.2,until:start+1.4,
    channels:{voice00:Array.from({length:29},(_,i)=>Math.sin(.55*i))},...conditions};
  return {takes:[take],margins:{303:cue},blinks:[start+.4],
    baseline:{lift:.47,cheek:.3,resolve:.41}};
}

test('The corners give way to a rounded vowel without losing the smile or changing speech',()=>{
  for(const start of [1,512.5]){
    const options=reading(start),act=score(options),reference=performance(options);
    const pursed=act(start+.4),wide=act(start+.9),quiet=act(start+1.8);
    assert.ok(pursed.liftL<quiet.liftL&&pursed.liftL>0);
    assert.ok(pursed.cheekL>quiet.cheekL);
    assert.ok(pursed.crowL>quiet.crowL);
    assert.equal(pursed.blink,1);
    assert.ok(wide.resolveR<quiet.resolveR);
    nearly(wide.liftR,quiet.liftR);
    for(const dt of [.12,.37,.4,.53,.88,.92,1.02,1.36]){
      const t=start+dt;
      assert.equal(act(t).voice00,reference(t).voice00);
      assert.equal(act(t).blink,reference(t).blink);
    }
    // A smile still supports the chin in silence. The vowel must release.
    const held=score({baseline:options.baseline})(0);
    for(const name of ['liftL','liftR','cheekL','cheekR','resolveL','resolveR','chinRaise']){
      nearly(quiet[name],held[name]);
    }
    assert.equal(quiet.voice00??0,0);
    assert.deepEqual(act(start+.4),pursed);
  }
});

test('A smile or a braced lip supports the chin in silence and releases on an open vowel',()=>{
  const options=reading(1);
  const rest=.2;
  for(const action of ['lift','resolve']){
    const baseline={chinRaise:rest,[action]:.55};
    const act=score({...options,baseline});
    const held=act(.9).chinRaise;
    assert.ok(held>rest&&held<=1,`${action} lost the resting chin support`);
    const open=act(1.9).chinRaise;
    assert.ok(open>0&&open<held,`${action} did not release on the open vowel`);
    nearly(act(2.8).chinRaise,held);
    nearly(act(1.9).chinRaise,open);
  }
  nearly(score({baseline:{chinRaise:rest}})(0).chinRaise,rest);
  nearly(score({baseline:{chinRaise:.99,lift:1,resolve:1}})(0).chinRaise,1);
});

test('A missing or mismatched speech cue leaves the reading and its expression intact',()=>{
  for(const change of [{n:304},{speaker:undefined},{speaker:'Malik'},{end:2.14}]){
    const options=reading(1,change),act=score(options);
    const uncued=score({...options,margins:{}}),recording=performance(options);
    for(const t of [1.4,1.9]){
      const p=act(t),expected=uncued(t);
      for(const name of ['chinRaise','liftL','liftR','resolveL','resolveR','cheekL','cheekR']){
        assert.equal(p[name],expected[name],`${name} used the wrong cue at ${t} s`);
      }
      for(const name of ['voice00','blink'])assert.equal(p[name],recording(t)[name]);
    }
  }
});

test('An unlabelled take keeps every speech key under overlapping turns, reactions and a blink',()=>{
  const source=dialogue.find(line=>line.end-line.onset>3);
  const {fps,channels}=source;
  const take={fps,channels,start:0,onset:source.onset-source.start,
    end:source.end-source.start,until:source.until-source.start};
  const beats=[[.2,.7,1.2,2,{lift:.4,yaw:19}],[.8,1.1,1.4,2.6,{worry:.6,lean:-4}]];
  const act=score({takes:[take],beats,blinks:[1.1],margins});
  const voices=Object.entries(channels).filter(([name])=>name.startsWith('voice'));
  assert.ok(voices.length>1,'Expected a multichannel recording');
  for(let frame=1;frame/fps<take.until;frame++){
    const p=act(frame/fps);
    for(const [name,values] of voices){
      assert.ok(Math.abs(p[name]-values[frame])<1e-7,`${name} lost speech key ${frame}`);
    }
  }
  const p=act(1.1);
  assert.ok(p.liftL>0&&p.worryR>0&&p.chinRaise>0,'Lost the reaction while speaking');
  assert.equal(p.blink,1);
  nearly(p.yaw,19);
  nearly(p.lean,-4);
});

test('Directing the lounge leaves every recording, gaze and head track intact',()=>{
  assert.ok(dialogue.length);
  for(const [key,takes] of Object.entries(Object.groupBy(dialogue,t=>t.speaker.toLowerCase()))){
    const act=loungeActing(key,takes),before=loungeActing(key,takes,{directed:false});
    assert.deepEqual(act(0),before(0));
    for(const line of takes){
      let changed=false;
      for(let t=line.onset;t<line.end;t+=1/12){
        const p=act(t),q=before(t);
        const channels=new Set([...Object.keys(q),...Object.keys(p)]);
        const fields=['eyeYaw','eyeNod','blink','yaw','nod','lean','body','breath'];
        // The table uses a share of the recorded mouth movement, less where
        // a phrase rests. One factor for every shape keeps their proportions.
        const voices=Array.from(channels).filter(k=>k.startsWith('voice'));
        const strongest=voices.reduce((a,b)=>Math.abs(q[a])>Math.abs(q[b])?a:b);
        const share=p[strongest]/q[strongest];
        assert.ok(share>.25&&share<=.9,`Line ${line.n} speaks with ${share} of its recording`);
        for(const name of voices)nearly(p[name],share*q[name]);
        // Sophia briefly opens her mouth on two recorded chuckles.
        // The surrounding syllables retain the full original jaw solve.
        const laughing=key==='sophia'&&((t>569.91&&t<570.963)||(t>572.299&&t<573.248));
        if(!laughing)fields.push('jaw','openTop','openBase');
        for(const name of fields)assert.equal(p[name],q[name],`Line ${line.n} changed ${name}`);
        for(const name of Object.keys(p)){
          assert.ok(Number.isFinite(p[name]));
          if(/^(lift|sink|knit|question|worry|resolve|cheek|breathe)[LR]$/.test(name)){
            assert.ok(p[name]>=0&&p[name]<=1);
            changed ||= p[name]!==q[name];
          }
        }
      }
      assert.ok(changed,`No new expression on line ${line.n}`);
    }
  }
});

test('Marks that pile up on one face bend towards its ceiling and keep small feelings whole',()=>{
  const limits={muscles:{lift:.3},brow:.28,lids:{wide:[.15,.16],squint:[.05,.08]}};
  const baseline={wide:.5,squint:.05};
  const mild=score({baseline,limits,beats:[[0,1,2,3,{lift:.12,knit:.06,worry:.07}]]})(1.5);
  nearly(mild.liftL,.12);
  nearly(mild.knitL+mild.worryL,.13);
  const piled=score({baseline,limits,beats:[
    [0,1,2,3,{lift:.4,knit:.36,worry:.28,wide:.31,squint:.2}],[0,1,2,3,{lift:.3,knit:.2,wide:.2}]]})(1.5);
  assert.ok(piled.liftL>.25&&piled.liftL<=.3);
  assert.ok(piled.knitL+piled.worryL>.24&&piled.knitL+piled.worryL<=.28);
  // The two brow muscles keep their proportion to each other.
  nearly(piled.knitL/piled.worryL,.56/.28);
  assert.ok(piled.wide>.6&&piled.wide<=.66);
  assert.ok(piled.squint>.1&&piled.squint<=.13);
  const narrowed=score({baseline,limits,beats:[[0,1,2,3,{wide:-.5}]]})(1.5);
  assert.ok(narrowed.wide>=.35&&narrowed.wide<.42);
  // A compensation of the recording still takes its full amount away.
  nearly(score({limits,baseline:{liftL:.14,liftR:.14},beats:[[0,1,2,3,{lift:-.1}]]})(1.5).liftL,.04);
  // More feeling never gives less of it.
  let last=0;
  for(let amount=0;amount<=1.2;amount+=.01){
    const p=score({limits,beats:[[0,1,2,3,{lift:amount}]]})(1.5);
    assert.ok(p.liftL>=last);
    last=p.liftL;
  }
});

test('A line is spoken with one share of its recording, and the lips come together where it rests',()=>{
  const line=dialogue.find(t=>t.n===2);
  const [[from,to]]=rests[2];
  const recorded=performance({takes:[line]});
  const act=score({takes:[line],rests,effort:{level:.8}});
  const strongest=t=>{
    const q=recorded(t),name=Object.keys(q).filter(k=>k.startsWith('voice')).reduce((a,b)=>Math.abs(q[a])>Math.abs(q[b])?a:b);
    return act(t)[name]/q[name];
  };
  nearly(strongest(line.onset+from-.12),.8);
  nearly(strongest(line.onset+to+.05),.8);
  const resting=strongest(line.onset+(from+to)/2);
  assert.ok(resting<.6&&resting>.3,`The rest keeps ${resting}`);
  // Without a sheet of rests or a level the recording plays as it is.
  const plain=score({takes:[line]});
  assert.deepEqual(plain(line.onset+.3),{...recorded(line.onset+.3),chinRaise:0,...Object.fromEntries(
    ['lift','cheek','sink','resolve'].flatMap(n=>[[n+'L',0],[n+'R',0]]))});
});

test('The production margins let a test smile yield to every rounded syllable',()=>{
  const phones=read('draft-4e-mouths');
  const baseline={lift:.45,cheek:.28};
  const checked=new Set();
  for(const line of dialogue){
    const act=score({takes:[line],margins,baseline});
    const tokens=phones[line.n][2].split(/\s+/).map(token=>{
      const [,ms,name]=token.match(/^(\d+)([A-Z]+)/);
      return {name,time:line.onset+Number(ms)/1000};
    });
    for(const [i,{name,time}] of tokens.entries()){
      if(!['W','UW','OW'].includes(name))continue;
      const pose=act((time+(tokens[i+1]?.time??line.end))/2);
      assert.ok(pose.liftL<baseline.lift&&pose.liftL>0,`Line ${line.n} lost ${name}`);
      assert.ok(pose.cheekL>baseline.cheek,`Line ${line.n} lost its smile on ${name}`);
      checked.add(line.speaker);
    }
  }
  assert.deepEqual(checked,new Set(dialogue.map(line=>line.speaker)));
});

test('Sophia opens her eyes on the answer, keeping her aim and full blink',()=>{
  const takes=dialogue.filter(t=>t.speaker==='Sophia');
  const act=loungeActing('sophia',takes),before=loungeActing('sophia',takes,{directed:false});
  const t=15.71,answer=act(t),prior=before(t);
  assert.ok(answer.wide>prior.wide);
  assert.ok(answer.squint<prior.squint);
  assert.equal(answer.eyeYaw,prior.eyeYaw);
  assert.equal(answer.eyeNod,prior.eyeNod);
  const shut=followLids({...answer,blink:1,eyeNod:-13});
  assert.equal(shut.wide,0);
  assert.equal(shut.squint,0);
  assert.ok(shut.lidFollow===0);
});

test('Both chuckles reach the cheeks and leave the surrounding speech intact',()=>{
  const takes=dialogue.filter(t=>t.speaker==='Sophia');
  const act=loungeActing('sophia',takes),before=loungeActing('sophia',takes,{directed:false});
  for(const [peak,breath,word] of [[570.12,570.61,571.086],[572.49,572.93,573.384]]){
    const laugh=act(peak),rest=act(breath),talk=act(word);
    assert.ok(laugh.jaw>0&&laugh.openTop>0);
    assert.ok(laugh.openBase<0);
    assert.ok(rest.cheekL>0&&rest.cheekR>0);
    for(const name of ['jaw','openTop','openBase']){
      assert.equal(rest[name]??0,0);
      assert.equal(talk[name],before(word)[name]);
    }
    assert.deepEqual(laugh,act(peak));
  }
});

test('Sophia raises her fixation during two answers and releases it before changing listeners',()=>{
  const act=loungeActing('sophia',dialogue.filter(t=>t.speaker==='Sophia'));
  for(const [prior,beat,next] of [[14.72,15.71,16.93],[571.79,572.49,573.14]]){
    assert.equal(act(prior).sightLift??0,0);
    const lift=act(beat).sightLift;
    assert.ok(lift>0&&lift<.025);
    assert.equal(act(next).sightLift??0,0);
    assert.equal(act(beat).sightLift,lift);
  }
});
