// The bead travels on a real thread. Follow it up close, then watch the
// geometry of the neighbouring worlds respond to the same three adjustments.
import * as T from '/three/three.module.js';
import { trials } from './film-trials.mjs';
import { markFor } from './film-blocking.mjs';
import { touchControl } from './film-swimmers.mjs';
import { vec, put } from './film-forms.mjs';
import { bearing, failing, focusOnMakers, neighbourFace, ourFace } from './film-trial-acting.mjs';
import { newUniverse } from './film-trial-window.mjs';
import { between, dolly, fade, pulse } from './film-architect-camera.mjs';

function workers({body,swimmers,gauge,makers},camera) {
  const failures=failing(makers,camera);
  const home=body.root.position.clone(),sites=swimmers.map(one=>one.root.position.clone());
  const trim=body.root.quaternion.clone(),pitch=new T.Quaternion(),across=vec(1,0,0);
  const touch=gauge.beads.map(({at})=>vec(...at));
  const palm=new T.Quaternion().setFromAxisAngle(vec(0,1,0),-1.79);
  return (time,beats,changes,reach,controls,again,fates)=>{
    const t=time-168;
    for(const [i,worker] of swimmers.entries()){
      const beat=4.2+3.61*i+.63*t;
      worker.swim(beat,{energy:.21,spread:.75,left:.52+.12*Math.sin(beat),
        right:.61+.14*Math.cos(beat),look:.6+.15*Math.sin(.42*t),bank:.075*Math.cos(.73*beat)});
      worker.root.position.copy(sites[i]);
      worker.root.position.y+=.077*Math.sin(.86*beat);
      worker.root.updateMatrix();
      neighbourFace(worker,time,camera);
    }
    failures(time,fates);
    for(const [k,{parts,seed,rgb,at}] of gauge.beads.entries()){
      touch[k].y=at[1]+changes[k];
      for(const part of parts)part.position.y=touch[k].y;
      seed.color.set(rgb).multiplyScalar(2.8+4*beats[k]);
      parts.at(-1).intensity=.41+.68*beats[k];
    }
    // Lead with the crown. The heavier trunk follows a gentler curve
    // while the elbow absorbs the vertical movement of the crystal.
    const [gravity,stars,sea]=controls;
    const first=fade(gravity+.36,stars-.055,time),second=fade(stars+.74,sea-.11,time);
    // Let the fingertip leave the last wire before returning to the first.
    const retrace=fade(sea+2.56,sea+3.77,time);
    const path=(a,b,c)=>a.clone().lerp(b,first).lerp(c,second).lerp(a,retrace);
    const arc=Math.sin(Math.PI*first)+Math.sin(Math.PI*second);
    const shift=fade(gravity-.07,stars+.12,time),follow=fade(stars+.51,sea+.09,time);
    const trunk=vec(.02,.195,.42).lerp(vec(-.286,.65,.61),shift)
      .lerp(vec(-.485,.39,.73),follow).lerp(vec(.025,.20,.44),retrace);
    const high=pulse(gravity+.18,stars-.12,stars+.11,stars+.70,time);
    const tide=pulse(sea-1.1,sea-.13,sea+.16,sea+.76,time);
    trunk.y+=.185*high+.125*tide+.81*changes[0]*retrace;
    const retreat=Math.sin(Math.PI*reach);
    body.root.position.copy(home).addScaledVector(trunk,reach);
    // Hover outside the support at rest. Raise the chin over the bow
    // before reaching across it, leaving the planted pad in world space.
    body.root.position.x+=.46*(1-reach)+.14*retreat;
    body.root.quaternion.copy(trim).multiply(pitch.setFromAxisAngle(across,.29*reach));
    // Swing wide of the raised outer bracket when backing away from
    // the last glass stop. The fingers lead, then the right wing follows.
    body.root.position.x+=.218*second*(1-retrace)*retreat;
    body.root.position.y+=(1-reach)*(.044*Math.sin(1.27*t)+.26);
    const {sinks,glad,no}=bearing(time);
    body.root.position.y+=.045*glad-.11*sinks;
    // Contact just below the brass equator on the upstroke and just
    // above it on the downstroke. Clear each string before crossing it.
    const direction=1-(1.-first)*(1.-retrace)*(1.-again);
    const clear=Math.sin(Math.PI*fade(stars+.61,sea-.075,time));
    const pad=path(...touch).add(vec(.079+.135*arc+.15*clear+.135*retreat,
      between(-.029,.029,direction),.0165+.097*arc+.15*retreat));
    const hold=touchControl(body,gauge.side,pad,palm,reach*(1-.37*arc));
    hold.wrist.lerp(vec(.59,-.55,-.635),1-reach);
    // Slide out under the wing before folding the hand back in.
    hold.wrist.addScaledVector(vec(.052,-.124,.16),retreat);
    body.swim(4.2+.54*t,{energy:.23+.22*glad,right:.47-.36*reach,
      held:{[gauge.side<0?'left':'right']:hold},
      gaze:[no-.12*reach+.16*shift*(1-follow)*reach,.18*high+.122*tide-.062*arc],
      spread:.45,point:.18*reach,bank:.024*Math.sin(t),look:.52+.2*reach});
    body.root.updateMatrix();
    ourFace(body,path(...touch),time,camera);
  };
}

function laboratory(set) {
  const {desk:{galaxy,clock},scene,camera}=set;
  const cast=workers(set.desk,camera);
  const pressure=scene.children.find(node=>node.isPointLight&&node.position.x===-2.17);
  const glint=put(scene,new T.PointLight(0xfabe84,0,3.24),[-4.34,.25,0]);
  glint.userData.size=.34;
  glint.userData.noHaze=true;
  const gas=galaxy.children[0].material.uniforms;
  return frame=>{
    const {time,cues}=frame,choose=frame.number===15;
    const controls=choose?[cues.gravity,cues.star,cues.sea]:[151.452,152.272,154.152];
    // Release the gravity bead before travelling to the next string.
    const knobs=controls.map((t,i)=>fade(t-(i===0?.17:.04),t+(i===0?.34:.58),time));
    const pulses=controls.map(t=>pulse(t-.18,t+.14,t+.38,t+.82,time));
    const returning=choose?0:pulse(cues.number+.11,cues.number+.84,cues.number+1.56,cues.number+2.28,time);
    const again=choose?0:fade(cues.number+.8,cues.number+1.43,time);
    const collapse=choose?0:fade(cues.strong+.19,cues.strong+1.55,time);
    const extinguish=choose?0:fade(cues.unlit+.16,cues.unlit+1.48,time);
    const arrival=choose?0:fade(cues.number+1.58,cues.number+2.69,time);
    const close=choose?pulse(149.11,150.56,155.25,156.63,time):returning;
    const levels=[.365*(knobs[0]-again),.321*(1.-knobs[1]),.26*(1.-knobs[2])];
    pulses[0]=Math.max(pulses[0],returning);
    cast(time,pulses,levels,close,controls,again,{collapse,extinguish});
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
      focusOnMakers(set.desk,set.camera,frame.time);
      passage.update(frame.time,approach);
      active=frame.time>=171.91?passage.sky:set;
    },
    dispose(){passage.release();set.dispose();}
  };
}
