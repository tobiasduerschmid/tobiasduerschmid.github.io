// One continuous lens across two lighting rigs. All bearings are in ship
// coordinates, with the floor of the sail in XZ and the long axis along Y.
import * as T from '/three/three.module.js';
import {between, fade, track} from '../film-architect-camera.mjs';

const rad = Math.PI/180;
const join = 358.28;
const handover = 364.8;

// Shorter study cuts use the same path. Slip only during the approach and
// release the offset after the dissolve, keeping both views of the glass in sync.
export function passageTime(time, arrival = join) {
  // Give the earlier cuts the whole approach to the pair to return to
  // film time. A fixed ten-second ease would now briefly run backwards.
  return time + (join-arrival)*fade(339,arrival-1,time)*(1-fade(arrival+1,handover,time));
}

// Move the point of interest along the spar to the inhabited decks. Ease
// the logarithm of distance so a metre at the glass has the same weight
// as a hundred metres out by the foil. Lead brings the sail in from right.
const orbit = track([
  // time, range, axial aim, elevation, lead, pan, tilt, roll, field, aperture
  [331.30,17700,164,595,56,87.2,1.82,-7,70.3,.08],
  [332.20,16000,164,575,54,87.5,1.81,-7,70,.08],
  [333.05,13330,164,526,45,83.5,1.07,-7.6,68.9,.081],
  [334.42,7710,164,422,28,60.5,-1.82,-10.4,66.2,.085],
  [335.46,4430,164,232,12,31,-2.89,-15.3,64.1,.088],
  [336.43,3480,164,46,0,0,-.76,-20.4,63.5,.093],
  [337.50,3880,164,-42,0,-30.8,.62,-24.1,63.1,.098],
  [338.60,4590,164,-59,0,-49,.74,-25.7,61,.102],
  [339.50,4660,164,-45,0,-53.5,.55,-25.3,59,.105],
  [340.40,3900,164,-13,0,-53,.23,-23.6,57,.107],
  [341.50,1770,150,26,0,-50.5,-.73,-19.1,53,.111],
  [342.56,681,119,41,0,-47,-3.2,-11.1,47,.115],
  [343.58,318,96,32,0,-43,-5.43,-2,40.8,.117],
  [344.90,201.5,83.6,20.4,0,-37.6,-5.2,5.1,36.4,.117],
  [345.40,171.5,82.7,22.35,0,-32.8,-7.4,5.28,36.5,.115],
  [345.98,99.4,83.8,31.44,0,-23.5,-17.54,4.35,37.5,.108],
  [346.45,57.3,85.19,32.7,0,-15,-29.64,3.1,38.8,.095],
  [347.26,24.8,86.2,21.5,0,-4,-40.6,.85,40.5,.073],
  [347.64,24.95,86.5,20.1,0,0,-38.8,0,40.5,.067]
].map(([t,range,...rest]) => [t,Math.log(range),...rest]));

function approach(time) {
  const [logRange,aim,z,lead,pan,tilt,roll,field,aperture] = orbit(time);
  const range = Math.exp(logRange), angle = (pan-lead)*rad;
  const focus = Math.hypot(range,z)-8*fade(344.9,347.7,time);
  return [range*Math.cos(angle),aim+range*Math.sin(angle),z,pan,tilt,roll,field,focus,aperture];
}

// Travel around the ship at a fixed radius and focal length. The banks
// are a twelfth of a turn apart. Point at the axis so the glass, rather
// than a pan across the windows, carries the rooms through centre frame.
// Give all three rows the gap between “itself” and “This is inside”.
// Keep the throw on its own clock, crossing the middle deck on the catch.
const lowerDeck = 354.8;
const bank = track([
  [347.26,40.7],[347.62,38.9],[348.77,30.55],[351.12,11.36],
  [353.58,-9.94],[lowerDeck,-17.96],[355.25,-18.68]
]);
function orbitRooms(time) {
  const [angle] = bank(time);
  return [32*Math.cos(angle*rad),86.5,32*Math.sin(angle*rad),0,-angle,0,40.5,22.1,.066];
}

// Drift across to the lower gallery at the end of the rotation. Stay in
// its radial plane until past both jambs. Turn to the sun down the nave.
const passage = track([
  [lowerDeck-.4,orbitRooms(lowerDeck-.4)],
  [lowerDeck,orbitRooms(lowerDeck)],
  [355.32,[26.42,90.19,-8.94],-.4,18.54,-.62,42.9,18.7,.065],
  [355.92,[18.12,95.03,-6.13],5.45,18.48,-2,49.76,12.2,.061],
  [356.45,[11.95,96.54,-4.04],16.42,18.1,-3,55.8,9.6,.061],
  [356.94,[7.86,96.08,-2.66],31.62,16.3,-2.1,60.8,11.2,.063],
  [357.57,[4.31,93.61,-1.46],54.11,11.28,1.55,64.7,18.5,.069],
  [join,[1.71,86.83,-.57],77.52,3.82,5.6,67.4,42,.078],
  [358.94,[.68,68.36,-.26],87.13,1.1,7.24,64.7,54,.084],
  [359.74,[.19,40.74,-.22],89.64,.53,6.3,54.39,34,.091],
  [360.63,[.05,22.31,-.34],89.92,1.18,4.35,45.11,19,.096],
  [361.56,[.38,13.19,-.88],88.3,4.9,1.43,39.24,11.5,.1],
  [362.69,[.89,8.21,-1.19],83.31,10.14,-1.66,34.98,7.22,.104],
  [363.74,[1.08,6.39,-1.01],80.84,10.92,-3.1,33.34,5.66,.109],
  [handover,[1.15,5.92,-.92],79.5,11,-3.84,32.86,5.27,.11]
]);

function travel(time) {
  if (time <= 347.26) return approach(time);
  if (time >= lowerDeck) return passage(time);
  const circle = orbitRooms(time);
  if (time >= 347.64) return circle;
  const mix = fade(347.26,347.64,time);
  return approach(time).map((v,i) => between(v,circle[i],mix));
}

// A cubic B-spline in film time carries velocity and acceleration through
// the marks, including pitch and focus. No history, even on a reverse seek.
function glide(time) {
  const t = time*4, i = Math.floor(t), u = t-i, v = 1-u;
  const a = travel((i-1)/4), b = travel(i/4), c = travel((i+1)/4), d = travel((i+2)/4);
  return b.map((centre,k) => (v**3*a[k] + (4-6*u*u+3*u**3)*centre +
    (4-6*v*v+3*v**3)*c[k] + u**3*d[k])/6);
}

export function glassPassage(camera) {
  const rig = new T.Object3D();
  return time => {
    const weight = fade(331.3,332.2,time)*(1-fade(363.4,handover,time));
    if (!weight) return;
    const [x,y,z,pan,tilt,roll,field,focus,aperture] = glide(time);
    rig.position.set(x,y,z);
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
