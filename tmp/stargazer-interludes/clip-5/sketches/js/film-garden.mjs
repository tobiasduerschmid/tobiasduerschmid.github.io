// The row in daylight, the last evening, and the same garden seven years later.
import * as T from '/three/three.module.js';
import { water } from '/js/water.mjs';
import { shafts } from '/js/detector-water.mjs';
import { vec, moteField } from './film-forms.mjs';
import { lots } from './draft-kit.mjs';
import { furnish } from './film-garden-set.mjs';
import { clearTraffic } from './film-garden-traffic.mjs';
import { lastEvening, seaLight } from './film-sea-light.mjs';
import { starOpen } from './film-star-count.mjs';

export function lightInWater(parent,lamps) {
  lamps=lamps.filter(lamp=>!lamp.name.startsWith('Amber'));
  const random=lots(308), rays=[];
  for(const lamp of lamps.filter(one=>one.kind==='SPOT' && one.wide<.54)) {
    const direction=vec(...lamp.to).sub(vec(...lamp.from_)).normalize();
    const length=(lamp.from_[1]+22.8)/Math.max(.06,-direction.y);
    const to=vec(...lamp.from_).addScaledVector(direction,length*1.35);
    for(let i=0;i<7;i++){
      const width=lamp.wide*length;
      const dx=i ? width*(random()-.5) : 0;
      const start=vec(...lamp.from_).add(vec(dx,0,dx*.71));
      rays.push({at:start.toArray(),to:to.clone().add(vec(dx*1.15,0,dx)).toArray(),
        wide:i?width*(.08+random()*.27):width,strength:i ? .115 : .36,colour:lamp.tint});
    }
  }
  const glow=shafts(rays,{loss:[.029,.022,.027]});
  glow.power.value=lamps.filter(l=>l.kind==='SPOT').length>=3 ? 2.77 : 1.16;
  glow.seconds.value=19.3;
  glow.mesh.name='Garden | Water shafts';
  parent.add(glow.mesh);
  return glow;
}

export async function seventh(tools) {
  const {createReef}=await import('./film-reef.mjs');
  const reef=await createReef(tools);
  const {scene,camera}=reef;
  const set=await furnish(scene,36,!tools.capture);
  lightInWater(set.root,set.lights);
  // Keep the two schools legible. Their calendar is the only shoal in this take.
  scene.traverse(part=>{if(part.geometry?.attributes.roundIn)part.visible=false;});
  const day={hour:.568,sun:.62,light:1.04,bed:.53,lantern:.21,clear:.06};
  const prepareWater=scene.onBeforeRender;
  scene.onBeforeRender=(...args)=>{
    prepareWater(...args);
    water.clear.multiplyScalar(2.69);
    water.veil.g*=1.82;
    water.veil.b*=1.45;
    water.halo.multiplyScalar(.45);
  };
  moteField({parent:set.root,centre:[9,-20.72,61.5],extent:[8,4.7,6],seed:108,count:1860,grain:.0023,
    light:(x,y,z)=>{const f=.25+.73*Math.exp(-Math.pow(x-11.17-.36*(y+22.),2)*3);
      return [f*.55,f*.72,f*.84];}});
  return {scene,camera,dispose:reef.dispose,update(frame) {
    set.aim(camera);
    reef.update({...frame,name:'draft',time:32,beats:[]},{day});
    Object.assign(scene.userData.look,{exposure:1.12,haze:.24,lampHaze:.015,bloom:.63,clarity:.82,vibrance:.32,warmth:.68});
  }};
}

export function suspended(parent,lamps,evening) {
  const lights=lamps.filter(one=>one.kind==='SPOT'&&!one.name.startsWith('Amber')).map(item=>({
    ...item, start:vec(...item.from_), direction:vec(...item.to).sub(vec(...item.from_)).normalize()
  }));
  const at=vec();
  return moteField({parent,centre:[9,-18.6,56],extent:[24,11,24],seed:871,count:22600,grain:.0051,
    light:(x,y,z)=>{
      let f=evening ? .015 : 0.;
      for(const lamp of lights){
        at.set(x,y,z).sub(lamp.start);
        const dist=at.length();
        const edge=at.dot(lamp.direction)/dist;
        const transmission=T.MathUtils.smoothstep(edge,Math.cos(lamp.wide),Math.cos(lamp.wide*.54));
        f+=transmission*.028*lamp.power/(2+dist*dist);
      }
      return [f*.79,f*.89,1.03*f];
    }
  });
}

// The exterior and the feast use the same current. Zero is the cut to the table.
export const gardenTime=seconds=>32+.63*seconds;

async function eveningOrAfter(tools,id) {
  const evening=id===44, preview=!tools.capture;
  const {createReef}=await import('./film-reef.mjs');
  const reef=await createReef(tools), {scene,camera}=reef;
  const set=await furnish(scene,id,preview);
  clearTraffic(scene);
  let banquet;
  if(evening) {
    const {guests}=await import('./film-garden-guests.mjs');
    banquet=await guests(set.root,preview);
    lightInWater(set.root,set.lights);
  }
  const litGrains=suspended(set.root,set.lights,evening);
  // Returning home is a single source. Keep the shell of the city, switch all lights off.
  const darkened=[];
  scene.traverse(part=>{
    if(part.geometry?.attributes.roundIn||part.material?.uniforms?.extent)darkened.push(part);
    if(!evening && ((part.isPoints&&part.parent!==set.root)||part.material?.uniforms?.daylight))darkened.push(part);
  });
  for(const lamp of set.lamps){
    if(!lamp.isSpotLight)continue;
    // Light diffuses through thin petals and returns from the sand beneath them.
    lamp.shadow.intensity=evening ? .84 : .79;
    lamp.shadow.radius=evening?2.73:3.23;
  }
  if(!evening){
    scene.traverse(part=>{
      if((part.isSpotLight||part.isPointLight)&&part.parent!==set.root)darkened.push(part);
    });
  }
  const star=seaLight(scene);
  const day=evening ? {hour:.604,sun:.21,light:.54,bed:.20,lantern:.95,clear:.33}
    : {hour:0,sun:0,light:.029,bed:1.18,lantern:0,clear:0};
  const originalSun=scene.userData.sun;
  return {scene,camera,dispose:reef.dispose,update(frame,place){
    if(!place)set.aim(camera);
    const outside=frame.number===43;
    const seconds=frame.seconds-frame.duration;
    if(outside)banquet?.({...frame,seconds});
    // No grains from the visitors' beams until those beams arrive.
    litGrains.visible=!outside;
    const time=outside?gardenTime(seconds):33.1;
    reef.update({...frame,name:'draft',time,beats:[]},{day,place});
    star.shine(evening?lastEvening:null,starOpen(frame.time));
    for(const part of darkened)part.visible=false;
    if(!evening)originalSun.intensity=0;
    scene.userData.sun=set.lamps.find(l=>l.isSpotLight);
    Object.assign(scene.userData.look,evening ?
      {exposure:1.19,haze:.00105,lampHaze:.146,bloom:.97,clarity:.76,vibrance:.44,warmth:.84} :
      {exposure:1.08,haze:.018,lampHaze:0,bloom:.62,clarity:.74,vibrance:.17,warmth:.24});
  }};
}

export const banquet = tools=>eveningOrAfter(tools,44);
export const wild = tools=>eveningOrAfter(tools,66);
