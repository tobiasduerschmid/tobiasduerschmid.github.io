// The only green sign in the hall offers one sprig. On its return the
// fifteen films of first light are modulated by the new world's vegetation.
import * as T from '/three/three.module.js';
import {makeFirst} from './film-hall.mjs';
import {lensPath} from './film-first-appearance.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {sharp} from './film-hall-focus.mjs';
import {moods,witnesses} from './film-witnesses.mjs';
import {watchers} from './film-gallery-watchers.mjs';
import {swimCourse} from './film-swim-course.mjs';
import {asSeen} from './film-as-seen.mjs';
import {blended,handAt} from './film-attitude.mjs';
import {markFor} from './film-blocking.mjs';
import {dolly,track,fade,pulse} from './film-architect-camera.mjs';
import {swimmer} from './film-swimmers.mjs';
import {shape} from './pair-builder.mjs';
import {stands} from './draft-kit.mjs';
import {vec,put} from './film-forms.mjs';
import {seedWorld} from './film-seed-world.mjs';
import {changeOfSight} from './film-glances.mjs';
import {sprig,gripShade} from './film-seagrass.mjs';
import {surface} from './film-pond.mjs';
import {offering,palmUp,cast,release,entry} from './film-offering.mjs';
import {beam} from './film-light.mjs';

// Rise over the near row's trailing tails before banking down toward
// the pool. The long tail follows the leading wing over the same crest.
const between=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
const enter=track([
  [202.653,10.56,5.61,11.9],[204.81,8.89,6.78,10.18],[206.78,5.29,4.88,9.11],
  [209.52,1.25,4.06,7.41],[210.79,.81,3.88,6.86],[212.88,.34,3.76,6.32],
  [214.15,.17,3.58,5.96],[216.78,.17,3.91,5.66],[220,.12,4.09,5.84],
  [223.85,-.37,4.57,6.47],[226.8,-.238,4.31,6.15],[229.25,-.32,4.27,6.51]
]);
// How it comes: down from the galleries, until it is quite near to us. There it
// stops: may it spoil their joy? Then it goes on after all. From the moment the
// hand is seen close until the seagrass is gone, it follows the marks above.
// While they wait, it cannot stay in one place. SEEN: film-as-seen.mjs.
const arrives=seen=>[
  {at:201,place:seen(202.7,.36,.33,10.5),nose:[-.80,-.20,-.62]},
  {leave:201.2,at:204.7,place:seen(204.7,.40,.47,4.9),nose:[-.86,-.16,-.50],strokes:2},
  {leave:205.8,at:207.9,place:seen(207.9,.37,.43,4.3),nose:[-.80,-.14,-.60],strokes:1},
  {leave:207.5,at:210.2,place:[1.12,4.02,7.2],nose:[-.50,-.28,-.93],strokes:1},
  {leave:211,at:214.6,place:[.17,3.70,5.8],nose:[-.3,-.4,-.93]},
  {leave:216.3,at:218.3,place:[-.80,5.6,5.8],nose:[-.55,-.35,-.75],strokes:1},
  {leave:218.7,at:220.3,place:[1.0,6.3,7.0],nose:[.85,-.05,.45],strokes:1},
  {leave:220.6,at:222.3,place:[-.5,6.2,6.8],nose:[-.9,-.12,-.05],strokes:1},
  {leave:222.5,at:224.3,place:[-.36,4.55,6.45],nose:[-.22,-.35,-.93],strokes:1}
];
// It holds its own hands.
const folded=handAt([.13,-.24,-.66],[-.72,.25,-.55],[.35,.8,-.4],[1,-.5,.3],.45), resting=handAt([.17,-.085,.24],[-.06,.02,1],[-.35,-.93,0],[1,-.05,-.1],.35);
// Our Architect makes room for the visitor, watches it pass, and comes back to its place above the ring.
const makesRoom=[
  {at:200,place:[3.24,6.24,10.86],nose:[.53,-1.31,-1]},
  {leave:204.6,at:207.4,place:[3.24,6.24,10.86],nose:[-.16,-.70,-.62]},
  {leave:209.6,at:215.4,place:[4.11,4.59,8.32],nose:[-.79,-.77,-1],strokes:2},
  {leave:224.4,at:227,place:[4.11,4.59,8.32],nose:[-1.5,-.30,-.50]}
].map(station=>({back:[-.17,1,-.17],...station}));
function lenses(camera){
  const approach=dolly(camera,[
    [202.653,[.48,8.78,-1.26],[8.61,5.09,11.16],43.4,.74,.12,14.9],
    [205.333,[.65,8.41,1.13],[7.89,6.01,9.44],42.3,1.51,.14,11.84],
    [207.39,[-.53,6.46,2.3],[4.08,4.36,8.4],44.74,1.08,.15,7.86],
    [209.52,[-2.89,5.66,5.38],[1.18,4.,6.95],39.4,.27,.128,4.53]
  ]);
  // The cut is to the hand. The ascent to the meadow is one continuous move.
  const sink=dolly(camera,[
    [209.52,[3.49,5.72,5.51],[.87,3.71,6.36],46.7,-1.25,.107,3.07],
    [211.69,[2.34,4.28,6.04],[.36,3.23,5.66],44.6,-.77,.108,2.17],
    [212.96,[2.21,3.98,5.99],[.25,3.04,5.26],42.7,-.22,.11,2.12],
    [214.34,[2.25,3.61,5.84],[.074,1.89,3.89],42.8,1.06,.116,3.58],
    [216.38,[3.17,5.38,6.71],[-.47,1.19,2.34],46.96,1.81,.087,6.34],
    [218.68,[3.81,8.73,10.47],[-.56,1.48,1.34],48.94,.7,.084,12.1],
    [220.69,[2.26,10.27,12.67],[-.28,1.69,1.08],49.23,-.43,.086,14.3],
    [223.85,[2.71,14.74,16.19],[.01,1.64,1.1],44.06,.28,.096,19.69],
    [225.02,[2.61,14.72,15.71],[.24,1.66,1.23],43.81,.39,.105,19.11],
    [227.58,[1.82,13.07,13.34],[.45,1.83,1.91],43.62,.61,.128,14.54],
    [229.25,[1.26,10.6,11.44],[.28,2.91,3.63],42.32,1.04,.153,9.57]
  ]);
  return t=>(t<209.52?approach:sink)(t);
}

