// The counting star and the lanterns are separate sources. During a count
// the gold between the towers falls away but the rooms stay warm.
import * as T from '/three/three.module.js';
import {shafts} from '/js/detector-water.mjs';
import {water} from '/js/water.mjs';
import {lots} from '../draft-kit.mjs';
import {moteField} from '../film-forms.mjs';

// Work backwards from pools of light on the reef to the virtual image
// seen through the surface. A few narrow streaks share each wider path.
function partingLight(origin){
  const random=lots(502),light=[];
  for(const [x,z,width,power] of [[-6,45,6.5,.31],[3,47,3.7,.33],
    [8,42,9.1,.28],[12,46,3.3,.17],[14,38,2.3,.24],[23,52,5,.23]]){
    for(let k=0;k<7;k++){
      const end=new T.Vector3(x+width*(random()-.5),-27,z+width*(random()-.5));
      const at=origin.clone().lerp(end,.144+.2*random());
      at.x+=2.5*(random()-.5);
      at.z+=2.7*(random()-.5);
      light.push({
        at:at.toArray(),to:end.toArray(),wide:k?width*(.049+.222*random()**2):width,
        colour:k?[1,.608,.207]:[1,.491,.153],strength:k?power*(.14+.36*random()):power
      });
    }
  }
  const bands=shafts(light,{loss:[.031,.036,.043]});
  bands.mesh.name='The last light between the towers';
  return bands;
}

// The far water carries the last cool skylight. Keep diffuse fill at the
// edges of the image even when the sun disappears behind its shutters.
function throughWater(scene){
  const ceiling=scene.children.find(c=>c.material?.uniforms?.lowSun).material.uniforms;
  const apply=scene.onBeforeRender;
  const key=scene.userData.sun;
  const colour=new T.Color(1,.573,.219);
  let open=1,toCut=0;
  scene.onBeforeRender=(...args)=>{
    apply(...args);
    // Pick up the next garden shot's surface phase without advancing
    // the banquet or borrowing another actor's animation clock.
    water.clock=32+.63*toCut;
    water.veil.r*=.38;
    water.veil.g*=1.37;
    water.veil.b*=.92;
    water.clear.x*=.893;
    water.halo.copy(colour).multiplyScalar(.017*open);
  };
  return (power,timeToCut)=>{
    open=power;
    toCut=timeToCut;
    if(key?.isDirectionalLight){
      key.color.copy(colour);
      key.intensity*=power;
    }
    ceiling.sky.value.r*=.412;
    ceiling.sky.value.g*=1.24;
    ceiling.sky.value.b*=.87;
    ceiling.sunlight.value.multiplyScalar(power);
  };
}

export function evening(set) {
  const {scene,update}=set;
  const bands=partingLight(set.origin);
  const filter=throughWater(scene);
  scene.add(bands.mesh);
  const sun=scene.getObjectByName('Starlight through water');
  const back=new T.DirectionalLight(0xffbd77,0);
  scene.add(back);
  const silt=moteField({parent:scene,centre:[11,-12.34,53],extent:[23,17,25],
    count:9717,seed:83,grain:.0042,light:(x,y,z)=>{
      const path=Math.max(0,1-.046*Math.abs(x+2+y*.68));
      const f=.22+.53*path*(.5+.5*Math.sin(x*.88+y*.57-z*.38))**5;
      return [f*1.42,f*.81+.18,.49+.26*f];
    }});
  const brightness=silt.material.uniforms.day={value:1};
  silt.material.vertexShader='uniform float day;\n'+silt.material.vertexShader
    .replace('gl_Position=projectionMatrix*q;', 'lit*=.19+.81*day; gl_Position=projectionMatrix*q;');
  set.update=frame=>{
    update(frame);
    const {seconds:t}=frame;
    const power=1-scene.userData.dimming;
    filter(power,t-frame.duration);
    brightness.value=power;
    bands.power.value=1.39*power;
    bands.seconds.value=t;
    const way=sun.material.uniforms.toward.value;
    back.position.copy(way);
    back.intensity=.63*power;
    silt.position.set(.16*t,.29*Math.sin(.58*t),.27*Math.cos(.27*t));
    Object.assign(scene.userData.look,{bloom:.807,clarity:.84,warmth:.569,vibrance:.371});
  };
  return set;
}
