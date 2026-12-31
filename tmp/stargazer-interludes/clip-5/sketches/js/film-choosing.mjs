// The bead travels on a real thread. Follow it up close, then watch the
// geometry of the neighbouring worlds respond to the same three adjustments.
import * as T from '/three/three.module.js';
import { trials } from './film-trials.mjs';
import { markFor } from './film-blocking.mjs';
import { touchControl } from './film-swimmers.mjs';
import { vec, put } from './film-forms.mjs';
import { bearing, failing, focusOnMakers, neighbourFace, ourFace } from './film-trial-acting.mjs';
import { newUniverse } from './film-trial-window.mjs';
import { between, dolly, fade, pulse, track } from './film-architect-camera.mjs';

function workers({body,swimmers,gauge,makers,sliders},camera) {
  const failures=failing(makers,sliders,camera);
  const home=body.root.position.clone(),sites=swimmers.map(one=>one.root.position.clone());
  const trim=body.root.quaternion.clone(),pitch=new T.Quaternion(),across=vec(1,0,0);
  const touch=gauge.beads.map(({at})=>vec(...at));
  const palm=new T.Quaternion().setFromAxisAngle(vec(0,1,0),-1.79);
  return (time,beats,changes,reach,controls,again,fates,reaction)=>{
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
    const {sinks,glad,no}=bearing(reaction);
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
    ourFace(body,path(...touch),reaction,camera);
  };
}

// Rehearsal marks for the last adjustment. Keep the fingers, bead,
// gaze, focus and reflection together while the water continues in real time.
function lastAdjustment({cues,from,duration}){
  const {number,adjust,until,perfect}=cues;
  return track([
    [number-.5,number-.5],[number,number],[adjust-1.44,number+.20],
    [adjust,number+.80],[adjust+1.02,number+1.43],[until-.51,number+1.58],
    [until+.95,number+2.69],[perfect,number+3.04],[from+duration,number+5.5]
  ]);
}

function laboratory(set) {
  const {desk:{galaxy,clock},scene,camera}=set;
  const cast=workers(set.desk,camera);
  let adjustment;
  const pressure=scene.children.find(node=>node.isPointLight&&node.position.x===-2.17);
  const glint=put(scene,new T.PointLight(0xfabe84,0,3.24),[-4.34,.25,0]);
  glint.userData.size=.34;
  glint.userData.noHaze=true;
  const gas=galaxy.children[0].material.uniforms;
  return frame=>{
    const {time,cues}=frame,choose=frame.number===15;
    let reaction=time;
    if(cues.perfect!==undefined && time>cues.number-.5){
      adjustment??=lastAdjustment(frame);
      reaction=adjustment(time)[0];
    }
    const controls=choose?[cues.gravity,cues.star,cues.sea]:[151.452,152.272,154.152];
    // Release the gravity bead before travelling to the next string.
    const knobs=controls.map((t,i)=>fade(t-(i===0?.17:.04),t+(i===0?.34:.58),time));
    const pulses=controls.map(t=>pulse(t-.18,t+.14,t+.38,t+.82,time));
    const returning=choose?0:pulse(cues.number+.11,cues.number+.84,cues.number+1.56,cues.number+2.28,reaction);
    const again=choose?0:fade(cues.number+.8,cues.number+1.43,reaction);
    const collapse=choose?0:fade(cues.strong+.19,cues.strong+1.55,time);
    const extinguish=choose?0:fade(cues.unlit+.16,cues.unlit+1.48,time);
    const arrival=choose?0:fade(cues.number+1.58,cues.number+2.69,reaction);
    const close=choose?pulse(149.11,150.56,155.25,156.63,time):returning;
    const levels=[.365*(knobs[0]-again),.321*(1.-knobs[1]),.26*(1.-knobs[2])];
    pulses[0]=Math.max(pulses[0],returning);
    cast(time,pulses,levels,close,controls,again,{collapse,extinguish},reaction);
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
    return {arrival,reaction};
  };
}

