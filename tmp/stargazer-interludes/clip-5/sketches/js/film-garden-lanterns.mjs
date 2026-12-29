// Practical pearl light stays low over the table. Only the three high white
// sources turn and wander. Their visible cones follow their shadow directions.
import * as T from '/three/three.module.js';
import { lightInWater,suspended } from './film-garden.mjs';
import { ease } from './film-garden-camera.mjs';

function fixtures(set){
  const shafts=lightInWater(set.root,set.lights);
  const {from,to}=shafts.mesh.geometry.attributes;
  const source=from.array.slice(), sink=to.array.slice();
  const practical=[], incoming=[];
  for(const lamp of set.lamps){
    const origin=lamp.position.clone(),power=lamp.intensity;
    if(!lamp.isSpotLight||lamp.name.includes('Amber')){
      practical.push({lamp,power});
    }else{
      incoming.push({lamp,origin,power,target:lamp.target.position.clone()});
    }
  }
  return (t,cue,evening)=>{
    const strength=evening?ease(cue-.96,cue+1.51,t):0;
    shafts.mesh.visible=strength>0;
    shafts.power.value=strength*2.56;
    shafts.seconds.value=t+8.32;
    for(const {lamp,power} of practical){
      lamp.visible=evening;
      lamp.intensity=power*(.969+.021*Math.sin(t*1.71+lamp.position.x));
    }
    for(const [i,{lamp,target,power}] of incoming.entries()){
      const reach=evening?ease(cue-.98+.51*i,cue+.94+.39*i,t):0;
      const phase=t*.52+i*2.46;
      const dx=1.11*Math.sin(phase)+.29*Math.cos(phase*1.82);
      const dz=.72*Math.cos(phase*.86);
      lamp.visible=evening;
      lamp.intensity=power*reach*(1.+.068*Math.sin(phase));
      lamp.target.position.copy(target);
      // The target exported from Blender lies one metre along the spot axis.
      const metres=(lamp.position.y+22.8)/(lamp.position.y-target.y);
      lamp.target.position.x+=dx/metres;
      lamp.target.position.z+=dz/metres;
      lamp.shadow.needsUpdate=true;
      for(let j=i*7;j<(i+1)*7;j++){
        const sinkHeight=source[j*4+1]-sink[j*4+1];
        const gain=sinkHeight/(lamp.position.y+22.8);
        to.setX(j,sink[j*4]+gain*dx);
        to.setZ(j,sink[j*4+2]+gain*dz);
        to.setW(j,sink[j*4+3]*reach);
      }
    }
    to.needsUpdate=true;
  };
}

export function lanterns(set){
  const shine=fixtures(set);
  const silt=suspended(set.root,set.lights,true);
  const bulbs=set.root.getObjectByName('Garden | Glow');
  const dishes=set.root.children.filter(m=>m.name.includes('Taste ')||m.name.endsWith('Scallop'));
  return frame=>{
    const evening=frame.number===44;
    const {seconds:t}=frame;
    bulbs.material.emissiveIntensity=evening?1:.037;
    for(const item of dishes)item.visible=evening;
    shine(t,evening?frame.cues.lights-frame.from:0,evening);
    silt.visible=evening;
    if(evening){
      silt.position.set(.21*Math.sin(.34*t),.19*Math.cos(.41*t),.17*Math.sin(.19*t));
      silt.material.uniforms.high.value=1080;
    }
  };
}
