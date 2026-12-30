// Run with a Clip 5 studio on port 4795. Numeric, linear-HDR readback only.
// node tools/crew-relight.mjs [sophia|mara|malik|captain|all] [live|master|both] [software|metal]
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';

const [subject='all',quality='live',backend='software']=process.argv.slice(2);
const cast=['sophia','mara','malik','captain'];
const modes=['live','master'];
const drivers={
  software:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  metal:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']
};
if(![...cast,'all'].includes(subject)||![...modes,'both'].includes(quality)||!Object.hasOwn(drivers,backend)){
  throw Error('Use a crew name or all, live or master or both, then software or metal.');
}

const origin='http://127.0.0.1:4795';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const executablePath=process.env.CHROME_PATH||(existsSync(chrome)?chrome:undefined);
const browser=await chromium.launch({executablePath,headless:true,args:[
  '--mute-audio','--disable-background-networking','--disable-component-update',...drivers[backend]
]});
try{
  for(const key of subject==='all'?cast:[subject]){
    for(const mode of quality==='both'?modes:[quality])await checkActor(key,mode);
  }
}finally{await browser.close();}

async function checkActor(key,mode){
  console.log('Checking',key,mode,backend);
  const page=await browser.newPage({serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('GL_INVALID'))errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  try{
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+'/js/clip5-script.mjs');
    const data=await page.evaluate(relight,{key,master:mode==='master',backend});
    if(errors.length)throw Error(errors.join('\n').slice(-1400));
    if(data.failures.length)throw Error(data.failures.join('\n'));
    console.log(key,mode,backend,data.adapter,data.measurements);
  }finally{await page.close();}
}

