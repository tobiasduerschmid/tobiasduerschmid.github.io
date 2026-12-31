// On each visit the particles are real points in the water. Only the ones
// inside the lantern's pool, or in the probe's moving cone, catch the light.
import * as T from '/three/three.module.js';
import {shafts} from '/js/detector-water.mjs';
import {lots} from './draft-kit.mjs';
import {moteField,vec} from './film-forms.mjs';

function suspended(parent,{centre,extent,count,seed,grain,tint,spill}){
  const motes=moteField({parent,centre,extent,count,grain,seed,light:()=>tint});
  const {material}=motes;
  const current={value:0},direction={value:vec(0,0,-1)},source={value:vec()};
  const falloff={value:0},gain={value:0};
  Object.assign(material.uniforms,{source,direction,current,falloff,gain});
  material.vertexShader=`
    uniform vec3 source,direction;
    uniform float current,falloff,gain;
  `+material.vertexShader.replace('vec4 q=modelViewMatrix*vec4(position,1.);',`
    float wave=dot(position,vec3(5.1,7.3,3.1));
    float u=current*(.3+.046*cos(3.3*wave));
    vec3 p=position+vec3(.069*sin(wave+u)+.024*current,
      .048*cos(wave*.54+.34*u)-.011*current,.053*sin(wave*4.+u*.82));
    vec4 q=modelViewMatrix*vec4(p,1.);
    vec3 delta=p-source;
    float d2=dot(delta,delta);
    float edge=dot(direction,normalize(delta));
  `).replace('gl_Position=projectionMatrix*q;',`
    lit*=gain*(${spill});
    gl_Position=projectionMatrix*q;
  `);
  motes.frustumCulled=false;
  motes.name='Silt in the passing light';
  return (time,lamp,power)=>{
    current.value=time;
    gain.value=power;
    source.value.copy(lamp.position);
    if(lamp.isSpotLight){
      direction.value.subVectors(lamp.target.position,lamp.position).normalize();
      falloff.value=Math.cos(lamp.angle);
    }
  };
}

export function lanternDust(root,lamp,seed){
  const update=suspended(root,{centre:[0,-.4,8.12],extent:[5,3.44,2.85],
    count:3640,seed,grain:.00169,tint:[1,.61,.255],spill:'.55/(.17+3.2*d2)'});
  return (seconds,strength)=>update(seconds,lamp,strength);
}

export function probeDust(root,spot){
  const update=suspended(root,{centre:[-.37,-1.31,8.48],extent:[4.3,2.1,2.63],
    count:3370,seed:926,grain:.00124,tint:[.47,.68,.87],
    spill:'smoothstep(falloff,.905+.095*falloff,edge)*.61/(.49+.66*d2)'});
  return seconds=>update(seconds,spot,spot.intensity/24);
}

// Only scattered light reaches the unoccupied spires. The gaps between
// the paths keep the side facing the camera in shadow around the lamp.
export function deepWater(root){
  const random=lots(391);
  const paths=[];
  for(const [x,z,width] of [[-19,3,19],[-14,-10,7],[12,-19,21],[19,12,10],[4,-17,14]]){
    const y=28+random()*11;
    for(let i=0;i<5;i++){
      const start=x+(random()-.5)*width*.91;
      const depth=z+(random()-.5)*7;
      paths.push({at:[start,y,depth],to:[start+14.6,-33,depth-8.7],
        wide:i===0?width:1.1+random()*3.9,colour:[.18,.54,.89],strength:i?.024:.068});
    }
  }
  const dark=shafts(paths,{loss:[.032,.024,.024]});
  dark.mesh.name='Last blue light over the district';
  dark.power.value=1.45;
  root.add(dark.mesh);
  const grains=moteField({parent:root,centre:[.07,-3,24],extent:[48,27,32],
    count:8760,seed:7230,grain:.0097,light:(x,y,z)=>{
      const f=.013+.026*Math.sin(.2*x+.13*y+.56*z)**6;
      return [f*.39,.78*f,f];
    }});
  const wash=new T.DirectionalLight(0x83d7fd,1.98);
  wash.position.set(-.87,.42,-.66);
  root.add(wash);
  return seconds=>{
    dark.seconds.value=seconds+37;
    grains.position.set(.072*seconds,-.037*seconds,.03*Math.sin(.28*seconds));
  };
}
