// Read the current film-2 poses and key marks. No raster frames are captured.
import {chromium} from 'playwright';
import {mkdir,open,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const folder=resolve(here,'../../../../study/keylight/stage');
const options=process.argv.slice(2).map(Number);
const shots=options.length?options:[35,36,38,39,44,63,64,66];

async function record(page,n){
  const motion=await page.evaluate(async number=>{
    const {tracks}=await import('/local-stage/tracks.mjs');
    return tracks(number);
  },n);
  const path=resolve(folder,'garden-'+n);
  await mkdir(path,{recursive:true});
  const file=await open(resolve(path,'performance.bin'),'w');
  try{
    for(let i=0;i<motion.blocks;i++){
      const chunk=await page.evaluate(index=>window.orchardBlock(index),i);
      await file.writeFile(Buffer.from(chunk,'base64'));
    }
    if((await file.stat()).size!==motion.bytes)throw Error('Incomplete pose stream for '+n);
  } finally {await file.close();}
  await writeFile(resolve(path,'performance.json'),JSON.stringify(motion));
  console.log(n,motion.view.length,'camera marks,',motion.parts.length,'objects,',
    (motion.bytes/1048576).toFixed(1),'MiB of keyed vertex data');
}

const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage({viewport:{width:672,height:378}});
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text());});
  await page.route('**/local-stage/*.mjs',route=>{
    const unit=new URL(route.request().url()).pathname.split('/').at(-1);
    if(!['pose.mjs','tracks.mjs'].includes(unit))return route.abort();
    return route.fulfill({path:resolve(here,unit==='pose.mjs'?'../pose.mjs':unit),contentType:'text/javascript'});
  });
  await page.goto('http://127.0.0.1:4795/lab/clip5.html?bare&fine=2&script=/assets/clip5/film-2.json&master=1&author&at=494');
  await page.waitForFunction(()=>window.ready,undefined,{timeout:120000});
  for(const number of shots){
    await record(page,number);
    if(issues.length)throw Error(issues.join('\n').slice(0,900));
  }
} finally {await browser.close();}
