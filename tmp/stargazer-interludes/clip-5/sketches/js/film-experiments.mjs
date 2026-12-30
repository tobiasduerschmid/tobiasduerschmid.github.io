// Working models go out in waves. The three flashes drive the same physical
// spark, pressure shell, particles, pulse meter and workers, all seekable.
import { shaft } from './film-flash.mjs';
import { receiver } from './film-lab-optics.mjs';
import { touchControl } from './film-swimmers.mjs';
import { vec } from './film-forms.mjs';
import { burst } from './film-lab.mjs';
import { specimens } from './film-lab-glass.mjs';
import { dolly, fade, pulse } from './film-architect-camera.mjs';

function shafts(group) {
  const beams=[];
  group.traverse(({material})=>{
    const glow=material?.uniforms?.illumination;
    if(glow)beams.push([glow.value,glow.value.clone()]);
  });
  return gain=>{
    for(const [field,original] of beams)field.copy(original).multiplyScalar(gain);
  };
}

function strikes(frame) {
  const t=frame.seconds;
  let charge=0,blast=0,pressure=0,since=1,reach=0;
  if(frame.number===12)for(const [i,b] of frame.bursts.entries()) {
    const d=t-b, buildup=.89+i*.56;
    charge+=pulse(-buildup,-.14,-.085,.16,d);
    blast+=pulse(-.092,.019,.068,.43,d);
    reach+=pulse(-buildup-.34,-buildup,-.04,.53,d);
    if(d>=-.052&&d<1.16){
      pressure=pulse(-.052,.052,.43,1.16,d);
      since=Math.max(0,d);
    }
  }
  const held=frame.number===12 ? fade(frame.cues.breakthrough-.06,frame.cues.breakthrough+1.42,frame.time):0;
  return {charge,blast,pressure,since,reach:Math.min(1,reach+held),held};
}

function recoil(kit,time,{reach,pressure,blast,since}) {
  for(const [i,{body,at,control}] of kit.cast.entries()){
    const fore=!!control, phase=8.72+7*i+(time-113.3)*(fore?.55:.86);
    // The hands let go before the pressure front catches the chest.
    // The rear row recoils a fraction later. All timings are seekable.
    const delay=fore?.044:.14+.024*(i-2);
    const wave=pressure*fade(delay,delay+.16,since);
    const push=wave*.059*(1-Math.cos(8.1*(since-delay)));
    const attend=Math.min(1,reach)*(1-.69*wave);
    body.root.position.copy(at).lerp(kit.anchor,-push);
    body.root.position.y+=(fore?.019:.082)*Math.sin(phase);
    const held={};
    if(control){
      const {arm,pad,palm}=control;
      control.reflection.intensity=.083+.174*attend+.112*blast;
      const hold=touchControl(body,arm,pad,palm,attend);
      // Flare the elbow to keep the back of the wrist clear as the pad presses.
      hold.out=[1,-.237,.625];
      hold.wrist.lerp(vec(.54,-.372,-.575),1-attend);
      held[arm>0?'right':'left']=hold;
    }
    const open=fore?.63+.37*attend:1.;
    body.swim(phase,{held,energy:.24+.32*wave,left:(i===1?.735:.67)*open,right:.69*open,
      gaze:[(i%2?-.072:.072)*attend,.125*attend-.23*wave],
      cradle:{left:-.19*wave,right:-.19*wave},
      point:0,spread:.72+.19*blast,look:.39+.39*attend-.23*wave,bank:.061*Math.sin(phase)});
  }
  kit.meter.lever.rotation.x=-.119*(1-reach)+.036*pressure;
  kit.meter.arm.rotation.z=-.82+1.29*reach+.39*blast+.19*pressure*Math.sin(21*since);
  for(const part of kit.facets)part.position.x=.021*pressure*Math.sin(32*since);
}

