// Local window coordinates are centred on the observatory axis. +Z faces
// out to sea. The same track runs on the recorder and in the live lens.
import * as T from '/three/three.module.js';
import {ease,look,way} from './draft-kit.mjs';

export const bearing=-2*Math.PI/3;
export function radial(p) {
  const c=Math.cos(bearing),s=Math.sin(bearing);
  return [c*p[0]+s*p[2],p[1],c*p[2]-s*p[0]];
}

// A continuous rail along the curved window. The camera stays with the
// shared lamp between the two parts, pulling back as the three grow up.
const company=way(
  [26.44,-1.79,1.43,16.02, .02,.52,8.58, 36.5,.34],
  [31.30,-1.45,.41,14.02, .04,.38,8.58, 36.5,.34],
  [37.42,-1.21,-.06,13.15, -.08,.39,8.55, 36.5,.38],
  [40.21,-1.17,.29,12.13, -.55,.43,8.65, 36.5,.39],
  [42.58,-.91,.46,11.76, -.46,.57,8.54, 36.5,.34],
  [43.91,-.49,.72,11.93, -.32,.65,8.52, 36.5,.29],
  [45.76,.48,1.06,11.86, .63,1.27,8.62, 36.5,.29],
  [46.93,.89,1.05,11.95, .71,1.14,8.63, 36.5,.28],
  [49.39,.53,-.19,11.17, -.01,.061,8.69, 36.5,.29],
  [50.84,.46,-.27,11.83, .06,.12,8.83, 36.5,.29],
  [52.93,.31,.08,13.48, .024,.37,8.58, 36.5,.32],
  [56.63,-.33,.34,15.44, .07,.42,8.69, 36.5,.28],
  [60.49,-1.29,.70,13.77, -1.64,.72,8.64, 36.5,.29],
  [64.21,-2.76,.63,12.92, -1.68,.63,8.75, 36.5,.27],
  [66.65,-2.67,.42,13.34, -1.34,.47,8.56, 36.5,.27],
  [69.27,-1.27,1.16,14.16, -.16,1.209,8.46, 36.5,.26],
  [71.29,-.18,1.24,14.39, .21,1.152,8.40, 36.5,.26],
  [74.42,.89,1.37,14.413, .62,1.36,8.45, 36.5,.27],
  [76.88,1.62,.82,13.64, 1.42,.79,8.76, 36.5,.26],
  [79.62,2.27,.43,12.97, 1.79,.52,8.84, 36.5,.27],
  [83.31,2.57,-.14,12.74, 1.61,.33,8.85, 36.5,.28],
  // Let the Skeptic sink away under the lamp and the Listener come round,
  // then draw closer to the three without a rest until the cut, near enough to read their faces.
  [85.41,2.31,.10,13.42, 1.08,.58,8.75, 36.5,.27],
  [87.83,1.86,.42,14.45, .33,.62,8.71, 36.5,.28],
  [90.40,1.42,.20,14.25, .14,.12,8.80, 36.5,.28],
  [94.95,.80,.30,13.60, .12,.12,8.85, 36.5,.28]);
const tracks={
  'signs':way(
    [-1,-.81,-1.22,8.99, -.408,-1.48,7.15, 33,.186],
    [3.52,-.194,-1.39,8.91, -.321,-1.49,7.13, 32.8,.185]),
  'lamp':way(
    [-.63,-3.69,-2.5,13.08, -2.38,-2.22,9.01, 40.4,.27],
    [2.66,-1.97,-1.55,11.97, -.85,-1.63,8.53, 39.1,.29],
    [4.71,.1,-.4,10.76, .24,-1.264,7.81, 36.1,.19],
    [6.13,.74,-.47,10.44, .36,-1.253,7.77, 35.7,.17],
    [9.57,1.4,-.88,11.67, .21,-1.14,7.91, 37.8,.23]),
  'lit window':way(
    [-1,-6.07,-3.06,53.38, 2.77,-2.4,7.04, 38.8,.0],
    [7,-7.37,-2.57,58.6, 2.97,-2.47,7.02, 38.9,.0]),
  'old window':way(
    [-.4,-1.43,-.31,12.71, -.09,-1.14,7.22, 38,.17],
    [3.42,-.83,-.75,10.89, .04,-1.25,7.22, 35.66,.195],
    [7.95,-.313,-1.113,9.75, -.04,-1.351,7.25, 32.1,.162],
    [12.7,-.236,-1.154,9.68, -.037,-1.359,7.25, 32,.159])
};

const second={
  'signs':[.48,-1.07,8.96,-.31,-1.48,7.16,31,.135],
  'lamp':[1.71,-1.31,9.83,.36,-1.2,7.57,37.8,.123],
  'lit window':[9.81,2.21,44.7,-1.23,-.77,7.65,34.75,0],
  'old window':[1.4,-1.16,9.42,.15,-1.32,7.3,34.4,.17]
};

export function dolly(camera,frame,alternate) {
  const {name,seconds:s,progress}=frame;
  const together=name==='three children'||name==='grown up';
  const a=together?company(frame.time):alternate?second[name].slice():tracks[name](s);
  if(alternate&&together){
    // The alternate eye stays on the same side of the conversation.
    a[0]-=1.56;
    a[1]+=.29;
    a[2]-=.18;
  }else if(alternate)a[0]+=(ease(0,1,progress)-.5)*.215;
  const [x,y,z,ax,ay,az,fov,aperture]=a;
  look(camera,radial([x,y,z]),radial([ax,ay,az]),{fov,aperture});
  camera.updateProjectionMatrix();
}
