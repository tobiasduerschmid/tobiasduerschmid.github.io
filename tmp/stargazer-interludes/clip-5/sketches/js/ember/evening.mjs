// The counting star and the lanterns are separate sources. During a count
// the light between the towers falls away but the rooms stay warm.
import * as T from '/three/three.module.js';
import {moteField} from '../film-forms.mjs';
import {eveningStar} from '../film-sea-light.mjs';
import {starShafts} from '../film-star-shafts.mjs';
import {starOpen} from '../film-star-count.mjs';

// Each shaft ends in a pool of light on the reef. The first comes down right under the star and is the strongest by far.
const pools=[[1.5,29,5.2,1.25],[-6,45,4.5,.34],[3,47,3.2,.36],[8,40,6.1,.30],[12,46,3.3,.22],[14,36,2.3,.30],[23,50,5,.25],[-9,24,4,.3]];

export function evening(set) {
  const {scene,update}=set;
  const bands=starShafts(pools,{toward:eveningStar,colour:[.60,.60,.46],floor:-27});
  scene.add(bands.mesh);
  const back=new T.DirectionalLight(0xe6e2a4,0);
  back.position.copy(eveningStar);
  scene.add(back);
  const silt=moteField({parent:scene,centre:[11,-12.34,53],extent:[23,17,25],
    count:9717,seed:83,grain:.0042,light:(x,y,z)=>{
      const path=Math.max(0,1-.046*Math.abs(x+2+y*.68));
      const f=.22+.53*path*(.5+.5*Math.sin(x*.88+y*.57-z*.38))**5;
      return [f*.66,f*.86+.10,.30+.42*f];
    }});
  const brightness=silt.material.uniforms.day={value:1};
  silt.material.vertexShader='uniform float day;\n'+silt.material.vertexShader
    .replace('gl_Position=projectionMatrix*q;', 'lit*=.19+.81*day; gl_Position=projectionMatrix*q;');
  set.update=frame=>{
    update(frame);
    const {seconds:t}=frame;
    const power=starOpen(frame.time);
    brightness.value=power;
    bands.power.value=.52*power;
    bands.seconds.value=t;
    back.intensity=.63*power;
    silt.position.set(.16*t,.29*Math.sin(.58*t),.27*Math.cos(.27*t));
    Object.assign(scene.userData.look,{bloom:.807,clarity:.84,warmth:.569,vibrance:.371});
  };
  return set;
}
