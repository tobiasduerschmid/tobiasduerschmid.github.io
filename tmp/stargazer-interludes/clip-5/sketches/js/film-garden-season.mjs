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

/** The two flowers of the close-up. The camera leaves again from the open white one. */
export function portraits({number,time,cues}){
  if(daySetting==='none')return {seven:0,eleven:0};
  if(number===39)return {seven:1,eleven:1};
  return {seven:smootherstep(time,cues.seven-.37,cues.seven+1.65),eleven:smootherstep(time,cues.eleven-.29,cues.eleven+1.88)};
}

/** The bed behind them. */
export function dayBed({number,time,cues}){
  if(daySetting!=='wave')return ()=>0;
  if(number===39)return ()=>1;
  return (x,z,kind)=>{
    const start=cues[kind]+.12+.135*(front-z)+ruffle(x,z);
    return smootherstep(time,start,start+1.25);
  };
}

/** The last evening: AMOUNT grows from 0 to about 1.7 while the white ones unfold in the lamplight. The coral ones wait. */
export const feastBed=amount=>(x,z,kind)=>kind==='seven'
  ? smootherstep(amount-.026*(z-56)-.058*Math.sin(x*2.+z*.75),0,1) : 0;
