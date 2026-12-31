// Which flowers of the bed are open at which moment. By day all stand as buds, seven years and eleven years apart from each
// other, so that the cry seven years later, "The flowers are open!", is a surprise.
import {smootherstep} from './film-garden-camera.mjs';

/** What happens on the lines "This flower opens every seven years. That one, every eleven":
 *  hero   only the two flowers in the close-up open (the default)
 *  none   nothing opens
 *  wave   all white ones open from the front of the bed to the back, then all coral ones answer
 *  Any page of the film takes ?garden=wave */
const settings=['hero','none','wave'];
const wanted=new URLSearchParams(location.search).get('garden');
export const daySetting=settings.includes(wanted) ? wanted : 'hero';

const front=65.4;
const ruffle=(x,z)=>.13*Math.sin(x*2.+z*.75)+.09*Math.sin(5.1*x-3.7*z);

// Keep elapsed seconds after the petals stop moving so released seeds
// can drift independently. A settled flower has no recent release.
export function opening(elapsed,duration,curve=smootherstep){
  return {elapsed,duration,curve,amount:curve(elapsed,0,duration)};
}
const closed=opening(-Infinity,1),settled=opening(Infinity,1);

export function portraits({number,time,cues}){
  if(daySetting==='none')return {seven:closed,eleven:closed};
  if(number===39)return {seven:settled,eleven:settled};
  return {seven:opening(time-cues.seven+.37,2.02),eleven:opening(time-cues.eleven+.29,2.17)};
}

export function dayBed({number,time,cues}){
  if(daySetting!=='wave')return ()=>closed;
  if(number===39)return ()=>settled;
  return (x,z,kind)=>{
    const start=cues[kind]+.12+.135*(front-z)+ruffle(x,z);
    return opening(time-start,1.25);
  };
}

export const feastBed=({elapsed,duration})=>(x,z,kind)=>{
  if(kind!=='seven')return closed;
  const delay=.026*(z-56)+.058*Math.sin(x*2.+z*.75);
  return opening(elapsed-delay*duration,duration);
};
