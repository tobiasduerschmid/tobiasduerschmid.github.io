// Three separated pools of warm working light. The pressure fronts still
// drive hands, instruments, water, reflections and the light at the centre.
import * as T from '/three/three.module.js';
import {shafts} from '/js/detector-water.mjs';
import {lots} from '../draft-kit.mjs';
import {beam} from '../film-light.mjs';
import {fade,pulse} from '../film-architect-camera.mjs';
import {scatter} from './scatter.mjs';
import {opticalBench} from './bench-detail.mjs';

function bands(scene) {
  const random=lots(342);
  const slits=[];
  for(const [x,y,z] of [[-4.77,6.49,-6.86],[3.32,5.98,-7.83],[-1.04,7.56,-8.242]]){
    const side=Math.sign(x);
    const target=[x-2.35*side,y-3.8,z+6.2];
    beam(scene,{from:[x,y,z],to:target,tint:0xffc070,power:141,wide:.562,edge:.91,far:12.67});
    for(let k=0;k<8;k++){
      const h=(random()-.5)*.84;
      const v=(random()-.5)*.61;
      slits.push({at:[x+h,y+v,z],to:[target[0]+h*2.7,target[1]+v*2.1,target[2]],
        wide:k===0?2.25:.16+random()**2*1.21,colour:[1,.524,.152],strength:k===0?.202:.028+.138*random()});
    }
  }
  const veil=shafts(slits,{loss:[.062,.067,.075]});
  scene.add(veil.mesh);
  return veil;
}

export function invention(set) {
  const {scene,apparatus,update}=set;
  const {anchor,sun,tools}=apparatus;
  const haze=bands(scene);
  const bench=opticalBench(scene,apparatus);
  const optics=['Dispersion prism','Capillary sampler'].map(name=>tools.getObjectByName(name));
  const amber=new T.Color(1,.421,.105),blue=new T.Color(.138,.452,1);
  const source=new T.Color(1,.741,.347);
  const lamps=scene.getObjectByName('Recessed amber lamps').children.filter(o=>o.isSpotLight);
  const vapour=scatter(scene,3+lamps.length,'Light in the working water');
  const lenses=lamps.map(o=>[o,o.intensity]);
  const colours=optics.map(part=>part.children.find(o=>o.isPointLight));
  const point=new T.Vector3();
  for(const lamp of scene.children.filter(o=>o.name==='Light from the water')){
    lamp.intensity*=lamp.color.b>lamp.color.r ? 1.31:1.86;
  }
  return {...set,update(frame){
    const t=frame.time;
    // The attempts answer the woodwind attacks. Give the third one room
    // to fail and go dark before the sustained fourth light takes over.
    update(frame.number===12?{...frame,bursts:[106.03,109.74,113.318].map(t=>t-frame.from)}:frame);
    const active=fade(100.98,104.03,t);
    const success=pulse(114.34,114.82,115.03,116.06,t);
    const receiver=pulse(116.743,117.17,118.81,119.58,t);
    const energy=fade(3.5,37.5,sun.intensity);
    bench(energy,receiver);
    haze.power.value=.702-.19*active-.27*energy;
    haze.seconds.value=t;
    for(const [i,[lamp,power]] of lenses.entries()){
      lamp.intensity=power*(1.87-.41*energy);
      vapour.set(i,lamp.position,1.54,amber,.593-.32*energy);
    }
    optics.forEach((socket,i)=>{
      const response=i===1?receiver:pulse(115.39,116.12,116.73,117.41,t);
      const lamp=colours[i];
      lamp.intensity=1.383+.69*active+1.56*energy+3.33*response;
      lamp.getWorldPosition(point);
      vapour.set(i+lamps.length,point,.87,i===0?blue:amber,.193+.509*response+.264*energy);
    });
    vapour.set(lamps.length+2,anchor,2.39,source,
      .24*energy+.087*success+.332*fade(114.99,116.12,t));
    vapour.show();
    sun.intensity=1.35+sun.intensity*1.12+.73*active+3.74*success;
    Object.assign(scene.userData.look,{warmth:.728,exposure:1.185-.084*energy,
      bloom:.893+.16*energy,clarity:.756,vibrance:.368});
  }};
}
