// The only green sign in the hall offers one sprig. On its return the
// fifteen films of first light are modulated by the new world's vegetation.
import * as T from '/three/three.module.js';
import {makeFirst} from './film-hall.mjs';
import {rows} from './film-first-appearance.mjs';
import {markFor} from './film-blocking.mjs';
import {answerTo} from './film-company-motion.mjs';
import {dolly,track,fade,pulse} from './film-architect-camera.mjs';
import {swimmer} from './film-swimmers.mjs';
import {shape} from './pair-builder.mjs';
import {stands} from './draft-kit.mjs';
import {vec,put} from './film-forms.mjs';
import {seedWorld} from './film-seed-world.mjs';
import {sprig,gripShade} from './film-seagrass.mjs';
import {surface} from './film-pond.mjs';
import {offering,palmUp,cast,release,entry} from './film-offering.mjs';
import {beam} from './film-light.mjs';

// Rise over the near row's trailing tails before banking down toward
// the pool. The long tail follows the leading wing over the same crest.
const enter=track([
  [202.653,10.56,5.61,11.9],[204.81,8.89,6.78,10.18],[206.78,5.29,4.88,9.11],
  [209.52,1.25,4.06,7.41],[210.79,.81,3.88,6.86],[212.88,.34,3.76,6.32],
  [214.15,.17,3.58,5.96],[216.78,.17,3.91,5.66],[220,.12,4.09,5.84],
  [223.85,-.37,4.57,6.47],[226.8,-.238,4.31,6.15],[229.25,-.32,4.27,6.51]
]);
function lenses(camera){
  const approach=dolly(camera,[
    [202.653,[.48,8.78,-1.26],[8.61,5.09,11.16],43.4,.74,.12,14.9],
    [205.333,[.65,8.41,1.13],[7.89,6.01,9.44],42.3,1.51,.14,11.84],
    [207.39,[-.53,6.46,2.3],[4.08,4.36,8.4],44.74,1.08,.15,7.86],
    [209.52,[-2.89,5.66,5.38],[1.18,4.,6.95],39.4,.27,.128,4.53]
  ]);
  const sink=dolly(camera,[
    [209.52,[3.49,5.72,5.51],[.87,3.71,6.36],46.7,-1.25,.107,3.07],
    [211.69,[2.34,4.28,6.04],[.36,3.23,5.66],44.6,-.77,.108,2.17],
    [212.96,[2.21,3.98,5.99],[.25,3.04,5.26],42.7,-.22,.11,2.12],
    [214.34,[2.25,3.61,5.84],[.074,1.89,3.89],42.8,1.06,.116,3.58],
    [216.38,[3.17,5.38,6.71],[-.47,1.19,2.34],46.96,1.81,.087,6.34],
    [218.68,[3.81,8.73,10.47],[-.56,1.48,1.34],48.94,.7,.084,12.1],
    [220.69,[2.26,10.27,12.67],[-.28,1.69,1.08],49.23,-.43,.086,14.3],
    [223.85,[2.71,14.74,16.19],[.01,1.64,1.1],44.06,.28,.096,19.69]
  ]);
  const green=dolly(camera,[
    [223.85,[2.71,14.74,16.19],[.01,1.64,1.1],44.06,.28,.096,19.69],
    [225.02,[2.61,14.72,15.71],[.24,1.66,1.23],43.81,.39,.105,19.11],
    [227.58,[1.82,13.07,13.34],[.45,1.83,1.91],43.62,.61,.128,14.54],
    [229.25,[1.26,10.6,11.44],[.28,2.91,3.63],42.32,1.04,.153,9.57]
  ]);
  return t=>(t<209.52?approach:t<223.85?sink:green)(t);
}