function journey(camera){
  // The cut to the failed wells is on the same rail. One tangent carries
  // the lens through the handoff, including the pull from hand to water.
  const join=9.047;
  // Arc just outside the brass upright so it clears the eye during the lift.
  const choosing=[
    [0,[.123,1.62,3.71],[.89,.808,1.29],38.23,-6,.17,2.74],
    [2.87,[-1.264,1.861,3.794],[.63,.85,.91],41.32,-3,.14,3.43],
    [5.65,[-1.673,2.938,4.01],[.36,.492,.64],42.95,.11,.18,4.24],
    [7.49,[-1.41,3.49,4.47],[.26,.12,-.12],39,.66,.17,5.27],
    [join,[-1.75,4.14,4.91],[-.12,.12,-1.16],39,1.42,.16,6.37]
  ];
  // Hold the startled face above the collapse. Tip down on the way
  // to the next well to leave the first maker outside the close view.
  const failures=[
    [1.43,[-1.97,4.46,3.13],[-1.48,.16,-2.36],41,2.13,.18],
    [3.28,[-2.67,3.24,.42],[-2.25,.81,-3.53],43.25,1.39,.18],
    [4.27,[-2.98,2.85,.53],[-2.24,.84,-3.62],43,.21,.16],
    [5.69,[-3.46,3.45,2.34],[-4.07,.22,-.37],42.85,-1.75,.18],
    [7.15,[-3.83,3.45,3.7],[-4.36,.44,-.14],39.8,-2.41,.17],
    [8.66,[-2.81,3.44,5.81],[-2.06,.09,-.48],41,-1.02,.17],
  ];
  const original=[
    [10.32,[-1.51,3.42,5.66],[.44,.09,-.87],39,0,.2],
    [11.14,[-1.03,3.71,4.84],[.34,.14,-.39],39.5,.86,.16],
    [12.36,[-.39,3.66,2.47],[.03,.14,.04],44,1.3,.079],
    [13.34,[-.056,2.23,.546],[0,.03,0],47,.4,.044],
    [14.17,[0,.61,.046],[0,.02,0],49.6,0,0],
    [14.488,[0,.139,.003],[0,.018,0],49.6,0,0]
  ];
  // Keep the operator and the pool together through “that was”. The
  // last four marks drive down through the surface on “perfect”.
  function returnToPool({from,cues,duration}){
    const adjust=cues.adjust-from,until=cues.until-from,perfect=cues.perfect-from;
    return [
      [adjust-1.74,[-1.52,3.17,5.43],[.49,.24,-.39],38.6,.23,.18],
      [adjust-.23,[-.76,2.32,4.78],[1.04,.65,.41],34.9,1.52,.15],
      [adjust+1.18,[-.23,2.37,4.45],[1.09,.73,.56],33.43,1.85,.156],
      [until-.31,[-.43,3.05,4.29],[.73,.39,.001],37.43,1.41,.14],
      [until+.91,[-.739,3.64,3.51],[.244,.15,-.13],41.43,1.0,.117],
      [perfect,[-.554,3.683,3.215],[.119,.093,-.071],42.56,1.24,.10],
      [perfect+.392,[-.309,3.48,2.12],[.019,.088,.02],44.82,1.13,.069],
      [perfect+1.035,[-.042,2.07,.49],[0,.029,0],47.45,.362,.038],
      [duration-.311,[0,.65,.052],[0,.02,0],49.6,0,0],
      [duration,[0,.139,.003],[0,.018,0],49.6,0,0]
    ];
  }
  function route(ending){
    const wells=[...failures,...ending].map(([t,eye,aim,...lens])=>
      [join+t,eye,aim,...lens,vec(...eye).distanceTo(vec(...aim))]);
    return dolly(camera,[...choosing,...wells]);
  }
  const move=route(original);
  let dive;
  return frame=>{
    if(frame.cues.perfect!==undefined){
      dive??=route(returnToPool(frame));
      dive(join+frame.seconds);
    }else move(frame.number===15?frame.seconds:join+frame.seconds);
  };
}

export async function selecting(tools){
  const marks=await markFor('16');
  const set=await trials({...tools,marks});
  const move=journey(set.camera);
  const show=laboratory(set);
  const passage=await newUniverse(set,tools);
  let active=set;
  return {
    orbit:passage.sky,
    get scene(){return active.scene;},get camera(){return active.camera;},
    update(frame){
      move(frame);
      const {arrival,reaction}=show(frame);
      focusOnMakers(set.desk,set.camera,reaction);
      active=passage.update(frame,arrival)?passage.sky:set;
    },
    dispose(){passage.release();set.dispose();}
  };
}
