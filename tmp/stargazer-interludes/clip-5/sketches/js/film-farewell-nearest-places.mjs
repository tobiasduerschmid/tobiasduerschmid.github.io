// The last evening. The lamp visit uses the original framing. The launch
// and the entry points are in hall space, timed to the recording.
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';
import {vec} from './film-optics.mjs';
import {surface} from './film-shore.mjs';

// First drum after the rest in the Architects' recording. The next two hits
// are 400 ms apart, then the orchestra comes in on the fourth.
export const drum=beat=>241.93+.40*beat;
export const ready=(t,delay=0)=>fade(239.12+delay,240.95+delay,t);
// Hold the wings cupped through the rest. Unfold into the first downstroke.
export const poised=(t,release)=>ready(t)*(1-fade(release,release+.31,t));
export const joyAt=t=>.56+.13*fade(229.5,236,t)+.12*fade(drum(0),drum(3),t);

// The stroke and glide put the crossing a little short of the final station.
// Only the swimmer touching the brine starts a ripple.
export function crossing({course,goes,size},sample=t=>course(t).place) {
  let lo=goes-1, hi=goes+1.9;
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
// GOES is a course mark. Allow for the recovery before the first push and
// use crossing() for the time a swimmer actually passes the surface.
export const parts={
  child:{number:71,young:true,size:.70,into:[.8,2.3],goes:drum(4)+.26,wait:[1.9,4.74,10.32],settle:[239.2,240.88],way:[
    [0,229.3,.66,.52,5.5,[-.7,.05,.7]],[229.5,231.3,.54,.62,4.58,[-.6,.1,.8]],[231.5,233.2,.69,.54,6.79,[.8,.2,.3]],
    // It has seen the lamp. A look at it from very near, and off again.
    [233.6,235.6,.09,.34,4.47,[.7,-.25,.6]],[235.7,237.4,.15,.44,4.1,[.72,-.28,.62]],[237.89,239.76,.48,.29,5.5,[1,.04,-.71]]]},
  catcher:{number:54,size:1.12,into:[.29,1.55],goes:drum(6)-.12,wait:[-1.94,4.52,7.12],settle:[238.12,240.38],way:[
    [0,229.3,.70,.33,8.8,[-.7,-.1,.7]],[230.6,232.9,.60,.39,8.4,[-.75,-.1,.6]],[233.6,236.4,.27,.26,8.71,[-.6,-.2,.7]]]},
  puller:{number:61,size:1.10,into:[-.81,2.51],goes:drum(9)+.09,from:237.9,wait:[-1.44,5.36,11.4],settle:[238.23,240.43],way:[
    [0,238.2,-.32,.50,5.2,[1,.05,.25]]]},
  pulled:{number:88,size:1.0,follows:'puller',late:.2,beside:1.76,behind:1.56,from:238.2}
};
// Two who whirl round one another. The middle between them goes [second, across, down, distance].
export const whirl={numbers:[37,42],size:1.04,radius:1.16,middle:[[229.3,.12,.52,8.4],[232.5,.10,.41,8.7],[235.2,.21,.33,7.3],[238,.07,.02,7.07],[240.73,.026,.06,11.22]],goes:246.6,wait:1.5,apart:2.1,into:[-4.1,1.3]};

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
  const over=vec(...wait).lerp(vec(x,3,z),.72);
  stations.push({leave:part.goes-2.1,at:part.goes-.5,place:over.toArray(),back:[0,1,.3]},{leave:part.goes-.7,at:part.goes+1.8,place:[x,surface-1.6,z],back:[0,1,.2]});
  return stations;
}
/** How each of the two leaves the whirl for the ring: AT is when it dips into it. */
export function leavingWhirl(i,seen) {
  // The second lets the first go ahead. Keep each on the side where it
  // finished turning so their paths never have to cross.
  const [x,z]=whirl.into, at=whirl.goes+whirl.apart*i, side=1-i;
  const from=middleOf(seen)(drum(0)).addScaledVector(outOf(i,drum(0)),whirl.radius);
  return {at,stations:[{at:243.6,place:from.toArray(),nose:[.12,-.33,-1]},{leave:243.8+whirl.wait*i,at:at-.4,place:from.clone().lerp(vec(x+2.8*side,3,z-1.4*side),.7).toArray()},
    {leave:at-.6,at:at+1.9,place:[x+2.8*side,surface-1.6,z-1.4*side]}]};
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
  const duration=1.65, end=239.71, now=Math.min(t,end);
  const slowing=Math.max(0,now-end+duration);
  const travel=now-.5*slowing**2/duration;
  const angle=1.25*(travel-229)+i*Math.PI+.5;
  return vec(Math.cos(angle),.16*Math.sin(1.7*travel),-Math.sin(angle));
}
