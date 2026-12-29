// The bead travels on a real thread. Follow it up close, then watch the
// geometry of the neighbouring worlds respond to the same three adjustments.
import * as T from '/three/three.module.js';
import { trials } from './film-trials.mjs';
import { markFor } from './film-blocking.mjs';
import { hand } from './film-swimmers.mjs';
import { vec, put } from './film-forms.mjs';
import { newUniverse } from './film-trial-window.mjs';
import { between, dolly, fade, pulse } from './film-architect-camera.mjs';

function workers({body,swimmers,gauge}) {
  const home=body.root.position.clone(),sites=swimmers.map(one=>one.root.position.clone());
  const touch=gauge.beads.map(({at})=>vec(...at));
  const rest=hand(body,gauge.side).sub(touch[0]);
  return (time,beats,changes,reach)=>{
    const t=time-168;
    for(const [i,worker] of swimmers.entries()){
      const beat=4.2+3.61*i+.63*t;
      worker.swim(beat,{energy:.21,spread:.75,left:.52+.12*Math.sin(beat),
        right:.61+.14*Math.cos(beat),look:.6+.15*Math.sin(.42*t),bank:.075*Math.cos(.73*beat)});
      worker.root.position.copy(sites[i]);
      worker.root.position.y+=.077*Math.sin(.86*beat);
    }
    for(const [k,{parts,seed,rgb,at}] of gauge.beads.entries()){
      touch[k].y=at[1]+changes[k];
      for(const part of parts)part.position.y=touch[k].y;
      seed.color.set(rgb).multiplyScalar(2.8+4*beats[k]);
      parts.at(-1).intensity=.41+.68*beats[k];
    }
    // Follow the controls with the cupped hand. The swimmer glides along
    // the rim as the reach changes, leaving the six fingers free to flex.
    const changeOne=fade(151.81,152.44,time),changeTwo=fade(153.43,154.14,time);
    const retrace=fade(155.3,157.27,time);
    const centre=touch[0].clone().lerp(touch[1],changeOne).lerp(touch[2],changeTwo);
    centre.lerp(touch[0],retrace).addScaledVector(rest,.62);
    body.swim(4.2+.54*t,{energy:.23,left:.8+.02*reach,right:.47+.11*reach,
      spread:.45,point:.57+.27*reach,bank:.024*Math.sin(t),look:.52+.2*reach});
    body.root.position.copy(home);
    body.root.position.y+=.044*Math.sin(1.27*t)+.26*(1-reach);
    body.root.updateMatrix();
    const drift=centre.sub(hand(body,gauge.side));
    body.root.position.addScaledVector(drift,reach);
    body.root.updateMatrix();
  };
}

function laboratory(set) {
  const {desk:{galaxy,clock},scene}=set;
  const cast=workers(set.desk);
  const pressure=scene.children.find(node=>node.isPointLight&&node.position.x===-2.17);
  const glint=put(scene,new T.PointLight(0xfabe84,0,3.24),[-4.34,.25,0]);
  glint.userData.size=.34;
  glint.userData.noHaze=true;
  const gas=galaxy.children[0].material.uniforms;
  return frame=>{
    const {time,cues}=frame,choose=frame.number===15;
    const controls=choose?[cues.gravity,cues.star,cues.sea]:[151.452,152.272,154.152];
    const knobs=controls.map(t=>fade(t-.05,t+.64,time));
    const pulses=controls.map(t=>pulse(t-.18,t+.14,t+.38,t+.82,time));
    const returning=choose?0:pulse(cues.number+.11,cues.number+.84,cues.number+1.56,cues.number+2.28,time);
    const again=choose?0:fade(cues.number+.8,cues.number+1.43,time);
    const collapse=choose?0:fade(cues.strong+.19,cues.strong+1.55,time);
    const extinguish=choose?0:fade(cues.unlit+.16,cues.unlit+1.48,time);
    const arrival=choose?0:fade(cues.number+1.58,cues.number+2.69,time);
    const close=choose?pulse(149.11,150.56,155.25,156.63,time):returning;
    const levels=[.365*(knobs[0]-again),.321*(1.-knobs[1]),.26*(1.-knobs[2])];
    pulses[0]=Math.max(pulses[0],returning);
    cast(time,pulses,levels,close);
    pressure.intensity=7.21+18*collapse+8.4*Math.sin(Math.PI*collapse);
    glint.intensity=4.95*(1.-extinguish);
    clock.brineTime.value=time-168;
    clock.collapse.value=collapse;
    clock.night.value=extinguish;
    clock.ocean.value=arrival;
    const t=time-168;
    galaxy.rotation.z=-.5-.088*t-.58*(1.-knobs[0]);
    galaxy.rotation.x=-1.375+.11*Math.sin(.66*t);
    galaxy.scale.setScalar(1.3+.161*(1.-knobs[0])-.099*pulses[0]);
    galaxy.brightness.value=(.25+.87*knobs[1]+.12*pulses[1])*(1.-arrival);
    gas.dusty.value=.89+.56*(1.-knobs[2]);
    galaxy.visible=arrival<1;
    return arrival;
  };
}

function journey(camera){
  const choose=dolly(camera,[
    [0,[.13,1.62,3.71],[.89,.674,1.29],37,-6,.17,2.74],
    [2.87,[-.39,2.01,3.92],[.63,.441,.91],40,-3,.14,3.43],
    [5.65,[-1.14,2.94,4.01],[.36,.24,.64],42,.11,.18,4.24],
    [7.49,[-1.41,3.49,4.47],[.26,.12,-.12],39,.66,.17,5.27],
    [9.047,[-1.75,4.14,4.91],[-.12,.12,-1.16],39,1.42,.16,6.37]
  ]);
  const trials=dolly(camera,[
    [0,[-1.75,4.14,4.91],[-.12,.12,-1.16],39,1.42,.16],
    [1.43,[-1.97,4.46,3.13],[-1.41,.08,-2.28],41,2.13,.18],
    [3.28,[-2.09,3.72,.33],[-2.15,.07,-3.37],42,1.39,.18],
    [4.27,[-2.31,3.55,.39],[-2.49,.07,-3.35],42,.21,.16],
    [5.82,[-3.69,3.56,2.55],[-3.87,.07,-.72],43,-1.75,.18],
    [7.15,[-3.86,3.13,3.92],[-4.15,.04,-.09],40,-2.41,.17],
    [8.66,[-2.81,3.44,5.81],[-2.06,.09,-.48],41,-1.02,.17],
    [10.32,[-1.51,3.42,5.66],[.44,.09,-.87],39,0,.2],
    [11.14,[-1.03,3.71,4.84],[.34,.14,-.39],39.5,.86,.16],
    [12.36,[-.39,3.66,2.47],[.03,.14,.04],44,1.3,.079],
    [13.34,[-.056,2.23,.546],[0,.03,0],47,.4,.044],
    [14.17,[0,.61,.046],[0,.02,0],49.6,0,0],
    [14.488,[0,.139,.003],[0,.018,0],49.6,0,0]
  ]);
  return frame=>(frame.number===15?choose:trials)(frame.seconds);
}

export async function selecting(tools){
  const marks=await markFor('16');
  const set=await trials({...tools,marks});
  const move=journey(set.camera);
  const show=laboratory(set);
  const passage=await newUniverse(set,tools);
  let active=set;
  return {
    get scene(){return active.scene;},get camera(){return active.camera;},
    update(frame){
      move(frame);
      const approach=show(frame);
      passage.update(frame.time,approach);
      active=frame.time>=171.91?passage.sky:set;
    },
    dispose(){passage.release();set.dispose();}
  };
}
