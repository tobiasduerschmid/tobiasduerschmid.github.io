// The offline lens used by both contiguous shot tests and projection masters.
import {chromium} from 'playwright';

export async function projector({script,first,width,master,angle='A',quality=.98}){
  const height=width*9/16;
  const query=new URLSearchParams({bare:'',fine:2,script:'/assets/clip5/'+script+'.json',at:first,master,angle});
  const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
  try {
    const page=await browser.newPage({viewport:{width,height}});
    const problems=new Set();
    page.on('pageerror',e=>problems.add(e.message));
    page.on('console',m=>{if(m.type()==='error')problems.add(m.text());});
    page.on('response',r=>{if(r.status()>=400)problems.add(r.status()+' '+r.url());});
    await page.goto('http://127.0.0.1:4795/lab/clip5.html?'+query);
    await page.waitForFunction(()=>window.ready||document.querySelector('#status')?.textContent.includes('stopped'),undefined,{timeout:150000});
    if(!await page.evaluate(()=>window.ready))throw Error([...problems].join(' '));
    async function frame(time){
      const jpeg=await page.evaluate(async ([t,quality])=>{
        const {film}=window.live;
        if(!film.show(t)) {
          await film.open(t);
          if(!film.show(t))throw Error('Set unavailable at '+t);
        }
        film.discard(t);
        if(film.broken.length)throw Error(JSON.stringify(film.broken));
        const canvas=film.lens.renderer.domElement;
        if(canvas.width!==innerWidth||canvas.height!==innerHeight)throw Error('Unexpected camera size '+canvas.width+' × '+canvas.height);
        if(film.lens.renderer.getContext().isContextLost())throw Error('Renderer disconnected at '+t);
        return canvas.toDataURL('image/jpeg',quality).split(',')[1];
      },[time,quality]);
      if(problems.size)throw Error([...problems].join('\n').slice(0,1800));
      if(!jpeg)throw Error('Readback failed at '+time);
      return Buffer.from(jpeg,'base64');
    }
    return {frame,close:()=>browser.close()};
  }catch(error){await browser.close();throw error;}
}
