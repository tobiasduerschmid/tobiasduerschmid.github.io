// The two lighting rigs overlap, but there is only one camera move. Both
// sample seconds from the first cabin cue, including during shutter samples.
import * as T from '/three/three.module.js';
import {between, fade, pulse, track} from '../film-architect-camera.mjs';

// Eye in ship metres (+Y along the nave), pan from -X toward -Y, tilt,
// roll, vertical field, focus and aperture. Steer by bearing so that the
// bank stays smooth even as focus pulls from the glass to the school.
const keys = [
  [-2.20, [90,-40,31],   -45,-14, 26, 34,120,.12],
  [-1.76, [69,-22,24],   -40,-15, 22, 35, 91,.12],
  [-1.18, [46,  3,16],   -27,-17, 14, 36, 52,.11],
  [ -.65, [28, 23,8.8],   -6,-17,  6, 39, 26,.09],
  [ -.25, [18.5,32.3,5.35], 10,-15, -1, 42, 17,.08],
  // Halfway between the longitudinal ribs, short of the fork at y=35.7.
  [  .20, [10.15,33.7,2.72],32,-11, -7, 44, 14,.07],
  [  .62, [5.9,32.9,1.1],  52, -5,-12, 44, 14,.07],
  [ 1.25, [2.3,30.6,-.53], 76, .7,-14, 42, 18,.08],
  [ 2.57, [.68,25.65,-1.05],87.67,3.07,-11,40,19,.09],
  [ 4.50, [.04,22.5,-.71], 90, 2.5, -8, 39, 16,.09]
];
const passage = track(keys);
const start = keys[0][0], approach = keys[1][0];
const settle = keys.at(-2)[0], end = keys.at(-1)[0];

export function glassPassage(camera) {
  const rig = new T.Object3D();
  const rad = Math.PI/180;
  return seconds => {
    // Open the lens as the side pane slips past, hold the whole spiral,
    // then let the original framing take over before the pair's first cue.
    const wide = pulse(.20,2.65,5.1,10,seconds);
    if (seconds <= start || (seconds >= end && !wide)) return;
    const weight = fade(start,approach,seconds)*(1-fade(settle,end,seconds));
    const [x,y,z,pan,tilt,roll,field,focus,aperture] = passage(seconds);
    rig.position.set(x,y,z);
    // Aim local -Z in the ship's XY plane, tilt and roll around the lens.
    rig.rotation.set((90+tilt)*rad,0,(pan+90)*rad,'ZXY');
    rig.rotateZ(roll*rad);
    camera.position.lerp(rig.position,weight);
    camera.quaternion.slerp(rig.quaternion,weight);
    camera.fov = between(camera.fov,field,weight) + 8.5*wide;
    const lens = camera.userData;
    lens.focus = between(lens.focus,focus,weight);
    lens.aperture = between(lens.aperture,aperture,weight);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  };
}
