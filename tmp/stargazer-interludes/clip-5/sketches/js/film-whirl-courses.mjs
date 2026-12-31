// How the crew swims the whirl of the film (shot 34): every one in a rhythm of its own. A push of the wings, a surge, a glide that
// slows, and so round the axis of the ship as one stream. film-swim-course.mjs makes the strokes; here is the way.
//
//   const courses=whirlCourses({members});                   MEMBERS: [{row, builder}] of whirl-crew.mjs. In a test the builder may be missing
//   const {place,nose,back,swim}=courses[i](seconds);        seconds of the shot, in any order; for stands() and builder.swim()
//
// The axis of the ship is +Y. They swim from +X towards +Z, so the axis always lies at their right hand.
import * as T from '/three/three.module.js';
import {strokePace} from './film-swim-course.mjs';
import {fade} from './film-architect-camera.mjs';

const tau=2*Math.PI;
/** Radians a second on the average. */
const stream=.0943;
/** Seconds from one push to the next: the quickest swimmer, and how much more the slowest takes. */
const beat={least:3.25,more:1.25,uneven:.7};
/** How far a stroke may carry somebody out of the lane: in or out, up or down, in metres. */
const strays=[.26,.17];
const DRAG=.42;
/** We see the crew from straight behind, where a beat hides most of itself. So the wings of the whirl go so much farther up and down than usual. */
const SWEEP=1.65, RESTING=.2;

/** Friends who swim side by side, by their numbers: the second a little behind the first, in the same rhythm. */
export const together=[[10,11],[40,41]];
/** Who leaves the lane and crosses the ring: WHO, from which second until when, to a place so many radians ahead at that height and radius, and with how many strokes. */
export const crossings=[
  {who:14,from:.8,until:10,ahead:2.5,height:7.8,radius:4.9,strokes:5},
  {who:46,from:40.2,until:49.6,ahead:2.5,height:9.4,radius:5.0,strokes:5}
];

/** Vertical adjustments to the lanes, in metres, because somebody else would come too near: tools/film-whirl-touch.mjs tells. */
const higher={31:.36,38:.14,50:.14,52:.14,54:.2};

const lotOf=number=>n=>{const x=Math.sin(number*53.717+n*29.363)*24634.6345;return x-Math.floor(x);};

/** The rows of the school, moved to two lanes in each arm of the whirl, so that the hand of whoever swims behind can pass the tail of the one before. */
export function lanes(rows) {
  const arms=2, each=rows.length/arms;
  return rows.map((study,i)=>{
    const index=i%each, phase=index/(each-1), row=study.slice();
    const angle=tau*(Math.floor(i/each)/arms+1.46*phase), radius=5.6+(index%2?1.02:-1.02);
    [angle,3.85+18.6*phase,radius].forEach((target,axis)=>{row[axis]=T.MathUtils.lerp(study[axis],target,.89);});
    return row;
  });
}

/** The two of a pair move to one place in the whirl, one in the inner lane and one in the outer. */
function sideBySide(rows) {
  const placed=rows.map(([angle,height,...rest],i)=>[angle,height+(higher[i]??0),...rest]);
  // Let the outer wing clear the next swimmer's tail throughout the bank.
  placed[31][2]+=.28;
  for(const pair of together){
    const [a,b]=pair.map(i=>placed[i]).sort((one,other)=>one[2]-other[2]);
    const angle=(a[0]+b[0])/2, height=(a[1]+b[1])/2;
    a[0]=b[0]=angle;
    b[0]-=.05;
    [a[1],b[1]]=[height-.12,height+.12];
    [a[2],b[2]]=[4.42,6.95];
  }
  return placed;
}

/** The seconds at which somebody pushes, from long before the shot until its end. */
function pushesOf(lot,seconds,crossing) {
  const stride=beat.least+beat.more*lot(1), pushes=[];
  for(let k=0,at=-15+stride*lot(2);at<seconds+4;k++){
    pushes.push({at:at+beat.uneven*(lot(20+k)-.5),effort:1+.55*lot(60+k)});
    at+=stride;
  }
  if(!crossing)return pushes;
  // To cross the ring takes harder strokes in quicker succession.
  const {from,until,strokes}=crossing, step=(until-from-2.4)/(strokes-1);
  const quick=Array.from({length:strokes},(_,k)=>({at:from+k*step,effort:1.75,crosses:1/strokes}));
  return [...pushes.filter(({at})=>at<from-1.6||at>quick.at(-1).at+2.2),...quick].sort((a,b)=>a.at-b.at);
}

