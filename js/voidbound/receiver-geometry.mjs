import { earpiece } from '../face-engine/attachments.mjs';
import { headFor } from './portrait-heads.mjs';
import { microphone } from './headset.mjs';
import { sight } from '../face-engine/head.mjs';
import { assembleHead } from '../face-engine/skeleton.mjs';
import { eyelid } from '../face-engine/geometry.mjs';
import { neckAxes } from '../face-engine/neck.mjs';
import { skullJoints } from '../face-engine/pose-units.mjs';
import data from './head-data.mjs';
import { camera } from './receiver-rig.mjs';
import { surfaces } from './receiver-surfaces.mjs';

// The joints of the neck and the axes of the skull, from the head that was
// fitted to this photograph.
function neckOf(view) {
  const { axes }=data.cameras[view], seen=sight(data.cameras[view]);
  const at=point => camera(seen(point));
  return { base:at(skullJoints.base), atlas:at(skullJoints.atlas), ...neckAxes(axes) };
}

// Measurements in the right-hand 920 pixels of the 1672 × 941 close-ups.
// Eye and mouth cross sections give X, upper margin and lower margin. The
// contours for the skeleton instead give Y and two lateral bounds.
const captain = {
  receiver:{center:[568,236,146],radii:[17,32,14],angle:.39},
  sockets: [
    [[252,245,245],[260,235,248],[269,232,251],[279,230,249],[290,231,245],[300,235,241],[309,239,239]],
    [[362,225,225],[369,213,223],[378,205,222],[388,203,220],[399,202,217],[411,201,211],[425,202,202]],
  ],
  mouth: [[324,380,380],[337,373,376],[351,370,374],[364,370,373],[381,366,369],[403,363,366],[423,362,362]],
  chest: [[393,281,853],[424,268,863],[466,155,914],[530,12,942],[660,-48,933],[730,60,917]],
  throat: [[286,474,580],[352,406,574],[417,402,566],[473,477,545],[505,500,517]],
  ribs:[469,604,67], shoulder:[796,462,81], elbow:[861,681,303],
  center:[424,216,238,274,213], nose:[308,388,327,24], tipOfNose:[345,300], chin:[374,428],
  neck:neckOf('signal'),
  wrist:[666,485,226], tip:[574,224,158], size:1,
};
const engineer = {
  // The cup sits on her ear, so it lies as deep in the picture as the ear.
  receiver:{center:[291,268,72],radii:[31,52,33],angle:-.38},
  sockets: [
    [[343,236,236],[352,230,237],[360,225,236],[366,224,235],[373,225,234],[382,231,231]],
    // Follow the lower waterline around the tear duct. Following the
    // iris here would put a kink in the closed lid beside the nose.
    [[423,224,224],[431,215,223.3],[440,209,221.8],[447,207,219.8],[454,209,216.8],[461,213,213]],
  ],
  // Trace the lips outside both rows of teeth. Even a single exposed
  // texel of enamel becomes a white line when the two margins meet.
  mouth: [[392,316,316],[400,314,317],[405,310.5,317.5],[410,308,318],[417,305.5,318.5],
    [423,304.5,318],[430,303.5,316.5],[436,302,314],[441,302,311],
    [446,302.5,308],[451,303,305.5],[455,303,303]],
  chest:[[246,301,476],[287,278,615],[350,211,657],[462,131,747],[585,125,777],[676,126,739]],
  throat:[[263,355,467],[320,357,473],[359,378,466],[391,416,437]],
  // The elbow sits below the rolled cuff and closer to us than the
  // wrist. Locating the hinge in the visible forearm shortens that bone.
  ribs:[428,532,67], shoulder:[246,362,130], elbow:[184,617,305],
  upper:[[309,188,281],[376,172,274],[440,145,284],[498,125,290],[560,105,290],[600,95,286],[640,92,266],
    [690,92,240],[760,92,240]],
  brace:{
    shoulder:[604,339,83], elbow:[708,513,182], wrist:[764,643,278],
    outline:[[258,565,601],[319,563,677],[410,576,737],[505,606,801],[580,660,827],[649,721,820]],
  },
  center:[371,196,149,193,152], nose:[385,441,285,12], tipOfNose:[420,271], chin:[425,346],
  neck:neckOf('blackout'), collar:[413,384,112,74], hips:[440,812,50],
  // How deep the edge of the far cheek lies at each height.
  cheekEdge:[[190,72],[212,92],[224,110],[238,121],[256,121],[270,108],[290,90]],
  wrist:[271,439,152], tip:[333,318,121], size:.69,
};

