// A contiguous take at the production clock. One live WebGL world, one lens.
// node sketches/tools/take.mjs 188 281 study/keylight/sea 1920 4
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [start,frames,folder,wide='1920',master='4',angle='A',script='film-1']=process.argv.slice(2);
const from=Number(start), width=Number(wide), height=width*9/16, count=Number(frames), fps=24;
if(!folder||!(from>=0&&count>0&&width>=480&&width%16===0&&Number.isInteger(count)))throw Error('Specify start, frames, folder, width and samples');
const query=new URLSearchParams({bare:'',fine:2,script:'/assets/clip5/'+script+'.json',at:from,master,angle});
const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try {
  const page=await browser.newPage({viewport:{width,height}});
  const problems=new Set();
  page.on('pageerror',e=>problems.add(e.message));
  page.on('console',m=>{if(m.type()==='error')problems.add(m.text());});
  await mkdir(folder,{recursive:true});
  await page.goto('http://127.0.0.1:4795/lab/clip5.html?'+query);
  await page.waitForFunction(()=>window.ready,undefined,{timeout:120000});
  const before=Date.now();
  for(let i=0;i<count;i++){
    const jpeg=await page.evaluate(async t=>{
      const {film}=window.live;
      if(!film.show(t)) {
        await film.open(t);
        if(!film.show(t))throw Error('Set unavailable at '+t);
        film.discard(t);
      }
      if(film.broken.length)throw Error(JSON.stringify(film.broken));
      const canvas=film.lens.renderer.domElement;
      if(canvas.width!==innerWidth||canvas.height!==innerHeight)throw Error('Unexpected camera size '+canvas.width+' × '+canvas.height);
      return canvas.toDataURL('image/jpeg',.98).split(',')[1];
    },from+i/fps);
    if(problems.size)throw Error([...problems].join('\n').slice(0,1600));
    if(!jpeg)throw Error('Readback failed at '+i);
    await writeFile(join(folder,String(i).padStart(5,'0')+'.jpg'),Buffer.from(jpeg,'base64'));
    if((i+1)%24===0||!i||i+1===count)console.log(i+1,'frames',((Date.now()-before)*.001).toFixed(2),'s');
  }
} finally {await browser.close();}
