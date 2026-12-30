// The hall is built around a tide pool. The children return here as adults.
// From the lip one sees the light spread beneath the surface and into the deep.
import * as T from '/three/three.module.js';
import { bronze } from '/js/materials.mjs';
import { facing, halo, lots } from './draft-kit.mjs';
import { gimbal, thrown } from './reflection-hall.mjs';
import { stage, beam, still } from './film-light.mjs';
import { put, form, moteField, vec, tau, grow, oval } from './film-forms.mjs';
import { swimmer } from './film-swimmers.mjs';
import { company } from './film-school.mjs';
import { galleries } from './film-galleries.mjs';
import { hallGlow } from './film-sconces.mjs';
import { basin, liquid, reflection, shore, surface } from './film-pond.mjs';
import { pondWaves, spring, shelteredShore } from './film-pond-waves.mjs';
import { onMarks, place, station as cameraMark } from './film-blocking.mjs';

const onLanding=(key,tools)=>onMarks(key,async settings=>
  (await import('./film-leaving.mjs')).leaving(settings,key==='26'),tools);
export const farewell=tools=>onLanding('22',tools);
export const after=tools=>onLanding('26',tools);

const station={eye:[2.95,15.57,16.91],aim:[0,surface,1.15],lens:{fov:44,aperture:.13,focus:17}};

function emitter(scene,power) {
  const at=vec(...spring);
  const device=put(scene,gimbal(.52),spring);
  const hot=new T.MeshBasicMaterial({color:new T.Color(1,.83,.51).multiplyScalar(power)});
  form(device,new T.IcosahedronGeometry(.169,2),hot);
  const socket=bronze({silt:.1,scale:.8,wear:1.09});
  for(const s of [-1,1]) {
    const foot=shore(Math.PI+.103*s,.265,.04);
    const knuckle=[at.x-1.81,1.64,s*1.10];
    const pin=[at.x-.39,1.25,s*.73];
    grow(scene,socket,[foot,knuckle,[at.x-1.1,1.70,s*.85],[at.x-.78,1.62,s*.58],pin],
      t=>.05+.052*(1-t)**3+.009*Math.cos(34*t));
    oval(scene,socket,foot,[.31,.145,.24]);
    oval(scene,socket,knuckle,[.125,.104,.12]);
    oval(scene,socket,pin,[.124,.081,.098]);
    grow(scene,socket,[shore(Math.PI+.09*s,.27,.06),[foot[0]+.26,surface+.12,foot[2]],knuckle],.024);
  }
  const flare=power>1?put(scene,halo(new T.Color(1.52,.67,.17),2.55),spring):null;
  if(flare)flare.renderOrder=52;
  return {hot,flare,device};
}

function firstRays(scene) {
  const net=thrown(lots(77),768,1090);
  const key=beam(scene,{from:[1.7,1.42,4.68],to:[4.5,5.26,8.35],tint:new T.Color(.44,.64,1),
    power:451,wide:.79,edge:.74,map:net,shadow:2048});
  scene.userData.sun=key;
  key.userData.firstLight=true;
  // Gold near the seed, silver-blue on the far bank.
  for(const [at,tint,power] of [
    [[-8.79,1.93,.21],[1,.43,.08],76],[[-4.4,1.47,1],[1,.54,.21],172],
    [[4.56,1.55,-1.8],[.089,.28,1],358],[[6.8,1.42,5.7],[.14,.34,1],54],
    [[2.2,3.2,-5.8],[.25,.42,1],156],[[-6.23,4.81,-5.37],[1,.52,.24],93]
  ]) put(scene,new T.PointLight(new T.Color(...tint),power,25),at).userData.size=.68;
  return net;
}

