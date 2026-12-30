// The last evening. A people goes to live in the world it has built, and nobody
// can wait.
//
// At the ring itself are small groups, each with something of its own to do.
// Behind them hang knots of friends up to the galleries. They go in one after
// another, in a rush but never at once, some of them past the lens. Every way
// is swum (film-swim-course.mjs).
import * as T from '/three/three.module.js';
import {fade,pulse,clamp} from './film-architect-camera.mjs';
import {put,vec} from './film-forms.mjs';
import {surface} from './film-pond.mjs';
import {handAt} from './film-attitude.mjs';
import {people} from './film-people.mjs';
import {joyAt} from './film-farewell-nearest-places.mjs';
import {landing,lastEvening} from './film-goodbye-places.mjs';

const beside=handAt([.84,-.10,-.40],[1,.02,-.22],[.1,1,.1],[.3,-1,.3]);
const round=handAt([.30,-.20,-.88],[-.62,.10,-1],[.55,.8,-.2],[1,-.4,.2],.3);
const raised=handAt([.62,.34,-.72],[.25,.9,-.5],[-.1,-.3,-1],[1,-.6,.3],.10);
// For the way into the ring the arms lie along the body, and one hand reaches ahead.
const dive={left:.02,right:.90,spread:.55}, diveLeft={left:.90,right:.02,spread:.55};
const thrownUp={rest:{held:{left:raised,right:raised}},gesture:diveLeft};
const kinds={
  embraces:{rest:{held:{left:round,right:round}},gesture:dive},
  leftHand:{rest:{right:.66,held:{left:beside}},gesture:dive},
  rightHand:{rest:{left:.60,held:{right:beside}},gesture:diveLeft},
  nears:{rest:{left:.84,right:.92,spread:.95},gesture:dive},
  cheers:thrownUp,
  waves:{rest:{left:.40,held:{right:raised}},gesture:diveLeft},
  clings:{rest:{left:.78,right:.84,spread:.8},gesture:{held:{left:raised,right:raised}},young:true}
};
/** What they all feel at a second, in the words of face(): glad at first, and more and more. How strongly, is each one's own. */
export const gladness=t=>({joy:joyAt(t),wonder:.12,excite:.40});

export function goodbyes(scene,{keep=[],seen}={}) {
  const root=put(scene,new T.Group());
  root.name='The last evening';
  const {staged,all}=lastEvening(keep,seen);
  // Whoever hangs far behind the ring is a few hundredths of the picture wide. The coarser body does for them.
  const far=one=>!one.name&&one.place.distanceTo(landing)>21;
  const batches=Object.entries(kinds).flatMap(([kind,{young=false,...arms}],i)=>[false,true].map(distant=>{
    const members=all.filter(one=>one.kind===kind&&far(one)===distant);
    return members.length&&{members,draw:people(root,'architects',members,{...arms,young,level:distant?0:1,strength:1.1+.09*i,seed:211+23*i})};
  })).filter(Boolean);
  const place=vec(), turn=new T.Quaternion(), more=new T.Quaternion(), still=new T.Euler(), target=vec(), ring=vec(0,1.2,1), bodies=new Map();
  function pose(one,t,camera) {
    const {lot,second,size,slow=1}=one, own=25*second+slow*(.86+.36*lot)*t, course=one.course?.(t);
    const going=one.goes?fade(one.leaves-.2,one.leaves+1.1,t):0, calm=1-going;
    // Two who hold one another bounce together; everybody else in its own time.
    const beat=2.5*(t+3*(one.friend?Math.min(lot,one.friend.lot):lot))*slow*(.85+.3*(one.friend?.5:second));
    const bounce=Math.sin(beat), sway=Math.sin(.9*own+17*second), hop=Math.max(0,Math.sin(.43*beat+6*lot))**6;
    if(one.carrier)return riding(one,t,own,bounce);
    if(course){place.set(...course.place);turn.copy(course.turn);}
    else {place.copy(one.place);turn.copy(one.turn);}
    turn.multiply(more.setFromEuler(still.set((.07*bounce+.22*hop)*calm,.13*sway*calm,.13*Math.sin(.5*beat+4*second)*calm,'YXZ')));
    place.y+=size*(.07*bounce+.34*hop)*calm;
    // Whoever will rush past the lens comes from outside the picture. Before that nobody is there.
    const gone=t<(one.from??0)?0:1-fade(surface-.35,surface-1.25,place.y), kept=size*gone;
    const friend=one.friend, close=friend?1-fade(one.goes?one.leaves+.4:1e4,one.goes?one.leaves+1.3:1e5,t):0;
    target.copy(ring);
    if(friend)target.lerp(bodies.get(friend)?.place??friend.place,close*(.4+.6*fade(-.6,.1,Math.sin(.7*t+9*lot))));
    const own_=course?.own??own, wings=.10*sway;
    bodies.set(one,{place:place.clone(),turn:turn.clone(),size:kept,own:own_,energy:course?.swim.energy??.5});
    return {place,turn,size:kept,own:own_,energy:(course?.swim.energy??.12)+(.36+.24*second)*calm*(slow<1?.7:1),
      bend:(course?.swim.bank??0)+calm*(.5*(lot-.5)+.16*sway),look:clamp(.20+.22*second-.10*going),
      wings:[(course?.swim.cradle.left??0)+calm*(.06+.10*lot+wings+(one.under??0)),(course?.swim.cradle.right??0)+calm*(.06+.10*second-wings)],
      head:[course?.swim.gaze[0]??0,course?.swim.gaze[1]??0],
      gesture:clamp(Math.max(going,calm*(one.kind==='clings'?.55+.45*bounce:one.kind==='embraces'?0:.10+.10*bounce))),
      // Those at the ring show us their faces, and of the others here and there one.
      felt:.80+.32*lot+.06*bounce*calm,lookAt:target,weight:.8*(1-.6*going),toward:camera,show:(one.name?.66:lot>.45?.45:.12)*(1-.85*going)};
  }
  // It lies on the back of the big one, goes wherever that goes, and throws its arms up.
  function riding(one,t,own,bounce) {
    const under=bodies.get(one.carrier);
    turn.copy(under.turn).multiply(more.setFromEuler(still.set(.30+.10*bounce,.22*Math.sin(.8*own),.10*Math.sin(1.3*t),'YXZ')));
    place.set(...one.offset).multiplyScalar(under.size).applyQuaternion(under.turn).add(under.place);
    place.y+=.05*Math.max(0,bounce);
    return {place,turn,size:one.size*under.size/one.carrier.size,own:under.own-.3,energy:.4+.5*under.energy,bend:0,look:.2,wings:[.08,.08],
      head:[0,.1],gesture:.5+.5*Math.sin(1.9*t),felt:1,lookAt:ring,weight:.6};
  }
  return {
    root,
    /** Where somebody dips into the ring, and when: [x,z,second,strength], in the order of time. */
    dips:all.filter(one=>one.goes&&one.into).map(one=>[...one.into,one.goes,.05+.045*one.size]).sort((a,b)=>a[2]-b[2]),
    /** CAMERA: the lens, for those who show it their faces. */
    at(t,camera) {
      bodies.clear();
      // Who carries somebody comes first.
      for(const one of staged)if(staged.some(({carrier})=>carrier===one))pose(one,t,camera);
      for(const {members,draw} of batches){
        draw.feel(gladness(t));
        members.forEach((one,i)=>draw.show(i,pose(one,t,camera)));
        draw.done();
      }
    }
  };
}