// The Skeptic: worried from the first moment. Its glances go from the ring to
// the others and back. When the green comes it lets go of its breath, and a
// small smile comes that is not sure of itself yet.
const glances=[[202,'maker'],[203.3,'ring'],[204.8,'crowd'],[205.6,'maker'],[206.6,'ring'],[208.2,'crowd'],[209.4,'seagrass'],[214.6,'ring'],[216.2,'crowd'],[217.4,'ring'],[219,'maker'],[220.6,'ring'],[221.6,'crowd'],[222.6,'ring'],[226.2,'maker'],[228,'ring']];
const seen={maker:vec(4,5.2,9.6),ring:vec(0,1.3,.5),crowd:vec(8.5,3.2,5)};
function glancing(t,seagrass){
  const i=Math.max(0,glances.findLastIndex(([at])=>t>=at)), [at,what]=glances[i], place=what=>what==='seagrass'?seagrass:seen[what];
  return changeOfSight(place(glances[Math.max(0,i-1)][1]),place(what),t-at-.2);
}
async function arrival(scene,pool,camera,seen){
  const fears=(t,seagrass)=>{
    const start=pulse(223.9,224.2,224.9,225.8,t), relief=fade(224.4,225.9,t);
    return {worry:(1-.72*relief)*(.50+.12*fade(211,213,t)),doubt:.25*pulse(204.4,204.9,205.6,206.1,t),wonder:.5*start,
      joy:.20*relief,...glancing(t,seagrass),weight:.85,
      toward:camera,show:.55*pulse(202,203,207.6,209.2,t)+.45*waiting(t)*(1-fade(223,223.8,t))+.55*fade(225.2,226.6,t)};
  };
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
  const course=swimCourse({swimmer:guest,size:1.26,stations:arrives(seen)});
  /** 1 while it swims by itself, 0 for the gesture with the seagrass and at the end. */
  const waiting=t=>fade(216.2,217.4,t)*(1-fade(224.2,225.4,t)), under=t=>Math.max(1-fade(208.3,210.6,t),waiting(t));
  const placeOf=t=>between(course(t).place,enter(t),1-under(t));
  function gesture(t){
    const present=pulse(205.08,210.51,213.31,215.98,t);
    const talk=pulse(206.28,208.11,209.29,210.15,t);
    const swim=1-fade(207.62,210.73,t);
    const show=fade(209.54,212.14,t),send=fade(release-.3,release+.32,t);
    const focus=pulse(211.14,213.32,214.08,216.57,t);
    const green=fade(223.72,224.5,t);
    const free=under(t),now=course(t),pos=placeOf(t);
    const nose=[-.74+.52*show,-.2-.46*focus+.08*talk,-.93];
    stands(guest,pos,nose,[.28,1,.09],1.26);
    const body=guest.root;
    body.quaternion.slerp(now.turn,free);
    body.rotateZ((-.23*present+.09*Math.sin(.63*t))*(1-free)+.38*green);
    body.position.y+=.061*Math.sin(1.39*t);
    const hold=offering(body,t,{present,show,talk});
    return {hold,body,present,talk,swim,focus,green,send,free,now};
  }
  const drift=cast(t=>gesture(t).hold,surface);
  const clock=t=>course(t).swim.seconds;
  function perform(t){
    const {hold,body,present,talk,swim,focus,green,send,free,now}=gesture(t);
    const stroke=now.swim, own=(was,strokes)=>was+(strokes-was)*free, clasped=fade(216.4,217.6,t)*(1-fade(225.4,226.8,t));
    guest.swim(clock(t),{faceSeconds:t,look:own(.72+.23*present,.30),energy:own(.34+.31*swim,stroke.energy),bank:own(.05,stroke.bank),spread:.75,
      gaze:[free*stroke.gaze[0]-.185*talk+.16*present-.27*pulse(210.69,211.89,212.91,213.56,t),free*stroke.gaze[1]+.095*talk-.22*focus+.17*green],
      cradle:{left:free*stroke.cradle.left+.185*talk-.093*focus,right:free*stroke.cradle.right-.09*present+.145*send},
      right:.86,held:{right:blended(hold,[[folded,clasped]]),left:blended(resting,[[folded,clasped]])}});
    // The palm that carried the seagrass is kept upright. Hands that hold one another need no help.
    if(clasped<.5)support(guest.limbs.matrices);
    guest.face(fears(t,clipping.root.position));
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
  return {perform,guest,placeOf};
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
  const set=await makeFirst({...tools,marks,whisper:false,peopled:true});
  const {scene,camera,bank:{guide,mirror,light,silt}}=set;
  const path=lenses(camera);
  const pool=scene.getObjectByName('Still water');
  const answer=greenAnswer(set,pool);
  const world=await seedWorld(tools,pool);
  const guest=await arrival(scene,pool,camera,asSeen(lenses));
  const rail=scene.getObjectByName('The old strand');
  const at=t=>vec(...guest.placeOf(t)), source=vec(-9.13,1.65,.18);
  const keep=[...lensPath(camera,path,6.8,202.7,1.8),...lensPath(camera,path,19.6,209.6,1.7),
    ...makesRoom.map(({place})=>({at:vec(...place),radius:2})),
    ...Array.from({length:14},(_,i)=>({at:at(202.6+i),radius:1.7}))];
  const gathered=witnesses(scene,'green',{keep,guest:at});
  const above=watchers(scene,{strength:.9,feel:moods.green,keepClear:a=>Math.cos(a)>.93,lights:[{at:223.87}],lookAt:at});
  const course=swimCourse({swimmer:guide,size:1.58,stations:makesRoom});
  return {...set,update({time:t}){
    path(t);
    const cutting=guest.perform(t);
    const watch=fade(205.61,209.77,t)*(1-fade(211.14,213.71,t))+fade(224.29,226.78,t);
    const lit=pulse(224.02,224.5,224.9,226.6,t);
    const {place,nose,back,swim}=course(t);
    stands(guide,[place[0],place[1]+.087*Math.sin(.71*t),place[2]],nose,back,1.58);
    guide.root.rotateX(.24*lit);
    guide.swim(swim.seconds,{...swim,look:.62+.17*watch+.15*lit,energy:.10+swim.energy,left:.32+.3*watch,
      gaze:[swim.gaze[0]-.184*watch,swim.gaze[1]+.092*watch+.12*lit-.169*pulse(211.5,213.47,215.53,218.06,t)],
      cradle:{left:swim.cradle.left+.26*lit,right:swim.cradle.right+.26*lit},
      right:.89-.34*watch-.39*pulse(205.91,206.7,207.34,208.61,t),spread:.81});
    // Our Architect: a little put out at first, then it listens, then it holds its breath.
    const waits=fade(209.5,212,t)*(1-fade(223.9,224.1,t)), glad=fade(224.5,225.4,t);
    guide.face({doubt:.55*pulse(203.4,204.2,206.6,207.8,t),wonder:.25*fade(207,209,t)*(1-waits)+.25*waits+.45*lit,worry:.35*waits,joy:.60*glad,love:.25*glad,excite:.3*glad,
      lookAt:watch>.4?guest.guest.root.position:source,weight:Math.min(1,Math.abs(watch-.4)*3),toward:camera,show:.35*pulse(202,203,208.6,209.4,t)+.6*fade(225.2,226.4,t)});
    camera.userData.focus=faceFocus(camera,sharp.visitor,t,{skeptic:guest.guest});
    gathered(t,camera);
    above(t);
    answer(t);
    world.draw(camera,t,cutting);
    mirror.draw(camera,[pool,rail,light.root,silt]);
  },dispose(){world.dispose();set.dispose();}};
}
