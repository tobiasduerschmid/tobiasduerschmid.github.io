// What somebody feels in a scene, as a table: rows [from, until, much, comes], in seconds of the film.
// MUCH is in the words of js/pair-face.mjs: { joy:.8, show:.9 }. COMES: how many seconds the feeling needs to arrive (.5).
// The next cue takes over at its own pace. At a gap the last cue leaves within half a second. Rows that overlap add up, so one feeling passes into the next without a rest between them.
import {fade} from './film-architect-camera.mjs';
import {arriving} from './pair-face.mjs';
import {sightOf} from './film-glances.mjs';

const leaves=.5;

/** All that is felt at second T, with every word that the rows name. */
export function feltAt(rows,t){
  const now={};
  for(const [i,[from,until,much,comes=leaves]] of rows.entries()){
    const next=rows[i+1], release=next?.[0]===until?(next[3]??leaves):leaves;
    const share=fade(from-comes/2,from+comes/2,t)*(1-fade(until-release/2,until+release/2,t));
    if(share)for(const [name,value] of Object.entries(much))now[name]=(now[name]??0)+share*value;
  }
  for(const name in now)now[name]=Math.max(-1,Math.min(1,now[name]));
  return now;
}

/** Gives ONE its face for second T: the eyes follow LOOKS (see film-glances.mjs), FEELINGS says what it feels, LENS is the camera that has to see it.
 *  PLACES are where the names of LOOKS are, in the world. EXTRA, for example a shake of the head, comes on top. Call it after swim(). */
export function show(one,{looks,feelings},t,places,lens,extra={}){
  const face=arriving(at=>feltAt(feelings,at),t);
  for(const [name,value] of Object.entries(extra))face[name]=(face[name]??0)+value;
  one.face({show:0,...face,...sightOf(looks,t,places),toward:lens});
}

/** A shake of the head from second AT on: to one side, to the other, and a little less each time. Radians. */
export const shake=(at,t,much=.45)=>t<at||t>at+1.3?0:much*Math.sin(9.7*(t-at))*(1-fade(.35,1.3,t-at));
