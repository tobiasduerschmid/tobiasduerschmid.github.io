// Capture the moving lens on both sides of each live crossing. This script
// exports transforms, timing, lights and particle states. No rendered plates.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';

const output=new URL('../../../../study/keylight/paradise/',import.meta.url);
const browser=await chromium.launch({headless:true,
  args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
  await mkdir(output,{recursive:true});
  const page=await browser.newPage({viewport:{width:512,height:288}});
  const problems=[];
  page.on('pageerror',error=>problems.push(error.message));
  page.on('console',line=>{if(line.type()==='error')problems.push(line.text().slice(0,480))});
  await page.goto('http://127.0.0.1:4795/lab/clip5.html?bare&fine=2&at=181.5&master=1');
  await page.waitForFunction(()=>window.ready,undefined,{timeout:180000});
  const data=await page.evaluate(async ()=>{
    const {film}=window.live;
    if(!film.show(181.5))throw Error('Missing Paradise');
    const {stage,shots}=film;
    const shot=shots.find(q=>q.number===17);
    const start=Math.ceil(24*shot.from),end=Math.ceil(24*(shot.from+shot.duration))-1;
    const water=await import('/js/film-glide-path.mjs');
    function pose(time){
      stage.update({...shot,studio:true,time,seconds:time-shot.from,fineness:2});
    }
    function unit(name,time,first,last){
      pose(time);
      const {scene,camera}=stage;
      const actors=[];
      const entry={start:first,end:last,name,view:[]};
      scene.traverse(obj=>{
        if(obj.isGroup&&(obj.name==='Glider'||obj.name==='Channel gliders')){
          const material=obj.children[0].material;
          const shader={uniforms:{},vertexShader:'',fragmentShader:''};
          material.onBeforeCompile(shader);
          actors.push({obj,controls:shader.uniforms});
        }
        if(obj.geometry?.attributes?.emergence){
          entry.emergenceSize=obj.geometry.attributes.emergence.itemSize;
          entry.spray=Object.fromEntries(Object.entries(obj.geometry.attributes).map(
            ([key,attr])=>[key,Array.from(attr.array)]));
        }
      });
      const air=scene.getObjectByName('Molecular clouds')?.material?.uniforms;
      const stars=scene.getObjectByName('Young and old stars');
      const flight=scene.getObjectByName('A last flight over the channel');
      const rim=flight?.children.find(o=>o.isDirectionalLight&&o.color.r>o.color.b);
      const tide=scene.getObjectByName('Sea of Paradise')?.material.uniforms.tideTime;
      const worlds=scene.children.filter(obj=>obj.uniforms?.toPlanet);
      return {entry,store(f){
        if(f<first||f>last)return;
        camera.updateMatrixWorld(true);
        const record={f,world:camera.matrixWorld.toArray(),fov:camera.getEffectiveFOV(),
          focus:camera.userData.focus??0,aperture:camera.userData.aperture??0};
        if(!entry.lens)entry.lens={...record,aspect:camera.aspect,near:camera.near,far:camera.far};
        if(name==='Reef'){
          const key=scene.userData.sun;
          record.toSun=key.position.clone().sub(key.target.position).normalize().toArray();
          record.keyColour=key.color.toArray();
          record.keyPower=key.intensity;
        }
        if(worlds.length){
          record.planets=worlds.map(({name,uniforms:u})=>({name,
            centre:u.centre.value.toArray(),axis:u.toPlanet.value.toArray(),
            water:u.jade.value.toArray(),sun:u.sun.value.toArray(),light:u.brightness.value
          }));
        }
        if(actors.length){
          record.swimmers=actors.map(({obj,controls})=>{
            obj.updateMatrixWorld(true);
            const detail={visible:obj.visible,m:obj.matrixWorld.toArray()};
            for(const key of ['phase','flex','fold','bronze','nocturnal'])detail[key]=controls[key].value;
            const group=obj.children[0];
            if(group.isInstancedMesh)detail.matrices=Array.from(group.instanceMatrix.array);
            return detail;
          });
        }
        if(air?.twilight){
          record.twilight=air.twilight.value;
          record.elevation=air.altitude.value;
          record.sun=air.sunRay.value.toArray();
          record.limb=air.limb.value.toArray();
          record.dip=air.dip.value;
          record.wind=air.wind.value;
          // The glide is deliberately slower at the crest. Use the time
          // already computed for the rendered waves, landing and spray.
          record.tide=tide.value;
          record.dusk=rim.intensity;
          record.sidereal=stars.quaternion.toArray();
          record.trail=water.trailAt(record.tide);
        }
        entry.view.push(record);
      }};
    }
    const {descent}=await import('/js/film-paradise-path.mjs');
    const orbit=unit('Orbit',175,start,Math.ceil(24*descent.submerged)-1);
    const day=unit('Reef',181.5,Math.ceil(24*descent.clouds),Math.ceil(24*183.58)-1);
    const sea=unit('Surface',193,Math.ceil(24*182.94),end);
    for(let f=start;f<=end;f++){
      // Use every frame for the near fish and the fastest surface motion.
      const close=(f>=day.entry.start&&f<=day.entry.end)||(f>=185.5*24&&f<=188.5*24)||(f>=190.5*24&&f<=195.5*24);
      if(f%2&&!close&&![start,end,orbit.entry.end].includes(f))continue;
      pose(f/24);
      for(const layer of [orbit,day,sea])layer.store(f);
    }
    return {start,end,from:shot.from,contacts:water.contacts,
      orbit:orbit.entry,reef:day.entry,sea:sea.entry};
  });
  if(problems.length)throw Error(problems.join('\n').slice(0,1200));
  if(data.reef.view.some(r=>!(r.toSun[1]>.66&&r.keyPower>0)))
    throw Error('The refracted light missed the channel');
  if(data.sea.emergenceSize!==3||data.sea.view.some(r=>!Number.isFinite(r.tide+r.dusk+r.dip)||!r.limb.every(x=>x>0)))
    throw Error('Missing tide, droplet lifetimes or flight light');
  if(!data.sea.spray||data.orbit.view[0].planets.length!==3||data.reef.view[0].swimmers.length!==4)
    throw Error('Missing a planet, school or spray');
  const compressed=gzipSync(JSON.stringify(data));
  await writeFile(new URL('sunset-performance.json.gz',output),compressed);
  for(const entry of [data.orbit,data.reef,data.sea])console.log(entry.name,entry.start,entry.end,entry.view.length);
  console.log('Actors',data.reef.view[0].swimmers.map(obj=>obj.matrices?.length/16||1));
  console.log('KiB',Math.ceil(compressed.byteLength/1024));
}finally{
  await browser.close();
}
