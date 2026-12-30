// Extract the two actual film clocks, both camera moves and the orientation
// of the lounge in the hull. The particle trajectories evaluate at 24 fps.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {runoff,deck,fall,kick,echo,streams} from '../../../js/film-homecoming-water.mjs';

const output=new URL('../../../../study/keylight/homecoming/',import.meta.url);
const script=process.env.CLIP5_SCRIPT??'/assets/clip5/film-ember-dialogue-v3.json';
const browser=await chromium.launch({headless:true,
  args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
  await mkdir(output,{recursive:true});
  const frames=process.argv.slice(2).map(Number);
  for(const no of frames.length?frames:[69,76]){
    const t=no===69?657.38:693.51;
    let take;
    for(const angle of ['A','B']){
      const params=new URLSearchParams({script,bare:'',fine:2,at:t,angle,master:1});
      const page=await browser.newPage({viewport:{width:640,height:360}});
      const issues=[];
      page.on('pageerror',error=>issues.push(error.message));
      page.on('console',line=>{if(line.type()==='error')issues.push(line.text().slice(0,480))});
      await page.goto('http://127.0.0.1:4795/lab/clip5.html?'+params);
      await page.waitForFunction(()=>window.ready,undefined,{timeout:120000});
      const recording=await page.evaluate(({no,t})=>{
        const {film}=window.live;
        if(!film.show(t))throw Error('Set unavailable');
        const {stage,shots}=film;
        const {camera,scene,port}=stage;
        const shot=shots.find(q=>q.number===no);
        const start=Math.ceil(24*shot.from),end=Math.ceil(24*(shot.from+shot.duration))-1;
        const view=[];
        for(let f=start;f<=end;f++){
          if(f!==start&&f!==end&&f%3)continue;
          const time=f/24,seconds=time-shot.from;
          stage.update({...shot,studio:true,time,seconds,fineness:2});
          camera.updateMatrixWorld();
          view.push({f,world:camera.matrixWorld.toArray(),fov:camera.fov,
            focus:camera.userData.focus??0,aperture:camera.userData.aperture??0});
        }
        const lamps=[];
        scene.updateMatrixWorld();
        scene.traverseVisible(item=>{
          if(!item.isLight||item.isHemisphereLight)return;
          const pos=item.getWorldPosition(item.position.clone()).toArray();
          const aim=item.target?.getWorldPosition(item.position.clone()).toArray();
          lamps.push({kind:item.type,at:pos,power:item.intensity,color:item.color.toArray(),
            aim,beam:item.angle,soft:item.penumbra,size:item.userData.size,distance:item.distance});
        });
        const lens={...view[0],aspect:camera.aspect,near:camera.near,far:camera.far};
        const cabin=port&&{anchor:port.anchor.toArray(),frame:port.frame.toArray()};
        return {start,end,from:shot.from,title:shot.title,preview:Math.round(t*24),cabin,lamps,view,lens};
      },{no,t});
      await page.close();
      if(issues.length)throw Error(issues.join('\n').slice(0,1200));
      if(angle==='A')take=recording;
      else take.alternate=recording.view;
    }
    await writeFile(new URL('lens-'+no+'.json',output),JSON.stringify(take));
    console.log('Lens',no,take.start,take.end,take.view.length,'marks',take.lamps.length,'lamps');
    if(no===69){
      const washes=[0,1,2].map(i=>water(i,take));
      await writeFile(new URL('gravity.json',output),JSON.stringify({deck,washes}));
    }
  }
}finally{await browser.close()}

function water(i,{start,end,from}){
  const events=runoff(i),frames=[],jets=streams(events);
  let count=0;
  const slots=new Map();
  for(let f=start;f<=end;f++){
    const age=f/24-from;
    const drops={},waves=[],retained=new Set();
    function bead(key,point){
      if(!point)return;
      const previous=slots.get(key);
      let index=previous;
      if(index==null){
        index=0;
        while([...slots.values()].includes(index))index++;
        slots.set(key,index);
      }
      count=Math.max(index+1,count);
      retained.add(key);
      drops[index]=[...point.center,...point.size];
    }
    for(const [id,event] of events.entries()){
      bead(id*4,fall(event,age));
      for(let k=0;k<3;k++)bead(id*4+k+1,kick(event,age,k));
      const front=echo(event,age);
      if(front&&waves.length<28)waves.push([front.center[0],front.center[2],front.size[0],front.size[1]]);
    }
    for(const key of slots.keys())if(!retained.has(key))slots.delete(key);
    frames.push({f,drops,waves,streams:jets(age)});
  }
  return {count,frames};
}
