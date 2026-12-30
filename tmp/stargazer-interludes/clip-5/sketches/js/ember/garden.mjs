// One source for each change in direction. Day through the leaves, seven
// low pearl lamps against the sky, then only scattered light from the probe.
import * as T from '/three/three.module.js';
import {gardenStory} from '../film-garden-story.mjs';
import {world,ease} from '../film-garden-camera.mjs';
import {moteField} from '../film-forms.mjs';
import {beam} from '../film-light.mjs';
import {daySetting} from '../film-garden-season.mjs';
import {scatter} from './scatter.mjs';
import {meal,field} from './garden-camera.mjs';

const cup = [1.042,.81,-.38];
const honey = new T.Color(1,.396,.088);

function pollen(parent,centre,seed) {
  const drift=moteField({parent,centre:world(centre),extent:[.31,.174,.33],
    count:78,seed,grain:.00152,light:()=>[1.75,1.15,.38]});
  const age={value:0};
  // Delay the release by a different amount at each anther. Once freed,
  // the grains settle into the same horizontal current as the stalks.
  drift.material.uniforms.age=age;
  drift.material.vertexShader='uniform float age;\n'+drift.material.vertexShader
    .replace('vec4 q=modelViewMatrix*vec4(position,1.);',`
      float a=fract(dot(position,vec3(23.14,79.42,11.72)));
      float b=fract(dot(position,vec3(31.4,15.94,71.15)));
      float u=max(.0,age-.96*a);
      vec3 flow=vec3(.064+.05*sin(16.*a+.49*u),.06+.15*b,
        .016+.077*cos(19.*b+.87*u));
      vec4 q=modelViewMatrix*vec4(position+u*flow,1.);`)
    .replace('gl_Position=projectionMatrix*q;',`
      lit*=smoothstep(.0,.32,u)*(1.-smoothstep(1.14,2.89,u));
      gl_Position=projectionMatrix*q;`);
  drift.frustumCulled=false;
  return seconds=>{
    age.value=seconds;
    drift.visible=seconds>0 && seconds<3.87;
  };
}

function flowers(root) {
  const seven=pollen(root,[-.424,.981,3.43],183);
  const eleven=pollen(root,[.482,.954,3.631],582);
  const dusk=pollen(root,cup,744);
  const low=beam(root,{from:world([-2.46,2.97,-5.68]),to:world(cup),
    wide:.526,edge:.84,tint:0xffb14f,power:124,far:13.2});
  const ray=beam(root,{from:world([-2.51,3.56,1.387]),to:world([.01,.887,3.61]),
    wide:.458,edge:.86,tint:0xffd292,power:18,far:7});
  return (number,time)=>{
    const dusts=number===35&&daySetting!=='none';
    seven(dusts?time-418.87:0);
    eleven(dusts?time-422.056:0);
    dusk(number===44?time-484.19:0);
    low.intensity=number===44 ? 193-133*ease(485.18,490.01,time) : 43;
    ray.visible=number===35||number===39;
    ray.intensity=number===35 ? 13+14*ease(417.18,419.48,time)+
      6*ease(421.33,422.32,time) : number===39 ? 21 : 0;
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
  spot.color.setHex(0xddefff);
  return ({number,time,cues})=>{
    // Along the table and up to "Go back" nothing outside the cone may be seen, or one finds the flowers before the lamp does.
    const found=number===66 ? ease(cues.back+.25,cues.back+3.4,time) : number===64 ? 0 : 1;
    // Keep the glass dark. The only moving pool of light follows the lens.
    const wide=number===66;
    bounce.position.copy(spot.position);
    bounce.intensity=spot.intensity*(wide?.099:.056)*(.22+.78*found);
    bounce.distance=number===63?32:16;
    spot.intensity*=wide ? 1.22 : 1.37;
    scatterFill.intensity=number===63?.097:.062*(.1+.9*found);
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
    // Reach the fully unfurled pose on the first downbeat after "open".
    update(party?{...frame,opening:(time-482.37)/2.315}:frame);
    if(number===37)return;
    const look=scene.userData.look;
    if(!party)look.grain=.61;
    if(evening.visible){
      tend(number,time);
      celebrate(party,time);
    }
    if(party)Object.assign(look,{bloom:.795,clarity:.788,exposure:1.13,warmth:.825});
    if(number===35||number===39)Object.assign(look,{exposure:1.097,bloom:.76,warmth:.84});
    // Rays drawn round one point would show where the star is, so they fade as the lens comes up to the light.
    if(number===39)look.haze*=1-.92*ease(.7,2.1,frame.seconds);
    if(number>=63){
      search(frame);
      Object.assign(look,{clarity:.84,bloom:.633,vibrance:.29,warmth:.28,exposure:1.21});
    }
  };
  return set;
}
