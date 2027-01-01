// The width of a pupil in millimetres (its diameter), a pure function of film time. It widens slowly with interest,
// wonder and fear, narrows quicker in light, and is never quite at rest. The eyeball reads it as `pose.pupil`.
import {hash} from '/js/face-engine/draw.mjs';
import {leastJerk} from '/js/voidbound/head-turn.mjs';

// How much each feeling of the score (film-lounge-score.mjs) wakes somebody, 1 for the most. Tiredness narrows.
const wakes={shock:1,surprise:.9,wonder:.75,laugh:.6,disbelief:.6,joy:.55,hope:.5,shy:.45,question:.4,secret:.4,concern:.4,
  thought:.35,sadness:.35,tenderness:.35,amusement:.3,pride:.3,resolve:.2,loss:.1,listening:.1,relief:-.1,weary:-.35};
const widest=1; // millimetres beyond rest
const late=.25,widens=1.7,narrows=.9; // seconds until it sets out, and that it takes

const aroused=mix=>widest*Math.tanh(Object.entries(mix).reduce((sum,[name,much])=>sum+(wakes[name]??0)*much,0));

/** `moments` of the score, [second, feelings]; `light`: [from, to, millimetres] for light in the face; `rest` in the scene's usual light. */
export function pupils({moments=[],light=[],rest=4,seed=1}={}){
  const steps=[];
  let level=0;
  for(const [at,mix] of moments){const goal=aroused(mix);if(goal!==level)steps.push({at,by:goal-level});level=goal;}
  for(const [from,to,by] of light)steps.push({at:from,by},{at:to,by:-by});
  const [a,b,c]=[0,1,2].map(i=>2*Math.PI*hash(seed*5.3+i));
  return t=>{
    let width=rest;
    for(const {at,by} of steps)width+=by*leastJerk((t-at-late)/(by>0?widens:narrows));
    width+=.05*Math.sin(1.21*t+a)+.035*Math.sin(2.83*t+b)+.02*Math.sin(5.9*t+c);
    return Math.max(2.2,Math.min(6,width));
  };
}
