// Film time, in seconds. The palm and the grains use the very same eased stroke.
import {fade} from './film-architect-camera.mjs';

export function strokeAt(strokes,t){
  let on=-1,press=0;
  for(const [from,until] of strokes){
    on+=2*(fade(from,until,t)-fade(until,until+.95,t));
    press+=fade(from-.3,from,t)-fade(until,until+.35,t);
  }
  return {on,lift:.10*(1-press),press};
}

// The level palm compresses the loose surface. A little sand heaps at the rim.
// The base height already includes the lasting smoothing of earlier strokes.
export function imprint(y,x,z,{centre,level,pressure}){
  if(!pressure)return y;
  const r=Math.hypot(x-centre[0],z-centre[1]);
  if(r>=.445)return y;
  const depression=Math.min(0,level-.024-y)*fade(.398,.316,r);
  const lip=.004*fade(.345,.39,r)*fade(.445,.39,r);
  return y+(depression+lip)*pressure;
}

export function pressedBed(height,x,z,sweep,brace){
  const a=imprint(height,x,z,sweep),b=imprint(height,x,z,brace);
  return a<height||b<height?Math.min(a,b):Math.max(a,b);
}