function interpolate(points, x, column) {
  let i = 0;
  while (i < points.length - 1 && points[i + 1][0] <= x) i++;
  if (i === points.length - 1 || x <= points[i][0]) return points[i][column];
  const a = points[i], b = points[i + 1];
  return a[column] + (b[column] - a[column]) * (x - a[0]) / (b[0] - a[0]);
}

function smooth(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

function boneWeight(contour, x, y, feather) {
  const left = interpolate(contour,y,1), right = interpolate(contour,y,2);
  const distance = Math.min(x-left,right-x,y-contour[0][0],contour.at(-1)[0]-y);
  return smooth(.63 + distance/feather);
}

// How far out a point lies in an ellipse [x, y, radii], 1 on its rim.
const within = ([cx,cy,rx,ry],x,y) => Math.hypot((x-cx)/rx,(y-cy)/ry);

// Round the sleeve and forearm about the line of each bone. The surface
// meets the joint plane at either end so the wrist and elbow stay seated.
function limb(x,y,from,to,radius) {
  const dx=to[0]-from[0], dy=to[1]-from[1];
  const t=Math.min(1,Math.max(0,((x-from[0])*dx+(y-from[1])*dy)/(dx*dx+dy*dy)));
  const r2=((x-from[0]-t*dx)**2+(y-from[1]-t*dy)**2)/(radius*radius);
  return from[2]+(to[2]-from[2])*t+
    radius*Math.sqrt(Math.max(0,1-r2))*smooth(4*t)*smooth(4-4*t);
}

// One independent grid per surface. The body includes the upper sleeves
// and the planted arm. The forearm passes in front of the body, never
// sharing a triangle with the uniform or the face.
function torso(actor,x,y) {
  const [cx]=actor.center;
  const chest=boneWeight(actor.chest,x,y,59);
  const upper=actor.upper ? boneWeight(actor.upper,x,y,51) : 0;
  const brace=actor.brace ? boneWeight(actor.brace.outline,x,y,51) : 0;
  // Exposed neck follows the base of the skull and progressively
  // transfers to the chest at the collar. It never inherits speech.
  const throat=actor.throat;
  const drop=(y-throat[0][0])/(throat.at(-1)[0]-throat[0][0]);
  const neck=boneWeight(throat,x,y,38*actor.size)*(1-smooth((drop-.25)/.75));
  const depth=83+39*Math.exp(-(((x-cx)/286)**2+((y-501)/177)**2));
  let z=depth;
  if (actor.upper) {
    const {shoulder,elbow,wrist}=actor.brace;
    const biceps=limb(x,y,shoulder,elbow,79);
    const forearm=limb(x,y,elbow,wrist,57);
    z+=brace*(biceps+(forearm-biceps)*smooth((y-469)/77)-z);
    z+=upper*(limb(x,y,actor.shoulder,actor.elbow,63)-z);
  }
  // The turtleneck and the collar around it go with the foot of the neck.
  const collar=actor.collar ? smooth(1.45*(1-within(actor.collar,x,y))) : 0;
  return [x,y,z,5,chest,upper,brace,smooth((y-469)/77),neck,collar];
}

function grip(actor,x,y) {
  const [wx,wy]=actor.wrist;
  const forearm=smooth((y-wy+31+(actor===captain ? .56 : -.28)*(x-wx))/62);
  const handDepth=limb(x,y,actor.tip,actor.wrist,32*actor.size);
  const armDepth=limb(x,y,actor.wrist,actor.elbow,65*actor.size);
  return [x,y,handDepth+(armDepth-handDepth)*forearm,6,forearm];
}

export const receiverStride = 21;

export const receiverMeasurements = scene => scene === 'signal' ? captain : engineer;

export function receiverMesh(scene,compact=false) {
  const actor = receiverMeasurements(scene), { cheek } = surfaces(scene);
  const head=headFor(scene).geometry(compact);
  const capacity=head.positions.length/3+head.layers.reduce((n,m)=>n+m.vertices.length/4,0)+26000;
  const points = new Float32Array(capacity*receiverStride);
  const indices = new Uint32Array(capacity*6);
  let vertex=0, index=0;
  function add(data, stride, connect) {
    const i=vertex++;
    points.set(data,i*receiverStride);
    if (connect) {
      indices.set([i-stride-1,i-stride,i,i-stride-1,i,i-1],index);
      index+=6;
    }
  }
  function grid(surface,x0,x1,y0,y1,step) {
    const stride=Math.floor((y1-y0)/step)+1;
    for (let x=x0;x<=x1;x+=step) {
      for (let y=y0;y<=y1;y+=step) add(surface(actor,x,y),stride,x>x0 && y>y0);
    }
  }
  grid(torso,-80,920,-20,760,10);

  const left=actor.mouth[0][0], right=actor.mouth.at(-1)[0];
  function measure(feature,t) {
    const loop=feature===2 ? actor.mouth : actor.sockets[feature];
    const x=loop[0][0]+t*(loop.at(-1)[0]-loop[0][0]);
    return feature===2 ? [x,interpolate(loop,x,1),interpolate(loop,x,2)]
      : [x,...eyelid(actor.sockets,x).slice(0,2)];
  }
  // The ear on the far side lies behind the jaw. The photograph shows the jaw
  // there, so this ear has no picture of its own. In millimetres of the skull,
  // its front edge is 9 behind the middle.
  const behindTheJaw=(X,Y,Z) => X*head.axes[2]<0 && Y>0 && Z<-9;
  const start=vertex;
  const skin=assembleHead(head,measure,compact,(x,y,z,band,v,X,Y,Z,skull,front,jaw)=>{
    if (band===8) {
      // Hair that hangs beside the far cheek is as deep as the edge of the
      // cheek and does not swing. Otherwise a turn of the head would open a gap
      // between them.
      if (cheek) {
        const beside=smooth(1.4-Math.abs(x-cheek[0])/14)*smooth((y-actor.cheekEdge[0][0])/20);
        z+=beside*(interpolate(actor.cheekEdge,y,1)-z);
        v*=1-beside;
      }
      add([x,y,z,band,skull,0,0,0,0,0,0,v]);
      return vertex-1-start;
    }
    const [lash,sill,span,offset,closing]=eyelid(actor.sockets,x);
    const a=interpolate(actor.mouth,x,1), b=interpolate(actor.mouth,x,2);
    if (band===undefined) {
      band=y<(lash+sill)*.5?0:y<(a+b)*.5?2:4;
      v=band===0?1-(lash-y)/300:band===2?(y-sill)/Math.max(1,a-sill):0;
    } else if (band===0) v=1;
    add([x,y,z,band,skull,front,behindTheJaw(X,Y,Z) ? 1 : 0,0,y-lash,span,offset,v,
      y-a,2*(x-left)/(right-left)-1,b-a,0,closing,X,Y,Z,jaw]);
    return vertex-1-start;
  });
  const hairCount=head.layers.reduce((n,m)=>n+m.indices.length,0);
  const opaque=skin.length-hairCount;
  for (let i=0;i<opaque;i++) indices[index++]=start+skin[i];
  earpiece(add,actor.receiver);
  if (actor === captain) grid(grip,492,940,196,756,7);
  else {
    grid(grip,110,365,282,690,6);
    microphone(add);
  }
  for (let i=opaque;i<skin.length;i++) indices[index++]=start+skin[i];
  return {actor,hairCount, axes:head.axes, points:points.subarray(0,vertex*receiverStride), indices:indices.subarray(0,index)};
}
