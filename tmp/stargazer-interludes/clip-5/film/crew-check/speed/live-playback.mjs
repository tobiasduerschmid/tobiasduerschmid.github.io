// From crew-check, one page at a time, e.g.
// python3 heavy.py 5 sophia-live -- node speed/live-playback.mjs <results.json> 58 3456 auto
// Measures successful player submissions. No screen capture, forced GPU readback,
// simulated clock, frame stepping, or assumption about the monitor's refresh.
import {createRequire} from 'node:module';
import {loadavg,cpus} from 'node:os';
import {writeFileSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)('playwright');
const [out,number='58',width='3456',quality='auto',mode='default']=process.argv.slice(2);
if(!out||!['3','58','67'].includes(number)||!['auto','2'].includes(quality)
    ||!['default','shared'].includes(mode)||!['3456','1920'].includes(width)){
  throw Error('Expected a new output path, shot 3, 58 or 67, width 3456 or 1920, auto or 2, default or shared');
}
const shot=Number(number),target=Number(width);
const start={3:12.32,58:577.81,67:637.85}[shot];
const address=new URL('http://127.0.0.1:4795/lab/clip5.html');
address.searchParams.set('script','/assets/clip5/film-ember-dialogue-v3.json');
address.searchParams.set('at',start);
if(quality!=='auto')address.searchParams.set('fine',quality);
if(mode!=='default')address.searchParams.set('rig',mode);

function summary(pass){
  const good=pass.draws.filter(d=>d.success);
  const different=[...new Map(good.map(d=>[d.time,d])).values()];
  if(different.length<3)throw Error('Too few distinct frames');
  const intervals=different.slice(1).map((d,i)=>({
    after:different[i].time,until:d.time,gap:d.done-different[i].done,
  }));
  const sorted=intervals.map(d=>d.gap).sort((a,b)=>a-b);
  const first=different[0],last=different.at(-1);
  const changed=different.filter((d,i)=>!i||d.width!==different[i-1].width||d.level!==different[i-1].level);
  const seconds=(last.done-first.done)/1000;
  // Count new frames after the initial observation. Including the first
  // in its own zero-length interval would inflate short-shot rates.
  return {from:first.time,to:last.time,seconds,frames:different.length,newFrames:intervals.length,
    fps:intervals.length/seconds,medianMs:sorted[Math.floor(sorted.length/2)],
    p95Ms:sorted[Math.ceil(sorted.length*.95)-1],maxMs:sorted.at(-1),
    over100ms:intervals.filter(d=>d.gap>100).length,over250ms:intervals.filter(d=>d.gap>250),
    changes:changed.map(({time,level,width,height})=>({time,level,width,height})),
    rejected:pass.draws.length-good.length,duplicates:good.length-different.length,
    audioProgress:last.audio-first.audio,interruptions:pass.events};
}

async function play(page){
  return page.evaluate(async ({shot,start})=>{
    const {film,timeline}=window.live;
    const clip=timeline.scenes.find(s=>s.number===shot&&s.from<=start&&s.from+s.duration>start);
    if(clip?.view!=='single'||clip.person!=='hana')throw Error('Expected Sophia alone');
    const end=clip.from+clip.duration-.16;
    const sound=document.getElementById('sound'),play=document.getElementById('play');
    const canvas=film.lens.renderer.domElement,draws=[],events=[];
    if(!sound.paused||document.hidden||document.getElementById('motion').checked)throw Error('Playback unavailable');
    const show=film.show;
    const note=e=>events.push({type:e.type,at:sound.currentTime,when:performance.now()});
    const kinds=['waiting','stalled','seeking','pause','error'];
    for(const type of kinds)sound.addEventListener(type,note);
    try{
      await new Promise((resolve,reject)=>{
        const limit=setTimeout(()=>reject(Error('Shot did not finish')),45000);
        film.show=function(time){
          const before=performance.now(),success=show(time),done=performance.now();
          if(time<clip.from+clip.duration)draws.push({time,audio:sound.currentTime,before,done,
            width:canvas.width,height:canvas.height,level:film.lens.fineness,success});
          if(time>=end&&success){
            clearTimeout(limit);
            resolve();
          }
          return success;
        };
        play.click();
      });
    }finally{
      film.show=show;
      for(const type of kinds)sound.removeEventListener(type,note);
      if(play.textContent==='Pause')play.click();
    }
    if(film.broken.length||sound.error||!draws.length||canvas.getContext('webgl2').isContextLost())
      throw Error('Invalid capture or broken set');
    return {draws,events};
  },{shot,start});
}

const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage({viewport:{width:target,height:Math.ceil(target*9/16)+320}});
  page.setDefaultTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,450));});
  await page.goto(address.href);
  const ready=()=>page.waitForFunction(()=>window.ready&&!document.getElementById('sound').seeking
    &&document.getElementById('sound').readyState>=3);
  await ready();
  const dimensions=await page.evaluate(()=>{
    // The headless browser is muted as well. Keep the recording clock running.
    const sound=document.getElementById('sound');
    sound.muted=true;
    const canvas=window.live.film.lens.renderer.domElement;
    return {host:document.getElementById('film').clientWidth,dpr:devicePixelRatio,canvas:canvas.width,
      text:document.getElementById('status').textContent};
  });
  const warm=summary(await play(page));
  await page.evaluate(s=>window.live.still(s),start);
  await ready();
  const loadBefore=loadavg();
  const run=await play(page),stats=summary(run);
  const result={address:address.href,browser:browser.version(),shot,target,quality,mode,dimensions,cores:cpus().length,
    loadBefore,loadAfter:loadavg(),warm,stats,errors};
  console.log(JSON.stringify(result,null,2));
  writeFileSync(out,JSON.stringify({...result,...run},null,2),{flag:'wx'});
  if(errors.length||!stats.audioProgress||stats.interruptions.length||stats.rejected||dimensions.host!==target)process.exitCode=1;
}finally{
  await browser.close();
}
