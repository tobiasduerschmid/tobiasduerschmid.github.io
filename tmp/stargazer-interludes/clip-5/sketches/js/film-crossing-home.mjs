// A crowd moving into the depth, then one swimmer stopping to look back.
// The last pool in the sky is a view into the empty set on the far side.
import * as T from '/three/three.module.js';
import {mirrors} from '/js/light-mirrors.mjs';
import {stage,beam} from './film-light.mjs';
import {lots,facing,stands} from './draft-kit.mjs';
import {vec,put} from './film-forms.mjs';
import {swimmer} from './film-swimmers.mjs';
import {company} from './film-school.mjs';
import {arranged} from './film-company-motion.mjs';
import {openNight,lookingBack} from './film-strange-tide.mjs';
import {dolly,track,fade,pulse} from './film-architect-camera.mjs';

function waitingForThem(scene){
  const random=lots(60553);
  const group=put(scene,new T.Group());
  group.name='The first night together';
  // Bands separate into small parties, parents emerge before their young.
  const lanes=Array.from({length:8},()=>[]);
  for(let family=0;family<105;family++){
    const a=(random()-.5)*2.55;
    const distance=9+32*random()**.72;
    const altitude=-8.4+9.9*random();
    const centre=vec(Math.sin(a)*distance,altitude,2.-Math.cos(a)*distance);
    for(let j=0,count=1+Math.floor(5*random());j<count;j++){
      const p=centre.clone().add(vec(4.3*(random()-.5),1.41*(random()-.5),4.3*(random()-.5)));
      // A clear channel for the camera and the returning gaze.
      if(p.length()<8||p.y>1.73||Math.abs(p.x)<3.2&&p.z>-19)continue;
      const drift=a+.36*(random()-.5);
      const up=(random()-.44)*.63;
      const nose=[Math.sin(drift),up,-Math.cos(drift)];
      const back=[.38*(random()-.5),1,.63*(random()-.5)];
      lanes[(3*family+j)%lanes.length].push(facing(p.toArray(),nose,back,(j===2?.72:1.)*(.73+.43*random())));
    }
  }
  lanes.forEach((places,i)=>company(group,'architects',places,{
    seed:333+33*i,phase:i*1.37,level:i%3===1?1:0,look:.7,spread:.68+.06*i,energy:.43+.054*i,
    strength:1.64+.09*i,left:.52-.04*i,right:.271+.034*i
  }));
  const move=arranged(group,{start:-.5,end:18.5,swim({pos,phase,radius},elapsed,at){
    const dist=(elapsed-5)*(.82+.21*Math.cos(phase));
    const side=pos.x/(.01+radius);
    at.x+=dist*side+.16*Math.sin(phase+elapsed*.73);
    at.z+=dist*pos.z/(.01+radius);
    at.y+=.46*Math.sin(.66*elapsed+phase)+.21*Math.cos(.47*elapsed+side);
    return 1;
  }});
  return elapsed=>{
    move(elapsed,1.12,({phase},at,q,dims,motion,j)=>{
      motion[j+2]+=.18*Math.sin(.44*elapsed+phase);
      motion[j+3]+=.18*Math.cos(.61*elapsed+phase);
    });
  };
}

const route=track([
  [253.13,-.58,-1.72,2.77],[254.53,-.94,-1.18,.76],[256.8,-1.04,.64,-3.93],
  [259.41,-.13,.47,-8.87],[261.18,.19,.17,-11.78],
  [263.3,.14,.25,-13.4],[265,-.08,.32,-14.2],[267.02,.61,.38,-14.73],
  [268.85,1.21,.31,-15.89],[270.75,2.08,.35,-19.42]
]);
const heading=track([
  [253.13,.07,.14,-1],[255.23,-.13,.43,-1],[257.7,.12,.23,-1],
  [261.18,.08,-.09,-1],[263.23,-.39,.09,-.98],[264.85,-.82,.19,.08],
  [266.69,-.48,.21,.87],[267.61,-.36,.12,.93],[268.85,-1,.09,.04],[270.75,-.17,.26,-1]
]);

export async function crossingHome(tools,empty){
  const {scene,camera}=stage({near:.035,far:228,grade:{exposure:1.16,
    clarity:.76,haze:.68,bloom:.94,reach:.68,grain:.63,warmth:.52,vibrance:.4}});
  const night=await openNight(scene,tools);
  const crowd=waitingForThem(scene);
  const returnLight=await lookingBack(tools,empty);
  scene.add(returnLight.opening);
  const actor=await swimmer(scene,{number:3,kind:'architects',at:route(254),nose:heading(254),
    back:[.2,1,.16],size:1.26,build:[1.07,1.04,.92,1],strength:1.38,transmission:.76,
    posture:{look:.68,energy:.46,spread:.71}});
  const rim=beam(scene,{from:[5.84,2.16,-3.71],to:[0,0,0],power:83,tint:0xffab73,far:12,wide:.52,edge:.83});
  const blue=put(scene,new T.PointLight(0x6bbaff,9.87,7.27));
  const forward=dolly(camera,[
    [253.13,[-.52,-.96,6.66],[-1.26,-.87,1.59],66,-3.35,.01,4.5],
    [255.05,[-.53,-1.72,4.76],[-.9,.21,-2.71],62.73,-2.91,.07,5.22],
    [257.6,[1.75,-2.72,-1.13],[-1.14,.93,-5.01],58.13,3.1,.102,5.91],
    [259.72,[1.03,1.87,-4.82],[-.27,-.54,-11.41],51.21,4.87,.101,5.72],
    [261.18,[-1.21,2.53,-7.43],[-.25,-1.09,-13.35],49.11,3.3,.104,5.21]
  ]);
  const backward=dolly(camera,[
    [261.18,[-2.72,1.71,-16.72],[-.36,.08,-10.29],46.2,-2.1,.109,6.06],
    [264.57,[-2.57,1.59,-17.45],[-.36,.08,-12.33],44.5,-1.07,.102,4.78],
    [266.98,[-2.69,1.45,-18.43],[-.34,.06,-12.63],42.12,-.61,.086,5.61],
    [268.43,[-3.73,.94,-18.8],[-1.12,.21,-12.06],41.96,.72,.064,14.8],
    [270.75,[-4.32,.54,-19.41],[-2.15,.67,-10.43],43.42,1.32,.053,30.37]
  ]);
  const probe=mirrors(tools.renderer);
  const set={scene,camera,update({time:t}){
    (t<261.18?forward:backward)(t);
    night.update(t-251.55);
    returnLight.update(t-260);
    crowd(t-253.13);
    const stop=pulse(261.73,264.67,267.48,270.05,t);
    const place=route(t);
    stands(actor,place,heading(t),[.19*Math.cos(.66*t)-1.35*stop,1,.09-.76*stop],1.26);
    actor.root.rotateZ(.074*Math.sin(1.08*t)-.076*stop);
    actor.swim(3.79+.77*(t-240),{look:.57+.36*stop,spread:.82,bank:.18*Math.sin(t),energy:.69-.39*stop,
      gaze:[-.24*stop,.164*stop],cradle:{left:-.17*stop,right:.07*stop},
      left:.12+.46*stop,right:.32+.22*stop});
    rim.position.copy(actor.root.position).add(vec(4.63,2.9,2.12));
    rim.target.position.copy(actor.root.position);
    blue.position.copy(actor.root.position).add(vec(-1.12,1.47,-1.09));
  },dispose(){night.dispose();returnLight.dispose();probe.dispose();}};
  probe.prepare(set,{time:255,name:'Beyond',seconds:0});
  scene.userData.ownMirrors=true;
  return set;
}
