// How a head goes to what somebody looks at, from a table of rows [from, until, what] in seconds.
import * as T from '/three/three.module.js';
import {reachableAngle} from './film-neck.mjs';
import {fade} from './film-architect-camera.mjs';

const glance=.45;

/** How a head turns from the nape towards TARGET, never farther than a neck goes: [aside, lift]. BODY is the matrix of whoever looks. */
export function headTowards(body,target) {
  const way=target.clone().applyMatrix4(new T.Matrix4().copy(body).invert());
  way.z+=.67;
  return [.27*Math.tanh(1.5*reachableAngle(way.x,-way.z,way.length())),.17*Math.tanh(1.3*Math.atan2(way.y,Math.hypot(way.x,way.z)))];
}

/** Where the head of BODY is turned at second T. PLACE gives the place in the scene for the name of a thing. */
export function gazeOf(rows,t,body,place) {
  const gaze=[0,0];
  for(const [from,until,what] of rows) {
    const share=fade(from-glance,from+glance,t)*(1-fade(until-glance,until+glance,t));
    if(share)headTowards(body,place(what)).forEach((angle,i)=>{gaze[i]+=share*angle;});
  }
  return gaze;
}
