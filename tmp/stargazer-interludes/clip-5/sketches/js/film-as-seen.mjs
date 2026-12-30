// Places as the lens sees them. A scene whose camera is fixed can say "a third
// from the left, half way down, five metres away, at second 241", and gets the
// point in the hall.
import * as T from '/three/three.module.js';
import {vec} from './film-optics.mjs';

/** MOVE(camera) makes the camera's way, as dolly() does. Gives seen(second, across, down, distance): ACROSS and DOWN are 0 at the left and the upper edge and 1 at the others. */
export function asSeen(move) {
  const camera=new T.PerspectiveCamera(40,16/9,.1,200), way=move(camera), point=vec();
  return (t,across,down,distance)=>{
    way(t);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    point.set(2*across-1,1-2*down,.5).unproject(camera).sub(camera.position).setLength(distance).add(camera.position);
    return point.toArray();
  };
}
/** Where the lens is at a second. */
export const lensAt=move=>{const camera=new T.PerspectiveCamera(), way=move(camera);return t=>{way(t);return camera.position.toArray();};};
