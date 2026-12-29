// Open a single held pose in the same lens as the offline camera. Transfer only
// topology, materials, optics and the set hierarchy. No screen pixels are read.
import { chromium } from 'playwright';
import { mkdir, open, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const filmRoot=fileURLToPath(new URL('../../../',import.meta.url));
const catalogue={ '03':13.8,'08':37,'12':113.3,'14':130.8,'14-whisper':134,'16':168,
  '17-day':181.5,'17-night':193,'22':240,'26':285,'33':341.5,'36':435,'44':494,'66':632 };
const args=process.argv.slice(2);
const option=key=>args.find(s=>s.startsWith('--'+key+'='))?.slice(key.length+3);
const key=args[0],time=Number(option('time')??catalogue[key]),script=option('script')??'film-1';
if(!key||!/^\w[\w-]*$/.test(key)||!/^\w[\w-]*$/.test(script)||!(time>=0&&time<700.69)){
  throw Error('Specify a shot from '+Object.keys(catalogue).join(', ')+' or a set name with --time=SECONDS --script=film-2');
}
const dir=resolve(filmRoot,'study/keylight/stage',key);
const address='http://127.0.0.1:4795';
const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try {
  const page=await browser.newPage({viewport:{width:960,height:540}});
  await mkdir(dir,{recursive:true});
  page.on('pageerror',error=>console.error(error.message.slice(0,700)));
  page.on('console',message=>{if(message.type()==='error') console.error(message.text().slice(0,900));});
  await page.route('**/local-stage/*.mjs',route=>{
    const unit=new URL(route.request().url()).pathname.slice(13);
    if (!['stage.mjs','pose.mjs'].includes(unit)) return route.abort();
    return route.fulfill({path:fileURLToPath(new URL(unit,import.meta.url)),contentType:'text/javascript'});
  });
  await page.goto(address+'/lab/clip5.html?bare&fine=2&script=/assets/clip5/'+script+'.json&master=1&author&at='+time+(key==='14-whisper'?'&whisper':''));
  await page.waitForFunction(()=>window.ready,undefined,{timeout:100000});
  const outcome=await page.evaluate(async inspect=>{
    const {film}=window.live;
    if(film.broken.length) throw Error(JSON.stringify(film.broken));
    const {transfer}=await import('/local-stage/stage.mjs');
    return transfer(film.stage,inspect);
  },process.argv.includes('--list'));
  if(outcome.list) console.log(outcome.list.join('\n'));
  else {
    const file=await open(resolve(dir,'surfaces.bin'),'w');
    try {
      const report=outcome.report;
      for(let i=0; i<outcome.blocks; i++) {
        const encoded=await page.evaluate(i=>window.readStageBlock(i),i);
        await file.writeFile(Buffer.from(encoded,'base64'));
      }
      const {size}=await file.stat();
      if(size!==outcome.bytes) throw Error('Short mesh file');
      await writeFile(resolve(dir,'stage.json'),JSON.stringify(report));
      console.log(key,report.items.length,'parts,',report.meshes.length,'unique meshes,',(size/1048576).toFixed(1),'MiB');
    } finally { await file.close(); }
  }
} finally { await browser.close(); }
