// Smoke test a portable dialogue package against the shared wardrobe.
// Execute from Clip 5 with a running studio. Only this browser context
// receives the local take files. No upload, server or asset changes.
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

const [folder,actor,quality='live']=process.argv.slice(2);
if(!folder||!['live','master'].includes(quality)){
  throw Error('Supply the heads directory and optionally a speaker and live or master.');
}
const directory=resolve(folder);
const lines=JSON.parse(readFileSync(join(directory,'dialogue.json')));
const take=lines.find(l=>!actor||l.speaker.toLowerCase()===actor);
if(!take)throw Error('No matching recording in this package.');
const key=take.speaker.toLowerCase();
if(!['mara','sophia','malik','captain'].includes(key))throw Error('Unknown speaker '+key);
const master=quality==='master';
const origin='http://127.0.0.1:4795';
const browser=await chromium.launch({headless:true,args:[
  '--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist'
]});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const media=['dialogue.json',key+'.json',key+'.bin',key+'.png',key+'-turn.png'];
  const served=new Set();
  for(const file of media){
    await page.route(origin+'/recast/'+file,route=>{
      served.add(file);
      return route.fulfill({path:join(directory,file)});
    });
  }
  await page.goto(origin+'/js/clip5-script.mjs');
  const report=await page.evaluate(rehearse,{key,master,n:take.n,onset:take.onset});
  if(errors.length)throw Error(errors.join('\n').slice(-1200));
  if(served.size!==media.length)throw Error('Missed some cast assets');
  console.log(key,quality,report);
}finally{await browser.close();}

async function rehearse({key,master,n,onset}){
  const T=await import('/three/three.module.js');
  const {library,performer,part,ensemble}=await import('/js/crew/index.mjs');
  const {portraitStudio}=await import('/js/film-cabin-light.mjs');
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(512,512,false);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(20,1,.04,8);
  const memory=()=>({...renderer.info.memory});
  // Include the renderer's shared material lookup table in the baseline.
  const prop=new T.Mesh(new T.BoxGeometry(.1,.1,.1),new T.MeshStandardMaterial({metalness:.63}));
  prop.position.z=-1;
  scene.add(prop);
  renderer.render(scene,camera);
  const before=memory();
  let released=false;
  for(const item of [prop.geometry,prop.material])item.addEventListener('dispose',()=>{released=true;});

  const assets=library('/assets/clip5/',{faces:'/recast/'});
  const light=Object.assign(portraitStudio(),{renderer,camera,master});
  const actor=await performer(key,{assets,light,master});
  scene.add(actor.root);
  // This prop belongs to the scene even while attached to the actor.
  prop.visible=false;
  actor.root.add(prop);
  const lines=await part('dialogue.json','json',assets);
  const takes=lines.filter(t=>t.speaker.toLowerCase()===key);
  if(!takes.some(t=>t.n===n&&t.onset===onset))throw Error('Unexpected scene clock.');
  const mid=(onset+takes.find(t=>t.n===n).end)/2;
  camera.position.copy(actor.eyeCenter).add(new T.Vector3(0,-.02,1.1));
  const cue={takes,attention:[{at:onset-1,target:'viewer'}]};
  const cast=ensemble({[key]:actor},{[key]:cue},{viewer:camera.position});
  const gl=renderer.getContext();
  function expose(time,x){
    camera.position.x=actor.eyeCenter.x+x;
    camera.lookAt(actor.eyeCenter);
    cast.act(time);
    camera.updateMatrixWorld(true);
    scene.updateMatrixWorld(true);
    actor.shade();
    renderer.render(scene,camera);
    const pixels=new Uint8Array(512*512*4);
    gl.readPixels(0,0,512,512,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Failed to read rehearsal.');
    return pixels;
  }
  const a=expose(mid,0),b=expose(onset-.4,-.37),c=expose(mid,0);
  let changed=0;
  for(let i=0;i<a.length;i++){
    if(a[i]!==c[i])throw Error('Revisiting the same frame changed the image.');
    if(a[i]!==b[i])changed++;
  }
  if(!changed||gl.isContextLost())throw Error('Unexposed frames.');
  const active=memory();
  actor.dispose();
  actor.dispose();
  await Promise.resolve(); // Allow the shared fabric's last consumer to retire.
  if(actor.root.parent||released)throw Error('Retired the wrong objects.');
  scene.add(prop);
  prop.visible=true;
  renderer.render(scene,camera);
  const final=memory();
  prop.geometry.dispose();
  prop.material.dispose();
  renderer.dispose();
  if(final.geometries!==before.geometries||final.textures!==before.textures){
    throw Error('Actor resources retained '+JSON.stringify({before,active,final}));
  }
  return {line:n,onset,changed,before,active,final};
}
