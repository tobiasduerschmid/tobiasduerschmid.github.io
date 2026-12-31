// Heads that follow a table of looks: rows [from, until, what], in seconds of the film.
// The head goes to what somebody looks at before the body does, and never farther than a neck turns.
// `what` names a place in PLACES, in the space in which the body stands.
import {fade} from './film-architect-camera.mjs';
import {vec} from './film-forms.mjs';
import {gazeOf as lookFrom} from './film-glance.mjs';

/** What the head adds to the gaze for swim() at second T, once the body has been placed. */
export function gazeOf(one,rows,t,places){
  one.root.updateMatrix();
  return lookFrom(rows,t,one.root.matrix,what=>{
    if(!places[what])throw Error('A target is missing for '+what);
    return places[what];
  });
}

/** The eyes lead, taking about a quarter of a second. The neck follows at half that speed.
 *  Each joins the directions from this frame's body, even when one of the targets is moving. */
export function changeOfSight(from,lookAt,elapsed,span=.29) {
  return {lookAt,glance:{from,eyes:fade(-.12,.11,elapsed),follow:fade(-span,span,elapsed)}};
}

export function sightOf(rows,t,places,world=point=>point){
  // Short exchanged glances can abut. A head turn may use at most half of each look.
  const width=i=>Math.min(.30,(rows[i][1]-rows[i][0])/2,i?(rows[i-1][1]-rows[i-1][0])/2:.30);
  const i=Math.max(0,rows.findLastIndex(([at],k)=>t>=at-width(k)));
  const [at,,what]=rows[i], was=rows[i-1]?.[2], lookAt=world(places[what]);
  if(!was||was===what||t>=at+width(i))return {lookAt};
  return changeOfSight(world(places[was]),lookAt,t-at,width(i));
}

export const crown=({root})=>vec(0,0,-.9).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position);
