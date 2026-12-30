// The ship cue is a point on the orbit, measured in seconds on both reels.
// Angle is around the lamp from cabin +Z. Follow the filament, not the wrist,
// once the handle has settled. Distances are horizontal metres, in log space.
import {between,fade,track} from './film-architect-camera.mjs';

const orbit=track([
  // seconds, radius, azimuth, rise, aim offsets from filament, field, aperture
  [-1.17,.928, 40.4,.151,[-.052,-.010, .006],37.42,.061],
  [-.83, .908, 44.6,.140,[-.064,-.016,-.012],37.06,.058],
  [-.42, .882, 60.1,.125,[-.067,-.017, .001],36.58,.054],
  [0,    .887, 84.2,.118,[-.050,-.012, .026],36.16,.049],
  // Rise over the loop to keep Sophia's eyes clear of the handle.
  [ .45, .974,113.6,.197,[-.015, .034, .046],35.68,.045],
  [ .91,1.199,138.4,.369,[ .019, .108, .038],34.73,.043],
  [1.36,1.802,151.7,.483,[ .039, .134, .014],33.64,.043],
  [1.89,3.522,156.3,.683,[ .095, .163,-.006],32.56,.044],
  [2.45,8.202,157.1,1.04,[ .164, .189,-.064],32.18,.044]
].map(([time,radius,...pose])=>[time,Math.log(radius),...pose]));

export function sillLens(t,carry,base) {
  if(t<=-1.17)return carry;
  const [logRadius,azimuth,rise,x,y,z,field,aperture]=orbit(t);
  const radius=Math.exp(logRadius), angle=azimuth*Math.PI/180;
  const filament=base[1]+.244;
  const pose=[base[0]+radius*Math.sin(angle),filament+rise,base[2]+radius*Math.cos(angle),
    base[0]+x,filament+y,base[2]+z,field,aperture,Math.hypot(radius,rise)];
  const join=fade(-1.17,-.83,t);
  return pose.map((value,i)=>between(carry[i],value,join));
}