function spark(kit,camera) {
  const {cage,flash,tools,pressure:{bubbles,shock},mat,anchor,sun}=kit;
  const [core,orb,veil]=flash.children;
  const feed=shafts(cage), returnBeam=shafts(tools), corona=shafts(flash);
  const grain=mat.thread.color.clone();
  const enter=shaft(cage,receiver(-1),[0,0,0],{width:.041,colour:[.86,.91,1],brightness:0});
  const answer=shaft(cage,[0,0,0],receiver(1),{width:.041,colour:[1,.72,.27],brightness:0});
  const left=enter.material.uniforms.illumination.value, right=answer.material.uniforms.illumination.value;
  return (time,{charge,blast,pressure,since,reach,held})=>{
    const flutter=Math.sin(19.7*time)+.5*Math.cos(time*27.3);
    const power=.11*charge+.99*blast+.036*held;
    flash.visible=power>.00001;
    flash.scale.setScalar(Math.max(.004,.57*held+(.11+.22*charge)*charge*(1.+.043*flutter)+.86*blast));
    core.scale.setScalar(1-.47*held);
    orb.material.emissiveIntensity=1.44+2.27*blast-1.29*held;
    veil.lookAt(camera.position);
    veil.material.uniforms.sparkGain.value=power;
    corona(.029*charge+.93*blast+.011*held);
    feed(.021+.24*reach+.45*charge+.76*blast+.20*held);
    const signal=pulse(115.42,116.14,116.87,117.59,time);
    const echo=pulse(116.81,117.36,118.92,119.34,time);
    left.set(.78,1.14,1.79).multiplyScalar(4.64*signal);
    right.set(1,.65,.13).multiplyScalar(5.21*echo);
    core.material.color.setRGB(32,28,24).multiplyScalar(1.-.84*held+.47*echo);
    returnBeam(.008+.021*charge+blast+.85*held);
    mat.thread.color.copy(grain).multiplyScalar(.042+.54*reach+.52*charge+.46*blast);
    sun.intensity=1.2+3.*reach+6.*charge+49.*blast+5.7*held+3.31*echo;
    const distance=.29+3.42*(1-Math.exp(-2.42*since));
    shock.visible=bubbles.visible=pressure>.0001;
    shock.scale.setScalar(distance);
    shock.material.opacity=.21*pressure;
    bubbles.scale.setScalar(.28+.76*distance);
    bubbles.position.copy(anchor).multiplyScalar(1-bubbles.scale.x);
    bubbles.position.y+=.21*since;
    bubbles.rotation.y=0;
    bubbles.frustumCulled=false;
  };
}

export async function experiments(tools) {
  const set=await burst(tools),{camera,scene,apparatus}=set;
  const catalogue=specimens(scene,tools.capture);
  const light=spark(apparatus,camera);
  const establish=dolly(camera,[
    [0,[5.15,5.97,2.03],[-.48,4.97,-6.47],48,-9,.18,10.1],
    [2.7,[4.31,4.81,3.86],[-.96,4.22,-5.98],52,-5,.15,9.7],
    [6.98,[2.16,2.41,4.96],[.1,2.81,-2.91],49,1,.26,7.34],
    [8.739,[1.58,2.03,4.41],[.06,2.68,-2.52],47,2,.29,6.61]
  ]);
  const chamber=dolly(camera,[
    [0,[1.76,2.25,3.58],[0,2.59,-2.59],39,5,.25,5.65],
    [1.79,[1.25,1.94,3.46],[0,2.57,-2.59],41,3,.19,5.65],
    [4.95,[.42,1.48,3.17],[0,2.54,-2.6],42,0,.28,5.18],
    [8.72,[-.45,1.02,2.85],[0,2.545,-2.6],43.5,0,.36,4.45],
    [10.8,[-.8,1.16,2.55],[0,2.61,-2.6],40,-3,.31,4.89],
    [14.65,[-.58,1.95,1.27],[0,2.74,-2.6],30,-6,.36,3.98]
  ]);
  return {...set,update(frame){
    const start=frame.number===11;
    (start?establish:chamber)(frame.seconds);
    catalogue(frame.time,start?frame.cues.real:-20);
    const values=strikes(frame);
    recoil(apparatus,frame.time,values);
    light(frame.time,values);
  }};
}
