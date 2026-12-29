// Run with the project's muted local recorder already available. This page
// is owned by the extractor and never opens in the user's active browser.
import {chromium} from 'playwright';
import {mkdir,open,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const desk=fileURLToPath(new URL('.',import.meta.url));
const cache=resolve(desk,'../../../../../study/keylight/stage');
const subjects={0:37.1,7:25.8,8:37,9:90.4,10:94.25,27:314.58,40:459.61,41:466.3,43:476.14,68:653.7};
const options=process.argv.slice(2).map(Number);
const work=options.length?options:Object.keys(subjects).map(Number);
const browser=await chromium.launch({headless:true,
  args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});

async function write(path,page,count,length,pose){
  const file=await open(path,'w');
  try{
    for(let i=0;i<count;i++){
      const text=await page.evaluate(({i,pose})=>pose?window.readPerformance(i):window.readStageBlock(i),{i,pose});
      await file.writeFile(Buffer.from(text,'base64'));
    }
    if((await file.stat()).size!==length)throw Error('Short transfer '+path);
  } finally {await file.close();}
}

async function record(number){
  const time=subjects[number];
  if(!time)throw Error('Unknown shot '+number);
  const out=resolve(cache,'window-'+number);
  const page=await browser.newPage({viewport:{width:576,height:324}});
  const issues=[];
  page.on('pageerror',error=>issues.push(error.message.slice(0,480)));
  page.on('console',line=>{if(line.type()==='error')issues.push(line.text().slice(0,480));});
  await page.route('**/local-stage/*.mjs',route=>{
    const asset=new URL(route.request().url()).pathname.split('/').at(-1);
    if(!['capture.mjs','pose.mjs','stage.mjs','nursery.mjs'].includes(asset))return route.abort();
    return route.fulfill({path:resolve(desk,asset==='capture.mjs'||asset==='nursery.mjs'?asset:'../../'+asset),contentType:'text/javascript'});
  });
  try{
    await page.goto('http://127.0.0.1:4795/lab/clip5.html?bare&fine=2&script=/assets/clip5/film-2.json&master=1&at='+time);
    await page.waitForFunction(()=>window.ready,undefined,{timeout:120000});
    const result=await page.evaluate(async ({number,time})=>{
      if(number===0){
        const {nursery}=await import('/local-stage/nursery.mjs');
        return nursery(window.live.film.stage);
      }
      const {capture}=await import('/local-stage/capture.mjs');
      return capture(number,time);
    },{number,time});
    if(issues.length)throw Error(issues.join('\n').slice(0,960));
    const {moving,report}=result;
    await mkdir(out,{recursive:true});
    await write(resolve(out,'surfaces.bin'),page,result.blocks,result.bytes,false);
    await write(resolve(out,'performance.bin'),page,moving.blocks,moving.bytes,true);
    await writeFile(resolve(out,'stage.json'),JSON.stringify(report));
    await writeFile(resolve(out,'performance.json'),JSON.stringify(moving));
    console.log('Captured',number,'from',moving.start,'through',moving.end,
      report.items.length,'objects',moving.parts.length,'tracks',Math.ceil((moving.bytes+result.bytes)/1048576),'MiB');
  } finally {await page.close();}
}

try{
  for(const key of work)await record(key);
} finally {await browser.close();}
