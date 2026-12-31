// Full studio acceptance run. Keep separate from the fast, self-contained
// fixtures in tools/*.test.mjs. No recording or production archive writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {timelineOf} from '../../js/clip5-script.mjs';
import {exposures,windows} from './sequence.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../../'+file,import.meta.url),'utf8'));
const script='film-ember-dialogue-v3';
const film=read('assets/clip5/'+script+'.json');
const timeline=timelineOf(film,typeof film.lines==='string'?read(film.lines):film.lines);
// These shots have at least one alien, including reflections and the two
// instrument operators. Scan the other shots as well, even if the current
// cut has no aliens there. A new actor automatically joins the test.
const populated=new Set([1,5,8,9,10,11,12,13,14,15,16,17,19,20,21,22,23,24,
  26,27,28,29,30,32,33,34,35,36,38,39,40,43,44,68]);
const command=fileURLToPath(new URL('./verify.mjs',import.meta.url));
const hardware=process.env.CONTACT_GPU==='1'?['--gpu']:[];

function check(name,quality,range={}){
  test(name,async t=>{
    const shots=windows(timeline.scenes,{...range,fps:24}).flatMap(run=>run.segments);
    const focus=Object.entries(range).flatMap(([key,value])=>['--'+key,String(value)]);
    const mode=quality==='master'?[]:['--live','--level',String(quality)];
    const child=spawn(process.execPath,[command,'--script',script,'--aliens','--fps','24','--json',...focus,...mode,...hardware],
      {stdio:['ignore','pipe','inherit'],signal:t.signal});
    const finished=new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('close',resolve);
    });
    const totals=new Map(),first=new Map();
    for await(const row of createInterface({input:child.stdout})){
      const report=JSON.parse(row);
      if(report.contacts){
        const hit=report.contacts[0];
        if(!first.has(report.shot))first.set(report.shot,
          'Shot '+report.shot+' at '+hit.time.toFixed(6)+' s, '+hit.a+' × '+hit.b);
      }else{
        assert.ok(!totals.has(report.shot),'duplicate shot '+report.shot);
        totals.set(report.shot,report);
      }
    }
    const code=await finished;
    assert.equal(totals.size,shots.length,'incomplete timeline scan');
    for(const segment of shots){
      const n=segment.shot.number,summary=totals.get(n);
      assert.equal(summary?.poses,[...exposures(segment,true)].length,'incomplete shot '+n);
      if(populated.has(n))assert.ok(summary.count>0,'missing performers in shot '+n);
      if(summary.crossings&&!first.has(n))assert.fail('unreported crossing in shot '+n);
    }
    assert.equal(first.size,0,[...first.values()].join('\n'));
    assert.equal(code,0,'contact process did not finish successfully');
  });
}

// Short checks that can run independently while staging a change.
// The full passes below also exercise the lead-in, release and other lenses.
check('second flash leaves room for the tail under the spectators’ hands','master',{shots:'14',from:140.63,to:146.38});
check('trial pool head clears the brass controls','master',{shots:'15',from:148.465,to:148.7});
check('departing gallery leaves room for the turning pair’s tails','master',{shots:'22',from:231.35,to:231.61});
check('divers stay apart as wings and tails pass below the brine','master',{shots:'22',from:242.5,to:249.55});
check('departing gallery clears the other divers on both sides of the cut','master',{shots:'22-23',from:251.34,to:252.13});
check('returning hand clears the landing','master',{shots:'26',from:280.46,to:280.65});
check('returning thumb clears the lamp before the grasp','master',{shots:'26',from:288.08,to:288.41});
check('approaching ship has room for the first wingbeats','master',{shots:'32',from:334.84,to:335.78});
check('gardener presses and releases the disturbed sand','master',{shots:'35',from:412.45,to:413.91});
for(const quality of ['master',0,1,2]){
  check('alien contacts throughout the film at '+(quality==='master'?quality:'live '+quality),quality);
}