async function arrival(scene,pool){
  const guest=await swimmer(scene,{kind:'skeptics',number:14,at:enter(203),size:1.26,
    strength:1.69,build:[1.06,.94,1.03,1],transmission:.61,
    posture:{held:{}}});
  const clipping=sprig(scene,pool);
  const support=palmUp(shape.about.bones);
  const shade=gripShade(guest.mesh,clipping.root);
  const edge=beam(scene,{from:[1,6,7],to:[0,4,7],power:42,tint:0xffc064,wide:.62,edge:.78,far:9});
  edge.userData.noHaze=true;
  const wash=put(scene,new T.PointLight(0x6ce4e1,1.91,4.57));
  wash.userData.noHaze=true;
  const lamp=put(scene,new T.PointLight(0xe9ffb8,1,1.79));
  lamp.userData.noHaze=true;
  function gesture(t){
    const present=pulse(205.08,210.51,213.31,215.98,t);
    const talk=pulse(206.28,208.11,209.29,210.15,t);
    const swim=1-fade(207.62,210.73,t);
    const show=fade(209.54,212.14,t),send=fade(release-.3,release+.32,t);
    const focus=pulse(211.14,213.32,214.08,216.57,t);
    const green=fade(223.72,224.5,t);
    const pos=enter(t),nose=[-.74+.52*show,-.2-.46*focus+.08*talk,-.93];
    stands(guest,pos,nose,[.28,1,.09],1.26);
    const body=guest.root;
    body.rotateZ(-.23*present+.09*Math.sin(.63*t)+.38*green);
    body.position.y+=.061*Math.sin(1.39*t);
    const hold=offering(body,t,{present,show,talk});
    return {hold,body,present,talk,swim,focus,green,send};
  }
  const drift=cast(t=>gesture(t).hold,surface);
  function perform(t){
    const {hold,body,present,talk,swim,focus,green,send}=gesture(t);
    guest.swim(.66*(t-197.54),{look:.72+.23*present,energy:.34+.31*swim,bank:.05,spread:.75,
      gaze:[-.185*talk+.16*present-.27*pulse(210.69,211.89,212.91,213.56,t),.095*talk-.22*focus+.17*green],
      cradle:{left:.185*talk-.093*focus,right:-.09*present+.145*send},
      left:.31+.16*talk+.16*green,right:.86,held:{right:hold}});
    support(guest.limbs.matrices);
    body.updateMatrixWorld(true);
    edge.position.copy(body.position).add(vec(-1.65,2.42,3.06));
    edge.target.position.copy(body.position);
    const dark=1-.89*pulse(217.21,218.66,223.73,224.38,t);
    edge.intensity=(79+48*present)*dark;
    wash.position.copy(body.position).add(vec(-.13,1.04,-1.14));
    wash.intensity=1.64*dark;
    const {root}=clipping;
    drift(root,t,hold);
    root.visible=t<entry+1.34;
    if(root.visible)clipping.sway(t);
    shade();
    lamp.position.copy(root.position).add(vec(.21,.34,.092));
    lamp.intensity=.073*(1-fade(release+.41,entry+.17,t));
    return root;
  }
  return {perform,guest};
}
function greenAnswer(set,pool) {
  const {scene,bank:{seed,silt,light,lamps}}=set;
  const returns=scene.children.filter(o=>o.isLight).map(l=>[l,l.intensity,l.color.clone()]);
  const rayTint=new T.Color(.31,1,.49);
  for(const sheet of light.root.children){
    const m=sheet.material;
    m.fragmentShader=m.fragmentShader.replace('vec4(c*(power*share',`
      vec4((vec3(.067,.94,.21)*dot(c,vec3(.24,.67,.32))
       +vec3(.61,.24,.087)*c.r+.09*c.bgr)*(power*share`);
  }
  const grain=silt.material;
  grain.uniforms.strength={value:1};
  grain.fragmentShader='uniform float strength;\n'+grain.fragmentShader.replace('vec4(lit*','vec4(strength*lit*');
  const u=pool.material.uniforms;
  return t=>{
    const age=t-223.85;
    const night=fade(217.35,218.72,t);
    const born=fade(-.04,.4,age);
    const stable=fade(-.02,.98,age);
    for(const [lamp,nominal,rgb] of returns){
      const high=lamp.isHemisphereLight||lamp.position.y>10;
      lamp.color.copy(rgb).lerp(rayTint,(high?.47:.86)*born);
      lamp.intensity=nominal*((high?.69:.29)*(1-night)+(high?.062:.0011)*night+.81*stable);
    }
    light.root.visible=age>0;
    if(age>0)light.show(age,{stands:12,number:0,counted:[0,0,0]});
    lamps.illuminate(.80*(1-night)+.026*night+.91*stable);
    seed.hot.color.setRGB(.42,1,.29).multiplyScalar(33*born+.83*(1-night));
    seed.flare.visible=born>.07;
    seed.flare.material.color.setRGB(.41,1,.47);
    silt.position.set(.029*age,.041*Math.sin(t),.064*Math.cos(t*.42));
    grain.uniforms.strength.value=.035+.29*(1-night)+.91*born;
    u.flux.value=.09*(1-night)+.91*born;
    u.remnant.value=.46*fade(222.43,223.81,t);
    u.sheen.value=.51+.36*(1-night)+.43*born;
  };
}

export async function visitor(tools){
  const marks=await markFor('14');
  const set=await makeFirst({...tools,marks,whisper:false});
  const {scene,camera,bank:{guide,mirror,light,silt}}=set;
  rows(scene);
  const crowd=answerTo(scene),path=lenses(camera);
  const pool=scene.getObjectByName('Still water');
  const answer=greenAnswer(set,pool);
  const world=await seedWorld(tools,pool);
  const guest=await arrival(scene,pool);
  const rail=scene.getObjectByName('The old strand');
  return {...set,update({time:t}){
    path(t);
    const cutting=guest.perform(t);
    const watch=fade(205.61,209.77,t)*(1-fade(211.14,213.71,t))+fade(224.29,226.78,t);
    guide.swim(13.07+.47*t,{glide:.54,look:.71+.17*watch,energy:.39,bank:-.29,left:.32+.3*watch,
      gaze:[-.184*watch,.092*watch-.169*pulse(211.5,213.47,215.53,218.06,t)],
      right:.89-.34*watch-.39*pulse(205.91,206.7,207.34,208.61,t),spread:.81});
    // Watch from above the visitor's approach, then descend behind the cutting.
    const aside=1-fade(209.45,215.84,t);
    const perch=[4.11-.87*aside,4.59+1.65*aside+.087*Math.sin(.71*t),8.32+2.54*aside];
    stands(guide,perch,[-.79-.75*watch+1.32*aside,-.77+.49*watch-.54*aside,-1+.53*watch],[-.17,1,-.17],1.58);
    crowd(t,guest.guest.root.position,t<211.34?205.64:t<214.72?205.64+(t-205.64)*fade(211.34,214.72,t):224.13);
    answer(t);
    world.draw(camera,t,cutting);
    mirror.draw(camera,[pool,rail,light.root,silt]);
  },dispose(){world.dispose();set.dispose();}};
}
