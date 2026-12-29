// Transfer 3D state through the same muted player used for the workprint.
// All transports here are binary geometry or numeric values. No frames are read.
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';
import {writeFile,mkdir} from 'node:fs/promises';
import {gzipSync,createGzip} from 'node:zlib';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';

const cache=fileURLToPath(new URL('measurements/',import.meta.url));
const curtain={'19':211.44,'22':236.9,'23':265.67,'25':289.81};
const sources={
  'pose.mjs':'../pose.mjs','stage.mjs':'../stage.mjs','curves.mjs':'../architect/curves.mjs',
  'record.mjs':'record.mjs','cast.mjs':'cast.mjs','models.mjs':'models.mjs'
};

async function enter(page,key) {
  page.on('pageerror',error=>console.error(error.message.slice(0,390)));
  await page.route('**/local-stage/*.mjs',route=>{
    const unit=new URL(route.request().url()).pathname.slice(13);
    if(!Object.hasOwn(sources,unit))return route.abort();
    return route.fulfill({path:fileURLToPath(new URL(sources[unit],import.meta.url)),contentType:'text/javascript'});
  });
  await page.goto('http://127.0.0.1:4795/lab/clip5.html?bare&fine=2&script=/assets/clip5/film-2.json&at='+curtain[key]);
  await page.waitForFunction(()=>window.ready,undefined,{timeout:120000});
  const errors=await page.evaluate(()=>window.live.film.broken);
  if(errors.length)throw Error(JSON.stringify(errors));
}

function survey(){
  const {film,timeline}=window.live;
  const report=timeline.scenes.filter(s=>s.number>=19&&s.number<=27)
    .map(s=>[s.number,s.from,s.duration,s.cues]);
  const scene=film.stage.scene;
  function visit(body,id){
    if(body.parent===scene||body.geometry?.attributes?.bones||body.name==='Crooked lamp'){
      const details=body.geometry?.attributes?.position?.count||'';
      report.push([id,body.name||body.type,details,body.isInstancedMesh?body.count:''].join(' '));
    }
    body.children.forEach((child,i)=>visit(child,id+'.'+i));
  }
  visit(scene,'s');
  return report;
}

async function take(browser,key,inspection){
  const page=await browser.newPage({viewport:{width:384,height:216}});
  try{
    await enter(page,key);
    if(inspection){
      const items=await page.evaluate(survey);
      console.log(key,JSON.stringify(items.slice(0,9)),items.slice(9).join(', '));
      return;
    }
    await mkdir(cache,{recursive:true});
    const records=await page.evaluate(async key=>{
      const {record}=await import('/local-stage/record.mjs');
      return record(key);
    },key);
    async function* blocks(){
      let size=0;
      for(let i=0;i<records.chunks;i++){
        const data=Buffer.from(await page.evaluate(i=>window.bundle(i),i),'base64');
        size+=data.length;
        yield data;
      }
      if(size!==records.bytes)throw Error('Incomplete model data');
    }
    await pipeline(blocks(),createGzip(),createWriteStream(cache+key+'.bin.gz'));
    const compressed=gzipSync(JSON.stringify(records));
    await writeFile(cache+key+'.json.gz',compressed);
    console.log(key,records.start,records.end,records.lenses.length,'camera keys',
      records.curves.length,'moving parts',Math.round(compressed.length/1024),'KiB');
  }finally{await page.close();}
}

const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
const targets=process.argv.slice(2).filter(k=>!k.startsWith('--'));
try{
  for(const key of targets.length?targets:Object.keys(curtain)){
    if(!Object.hasOwn(curtain,key))throw Error('Unrecognised set '+key);
    await take(browser,key,process.argv.includes('--survey'));
  }
}finally{await browser.close();}
