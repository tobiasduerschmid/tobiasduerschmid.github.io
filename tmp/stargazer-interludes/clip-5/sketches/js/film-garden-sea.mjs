// Keep the reef's lighting and caustics. The same city is visible behind all
// the plant close-ups, at the last meal and on the return after seven years.
import { water } from '/js/water.mjs';
import { gardenTime, lightInWater } from './film-garden.mjs';
import { moteField } from './film-forms.mjs';
import { ease } from './film-garden-camera.mjs';
import { dayGarden, lastEvening, lookingUp, seaLight } from './film-sea-light.mjs';
import { starOpen } from './film-star-count.mjs';

const afternoon={hour:.596,sun:.68,light:.99,bed:.32,lantern:.21,clear:.23};
const survivors={hour:.568,sun:.52,light:.84,bed:.51,lantern:.32,clear:.06};
const counting={hour:.568,sun:.53,light:.88,bed:.53,lantern:.3,clear:.06};
// The hour puts the light 42 degrees high, just inside the bright circle over the sea floor.
const twilight={hour:.604,sun:.21,light:.54,bed:.20,lantern:.95,clear:.33};
const abandoned={hour:0,sun:0,light:.029,bed:1.18,lantern:0,clear:0};
const grades=new Map([
  [afternoon,{exposure:1.17,haze:.19,lampHaze:.071,bloom:.94,clarity:.84,vibrance:.34,warmth:.86}],
  [survivors,{exposure:1.095,haze:.19,lampHaze:.026,bloom:.76,clarity:.88,vibrance:.43,warmth:.76}],
  [counting,{exposure:1.1,haze:.2,lampHaze:.026,bloom:.74,clarity:.88,vibrance:.42,warmth:.77}],
  [twilight,{exposure:1.19,haze:.00105,lampHaze:.146,bloom:.97,clarity:.76,vibrance:.44,warmth:.84}],
  [abandoned,{exposure:1.08,haze:.018,lampHaze:0,bloom:.62,clarity:.74,vibrance:.17,warmth:.24}]
]);

// The shots with numbers keep the reef's own light, and so does the dark garden of the probe.
const moods=new Map([[35,dayGarden],[39,lookingUp],[44,lastEvening]]);

/** Gather the reef's visitors before adding the garden or its guests. */
export function daylight(reef,live){
  const {scene}=reef, sun=scene.userData.sun;
  const visitors=[],lights=[],distant=[];
  let hidden=[],wash=false;
  scene.traverse(part=>{
    if(part.geometry?.attributes.roundIn||part.material?.uniforms?.extent)visitors.push(part);
    // The four practical lights at the old window sit ~70 m from this bed.
    // Cull them in both lenses. Keeping the remote window lamps in the
    // party shader pushes the unrolled shadow pass past Metal's limits.
    if(part.isPointLight)distant.push(part);
    if(part.isPoints||part.material?.uniforms?.daylight||part.isSpotLight||part.isPointLight
      ||live&&part.isLight)lights.push(part);
  });
  const quiet=[...visitors,...lights],garden=[...visitors,...distant];
  const light=seaLight(scene);
  const prepareWater=scene.onBeforeRender;
  scene.onBeforeRender=(...args)=>{
    prepareWater(...args);
    if(wash){
      water.clear.multiplyScalar(2.26);
      water.veil.g*=1.48;
      water.veil.b*=1.56;
      water.halo.multiplyScalar(.45);
    }
  };
  return (frame,set,ride)=>{
    const {number}=frame;
    const wide=number===38;
    wash=number===36||wide;
    const day=wide?survivors : wash?counting : number===44?twilight : number>=63?abandoned : afternoon;
    for(const part of hidden)part.visible=true;
    scene.userData.sun=sun;
    // Only the searching lamp moves at night.
    const time=day===abandoned ? 33.1 : gardenTime(frame.seconds);
    reef.update({...frame,name:'draft',time,beats:[]},{day,ride});
    // Nobody looks up in the close-up by day, so nothing pulses there.
    light.shine(moods.get(number)??null,number===35 ? 1 : starOpen(frame.time));
    hidden=(day===abandoned ? quiet : garden).filter(part=>part.visible);
    for(const part of hidden)part.visible=false;
    if(day===abandoned)sun.intensity=0;
    if(day===abandoned||day===twilight)scene.userData.sun=set.lamps.find(l=>l.isSpotLight);
    Object.assign(scene.userData.look,grades.get(day));
    if(number===44)scene.userData.look.grain=1.-ease(frame.cues.stops-.22,frame.cues.stops,frame.time);
  };
}

export function throughLeaves(calendar){
  const gap=lightInWater(calendar.root,calendar.lights);
  const motes=moteField({parent:calendar.root,centre:[9,-20.72,61.5],extent:[8,4.7,6],seed:108,count:1860,grain:.0023,
    light:(x,y)=>{const f=.25+.73*Math.exp(-Math.pow(x-11.17-.36*(y+22.),2)*3);
      return [f*.55,f*.72,f*.84];}});
  return (frame,at)=>{
    gap.mesh.position.x=at-2.08;
    gap.seconds.value=19.3+.56*frame.seconds;
    gap.power.value=frame.number===38 ? .55 : .78;
    motes.position.x=.16*Math.sin(.9*frame.seconds);
    motes.position.y=.112*Math.cos(.53*frame.seconds);
  };
}
