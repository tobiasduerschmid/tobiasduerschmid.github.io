// The camera's focus lies on the eyes of whoever a picture is about, and passes softly to the next one, or to a thing.
// Only the distance is worked out here. Path, angle, lens and aperture of the camera stay as its scene has set them.
//
//   const focus=[[96,null],[102.3,['left','right']],[104.9,null],[116.85,'left']];           // from which second on, whose eyes
//   …
//   move(frame);                                    // the camera first: its own focus is what a row with null means,
//   one.face(…);                                    // then bodies and faces, because eyes go where the head goes,
//   camera.userData.focus=faceFocus(camera,focus,frame.time,{left:one,right:other});         // and then this
//
// ROWS: [from, who], in seconds of the film and in order. WHO is a name, a list of names (then all of them are equally
//   sharp), or null: the scene's own focus, for a light, a ring or the sky. The first row holds for everything before it, too.
//   At FROM the focus sets out for the new subject and has arrived PULL seconds later.
// BEINGS: for each name what swimmer() or createBuilder() returns, or a place in the world (a THREE.Vector3) for the
//   head of somebody in a school. Two names may not be in one list if one of them is behind the camera.
//
// The distance is that of the eye nearer to the lens. It follows a body that swims toward us or away. A nod, a glance
// or a breath moves an eye by a few hundredths of its distance, which no aperture of this film shows, so nothing pumps.
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';
import {headFrame} from './pair-face.mjs';

/** How long the focus takes from one subject to the next, in seconds. */
export const pull=.55;
const nearest=.05;
/** The middle of an eyeball on the resting head, in half wing spans. */
const eyes=[-1,1].map(side=>new T.Vector3(.095*side,.045,-.92));
const place=new T.Vector3(), head=new T.Matrix4();

/** How far in front of the lens the eyes of ONE are, along the camera's axis. */
export function eyeDistance(camera,one){
  if(one.isVector3)return Math.max(nearest,-place.copy(one).applyMatrix4(camera.matrixWorldInverse).z);
  one.root.updateWorldMatrix(true,false);
  headFrame(one,head).premultiply(one.root.matrixWorld);
  return Math.max(nearest,Math.min(...eyes.map(eye=>-place.copy(eye).applyMatrix4(head).applyMatrix4(camera.matrixWorldInverse).z)));
}

/** The focus distance at second T. */
export function faceFocus(camera,rows,t,beings){
  camera.updateMatrixWorld();
  const own=camera.userData.focus;
  // Blur goes with the difference of the inverse distances. So the middle between two faces, and a pull that looks even, are reckoned in these.
  const nearness=who=>{
    if(who===null)return 1/own;
    const names=[who].flat();
    return names.reduce((sum,name)=>{
      if(!beings[name])throw Error('The focus does not know who '+name+' is.');
      return sum+1/eyeDistance(camera,beings[name]);
    },0)/names.length;
  };
  // Only a row whose pull is not over needs the ones before it.
  let first=0;
  rows.forEach(([from],i)=>{if(i&&t>=from+pull)first=i;});
  let now=nearness(rows[first][1]);
  for(const [from,who] of rows.slice(first+1))if(t>from)now+=(nearness(who)-now)*fade(from,from+pull,t);
  return 1/now;
}
