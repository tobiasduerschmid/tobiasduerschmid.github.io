// The last evening. The lamp visit uses the original framing. The launch
// and the entry points are in hall space, timed to the recording.
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';
import {vec} from './film-optics.mjs';
import {swimCourse} from './film-swim-course.mjs';
import {bearing} from './film-attitude.mjs';
import {surface} from './film-shore.mjs';

// Smaller strokes start the approach. The bass accent ends the roll.
export const drum=beat=>241.93+.40*beat;
export const impact=243.145;

// Integrate a short rise in speed centred on the bass attack. The whole
// formation shares one clock so the spacing and the wakes stay together.
// The lens, score and background sea run unaltered.
export function fleetTime(t){
  const d=t-impact, half=.042;
  if(d<=-half||t>=249.5)return t;
  const rise=d<half?(d+half)**2/(4*half):d;
  const glide=Math.max(0,d);
  const impulse=1.02*(rise-glide+.39*(1-Math.exp(-glide/.39)));
  return t+impulse*(1-fade(impact,249.5,t));
}

// Invert the monotone course clock once per entry. Only the swimmers
// accelerate. An existing wave or a fold of silt still travels in real time.
export function entrySecond(mark){
  if(fleetTime(mark)===mark)return mark;
  let lo=drum(0),hi=mark;
  while(hi-lo>.0001){
    const middle=(lo+hi)/2;
    if(fleetTime(middle)<mark)lo=middle;
    else hi=middle;
  }
  return (lo+hi)/2;
}

// Course times are in the retimed formation clock, including all three leads.
export const firstEntry=fleetTime(impact);

// The camera finds them waiting. They have been watching the pond
// throughout the handoff. Only the push is a shared cue.
export const ready=(t,delay=0)=>fade(232+delay,235.6+delay,t);
export const poised=t=>ready(t,2.7)*.76*(1-fade(drum(0),drum(1),t));
export const joyAt=t=>.56+.13*fade(229.5,236,t)+.12*fade(drum(0),drum(3),t);

