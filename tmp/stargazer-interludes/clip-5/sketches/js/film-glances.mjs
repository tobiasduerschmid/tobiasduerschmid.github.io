// Heads that follow a table of looks: rows [from, until, what], in seconds of the film.
// The head goes to what somebody looks at before the body does, and never farther than a neck turns.
// `what` names a place in PLACES, in the space in which the body stands.
import {fade} from './film-architect-camera.mjs';
import {vec} from './film-forms.mjs';

const glance=.45;

function headTowards({root},target){
  const way=target.clone().sub(root.position).applyQuaternion(root.quaternion.clone().invert()).divide(root.scale);
  // From the nape. What lies behind draws the head to its side.
  way.z+=.67;
  const aside=Math.atan2(way.x,-way.z), lift=Math.atan2(way.y,Math.hypot(way.x,way.z));
  return [.27*Math.tanh(1.5*aside),.17*Math.tanh(1.3*lift)];
}

/** What the head adds to the gaze for swim() at second T, once the body has been placed. */
export function gazeOf(one,rows,t,places){
  const gaze=[0,0];
  for(const [from,until,what] of rows){
    const share=fade(from-glance,from+glance,t)*(1-fade(until-glance,until+glance,t));
    if(!share)continue;
    if(!places[what])throw Error('Nobody told the garden where to find '+what);
    headTowards(one,places[what]).forEach((angle,i)=>gaze[i]+=share*angle);
  }
  return gaze;
}

/** Where the eyes are at second T. They go from one thing to the next in a quarter of a second, long before the head has turned. */
export function sightOf(rows,t,places){
  const i=Math.max(0,rows.findLastIndex(([from])=>t>=from-.12)), [from,,what]=rows[i];
  const at=places[what].clone(), was=rows[i-1]?.[2];
  return was ? at.lerp(places[was],1-fade(from-.12,from+.14,t)) : at;
}

export const crown=({root})=>vec(0,0,-.9).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position);
