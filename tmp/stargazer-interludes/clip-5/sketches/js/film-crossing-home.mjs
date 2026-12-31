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
import {dolly,fade,pulse} from './film-architect-camera.mjs';
import {swimCourse} from './film-swim-course.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {sharp} from './film-hall-focus.mjs';
import {blended,handAt} from './film-attitude.mjs';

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

// Our Architect in the new sea. It swims out with long strokes. Then it looks
// back: the head and one wing first, then the body half round, so far that one
// still sees its face. It waves to the lamp, and turns to its new world, which is
// where we are. Its head is in the picture, and sharp, to the last one.
const away=[
  {at:251,place:[-.42,-2.0,4.4],nose:[-.1,.14,-1],back:[.05,1,.1]},
  {leave:251.2,at:256.8,place:[-1.04,.60,-3.9],nose:[.02,.26,-1],back:[.08,1,.1],strokes:2},
  {leave:256.2,at:261.6,place:[.12,.22,-12.5],nose:[.10,-.05,-1],back:[.06,1,.1],strokes:2},
  // Right up to us, so that one sees its face when it turns.
  {leave:261.0,at:263.7,place:[-.66,.54,-14.9],nose:[-.10,.06,-1],back:[-.1,1,.1],strokes:1},
  {leave:263.0,at:265.6,place:[-.42,.56,-15.15],nose:[-.94,.16,-.10],back:[-.22,.9,-.80],strokes:1},
  {leave:267.4,at:269.2,place:[-.95,.46,-15.3],nose:[-.62,.04,-.78],back:[-.1,1,-.2],strokes:1},
  {leave:268.9,at:272.2,place:[-2.35,.20,-16.5],nose:[-.40,.02,-.92],back:[.1,1,-.15],strokes:1}
];
const swims={left:handAt([.17,-.085,.24],[-.06,.02,1],[-.35,-.93,0],[1,-.05,-.1],.35),
  right:handAt([.17,-.085,.24],[-.06,.02,1],[-.35,-.93,0],[1,-.05,-.1],.35)};
const beside=handAt([.50,-.24,-.40],[.35,-.25,-1],[.1,1,.1],[1,-.3,.4],.35);
const longs=handAt([.56,.06,-.78],[.25,.22,-1],[.1,1,.15],[1,-.7,.2],.10);
// A wave goes to and fro between these two. The palm looks at the lamp.
const waves=[-.32,.42].map(aside=>handAt([.38,.40-.05*Math.abs(aside),-.62-.16*aside],[.12,1,-1.1*aside],[0,.1,1],[1,-.5,.4],.06));
export async function crossingHome(tools,empty){
  const {scene,camera}=stage({near:.035,far:228,grade:{exposure:1.16,
    clarity:.76,haze:.68,bloom:.94,reach:.68,grain:.63,warmth:.52,vibrance:.4}});
  const night=await openNight(scene,tools);
  const crowd=waitingForThem(scene);
  const returnLight=await lookingBack(tools,empty);
  scene.add(returnLight.opening);
  const actor=await swimmer(scene,{number:3,kind:'architects',at:away[0].place,nose:away[0].nose,
    back:away[0].back,size:1.26,build:[1.07,1.04,.92,1],strength:1.38,transmission:.76,
    posture:{look:.68,energy:.46,spread:.71,held:swims}});
  const course=swimCourse({swimmer:actor,size:1.26,stations:away});
  const lamp=vec();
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
    [261.156,[-2.72,1.71,-16.72],[-.36,.08,-10.29],46.2,-2.1,.109,6.06],
    [264.57,[-2.57,1.59,-17.45],[-.36,.08,-12.33],44.5,-1.07,.102,4.78],
    [266.98,[-2.69,1.45,-18.43],[-.34,.06,-12.63],42.12,-.61,.086,5.61],
    [268.43,[-3.73,.94,-18.8],[-1.12,.21,-12.06],41.96,.72,.064,14.8],
    [270.75,[-4.32,.54,-19.41],[-2.15,.67,-10.43],43.42,1.32,.053,30.37]
  ]);
  const probe=mirrors(tools.renderer);
  const set={scene,camera,update({time:t,view}){
    // The cut owns the change of direction. A retimed swimming stroke
    // must never put a second angle into the first exposure.
    (view==='beyond'?backward:forward)(t);
    night.update(t-251.55);
    returnLight.update(t-260);
    crowd(t-253.13);
    const {place,nose,back,swim}=course(t);
    stands(actor,place,nose,back,1.26);
    actor.root.position.y+=.05*Math.sin(.9*t);
    // The one wing opens to the light before the body turns, and folds first when it is time to go.
    const looks=fade(261.7,262.8,t)*(1-fade(267.1,267.9,t)), opens=pulse(261.9,263.2,266.9,267.7,t), reaches=fade(263.9,264.8,t);
    const waving=pulse(264.7,265.3,266.9,267.5,t), sways=.5+.5*Math.sin(7.4*(t-264.9)), misses=pulse(263.6,264.2,264.5,265.1,t), joy=.42+.18*fade(264.6,265.6,t)-.18*misses;
    returnLight.opening.getWorldPosition(lamp);
    const last=[swims.left,fade(267.3,268.3,t)];
    actor.swim(swim.seconds,{...swim,look:.40+.42*opens,spread:.82,energy:swim.energy+.06,
      gaze:[swim.gaze[0]*(1-looks),swim.gaze[1]*(1-looks)],
      cradle:{left:swim.cradle.left+.26*opens,right:swim.cradle.right+.14*opens*fade(264,265.2,t)},
      held:{left:blended(swims.left,[[beside,fade(262.6,264,t)],[longs,.30*reaches],last]),
        right:blended(swims.right,[[beside,fade(262.6,264,t)],[waves[0],waving],[waves[1],waving*sways],last])}});
    // Happy; and for one moment it misses those who are not here. The lamp lies behind it at first: the head
    // begins to turn, and only when the body has come half way round do the eyes find the light.
    const finds=fade(263.9,264.9,t)*(1-fade(267.1,267.9,t)), begins=pulse(262.1,263.1,263.9,264.9,t), faces=fade(262,263.4,t);
    actor.face({joy,wonder:.45*(1-looks)*(1-fade(267,268,t))+.1,love:.40*looks,sorrow:.30*misses,excite:.25*waving,
      lookAt:lamp,weight:.6*finds,turn:-.35*begins,posture:.4,
      // It does not hold still like a picture while it waves.
      tilt:finds*(.10*Math.sin(2.1*(t-264.6))+.04*Math.sin(3.7*t)),lift:.05*finds*Math.sin(1.6*(t-264.3)),toward:camera,show:.62*faces*(1-fade(267.1,267.9,t))+.35*fade(267.4,268.4,t)});
    camera.userData.focus=faceFocus(camera,sharp.beyond,t,{maker:actor});
    rim.position.copy(actor.root.position).add(vec(4.63,2.9,2.12));
    rim.target.position.copy(actor.root.position);
    blue.position.copy(actor.root.position).add(vec(-1.12,1.47,-1.09));
  },dispose(){night.dispose();returnLight.dispose();probe.dispose();}};
  probe.prepare(set,{time:255,name:'Beyond',seconds:0});
  scene.userData.ownMirrors=true;
  return set;
}