function courseOf({row,builder,number,lot,pushes,crossing,seconds}) {
  const [angle,height,radius,size,lean]=row;
  const pace=strokePace({swimmer:builder,number,pushes,from:-16,until:seconds+6,drag:DRAG});
  // Each push gives the way until the next one. It arrives late by what the water lets it glide.
  const ways=pushes.map(({at},k)=>stream*((pushes[k+1]?.at??at+4)-at)), first=angle+stream*(pushes[0].at+1/DRAG);
  // The lane is kept by the strokes, too: each one aims at a place a little beside it.
  const aims=pushes.map((_,k)=>[strays[0]*(2*lot(100+k)-1),strays[1]*(2*lot(140+k)-1)]);
  const around=(q,y,r)=>new T.Vector3(r*Math.cos(q),y,r*Math.sin(q));
  function moment(t) {
    const now=pace(t), {shares}=now;
    let q=first, out=0, up=0, across=0;
    shares.forEach((share,k)=>{
      q+=ways[k]*share;
      out+=(aims[k][0]-(aims[k-1]?.[0]??0))*share;
      up+=(aims[k][1]-(aims[k-1]?.[1]??0))*share;
      across+=(pushes[k].crosses??0)*share;
    });
    // The approaching lens sees the school before the first scheduled push.
    // Carry in the velocity of the preceding lap and let drag absorb it.
    // Without this glide the tangent is zero, then snaps through a neighbour.
    if(t<0){
      const age=t-pushes[0].at;
      const coast=age<0?age-1/DRAG:-Math.exp(-DRAG*age)/DRAG;
      q+=stream*coast*fade(0,-6,t);
    }
    const place=around(q,height+up,radius+out);
    if(across>0)place.lerp(around(q+crossing.ahead,crossing.height+up,crossing.radius+out),across);
    return {now,place};
  }
  /** Which way it swims, seen along the axis, and how steeply. */
  function heading(t) {
    const step=moment(t+.3).place.sub(moment(t-.3).place);
    return {turn:Math.atan2(step.z,step.x),climb:Math.atan2(step.y,Math.hypot(step.x,step.z))};
  }
  const between=(a,b)=>{const d=b.turn-a.turn;return d-tau*Math.round(d/tau);};
  const up=new T.Vector3(0,1,0), nose=new T.Vector3(), back=new T.Vector3();
  return t=>{
    const {now,place}=moment(t), here=heading(t), ahead=heading(t+.5), behind=heading(t-.5);
    // How tight the curve is, beside the even circle of the whirl. The body leans into it, the head leads, the tail follows.
    const tight=between(behind,ahead)/stream;
    const bank=Math.max(-.12,Math.min(1.02,lean*(.5+.5*tight)));
    const dip=here.climb*.8-.12;
    nose.set(Math.cos(here.turn)*Math.cos(dip),Math.sin(dip),Math.sin(here.turn)*Math.cos(dip));
    back.copy(up).addScaledVector(nose,-nose.y).normalize().applyAxisAngle(nose,bank);
    return {
      place, nose:nose.clone(), back:back.clone(), size, tight, push:now.push, own:now.own,
      swim:{
        seconds:now.swim.seconds, energy:RESTING+SWEEP*(now.swim.energy-RESTING),
        bank:.9*Math.tanh(1.1*(.35*lean+between(behind,here))),
        gaze:[.26*Math.tanh(2.6*between(here,ahead)),0],
        cradle:{left:0,right:-.16*fade(1.4,3.4,tight)}
      }
    };
  };
}

/** Inside and outside the ship the same call gives the same strokes. SECONDS: how long the shot lasts at most. */
export function whirlCourses({members,seconds=58}) {
  const rows=sideBySide(members.map(({row})=>row));
  const lots=rows.map((_,i)=>lotOf(i+1)), crossingOf=i=>crossings.find(({who})=>who===i);
  const pushes=rows.map((_,i)=>pushesOf(lots[i],seconds,crossingOf(i)));
  for(const [one,other] of together)pushes[other]=pushes[one].map(({at,...push},k)=>({...push,at:at+.38+.16*lots[other](k)}));
  return rows.map((row,i)=>{
    const partner=together.find(([,other])=>other===i);
    return courseOf({row,builder:members[i].builder,number:40+7*i,lot:partner?lots[partner[0]]:lots[i],pushes:pushes[i],crossing:crossingOf(i),seconds});
  });
}
