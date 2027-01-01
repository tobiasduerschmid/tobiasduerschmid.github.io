// The last evening. A people goes to live in the world it has built, and nobody
// can wait.
//
// At the ring itself are small groups, each with something of its own to do.
// Behind them hang knots of friends up to the galleries. The whole hall
// sets out together and the longer courses keep filling the pond.
import * as T from '/three/three.module.js';
import {fade,clamp,pulse} from './film-architect-camera.mjs';
import {put,vec} from './film-forms.mjs';
import {surface} from './film-pond.mjs';
import {handAt,standing,towards} from './film-attitude.mjs';
import {people} from './film-people.mjs';
import {audienceClearance} from './film-company-motion.mjs';
import {belowView,crossing,drum,joyAt,poised,ready} from './film-farewell-nearest-places.mjs';
import {landing,lastEvening} from './film-goodbye-places.mjs';
import {openLanes} from './film-ring-flight.mjs';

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
export const gladness=t=>({joy:joyAt(t),wonder:.12,excite:.40-.19*poised(t)});

export function goodbyes(scene,{keep=[]}={}) {
  const root=put(scene,new T.Group());
  root.name='The last evening';
  const {staged,all}=lastEvening(keep);
  // Whoever hangs far behind the ring is a few hundredths of the picture wide. The coarser body does for them.
  const far=one=>!one.name&&one.place.distanceTo(landing)>21;
  const batches=Object.entries(kinds).flatMap(([kind,{young=false,...arms}],i)=>[false,true].map(distant=>{
    const members=all.filter(one=>one.kind===kind&&far(one)===distant);
    return members.length&&{members,draw:people(root,'architects',members,{...arms,young,level:distant?0:1,strength:1.1+.09*i,seed:211+23*i})};
  })).filter(Boolean);
  const place=vec(), turn=new T.Quaternion(), more=new T.Quaternion(), still=new T.Euler(), target=vec(), bodies=new Map();
  function pose(one,t) {
    const {lot,second,size,slow=1}=one, own=25*second+slow*(.86+.36*lot)*t;
    const hold=poised(t);
    const focus=ready(t,one.name?0:-2.8*second);
    const going=fade(drum(0),drum(0)+.58,t), calm=1-focus;
    // Two who hold one another bounce together; everybody else in its own time.
    const beat=2.5*(t+3*(one.friend?Math.min(lot,one.friend.lot):lot))*slow*(.85+.3*(one.friend?.5:second));
    const bounce=Math.sin(beat), sway=Math.sin(.9*own+17*second), hop=Math.max(0,Math.sin(.43*beat+6*lot))**6;
    if(one.carrier)return riding(one,t,own,bounce*(1-focus));
    const course=one.course(t), {swim}=course;
    place.set(...course.place);
    turn.copy(course.turn);
    const [x,z]=one.into;
    target.set(x,surface-.48,z);
    const pitch=Math.atan2(target.y-place.y,Math.hypot(x-place.x,z-place.z));
    turn.slerp(standing(towards(place,target),pitch*(.65+.33*second),.64*(lot-.5),more),focus*(1-going));
    turn.multiply(more.setFromEuler(still.set((.07*bounce+.22*hop)*calm,.13*sway*calm,.13*Math.sin(.5*beat+4*second)*calm,'YXZ')));
    place.y+=size*(.07*bounce+.34*hop)*calm;
    if(!one.name){
      // Leave a lane behind the two friends who swim in hand in hand.
      place.y+=.92*fade(2.2,.5,Math.hypot(place.x+7.4,place.z-11.6))*(1-going);
    }
    // Keep the three leading lanes parallel after their simultaneous entry.
    // The outside swimmer used to coast diagonally across the catcher's path.
    if(one.name==='first'&&place.y<surface){
      const dx=place.x-x;
      place.x=x+.32*Math.tanh(dx/.32);
    }
    const kept=belowView(place.y,size)?0:size;
    if(one.friend)target.lerp(one.friend.place,(1-focus)*(.4+.6*fade(-.6,.1,Math.sin(.7*t+9*lot))));
    const wings=.10*sway;
    bodies.set(one,{place:place.clone(),turn:turn.clone(),size,own:course.own,energy:swim.energy});
    return {place,turn,size:kept,own:course.own,energy:swim.energy*(1-.82*hold)+(.36+.24*second)*calm*(slow<1?.7:1),
      bend:swim.bank+calm*(.5*(lot-.5)+.16*sway),look:clamp(.20+.22*second-.10*going),
      wings:[swim.cradle.left+calm*(.06+.10*lot+wings+(one.under??0)),swim.cradle.right+calm*(.06+.10*second-wings)],
      head:[swim.gaze[0],swim.gaze[1]-.18*focus],
      gesture:clamp(Math.max(going,calm*(one.kind==='clings'?.55+.45*bounce:one.kind==='embraces'?0:.10+.10*bounce))),
      felt:.80+.32*lot+.06*bounce*calm,lookAt:target,weight:.9*(1-.58*going)};
  }
  // It lies on the back of the big one, goes wherever that goes, and throws its arms up.
  function riding(one,t,own,bounce) {
    const under=bodies.get(one.carrier);
    const focus=ready(t), [x,z]=one.carrier.into;
    turn.copy(under.turn).multiply(more.setFromEuler(still.set(.30-.32*focus+.10*bounce,.22*Math.sin(.8*own)*(1-focus),.10*Math.sin(1.3*t)*(1-focus),'YXZ')));
    place.set(...one.offset).multiplyScalar(under.size).applyQuaternion(under.turn).add(under.place);
    place.y+=.05*Math.max(0,bounce);
    return {place,turn,size:one.size*under.size/one.carrier.size,own:under.own-.3,energy:.4+.5*under.energy,bend:0,look:.2,wings:[.08,.08],
      head:[0,.1-.28*focus],gesture:.5+.5*Math.sin(1.9*t),felt:1,lookAt:target.set(x,surface,z),weight:.6};
  }
  // A crowded row can be pushed down into the stone rim even when
  // the starting marks are clear. Leave divers free inside the pool.
  const continued=vec(),steer=vec();
  function constrain({at:point,half:size,one,base,drift,previous},weight){
    // Correct toward open water before the buoyancy drops. Keep reserving
    // a full wingspan until the body itself clears the surface, even if
    // the uncorrected route would already have passed underneath.
    if(base.y<surface+1.9){
      const r=Math.hypot(point.x/1.12,point.z/.89);
      const edge=8.12+5.5*fade(surface-1.16,surface+1.9,base.y);
      if(r>edge){point.x*=edge/r;point.z*=edge/r;}
      size=belowView(point.y,one.size)?0:one.size;
    }
    const bank=fade(7.55,10.3,Math.hypot(point.x/1.12,point.z/.89));
    // Only the bank is solid. A floor under the entire opening forces
    // full-sized divers into the same plane once they enter the brine.
    if(bank)point.y=Math.max(point.y,surface-2+bank*(3.07+1.25*size));
    if(weight){
      // Preserve the previous offset as we advance. Limit the total change
      // across all separation passes to less than a stroke's forward travel.
      continued.copy(base).add(drift);
      const advance=continued.distanceTo(previous);
      steer.subVectors(point,continued).clampLength(0,.9*advance);
      if(previous.y<surface+2.1&&continued.y<previous.y){
        // Steering near the interface must leave at least half of the descent intact.
        steer.y=Math.min(steer.y,.5*(previous.y-continued.y));
      }
      point.lerp(steer.add(continued),weight);
    }
    if(one.flight)return size;
    // Keep the whole tail inside the gallery, even when neighbouring
    // swimmers force the first row back toward the outer rail.
    const radius=Math.hypot(point.x,point.z);
    const scale=Math.min(1,(17.9-2.54*size)/radius);
    point.x*=scale;
    point.z*=scale;
    return size;
  }
  // The two crowds meet over the pool. Reserve the paths of the close
  // swimmers as they dive and resolve both crowds in the same hall space.
  const end=271;
  let space,journey;
  function plan(above,leaders){
    const reserved=leaders.map(({course,size,from,until})=>({name:'solo',size,from,until,course}));
    // The raised hand of a diver reaches beyond its wingtip, so leave
    // a little more space and sample more often than for a quiet crowd.
    space=audienceClearance([...all,...above.divers,...reserved],229,end,(one,t)=>{
      if(one.name==='solo'){
        const {place,turn}=one.course(t);
        const present=one.from?fade(one.from-.45,one.from+.46,t):ready(t);
        const gone=one.until?fade(one.until,one.until+.32,t):Number(belowView(place[1],one.size));
        const scale=present*(1-gone);
        return {place:vec(...place),turn,size:one.size*scale};
      }
      if(!one.flight)return pose(one,t);
      const state=one.flight(t);
      state.size=(state.size??one.size)*ready(t);
      return state;
    },constrain,{rate:7,clearance:[1.37,.73,.82],
      // Let the first three land on the drum before the rows converge.
      glide:t=>fade(244.1,245.4,t),
      fixed:one=>one.name==='solo'||one.name==='first'||one.name==='bearer'||!!one.carrier});
    // Passengers need their carriers' solved positions at the same instant.
    journey=openLanes([...all.filter(one=>!one.carrier),...all.filter(one=>one.carrier),...above.divers],placed,reserved);
  }
  // Keep each swimmer's clearance through the push. Interpolating into the
  // next avoidance move during the rest can make a neighbour start early.
  function placed(one,t) {
    const d=t-drum(0);
    const at=drum(0)+d*fade(.18,.84,Math.abs(d));
    const actor=one.flight?one.flight(t):pose(one,t);
    space(one,at,actor);
    // The left hand of the trailing swimmer passes the tip of 900's right wing.
    if(one.number===950)actor.place.z+=.17*pulse(248.25,249.12,249.49,250.4,t);
    // The dancer rounds the catcher's tail below the brine. On the far
    // bank leave a hand's length for the friend peeling away from the lamp.
    if(one.name==='dancer')actor.place.x-=1.32*pulse(245.17,246.11,246.68,247.69,t);
    if(one.number===673)actor.place.z-=.21*pulse(247.73,248.41,248.8,249.51,t);
    if(one.number===3083)actor.place.z-=.83*pulse(249.06,249.94,251,252,t);
    // Leave space for the turning dancer's tail to trail the shoulders.
    if(one.number===7260)actor.place.z+=.23*pulse(250.12,250.88,251.22,252.06,t);
    actor.size=belowView(actor.place.y,one.size)?0:one.size;
    return actor;
  }
  const contact=one=>crossing(one,t=>placed(one,t).place.toArray(),end);
  return {
    root,plan,placed,
    get journey(){return journey;},
    /** Where somebody dips into the ring, and when: [x,z,second,strength], in the order of time. */
    get dips(){return all.filter(one=>one.goes&&one.into).map(contact).sort((a,b)=>a[2]-b[2]);},
    at(t,route=placed) {
      bodies.clear();
      // Who carries somebody comes first.
      for(const one of staged)if(staged.some(({carrier})=>carrier===one))pose(one,t);
      for(const {members,draw} of batches){
        draw.feel(gladness(t));
        members.forEach((one,i)=>draw.show(i,route(one,t)));
        draw.done();
      }
    }
  };
}
