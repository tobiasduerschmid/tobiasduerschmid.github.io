// One source for each change in direction. Day through the leaves, seven
// low pearl lamps against the sky, then only scattered light from the probe.
import * as T from '/three/three.module.js';
import {gardenStory} from '../film-garden-story.mjs';
import {world,ease} from '../film-garden-camera.mjs';
import {beam} from '../film-light.mjs';
import {scatter} from './scatter.mjs';
import {meal,field} from './garden-camera.mjs';

const cup = [1.042,.81,-.38];
const honey = new T.Color(1,.396,.088);

function flowers(root) {
  const low=beam(root,{from:world([-2.46,2.97,-5.68]),to:world(cup),
    wide:.526,edge:.84,tint:0xffb14f,power:124,far:13.2});
  const ray=beam(root,{from:world([-2.51,3.56,1.387]),to:world([.01,.887,3.61]),
    wide:.458,edge:.86,tint:0xffc276,power:18,far:7});
  return (number,time)=>{
    // Follow the flute from the sand to the bent stem, hold on the
    // hands, then let the same patch of sun return to the two buds.
    const reach=number===35 ? ease(406.19,407.38,time) : 0;
    const gather=number===35 ? 1-ease(411.61,414.57,time) : 0;
    low.intensity=number===44 ? 239-179*ease(485.18,490.01,time) : 58+262*gather;
    ray.visible=number===35||number===39;
    const x=(1.8-3.77*reach)*gather;
    ray.position.fromArray(world([-2.51-1.21*gather,3.56-.07*gather,1.387+2.37*gather]));
    ray.target.position.fromArray(world([.01+x,.887,3.61-.83*gather]));
    const sun=gather*(40+34*reach);
    ray.intensity=number===35 ? 17+sun+17*ease(417.18,419.71,time)+
      8*ease(421.33,422.32,time) : number===39 ? 31 : 0;
  };
}

function supper(root) {
  const pearls=root.children.filter(part=>part.isPointLight && part.name.includes('Pearl lamp'));
  const keys=root.children.filter(part=>part.isSpotLight && part.name.includes('Amber'));
  const sky=root.getObjectByName('Garden | Water shafts').material.uniforms;
  const glow=scatter(root,pearls.length,'Lantern light carrying through the garden');
  const left=beam(root,{from:world([-5.72,1.59,-11.16]),to:world([-.49,2.87,-3.52]),
    wide:.527,edge:.81,tint:0xffb659,power:0,far:16});
  const right=beam(root,{from:world([5.72,1.59,-11.16]),to:world([3.93,3.45,-6.87]),
    wide:.83,edge:.84,tint:0xffbb63,power:0,far:12});
  const bulbs=root.getObjectByName('Garden | Glow').material;
  return (party,t)=>{
    glow.show(party);
    left.visible=right.visible=party;
    left.intensity=party ? 432+136*ease(489.31,492.19,t)-317*ease(506.1,513.8,t) : 0;
    right.intensity=party ? 179+91*ease(489.65,492.66,t) : 0;
    if(!party)return;
    // Every source below is reset by lanterns() on each frame, including a seek.
    sky.power.value*=.69+.17*ease(507.6,515.8,t);
    bulbs.emissiveIntensity=.79;
    for(const key of keys)key.intensity*=1.21;
    for(const [i,lamp] of pearls.entries()){
      lamp.intensity*=1.11;
      glow.set(i,lamp.position,1.99,honey,.75+.084*Math.sin(1.58*t+i));
    }
  };
}

function probe(root) {
  const spot=root.children.find(o=>o.isSpotLight);
  const bounce=new T.PointLight(0x90b6ec,0,18);
  root.add(bounce);
  const scatterFill=new T.HemisphereLight(0x7b96db,0x1c4263,.061);
  root.add(scatterFill);
  const cold=new T.Color(0xddefff),pearl=new T.Color(0xffe6b9);
  return ({number,time,cues})=>{
    // A little cool spill draws the arc of the empty table. Leave the
    // flowers below it in shadow until the probe turns on “Go back”.
    const table=number===64, field=number===66;
    const found=field ? ease(cues.back+.25,cues.back+3.4,time) : 0;
    const spill=field ? .099*(.22+.78*found) : table ? .0058 : .056;
    spot.color.copy(cold);
    if(table)spot.color.lerp(pearl,.16);
    if(field)spot.color.lerp(pearl,.83*ease(cues.back+.64,cues.back+1.75,time));
    bounce.position.copy(spot.position);
    bounce.intensity=spot.intensity*spill;
    bounce.distance=number===63 ? 32 : 16;
    spot.intensity*=field ? 1.22 : 1.37;
    scatterFill.intensity=field ? .062*(.1+.9*found) : table ? .0024 : .097;
  };
}

// The specimen beside the table and the one the probe finds show the
// same face of the flower. Turn the planted root before the instances bake.
function plant(root) {
  root.getObjectByName('Garden | Portrait 0').rotateY(2.24);
}

export async function garden(tools) {
  const set=await gardenStory(tools,{meal,field,plant});
  const {scene,update}=set;
  const evening=scene.getObjectByName('Garden | 44');
  const tend=flowers(evening), celebrate=supper(evening);
  const search=probe(scene.getObjectByName('Garden | 66'));
  set.update=frame=>{
    const {number}=frame;
    const party=number===44;
    const time=party?Math.min(frame.time,frame.cues.stops):frame.time;
    // Allow for the front flower’s stagger in feastBed so its petals settle on the 484.83 downbeat.
    update(party?{...frame,opening:{elapsed:time-482.43,duration:2.14}}:frame);
    if(number===37)return;
    const look=scene.userData.look;
    if(!party)look.grain=.61;
    if(evening.visible){
      tend(number,time);
      celebrate(party,time);
    }
    if(party){
      const petals=1-ease(485.9,489.31,time);
      Object.assign(look,{bloom:.795,clarity:.788+.065*petals,exposure:1.13,warmth:.825+.05*petals});
    }
    if(number===35||number===39)Object.assign(look,{exposure:1.09,bloom:.76,warmth:.85,clarity:.87,vibrance:.41});
    // Rays drawn round one point would show where the star is, so they fade as the lens comes up to the light.
    if(number===39)look.haze*=1-.92*ease(.7,2.1,frame.seconds);
    if(number>=63){
      search(frame);
      Object.assign(look,{clarity:.84,bloom:.633,vibrance:.29,warmth:.28,exposure:1.21});
    }
  };
  return set;
}