function witnessRing(parent,brightness){
  const random=lots(29), gestures=[[.78,.29],[.23,.86],[.51,.26],[.76,.79],[.30,.27]];
  const companies=gestures.map(()=>[]);
  // Twos and threes in the shallows, a few higher up the bank. They all
  // watch the stream, but the nearest of each group leans over first.
  for(let n=0;n<23;n++){
    const angle=-.456+n*.187+.021*Math.sin(n*2.6)+.025*random();
    const taller=n%5===2||n%6===5;
    const setback=taller?1.26+random():-.43+.99*random();
    // A few of the near witnesses rise to look over a companion.
    // The lower ones still have room to gesture above the sand.
    const high=n===2||n===15||n===20;
    const height=(high?3.23:taller?2.09:1.34)+.83*random()+.25*Math.sin(1.72*n);
    const body=shore(angle,setback,height);
    const turn=angle+.55*(random()-.5), roll=.90*(random()-.5);
    const size=(taller?.86:n%4===1?.71:.99)+.33*random();
    const nose=[-Math.cos(turn),-.24-1.02*random(),Math.sin(turn)];
    const back=[Math.sin(turn)*roll,1,Math.cos(turn)*roll];
    companies[n%companies.length].push(facing(body,nose,back,size));
  }
  companies.forEach((line,i)=>company(parent,'architects',line,{
    level:1,ordered:false,seed:15+20*i,strength:brightness+.12*(i%3),
    energy:.22,left:gestures[i][0],right:gestures[i][1],phase:1+1.83*i,look:.68
  }));
}

function drift(scene,strength){
  return moteField({parent:scene,centre:[0,5,1],extent:[37,12,32],count:25500,grain:.006,
    light:(x,y,z)=>{
      const u=Math.max(0,Math.min(1,(x+9.5)/19));
      const f=strength/(.72+.2*((y-surface)**2+.7*z*z));
      return [f*(.92-.68*u),.53*f,f*(.14+1.04*u)];
    }});
}

async function pool(set,tools,view,options) {
  const {scene}=set, {renderer,capture}=tools;
  const mirror=reflection(renderer,scene,view,capture?1920:960);
  await basin(scene,{quality:capture?'close':'stage',age:options.age});
  await liquid(scene,mirror,{source:spring,...options});
  return mirror;
}

export function first(tools) {
  const whisper=new URLSearchParams(location.search).has('whisper');
  return onMarks(whisper?'14-whisper':'14',makeFirst,{...tools,whisper});
}

export async function makeFirst(tools) {
  // PEOPLED: the film brings its own people, who act (film-witnesses.mjs).
  const {renderer,capture,marks,whisper,peopled}=tools;
  const view=marks?cameraMark(marks.view):station;
  const set=stage({density:.021,fog:0x060414,grade:{exposure:1.12,haze:.00021,lampHaze:.028,bloom:.92}});
  const {scene}=set;
  galleries(scene,{pool:true,spectators:peopled?0:.22,illumination:.014});
  const net=whisper?null:firstRays(scene);
  put(scene,new T.HemisphereLight(0x978dda,0x27234c,whisper?.23:.77));
  put(scene,new T.PointLight(0x9988ff,whisper?9:118,34),[0,14,6]);
  if(!peopled)witnessRing(scene,.81);
  if(whisper) {
    // The only illumination now comes from the creatures. A faint wash reaches the hands.
    for(const [at,power] of [[[3.3,5.21,7.37],2.67],[[4.24,4.5,8.48],.12],[[0,2.5,-9],4.3]]) {
      put(scene,new T.PointLight(0x9a58ff,power,6),at).userData.noHaze=true;
    }
  }
  const guide=await swimmer(scene,{number:3,kind:'architects',at:[4.11,4.59,8.32],size:1.58,strength:1.18,
    nose:[-.79,-.77,-1],back:[-.17,1,-.17],build:[1.07,1.04,.92,1],phase:12.93,
    posture:{glide:.68,energy:.35,left:.73,right:.9,spread:.89,look:.74,bank:-.25}});
  const mirror=await pool(set,tools,view,{light:whisper?0:1});
  shelteredShore(scene);
  const silt=drift(scene,whisper?.07:1.4);
  const seed=emitter(scene,whisper?0:36);
  const light=whisper?null:await pondWaves(scene,{capture,power:1.92});
  const lamps=whisper?null:hallGlow(scene);
  place(scene,marks);
  return {...still(set,renderer,{...view,reflections:.24,probe:[0,3,1],
    release(){mirror.target.dispose();net?.dispose();light?.dispose();}}),
    bank:{seed,light,lamps,silt,guide,mirror}};
}