async function relight({key,master,backend}){
  const T=await import('/three/three.module.js');
  const {performer,followLids}=await import('/js/crew/index.mjs');
  const {portraitStudio}=await import('/js/film-cabin-light.mjs');
  const {restPose}=await import('/js/crew/acting.mjs');
  const camera=new T.PerspectiveCamera(14,1,.04,5),scene=new T.Scene();
  const renderer=new T.WebGLRenderer(),gl=renderer.getContext();
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('No linear float render target');
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  const adapter=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const driver=backend==='metal'?/metal/i:/swiftshader/i;
  if(info&&!driver.test(adapter))throw Error('Unexpected rendering driver '+adapter);
  const edge=160;
  renderer.setSize(edge,edge,false);
  const target=new T.WebGLRenderTarget(edge,edge,{type:T.FloatType});
  renderer.setRenderTarget(target);
  const failures=[],measurements={};
  const record=(name,value)=>{measurements[name]=Number(value.toPrecision(5));};
  const check=(ok,message)=>{if(!ok)failures.push(message);};

  function readImage(actor){
    scene.updateMatrixWorld(true);
    actor.shade();
    renderer.render(scene,camera);
    const pixels=new Float32Array(edge*edge*4);
    renderer.readRenderTargetPixels(target,0,0,edge,edge,pixels);
    const error=gl.getError();
    if(gl.isContextLost()||error!==gl.NO_ERROR)throw Error('OpenGL readback failed '+error);
    const bad=pixels.findIndex(value=>!Number.isFinite(value));
    if(bad>=0){
      const x=(bad>>>2)%edge,y=Math.floor(bad/(4*edge));
      throw Error('Non-finite '+'RGBA'[bad%4]+' at pixel ('+x+','+y+'), measured from lower left.');
    }
    return pixels;
  }

  // The camera covers about 23 cm. Meter both cheeks below the eyes,
  // avoiding the actors' self-illuminating earpieces and dark collars.
  function meter(pixels,x0,x1){
    const rgb=[0,0,0];
    const bottom=54,top=85;
    for(let y=bottom;y<top;y++){
      for(let x=x0;x<x1;x++){
        const index=4*(y*edge+x);
        for(let c=0;c<3;c++)rgb[c]+=pixels[index+c];
      }
    }
    const [r,g,b]=rgb.map(v=>v/((x1-x0)*(top-bottom)));
    return {r,g,b,luma:.2126*r+.7152*g+.0722*b};
  }

  function exposure(actor){
    const pixels=readImage(actor);
    const left=meter(pixels,40,70),right=meter(pixels,90,120);
    return {pixels,left,right,mean:(left.luma+right.luma)/2};
  }
  function same(name,a,b){
    let delta=0;
    for(let i=0;i<a.pixels.length;i++)delta=Math.max(delta,Math.abs(a.pixels[i]-b.pixels[i]));
    record(name,delta);
    check(delta<=1e-5,name+' maximum change '+delta);
  }
  function side(name,image,direction){
    const ratio=direction==='left'?image.left.luma/image.right.luma:image.right.luma/image.left.luma;
    check(image.mean>.001&&ratio>1.3,name+' expected '+direction+' side brighter, ratio '+ratio);
  }

  async function setup(directors){
    const light={renderer,camera,master,directors,ambient:0,power:0,practical:0,
      lamp:new T.Vector3(),page:new T.Color(0),pagePosition:new T.Vector3(0,1,.5)};
    const actor=await performer(key,{light,master});
    scene.add(actor.root);
    const place=(x,y,z)=>actor.eyeCenter.clone().add(new T.Vector3(x,y,z));
    camera.position.copy(place(0,-.018,.95));
    camera.lookAt(place(0,-.018,0));
    camera.updateMatrixWorld(true);
    const keyAt=side=>({at:place(side*.7,.114,.45),tint:0xffffee,power:1.39,radius:.129,filament:1.37});
    const pose=followLids(restPose({wide:.4,eyeYaw:-2.44,eyeNod:-1}));
    actor.update(pose);
    return {actor,light,place,keyAt,pose,read:()=>exposure(actor)};
  }

  function fixtures({read,light,place,keyAt},reference){
    light.directors.push(keyAt(-1));
    const left=read();
    side('First key',left,'left');
    same('fromEmpty',reference,left);
    light.directors[0].at.copy(keyAt(1).at);
    const right=read();
    side('Moving key',right,'right');
    light.directors=[keyAt(1)];
    same('replaceFixtures',right,read());
    light.directors[0].power*=.05;
    const low=read();
    check(low.mean>.0002&&low.mean<.3*right.mean,'Key failed to dim '+low.mean);
    light.directors=[{...keyAt(0),at:place(0,.745,.179)}];
    const upper=read();
    record('overhead',upper.mean);
    check(upper.mean>.001,'No overhead return');
    return left;
  }

  // The last fixture gets its own tile even after all earlier lamps fade.
  // Moving this source between equivalent tiles can change float rounding.
  function eighthFixture({light,read,place,keyAt},left,dark){
    const key=keyAt(-1);
    light.directors=[...Array.from({length:7},()=>({...keyAt(1),power:0})),key];
    const end=read();
    side('Last fixture',end,'left');
    check(Math.abs(end.mean-left.mean)<.01*left.mean,'Key changed brightness in the last slot');
    key.focus=place(-1.55,.114,.45);
    key.angle=20;
    same('beamAway',dark,read());
    key.focus=place(0,0,0);
    key.reach=.3;
    same('baffle',dark,read());
  }

  function windowLight({light,read,place,keyAt},dark){
    light.directors=[{...keyAt(0),name:'Blue window return',at:place(.451,.145,-.365),tint:0x3974ff,power:3}];
    const {right}=read();
    check(right.b>.0003&&right.b>right.r*1.5,'Missing blue rim '+right.b);
    light.star=0;
    same('starOut',dark,read());
    light.star=1;
    light.directors=[];
    light.ambient=.3;
    check(read().mean>.001,'No ambient return');
    light.ambient=0;
    same('ambientOut',dark,read());
  }

  function pageReturn({light,read,place},dark){
    light.directors=[];
    light.page.setRGB(.64,.64,1.27);
    light.pagePosition.copy(place(.66,-.06,.39));
    side('Page return',read(),'right');
    light.pagePosition=place(-.66,-.06,.39);
    side('Moved page',read(),'left');
    light.page=new T.Color(0);
    same('pageOut',dark,read());
  }

  function portableLamp({read,light,place},dark){
    light.lamp.copy(place(.42,.01,.35));
    light.power=light.practical=1;
    const right=read();
    side('Lamp',right,'right');
    light.lamp=place(-.42,.01,.35);
    side('Moved lamp',read(),'left');
    light.lamp.copy(place(.42,.01,.35));
    same('restoreLamp',right,read());
    light.power=16;
    const bright=read();
    check(bright.mean>1.5*right.mean,'High lamp output failed '+bright.mean);
    light.practical=0;
    same('lampOut',dark,read());
    light.power=0;
  }

  function returnToMark({actor,light,read,keyAt,pose},dark,left){
    Object.assign(light,portraitStudio('turn'));
    actor.update(followLids(restPose({yaw:28,eyeYaw:-12,blink:.4})));
    check(read().mean>dark.mean+.001,'Eight-fixture portrait did not illuminate');
    Object.assign(light,{directors:[],power:0,ambient:0,practical:0});
    actor.update(pose);
    same('blackReturn',dark,read());
    light.directors=[keyAt(-1)];
    same('leftReturn',left,read());
  }

  function outerwear({actor,light,read,place}){
    // At the table, sightLines can cull the head while the shoulders stay visible.
    actor.showHead(false);
    camera.position.y-=.236;
    camera.updateMatrixWorld(true);
    Object.assign(light,{directors:[],power:0,ambient:0,practical:0});
    const draught=read();
    light.page.setRGB(.64,.64,1.27);
    light.pagePosition.copy(place(.16,-.19,.41));
    const glow=read();
    record('costumePage',glow.mean);
    check(glow.mean>draught.mean+.0002,'Clothing had no page return '+glow.mean);
    light.page=new T.Color(0);
    same('costumePageOut',draught,read());
    light.lamp=place(.24,-.06,.29);
    light.power=light.practical=1;
    check(read().mean>draught.mean+.0002,'Clothing had no portable lamp return');
    light.practical=0;
    same('costumeLampOut',draught,read());
    light.power=0;
    light.directors=[{at:place(-.15,-.02,.41),power:1,tint:0xffddbb}];
    check(read().mean>draught.mean+.0002,'Clothing had no seat lamp return');
    light.directors=[];
    same('costumeRigOut',draught,read());
  }

  async function initialKey(){
    const rig=await setup(portraitStudio('front').directors);
    try{
      rig.light.directors=[rig.keyAt(-1)];
      return rig.read();
    }finally{rig.actor.dispose();}
  }

  // Same final light and camera. Only the fixture count at construction
  // differs. Lighting changes must also work with a stationary performer.
  async function exerciseRig(){
    const reference=await initialKey();
    const rig=await setup([]);
    try{
      const dark=rig.read();
      record('unlit',dark.mean);
      check(dark.mean<.0004,'Face glows in darkness '+dark.mean);
      const left=fixtures(rig,reference);
      eighthFixture(rig,left,dark);
      windowLight(rig,dark);
      pageReturn(rig,dark);
      portableLamp(rig,dark);
      returnToMark(rig,dark,left);
      outerwear(rig);
    }finally{rig.actor.dispose();}
  }
  try{
    await exerciseRig();
    return {adapter,measurements,failures};
  }finally{target.dispose();renderer.dispose();}
}
