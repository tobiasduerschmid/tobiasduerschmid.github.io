// Portable expression controls and Clip 5's real dialogue.
// Run with node --test sketches/tools/expression.test.mjs from the clip folder.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// The acting imports the game's planners by the page's addresses (/js/…).
import './sets/lounge/modules.mjs';

const {performance}=await import('../js/crew/acting.mjs');
const {expressive}=await import('../js/crew/expression.mjs');
const {loungeActing}=await import('../js/film-lounge-acting.mjs');
const {margins}=await import('../js/film-lounge-margins.mjs');
const {rests}=await import('../js/film-lounge-rests.mjs');
const {feelings}=await import('../js/crew/feelings.mjs');
const {score:lounge,swallows}=await import('../js/film-lounge-score.mjs');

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

test('Directing the lounge keeps every recording and blink, and leaves the muscles to the score',()=>{
  assert.ok(dialogue.length);
  for(const [key,takes] of Object.entries(Object.groupBy(dialogue,t=>t.speaker.toLowerCase()))){
    const act=loungeActing(key,takes),before=loungeActing(key,takes,{directed:false});
    for(const line of takes){
      let strongest=0;
      for(let t=line.onset;t<line.end;t+=1/12){
        const p=act(t),q=before(t);
        // The table uses a share of the recorded mouth movement, less where
        // a phrase rests. One factor for every shape keeps their proportions.
        const voices=Object.keys(q).filter(k=>k.startsWith('voice'));
        const loudest=voices.reduce((a,b)=>Math.abs(q[a])>Math.abs(q[b])?a:b),share=p[loudest]/q[loudest];
        assert.ok(share>.25&&share<=2,`Line ${line.n} speaks with ${share} of its recording`);
        for(const name of voices)nearly(p[name],share*q[name]);
        assert.equal(p.blink,q.blink);
        // A feeling written as an old mark and as a control would count twice.
        for(const name of Object.keys(p))if(/^(lift|sink|knit|question|worry|resolve|cheek|breathe)[LR]$/.test(name))assert.equal(p[name],0,`${name} on line ${line.n}`);
        for(const [name,value] of Object.entries(p.controls)){
          assert.ok(value>0&&value<=1,`${name} is ${value} on line ${line.n}`);
          strongest=Math.max(strongest,value);
        }
      }
      assert.ok(strongest>.25,`Nothing can be read on the face on line ${line.n}`);
    }
  }
});

test('A smile is felt: cheeks rise with it, it comes softly, survives a word, and gives way where lips must round or meet',()=>{
  const score=[[1,{joy:1}],[6,{}]],at=(speech,t=3)=>feelings({key:'sophia',score,...speech&&{speech:()=>speech}})(t).controls;
  const free=at(null);
  assert.ok(free.mouthCornerPullL>.4&&free.eyeCheekRaiseL>.3);
  assert.notEqual(free.mouthCornerPullL,free.mouthCornerPullR);
  const act=feelings({key:'sophia',score});
  assert.ok(!(act(1.02).controls.mouthCornerPullL>.02),'It starts with a jerk');
  assert.ok(act(6.4).controls.eyeCheekRaiseL>0&&!(act(9.5).controls.mouthCornerPullL>0));
  const rounded=at({round:1,open:0,seal:0,talk:1}),shut=at({round:0,open:0,seal:1,talk:1});
  assert.ok(rounded.mouthCornerPullL<.6*free.mouthCornerPullL&&rounded.eyeCheekRaiseL>free.eyeCheekRaiseL);
  assert.ok(!shut.jawOpen&&!shut.mouthUpperLipRaiseL);
});

test('Feelings are a pure function of time and never jump, however moments crowd',()=>{
  for(const key of ['sophia','mara','malik','captain']){
    const act=feelings({key,score:lounge[key],swallows:swallows[key]});
    assert.deepEqual(act(641.3),(act(20),act(641.3)));
    let last=act(526);
    for(let t=526+1/96;t<692;t+=1/96){
      const now=act(t);
      for(const name of new Set([...Object.keys(last.controls),...Object.keys(now.controls)])){
        const step=Math.abs((now.controls[name]??0)-(last.controls[name]??0));
        assert.ok(step<.09,`${key} ${name} moves ${step.toFixed(3)} in a ninety-sixth of a second at ${t.toFixed(2)}`);
      }
      last=now;
    }
  }
});

test('A score that is out of order or names an unknown feeling is refused',()=>{
  assert.throws(()=>feelings({key:'mara',score:[[2,{joy:1}],[1,{}]]}),/order/);
  assert.throws(()=>feelings({key:'mara',score:[[2,{bliss:1}]]}),/bliss/);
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

test('Sophia opens her eyes on the answer and laughs twice before she can go on',()=>{
  const act=loungeActing('sophia',dialogue.filter(t=>t.speaker==='Sophia'));
  assert.ok(act(15.71).controls.eyeWidenL>.15);
  for(const [before,peak] of [[569.75,570.5],[571.9,572.7]]){
    const {eyeCheekRaiseL:cheek,mouthCornerPullL:corner=0}=act(peak).controls;
    assert.ok(cheek>act(before).controls.eyeCheekRaiseL+.15);
    // The recorded chuckle moves the mouth itself. A second full smile on top of it tore the face.
    assert.ok(corner<.45,`The smile is laid on twice at ${peak}: ${corner}`);
  }
  assert.deepEqual(act(570.5),act(570.5));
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
