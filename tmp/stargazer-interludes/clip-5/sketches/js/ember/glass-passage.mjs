// The two lighting rigs overlap, but there is only one camera move. Both
// sample seconds from the first cabin cue, including during shutter samples.
import * as T from '/three/three.module.js';
import {between, fade, track} from '../film-architect-camera.mjs';

// Eye in ship metres (+Y along the nave), pan from -X toward -Y, tilt,
// roll, vertical field, focus and aperture. Steer by bearing so that the
// bank stays smooth even as focus pulls from the glass to the school.
const keys = [
  // Come alongside on the lower bank. Sweep once across the windows,
  // keeping the court and treatment bay together through the catch.
  [-7.87, [578,-258,65], -42, -6, -9, 45,620,.12],
  [-7.12, [232,-104,46], -41, -8,  2, 38,283,.12],
  [-6.56, [124,-3,5], -34, -2,  6, 36,146,.11],
  [-6.08, [63,58,-9.6], -23, 9, 5, 37,61,.11],
  [-5.54, [34.25,80,-11.4], -9,18, 3,39,28,.081],
  [-4.94, [28.2,83.7,-9.1], -3,17.8, 2,40,21,.066],
  [-4.05, [26.8,84.25,-4.5], 0,9, 1,40,19,.064],
  [-3.12, [25.5,83.5,.45], 1,-1, 0,40,17,.063],
  [-2.12, [23.3,82.25,4.56], 2,-8.4, 0,39,15,.062],
  [-1.48, [22,82.1,5.68], 1,-10.1, 0,39,14,.062],
  [-1.18, [21.35,83.5,5.59], 0,-10.6, 0,40,13,.062],
  [ -.87, [19.95,88.66,4.72], -4,-11,0,44,12,.062],
  [ -.58, [16.72,94.47,3.36], 2,-11, -1,51,9,.059],
  [ -.38, [12.14,96.03,2.43],14,-10,-3,56,10,.063],
  // Carry the turn down the nave across the lighting dissolve.
  [ -.2, [7.45,95.87,1.55],31,-8,-5,60,14,.06],
  [ -.04, [3.29,93.87,.77],49,-5,-8,63,25,.064],
  [  .18, [1.33,87.55,.27],71,-2,-10,64,39,.069],
  [  .44, [.97,79.21,-.06],84,0,-12,63,47,.075],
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