// Everyone makes the first downstroke together. GOES is when the swimmer
// reaches the brine. Distance and speed determine how long that takes.
// Keep the existing wing solver for the approach and each swimmer's cadence.
// Carry momentum between strokes so the whole formation keeps advancing.
export function dive({number,size,swimmer,into:[x,z],goes},stations) {
  const start=drum(0), duration=goes-start;
  const waiting=stations.at(-1);
  const home=vec(...waiting.place);
  // Complete the turn as each swimmer reaches its own mark. A turn on
  // the beat before the drum would cue a second, unintended start.
  const settled=Math.max(236,waiting.at);
  const dx=x-home.x,dz=z-home.z,drop=home.y-surface;
  const line=vec(dx,-drop,dz),back=[0,1,0];
  const nose=[dx,-.35*drop,dz];
  const stroke=swimCourse({number,size,swimmer,stations:[...stations,
    {leave:start-.49,at:start+1.05,strokes:1,nose,back,place:home.clone().addScaledVector(line,.95/duration).toArray()},
    {leave:start+1.04,at:goes+1.45,nose:[dx,-1.65*drop,dz],back,place:[x,surface-1.6,z]}
  ]});
  const initial=vec(...stroke(start).place);
  const distance=vec(...stroke(goes).place).sub(initial).dot(line);
  // Ease into the approach. Reserve the sharp acceleration for the crossing.
  const ramp=.42, push=.08, release=.45;
  const travel=dt=>dt-ramp*(1-Math.exp(-dt/ramp))+push*(1-Math.exp(-dt/release))**2;
  const drive=travel(duration);
  const side=Math.sin(2.37*(number??swimmer?.self.body.w??1));
  const axis=vec(0,0,1), roll=new T.Quaternion();
  return t=>{
    const now=stroke(t);
    if(t<settled-.56)return now;
    const elapsed=Math.max(0,t-start);
    const glide=travel(elapsed)/drive;
    const surge=vec(...now.place).sub(initial).dot(line)/distance;
    // Keep velocity through entry. Drag in the dense layer absorbs the
    // horizontal stroke progressively while the swimmer continues down.
    const reach=elapsed ? .78*glide+.22*surge : 0;
    const u=reach<=1.08?reach:1.08+.72*Math.tanh((reach-1.08)/.72);
    const forward=u*(1.18-.18*u), down=u*(.35+.65*u);
    const settle=fade(settled-.56,settled,t);
    // Continue below the halocline even on a shallow path from the bank.
    const plunge=Math.max(0,t-goes);
    const p=vec(home.x+dx*forward,home.y-drop*down-.13*plunge**2,home.z+dz*forward);
    now.place=vec(...now.place).lerp(p,settle).toArray();
    // The eyes lead into the turn. Once moving, let the breast follow
    // the tangent, banking a little as the outer wing finishes its stroke.
    const swim=fade(0,.56,elapsed);
    const forwardSpeed=1.18-.36*u;
    const pitch=forwardSpeed+swim*(.35+1.30*u-forwardSpeed);
    const direction=[dx*forwardSpeed,-drop*pitch,dz*forwardSpeed];
    const load=fade(0,.24,elapsed)*(1-fade(.65,1.25,u));
    const bank=load*(.082*side+.048*Math.sin(1.91*now.own));
    now.turn.slerp(bearing(direction,back).multiply(roll.setFromAxisAngle(axis,bank)),settle);
    now.swim.bank+=.54*bank;
    // Cup on recovery, coast between pushes and bring the wings in a
    // little as the denser water takes their weight.
    const pressure=fade(.63,1.03,u);
    // Small wing flexes follow the 135 ms subdivisions of the drum roll.
    const pickup=.045*Math.cos(2*Math.PI*(t-impact)/.135)*fade(242.26,242.65,t)*(1-fade(243.01,impact,t));
    const cup=pickup+load*(.045-.093*now.push)+.108*pressure;
    now.swim.cradle.left+=cup-.21*bank;
    now.swim.cradle.right+=cup+.21*bank;
    now.swim.energy*=1-.23*load*(1-now.push)-.29*pressure;
    now.nose=vec(0,0,-1).applyQuaternion(now.turn).toArray();
    now.back=vec(0,1,0).applyQuaternion(now.turn).toArray();
    const decay=Math.exp(-elapsed/release);
    const rate=1-Math.exp(-elapsed/ramp)+2*push/release*decay*(1-decay);
    now.speed=elapsed ? .78*rate*line.length()/drive+.22*now.speed : now.speed*(1-settle);
    return now;
  };
}

// A tail can trail three body lengths above a submerged breast. Keep
// the rig at full scale until even its tip has faded in the dense layer.
export const belowView=(y,size)=>y<surface-3.5*size-1.7;

// Measure the contact on the route, including any avoidance of neighbours.
export function crossing({course,goes,size},sample=t=>course(t).place,latest=goes+3) {
  let lo=drum(0),hi=goes+3;
  // A swimmer yielding to another lane can still be above the brine
  // at its nominal deadline. Find the real contact before starting a wake.
  if(latest>hi&&sample(hi)[1]>surface)hi=latest;
  while(hi-lo>1/96) {
    const t=(lo+hi)/2;
    if(sample(t)[1]>surface)lo=t;
    else hi=t;
  }
  const [x,,z]=sample(hi);
  return [x,z,hi,.05+.045*size];
}

