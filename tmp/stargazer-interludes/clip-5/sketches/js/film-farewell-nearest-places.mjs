// Where the few who are close to the lens on the last evening swim, and how glad
// they are. Their ways are told as the camera sees them (film-as-seen.mjs).
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';
import {vec} from './film-optics.mjs';
import {surface} from './film-shore.mjs';

/** The evening's joy, about a tenth a step: they are glad when it begins, and at the ring they are super excited. */
export const joyAt=t=>.56+.13*fade(229.5,236,t)+.12*fade(238,243.5,t);

// What each of them does: [leave, at, across, down, distance, facing]. FACING is where the nose points as
// the picture shows it: [right, up, toward us]. Without it, it faces the way it swims. FROM: before that second it is
// outside the picture, and nobody is there.
// These numbers, those of the whirl, of RUSH in film-goodbye-places.mjs and of GOES in film-lamp-passage.mjs were
// settled together, so that nobody swims through anybody: hall-people.test.mjs watches over it.
export const parts={
  child:{number:71,young:true,size:.70,into:[.8,2.3],goes:243.2,way:[
    [0,229.3,.66,.52,5.5,[-.7,.05,.7]],[229.5,231.3,.54,.62,4.58,[-.6,.1,.8]],[231.5,233.2,.69,.54,6.79,[.8,.2,.3]],
    // It has seen the lamp. A look at it from very near, and off again.
    [233.6,235.6,.09,.34,4.47,[.7,-.25,.6]],[235.7,237.4,.15,.44,4.1,[.72,-.28,.62]],[238.3,240.1,.30,.50,5.19,[.6,.2,.7]],[240.2,241.7,.61,.59,4.82,[.7,.05,.55]]]},
  catcher:{number:54,size:1.12,into:[.29,1.55],goes:243.9,way:[
    [0,229.3,.70,.33,8.8,[-.7,-.1,.7]],[230.6,232.9,.60,.39,8.4,[-.75,-.1,.6]],[233.6,236.4,.27,.26,8.71,[-.6,-.2,.7]],[238.4,241.2,.32,.42,7.2,[.75,0,.55]]]},
  puller:{number:61,size:1.10,into:[-.81,2.51],goes:245.6,from:237.9,way:[
    [0,238.2,-.32,.50,5.2,[1,.05,.25]],[238.4,240.8,.17,.37,4.3,[.9,.1,.45]],[241.6,243.7,.32,.47,5.92,[.85,-.02,.5]]]},
  pulled:{number:88,size:1.0,follows:'puller',late:.2,beside:1.38,behind:1.4,from:238.2}
};
// Two who whirl round one another. The middle between them goes [second, across, down, distance].
export const whirl={numbers:[37,42],size:1.04,radius:1.16,middle:[[229.3,.12,.52,8.4],[232.5,.10,.41,8.7],[235.2,.21,.33,7.3],[238,.15,.16,6.44],[241,.105,.17,9.85],[243.6,.09,.22,10.7]],goes:246.6,wait:1.5,apart:2.1,into:[-4.1,1.3]};

/** Directions as the picture shows them, in the hall. */
function facingOf(seen,t,[right,up,toward]) {
  const middle=vec(...seen(t,.5,.5,4)), side=vec(...seen(t,.9,.5,4)).sub(middle).normalize(), near=vec(...seen(t,.5,.5,1)).sub(middle).normalize();
  near.setY(0).normalize();
  return side.multiplyScalar(right).add(near.multiplyScalar(toward)).add(vec(0,up,0)).toArray();
}

/** The stations of one of PARTS, with its way down into the ring at the end. */
export function stationsOf(part,seen) {
  const stations=part.way.map(([leave,at,x,y,d,facing],i)=>({...i?{leave}:{},at,place:seen(at,x,y,d),...facing?{nose:facingOf(seen,at,facing)}:{},back:[0,1,.35]}));
  const [x,z]=part.into, last=stations.at(-1), over=vec(...last.place).lerp(vec(x,3,z),.72);
  stations.push({leave:Math.min(part.goes-2.6,last.at+.6),at:part.goes-.5,place:over.toArray(),back:[0,1,.3]},{leave:part.goes-.7,at:part.goes+1.8,place:[x,surface-1.6,z],back:[0,1,.2]});
  return stations;
}
/** How each of the two leaves the whirl for the ring: AT is when it dips into it. */
export function leavingWhirl(i,seen) {
  // The second lets the first go ahead, and takes a way of its own.
  const [x,z]=whirl.into, at=whirl.goes+whirl.apart*i, start=whirl.middle.at(-1), from=seen(...start);
  return {at,stations:[{at:243.6,place:from,nose:[1,0,.2]},{leave:243.8+whirl.wait*i,at:at-.4,place:vec(...from).lerp(vec(x+2.8*i,3,z-1.4*i),.7).toArray()},
    {leave:at-.6,at:at+1.9,place:[x+2.8*i,surface-1.6,z-1.4*i]}]};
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
  const angle=1.25*(t-229)+i*Math.PI+.5;
  return vec(Math.cos(angle),.16*Math.sin(1.7*t),-Math.sin(angle));
}
