// The offline lens used by both contiguous shot tests and projection masters.
import {chromium} from 'playwright';
import {existsSync} from 'node:fs';

// A long master can outlive a graphics process. The set is a function of
// absolute film time, so reopening on the failed exposure is safe. Never
// feed a replacement or duplicate frame to the encoder.
export async function projector(options){
  let active=await launch(options);
  async function close(){
    const camera=active;
    active=null;
    await camera?.close();
  }
  async function frame(time){
    for(let attempt=0;;attempt++){
      try{
        active??=await launch({...options,first:time});
        return await active.frame(time);
      }catch(error){
        if(attempt>=2||!recoverable(error))throw error;
        console.warn('Restoring camera at',time,error.message.slice(0,250));
        await close().catch(()=>{});
      }
    }
  }
  return {frame,close};
}

function recoverable(error){
  return /context lost|renderer failed|black frame|readback failed|target (?:page|closed)|page crashed|execution context was destroyed|browser has been closed|timeout .* exceeded/i.test(error.message);
}

async function launch({script,first,width,master,shutter=0,angle='A',quality=.98}){
  const height=width*9/16;
  const query=new URLSearchParams({bare:'',fine:2,script:'/assets/clip5/'+script+'.json',at:first,master,shutter,angle});
  const executablePath=process.env.CHROME_PATH;
  const channel=executablePath||existsSync(chromium.executablePath())?undefined:'chrome';
  const browser=await chromium.launch({headless:true,executablePath,channel,
    args:['--mute-audio','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[]),'--ignore-gpu-blocklist']});
  try {
    const page=await browser.newPage({viewport:{width,height}});
    // Desktop Chrome also requests a tab icon for a bare, offscreen stage.
    // Keep every error from the film itself fatal to the take.
    await page.route('http://127.0.0.1:4795/favicon.ico',r=>r.fulfill({status:204}));
    const problems=new Set();
    page.on('pageerror',e=>problems.add(e.message));
    page.on('console',m=>{if(m.type()==='error')problems.add(m.text());});
    page.on('response',r=>{if(r.status()>=400)problems.add(r.status()+' '+r.url());});
    await page.goto('http://127.0.0.1:4795/lab/clip5.html?'+query);
    await page.waitForFunction(()=>window.ready||document.querySelector('#status')?.textContent.includes('stopped'),undefined,{timeout:150000});
    if(!await page.evaluate(()=>window.ready))throw Error([...problems].join(' '));
    async function frame(time){
      const jpeg=await page.evaluate(async ([t,quality])=>{
        const {film,timeline}=window.live;
        if(!film.show(t)) {
          await film.open(t);
          if(!film.show(t))throw Error('Set unavailable at '+t);
        }
        film.discard(t);
        if(film.broken.length)throw Error(JSON.stringify(film.broken));
        const canvas=film.lens.renderer.domElement;
        if(canvas.width!==innerWidth||canvas.height!==innerHeight)throw Error('Unexpected camera size '+canvas.width+' × '+canvas.height);
        const gl=film.lens.renderer.getContext();
        // Synchronize a completed Metal draw before the large canvas readback.
        // Some drivers can otherwise return an opaque black JPEG at full size.
        const pixel=new Uint8Array(4);
        gl.readPixels(canvas.width>>1,canvas.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const error=gl.getError();
        if(gl.isContextLost()||error)throw Error('Renderer failed at '+t+' (GL '+error+')');
        const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
        if(t>.4&&t<timeline.length-.65&&data?.length<canvas.width*canvas.height*.017){
          // Sparse starfields can compress extremely well. Reject only a
          // fully dark image between the deliberately black bookends.
          const sample=document.createElement('canvas');
          sample.width=160;
          sample.height=90;
          const ctx=sample.getContext('2d');
          ctx.drawImage(canvas,0,0,160,90);
          const rgb=ctx.getImageData(0,0,160,90).data;
          if(!rgb.some((v,i)=>i%4!==3&&v>1))throw Error('Black frame at '+t);
        }
        return data;
      },[time,quality]);
      if(problems.size)throw Error([...problems].join('\n').slice(0,1800));
      if(!jpeg)throw Error('Readback failed at '+time);
      return Buffer.from(jpeg,'base64');
    }
    return {frame,close:()=>browser.close()};
  }catch(error){await browser.close();throw error;}
}
