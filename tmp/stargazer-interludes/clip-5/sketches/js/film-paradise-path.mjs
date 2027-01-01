// The reef and the surface use different origins. Carry one 36 mm camera
// between the two local frames, with the entrance pupil at the mean surface.
// Heading is measured from -Z towards +X. A positive pitch looks up.
import {look} from './film-optics.mjs';
import {track,pulse,fade,between} from './film-architect-camera.mjs';

const radians=Math.PI/180;
const west=22.25*radians;
const c=Math.cos(west),s=Math.sin(west);
export const descent={clouds:177.96,contact:178.86,submerged:179.33};
export const reefLevel=3.83;
const reefPort=[1.31,reefLevel,1.65];
const seaPort=[.03,0,2.70];

// Convert a sky bearing into the coordinates of the channel.
export function reefBearing(ray){
  const {x,z}=ray;
  return ray.set(c*x+s*z,ray.y,c*z-s*x);
}

// Keys are film second, XYZ, heading, pitch, roll (degrees), field of
// view, distance and iris. Use the same basis for interpolation even while
// only one of the lenses can see. The long axial drift begins in the dive.
function fromReef([t,x,y,z,yaw,...rest]){
  const a=x-reefPort[0],b=z-reefPort[2];
  return [t,seaPort[0]+c*a-s*b,y-reefPort[1],seaPort[2]+s*a+c*b,yaw+west/radians,...rest];
}

// Once level the bearing is set by the focal length. Keep the position
// of the distant horizon at 61.4 percent of picture height.
const levelAngle=fov=>Math.atan(.228*Math.tan(.5*fov*radians))/radians;
const levelKey=(t,x,y,z,heading,fov,focus)=>[t,x,y,z,heading,levelAngle(fov),0,fov,focus,0];

const through=track([
  ...[
    // Aim down the sand channel. Shed altitude before levelling into
    // the reef so its two banks grow apart as the cloud breaks.
    [descent.clouds,-2.18,40.3,13.81, 7.3,-84.5,-1.93,53.38,40.5,0],
    [178.24,-1.02,15.48,10.51, 6.4,-71.2,-1.93,53.46,16.3,0],
    [178.45,-.72,8.35,8.18,   6.1,-58.6,-2.85,54.68,9.8,0],
    [178.66,-.53,5.31,6.67,   5.4,-44.9,-3.87,56.72,7.2,0],
    [descent.contact,-.41,reefLevel,5.83, 3.8,-31.7,-4.46,58.96,5.74,.01],
    [179.12,-.31,2.36,5.17,   .6,-16.8,-4.22,60.79,4.18,.03],
    [179.46,-.13,1.48,4.79, -5.4,-4.61,-3.54,61.61,3.64,.05],
    [179.96,.31,1.016,4.52,-11.4,3.15,-1.78,61.5,3.64,.091],
    [180.57,.53,.82,3.84,-15.34,4.53,.51,58,2.47,.128],
    [181.26,.582,.952,3.02,-16.2,5.17,1.39,51.6,1.82,.134],
    [181.52,.61,1.018,2.88,-13.89,4.63,1.55,50,1.47,.135],
    [182.28,.91,1.23,2.991,-7.54,7.17,1.32,54.5,1.35,.074],
    [182.52,1.028,1.48,2.89,-6.31,8.37,.15,55.74,1.62,.044],
    [182.93,1.213,2.69,2.23,-17.8,17.25,-1.53,53.72,2.53,0],
    [183.26,...reefPort,-20.84,12.1,-1.26,49.12,4.28,0],
  ].map(fromReef),
  // Follow the fish out of the channel. The crane settles once, with a
  // continuous shallow glide into the bay. The pitch column carries the
  // last wet bearing until the horizon takes over below.
  [183.57,.19,.36,2.33, .73,7.87,-.72,45.04,9.61,0],
  levelKey(184.43,.354,.51,1.93,-.53,43.61,34),
  levelKey(186.08,.52,.568,1.56,-3.41,45.86,104),
  levelKey(187.55,.42,.571,1.37,-5.31,49.37,104),
  levelKey(189.24,.149,.572,1.198,-6.09,53.82,104),
  levelKey(190.79,-.147,.572,1.056,-6.46,54.27,13.5),
  levelKey(192.68,-.136,.572,.661,-2.28,47.41,4.29),
  levelKey(193.35,.104,.572,.613,1.86,47.65,4.04),
  levelKey(194.91,.51,.572,.72,6.21,52.62,5.35),
  levelKey(196.6,.788,.572,.81,7.42,55.71,12.1),
  levelKey(199.88,1.024,.572,.92,7.15,58.32,80)
]);

// Feather changes in the operator's angular speed over the keys. Symmetric
// sampling preserves event times and allows arbitrary seeks. Keep the
// physical station and focus marks, especially at the split port.
const weights=[1,6,15,20,15,6,1];
function bearing(time){
  const lens=through(time);
  const spread=(.082+.115*fade(183.8,185,time))*fade(descent.clouds,178.42,time);
  const samples=weights.map((_,i)=>through(time+(i-3)*spread));
  for(const k of [3,4,5,6]){
    lens[k]=weights.reduce((sum,w,i)=>sum+w*samples[i][k],0)/64;
  }
  // Both sides of the glass see this correction in their shared frame.
  const settle=fade(183.04,183.78,time);
  lens[4]=between(lens[4],levelAngle(lens[6]),settle);
  lens[5]*=1-settle;
  return lens;
}

// Only the upward crossing uses two lenses at the split port. The
// descending lens passes through the surface on a single track.
const above=z=>.5*(z+Math.hypot(z,.089));
export function bayView(camera,time,air=false,seat){
  let [x,y,z,heading,pitch,roll,fov,focus,aperture]=bearing(time);
  let yaw=radians*heading;
  if(air){
    y=.058+above(y-.058);
    // Preserve the set's optional second view as a change of station.
    const [ex,ey,ez]=seat.eye,[ax,ay,az]=seat.aim;
    const turn=Math.atan2(ax-ex,ez-az)+.00662242;
    const lift=Math.atan2(ay-ey,Math.hypot(ax-ex,az-ez))-.1111738;
    x+=ex-.11;
    y+=ey-.76;
    z+=ez-1.28;
    yaw+=turn;
    pitch+=lift/radians;
    fov+=seat.lens.fov-59;
  } else {
    const a=x-seaPort[0],b=z-seaPort[2];
    x=reefPort[0]+c*a+s*b;
    z=reefPort[2]-s*a+c*b;
    y=reefLevel+between(y,-.061-above(-y-.061),fade(179.04,179.46,time));
    yaw-=west;
  }
  const up=pitch*radians;
  const aim=[x+Math.sin(yaw)*Math.cos(up),y+Math.sin(up),z-Math.cos(yaw)*Math.cos(up)];
  look(camera,[x,y,z],aim,{roll:roll*radians,fov,focus,aperture});
}

// Seat the focal plane just inside the copper fish's cornea on the pass.
export function reefView(reef,time){
  const {camera,eye}=reef;
  bayView(camera,time);
  const follow=pulse(179.94,180.93,182.36,182.93,time);
  const depth=-eye.clone().applyMatrix4(camera.matrixWorldInverse).z;
  camera.userData.focus+=follow*(Math.max(.7,depth+.026)-camera.userData.focus);
  camera.userData.aperture*=1-.17*follow;
}