// Early marks are [leave, at, across, down, distance, facing]. Once the lamp
// is down, each swimmer has a waiting place and an entry point in the hall.
export const parts={
  child:{number:71,young:true,size:.70,into:[1.56,2.58],goes:firstEntry,wait:[1.9,4.74,10.32],settle:[237.16,239.1],way:[
    [0,229.3,.66,.52,5.5,[-.7,.05,.7]],[229.5,231.3,.54,.62,4.58,[-.6,.1,.8]],[231.5,233.2,.69,.54,6.79,[.8,.2,.3]],
    // It has seen the lamp. A look at it from very near, and off again.
    [233.6,235.6,.09,.34,4.47,[.7,-.25,.6]],[235.7,237.4,.15,.44,4.1,[.72,-.28,.62]]]},
  catcher:{number:54,size:1.12,into:[.05,1.55],goes:firstEntry,wait:[-1.94,4.52,7.12],settle:[236.22,238.1],way:[
    [0,229.3,.70,.33,8.8,[-.7,-.1,.7]],[230.6,232.9,.60,.39,8.4,[-.75,-.1,.6]],[233.6,236.4,.27,.26,8.71,[-.6,-.2,.7]]]},
  puller:{number:61,size:1.10,into:[-.81,2.51],goes:245.6,from:235.8,wait:[-1.44,5.36,11.4],settle:[236,238.04],way:[
    [0,235.9,-.32,.50,5.2,[1,.05,.25]]]},
  pulled:{number:88,size:1.0,follows:'puller',late:.2,beside:1.76,behind:1.56,from:236}
};
// Two who whirl round one another. The middle between them goes [second, across, down, distance].
export const whirl={numbers:[37,42],size:1.04,radius:1.16,middle:[[229.3,.12,.52,8.4],[232.5,.10,.41,8.7],[235.2,.21,.33,7.3],[236.3,.07,.02,7.07],[238.28,.026,.06,11.22]],goes:246.6,apart:1.15,into:[-4.1,1.3]};

/** Directions as the picture shows them, in the hall. */
function facingOf(seen,t,[right,up,toward]) {
  const middle=vec(...seen(t,.5,.5,4)), side=vec(...seen(t,.9,.5,4)).sub(middle).normalize(), near=vec(...seen(t,.5,.5,1)).sub(middle).normalize();
  near.setY(0).normalize();
  return side.multiplyScalar(right).add(near.multiplyScalar(toward)).add(vec(0,up,0)).toArray();
}

/** The stations of one of PARTS, with its way down into the ring at the end. */
export function stationsOf(part,seen) {
  const stations=part.way.map(([leave,at,x,y,d,facing],i)=>({...i?{leave}:{},at,place:seen(at,x,y,d),...facing?{nose:facingOf(seen,at,facing)}:{},back:[0,1,.35]}));
  const {into:[x,z],wait,settle:[leave,at]}=part;
  const nose=vec(x,surface,z).sub(vec(...wait));
  stations.push({leave,at,place:wait,nose:nose.toArray(),back:[0,1,0]});
  return stations;
}
// The whirling pair peel off in parallel along the sides they end up on.
export function leavingWhirl(i,seen,swimmer) {
  const [x,z]=whirl.into;
  const from=middleOf(seen)(drum(0)).addScaledVector(outOf(i,drum(0)),whirl.radius);
  const into=[x+2.8*(1-i),z-1.4*(1-i)];
  const part={number:whirl.numbers[i],size:whirl.size,goes:whirl.goes+whirl.apart*i,into,swimmer};
  const stations=[{at:238.28,place:from.toArray(),nose:[into[0]-from.x,surface-from.y,into[1]-from.z]}];
  return {...part,course:dive(part,stations)};
}
/** The middle between the two at a second. */
export function middleOf(seen) {
  const centre=new T.CatmullRomCurve3(whirl.middle.map(([t,...where])=>vec(...seen(t,...where)))), times=whirl.middle.map(([t])=>t);
  return t=>{
    let i=0;
    while(i<times.length-2&&t>times[i+1])i++;
    return centre.getPoint(Math.min(1,Math.max(0,(i+(t-times[i])/(times[i+1]-times[i]))/(times.length-1))));
  };
}
/** From that middle to one of them. */
export function outOf(i,t) {
  const duration=1.65, end=237.8, now=Math.min(t,end);
  const slowing=Math.max(0,now-end+duration);
  // Finish the same arc before the pullback, without changing the final bearing.
  const travel=now-.5*slowing**2/duration+1.91*fade(232.9,end,now);
  const angle=1.25*(travel-229)+i*Math.PI+.5;
  return vec(Math.cos(angle),.16*Math.sin(1.7*travel),-Math.sin(angle));
}
