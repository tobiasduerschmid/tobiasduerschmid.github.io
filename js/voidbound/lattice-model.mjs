import { beat, dimLength, lastPrime } from './count.mjs';
import { blocked, sunlight } from './scene-sun.mjs';

export const sectors = 12;
export const late = 2;
export const lag = .1;
export const travel = (2.5-1)*499;
export const excerpt = 7;
export const modes = {
  survey: { step:.75, end:9 },
  fault: { step:.02, end:.4 },
  count: { step:beat, end:excerpt*beat },
};
export const first = lastPrime-excerpt+1;

// Integrate a mild linear brightness gradient across equal angular sectors.
// Opposing sectors cancel. Separate banks on the two rays have different
// effective pupil weights. These are model parameters, not measurements.
function weights(direction) {
  return Array.from({length:sectors},(_,i)=>
    (1 + direction*.24*Math.cos(2*Math.PI*i/sectors))/sectors);
}
const sightlines = [weights(1),weights(-1)];
function pulse(t) {
  return t <= 0 || t >= dimLength ? 0 : Math.sin(Math.PI*t/dimLength)**2;
}

export function sample(mode,t,outer=false) {
  const {step,end} = modes[mode];
  t = Math.max(0,Math.min(t,end));
  const index = Math.min(Math.floor(t/step+1e-8),Math.round(end/step)-1);
  const phase = t-index*step;
  const weights = sightlines[Number(outer)];
  const closure = weights.map((_,i)=>{
    if (mode==='survey') return i===index ? pulse(phase*dimLength/step) : 0;
    if (mode==='fault') return pulse(t-(i+1===late ? lag : 0));
    return pulse(phase);
  });
  const coverage = closure.reduce((sum,v,i)=>sum+v*weights[i],0);
  return {closure,flux:sunlight(coverage),index,localTime:t+(outer?travel:0)};
}

// Per square metre of moving sheet, not per square metre of stellar disk.
// A balanced strip pivots about its centre. Budget two starts from rest,
// 50% drive efficiency, no regeneration and a conservative angular speed.
export function powerBudget() {
  const closed = Math.cos(Math.PI/12);
  const area = Math.PI*(696000e3*.8)**2*blocked/closed;
  const inertia = .1*.05**2/3;
  const omega = Math.PI/(dimLength/2);
  const work = 2*.5*inertia*omega**2/.5;
  const electric = 1361/.2**2 * closed*.01*dimLength/2;
  return {area,drive:work/beat,supply:electric/beat,share:work/electric};
}
