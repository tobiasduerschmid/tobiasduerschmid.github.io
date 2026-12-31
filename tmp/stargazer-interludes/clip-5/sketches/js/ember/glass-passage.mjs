// The two lighting rigs overlap, but there is only one camera move. Both
// sample seconds from the first cabin cue, including during shutter samples.
import * as T from '/three/three.module.js';
import {between, fade, track} from '../film-architect-camera.mjs';

// Eye in ship metres (+Y along the nave), pan from -X toward -Y, tilt,
// roll, vertical field, focus and aperture. Steer by bearing so that the
// bank stays smooth even as focus pulls from the glass to the school.
const keys = [
  // Follow the boom to the inhabited gills. Skim round the two outer
  // rows and settle level with the little game beside the treatment bay.
  [-6.67, [578,-258,65], -42, -6, -9, 45,620,.12],
  [-5.92, [232,-104,46], -42, -8, 11, 38,260,.12],
  [-5.36, [124,-3,-3.5], -32,  2, 13, 36,151,.11],
  [-4.88, [63,61,-13.9], -20, 12, 10, 36, 63,.11],
  [-4.34, [34.25,83.5,-9.48],-4,16, 4,38,27,.081],
  [-3.83, [27.26,85.8,-9.35],-1,19.8,2,41,19,.066],
  [-3.37, [27.91,86.53,-8.4],.5,16,1,41,20,.066],
  [-3.06, [28,86.8,-.1], 2,0,0,41,19,.062],
  [-2.76, [24.92,86.4,11.75], 2,-24,-1,41,19,.062],
  [-2.42, [20.9,85.93,18.9], 0,-42,-3,41,19,.062],
  [-2.14, [20.5,85.47,17.5], 0,-40,-2,41,18,.062],
  [-1.75, [23.33,82.51,9.03],2,-19,0,39,16,.065],
  [-1.41, [22.43,81.5,4.5], 1,-10.6,0,39,14,.066],
  [-1.14, [21.7,82.7,4.6], -4,-11.7,0,39,13,.066],
  [ -.87, [20.5,88.75,4.32], -14,-12,1,44,12,.062],
  [ -.58, [16.72,94.47,3.36],-3,-11,0,51,9,.059],
  [ -.38, [12.14,96.03,2.43],9,-11,-3,56,10,.063],
  // Enter radially, then turn into the nave once clear of the wards.
  [ -.2, [7.45,95.87,1.55],30,-9,-5,60,14,.06],
  [ -.04, [3.29,93.87,.77],65,-4,-8,63,30,.064],
  [  .18, [1.33,87.55,.27],84,-1,-10,64,48,.069],
  [  .74, [.76,70.21,-.33],88,.7,-13,61,46,.08],
  [ 1.45, [.34,55.1,-.57],89.3,1,-12,55,45,.1],
  [ 2.26, [.14,36.52,-.56],89.74,1.16,-10,52,30,.1],
  [ 3.18, [.04,25.95,-.29],90,.68, -8,51,22,.1],
  [ 4.79, [0,22.74,-.2],90,.56,-6,49.7,19,.1],
  [ 5.88, [-.08,20.37,-.27],90.18,.84,-5.7,48.9,17,.1],
  [ 7.96, [-.12,16.1,-.76],90.92,3.13,-3,43.8,14,.1],
  [10.20, [.37,11.6,-1.42],88.4,7.13,0,35.4,9.7,.1]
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
    if (seconds <= start || seconds >= end) return;
    const weight = fade(start,approach,seconds)*(1-fade(settle,end,seconds));
    const [x,y,z,pan,tilt,roll,field,focus,aperture] = passage(seconds);
    rig.position.set(x,y,z);
    // Aim local -Z in the ship's XY plane, tilt and roll around the lens.
    rig.rotation.set((90+tilt)*rad,0,(pan+90)*rad,'ZXY');
    rig.rotateZ(roll*rad);
    camera.position.lerp(rig.position,weight);
    camera.quaternion.slerp(rig.quaternion,weight);
    camera.fov = between(camera.fov,field,weight);
    const lens = camera.userData;
    lens.focus = between(lens.focus,focus,weight);
    lens.aperture = between(lens.aperture,aperture,weight);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  };
}
