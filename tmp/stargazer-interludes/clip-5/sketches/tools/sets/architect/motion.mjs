// Sample the actual animated 3D transforms. Only transforms, optics and
// light power are returned. The scene's screen image is never read.
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const chosen={'11':100.4,'12':113.31,'13':125.1,'14':130.84,'15':152.44,'16':168.5,'31':330.68,'34':350.82};
const requests=process.argv.length>2?process.argv.slice(2):Object.keys(chosen);
const folder=fileURLToPath(new URL('../../../../study/keylight/architect/',import.meta.url));

async function sample(browser,key){
  const page=await browser.newPage({viewport:{width:480,height:270}});
  page.on('pageerror',e=>console.error(String(e).slice(0,400)));
  const paired=['12','14','16'].includes(key);
  await page.route('**/local-stage/curves.mjs',route=>route.fulfill({
    path:fileURLToPath(new URL('curves.mjs',import.meta.url)),contentType:'text/javascript'}));
  const url='http://127.0.0.1:4795/lab/clip5.html?bare&fine=2&script=/assets/clip5/film-2.json'+(paired?'':'&author')+'&at=';
  try{
    await page.goto(url+chosen[key]);
    await page.waitForFunction(()=>window.ready,undefined,{timeout:120000});
    const packed=await page.evaluate(async number=>{
      const {film,timeline}=window.live;
      if(film.broken.length)throw Error(JSON.stringify(film.broken));
      const take=film.stage;
      const run=timeline.scenes.filter(frame=>frame.number===number||
        (number===31&&[32,33].includes(frame.number)));
      const from=run[0].from;
      const last=run.at(-1),span=last.from+last.duration-from+(number===31?.8:0);
      const fps=24, count=Math.ceil(span*fps);
      const lenses=[],poses=[];
      const sails=number===31?take.scene.children.filter(item=>item.name.startsWith('Sail   ')):[];
      const names=sails.map(leaf=>leaf.name);
      const escorts=take.scene.children.filter(item=>item.name==='Travellers');
      const cast=number===34?take.scene.children[2]:null;
      const fans=take.scene.children.filter(item=>item.isLight&&!item.isHemisphereLight);
      const matrix=o=>{o.updateWorldMatrix(true,false);return o.matrixWorld.toArray();};
      const move=take.flight??take.update;
      const companion=[12,14,16].includes(number);
      const room=take.camera;
      const log=companion?(await import('/local-stage/curves.mjs')).watch(take.scene):null;
      let step=0;
      while(step<=count){
        const time=from+Math.min(span,step/fps);
        const shot=run.findLast(item=>time+1e-7>=item.from);
        const seconds=time-shot.from;
        move({...shot,time,seconds,progress:seconds/shot.duration,fineness:2});
        const camera=companion?room:take.camera;
        log?.mark(step+1);
        lenses.push([step+1,matrix(camera),camera.fov,camera.userData.focus,camera.userData.aperture]);
        if(number===31){
          const speed=time>326.3&&time<331.37;
          if(step%(speed?4:24)===0||step===count){
            const groups=sails.map(ship=>Array.from(ship.instanceMatrix.array));
            const flotilla=escorts.map(matrix);
            const unfurled=take.scene.getObjectByName('Quadrant   1').scale.x;
            poses.push({at:step+1,groups,flotilla,unfurled});
          }
        }
        if(cast){
          poses.push({at:step+1,crew:cast.children.map(matrix),
            light:fans.map(body=>body.intensity)});
        }
        if(step===count)break;
        const close=number===12&&shot.bursts.some(beat=>Math.abs(seconds-beat)<.75);
        const stride=number===31||close?1:companion?3:number===34&&time>401?2:6;
        step=Math.min(count,step+stride);
      }
      return {from,fps,count,lenses,names,poses,curves:log?.finish()};
    },Number(key));
    await writeFile(folder+key+'-motion.json',JSON.stringify(packed));
    console.log(key,packed.count,'frames',packed.lenses.length,'camera samples',packed.poses.length,'poses');
  }finally{await page.close();}
}

const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{for(const key of requests){
  if(!Object.hasOwn(chosen,key))throw Error('Unknown location '+key);
  await sample(browser,key);
}}finally{await browser.close();}
