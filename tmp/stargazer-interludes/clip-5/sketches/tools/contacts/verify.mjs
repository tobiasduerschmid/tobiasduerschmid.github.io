// Run with node tools/contacts/verify.mjs from sketches. The local film
// server provides the same aliases and assets as the projection master.
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {timelineOf} from '../../js/clip5-script.mjs';
import {windows} from './sequence.mjs';

const string={type:'string'}, flag={type:'boolean'};
const {values}=parseArgs({options:{
  script:{...string,default:'film-ember-dialogue-v3'},shots:string,from:string,to:string,fps:string,
  actor:string,level:string,individual:flag,'sample-only':flag,live:flag,json:flag,help:flag,aliens:flag,gpu:flag
}});
if(values.help){
  console.log(`node tools/contacts/verify.mjs [--script film-ember-dialogue-v3] [--shots 8-10,40]
  [--from seconds] [--to seconds] [--fps 24] [--live [--level 0|1|2]] [--json]
  [--aliens] [--individual] [--actor "name fragment"] [--sample-only] [--gpu]
All visible actors and moving props are checked by default.
--aliens checks whole aliens against other performers and objects, excluding
  joints within a single rig, its fitted clothing and the seated crew.
--gpu requests hardware WebGL instead of software rendering.
--individual omits instanced schools. --sample-only skips motion between poses.
Use --json for newline-delimited witnesses and shot totals on standard output.`);
  process.exit(0);
}
if(!/^[\w-]+$/.test(values.script))throw Error('Expected a script identifier');
const read=file=>JSON.parse(readFileSync(new URL('../../'+file,import.meta.url),'utf8'));
const script=read('assets/clip5/'+values.script+'.json');
const timeline=timelineOf(script,typeof script.lines==='string'?read(script.lines):script.lines);
if(timeline.problems.length)throw Error('Incomplete timeline '+JSON.stringify(timeline.problems));
const runs=windows(timeline.scenes,{
  shots:values.shots,from:Number(values.from??0),to:Number(values.to??timeline.length),fps:Number(values.fps??24)
});
const palettes=!values.aliens&&runs.some(run=>/saloon|opening|crew|lounge/.test(run.scene))
  ?JSON.parse(execFileSync('python3',['-B',fileURLToPath(new URL('./palettes.py',import.meta.url))])):{};
const options={palettes,aliens:values.aliens,individual:values.individual,actor:values.actor,sampleOnly:values['sample-only'],live:values.live};
if(values.level!==undefined&&(!values.live||!/^([012])$/.test(values.level)))throw Error('Use --level 0, 1 or 2 with --live');
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH||(existsSync(chrome)?chrome:undefined),
  args:['--mute-audio',...(values.gpu?['--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]:['--use-angle=swiftshader','--enable-unsafe-swiftshader'])]
});
let actors=0,contacts=0,poses=0;
const names=new Set();
function report(record){
  if(values.json)console.log(JSON.stringify(record));
  if(!record.contacts){
    const {shot,count,crossings}=record;
    poses+=record.poses;
    actors+=count;
    contacts+=crossings;
    console.error('Shot',shot,record.poses,'poses,',count,'actor samples,',crossings,'crossings');
    return;
  }
  if(values.json)return;
  for(const {a,b,time,point} of record.contacts){
    const key=record.shot+' '+[a,b].sort().join(' / ');
    if(names.has(key))continue;
    names.add(key);
    console.error('Shot',record.shot,time.toFixed(6)+'s',a,'×',b,'at',point.map(x=>x.toFixed(5)).join(', '));
  }
}
async function check(run){
  const page=await browser.newPage({viewport:{width:480,height:270}});
  const errors=new Set();
  page.on('pageerror',e=>errors.add(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.add(r.status()+' '+r.url());});
  page.on('console',m=>{
    if(m.type()==='error')errors.add(m.text());
    if(m.type()==='info')console.error(m.text());
  });
  try{
    await page.exposeFunction('reportContacts',report);
    await page.route('**/contact-stage*',r=>r.fulfill({
      contentType:'text/html',body:'<!doctype html><title>Contact test</title><link rel="icon" href="data:,">'
    }));
    await page.route('**/tools/**',r=>{
      const asset=new URL(r.request().url()).pathname;
      if(!/^\/tools\/(?:contacts|sets)\/[\w-]+\.mjs$/.test(asset))return r.continue();
      return r.fulfill({path:fileURLToPath(new URL('..'+asset.slice(6),import.meta.url)),contentType:'text/javascript'});
    });
    await page.goto('http://127.0.0.1:4795/contact-stage?fine='+(values.level??2));
    await page.evaluate(async ([run,options])=>{
      const {scan}=await import('/tools/contacts/scan.mjs');
      await scan(run,options);
    },[run,options]);
    if(errors.size)throw Error([...errors].join('\n'));
  }finally{await page.close();}
}

try{
  console.error(values.script,values.live?'live':'master',options.sampleOnly?'sampled':'swept',values.fps??24,'Hz',
    values.individual?'individuals only':'',values.actor??'');
  for(const run of runs)await check(run);
  if(!actors)throw Error('No performers tested. Check the scene, time interval and actor selection.');
  console.error(poses,'poses,',actors,'actor samples,',contacts,'crossings');
  if(contacts)process.exitCode=1;
}finally{await browser.close();}
