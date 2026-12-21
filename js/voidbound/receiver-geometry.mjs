import { eyelid } from './crew-geometry.mjs';

// Measurements in the right-hand 920 pixels of the 1672 × 941 close-ups.
// Eye and mouth cross sections give X, upper margin and lower margin. The
// contours for the skeleton instead give Y and two lateral bounds.
const captain = {
  sockets: [
    [[252,245,245],[260,235,248],[269,232,251],[279,230,249],[290,231,245],[300,235,241],[309,239,239]],
    [[362,225,225],[369,213,223],[378,205,222],[388,203,220],[399,202,217],[411,201,211],[425,202,202]],
  ],
  mouth: [[324,380,380],[337,373,376],[351,370,374],[364,370,373],[381,366,369],[403,363,366],[423,362,362]],
  chest: [[393,281,853],[424,268,863],[466,155,914],[530,12,942],[660,-48,933],[730,60,917]],
  ribs:[469,604,67], shoulder:[796,462,81], elbow:[861,681,303],
  center:[424,216,238,274,213], nose:[308,388,327,24], tipOfNose:[345,300], chin:[374,428],
  neck:[469,340,94], joint:[499,250,112],
  wrist:[666,485,226], tip:[574,224,192], size:1,
};
const engineer = {
  sockets: [
    [[343,236,236],[352,230,237],[360,225,236],[366,224,235],[373,225,234],[382,231,231]],
    [[423,224,224],[431,215,221],[440,209,221],[447,207,219],[454,209,216],[461,213,213]],
  ],
  // Trace the lips outside both rows of teeth. Even a single exposed
  // texel of enamel becomes a white line when the two margins meet.
  mouth: [[392,316,316],[400,314,317],[405,310.5,317.5],[410,308,318],[417,305.5,318.5],
    [423,304.5,318],[430,303.5,316.5],[436,302,314],[441,302,311],
    [446,302.5,308],[451,303,305.5],[455,303,303]],
  chest:[[246,301,476],[287,278,615],[350,211,657],[462,131,747],[585,125,777],[676,126,739]],
  // The elbow sits below the rolled cuff and closer to us than the
  // wrist. Locating the hinge in the visible forearm shortens that bone.
  ribs:[428,532,67], shoulder:[246,362,130], elbow:[184,617,305],
  upper:[[309,188,281],[376,172,271],[498,122,239],[560,107,252],[615,125,241],[670,131,213]],
  brace:{
    shoulder:[604,339,83], elbow:[708,513,182], wrist:[764,643,278],
    outline:[[258,565,601],[319,563,677],[410,576,737],[505,606,801],[580,660,827],[649,721,820]],
  },
  center:[371,196,149,193,152], nose:[385,441,285,12], tipOfNose:[420,271], chin:[425,346],
  // Pivot between the ears. The receiver is near the side of the
  // skull, leaving a short lever from that pivot to her finger.
  neck:[366,263,94], joint:[317,256,101],
  wrist:[271,439,184], tip:[333,318,178], size:.69,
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

// Volumes along the viewing ray. The mandible, mastoids, zygomatic arches,
// brow and nasal cartilage have different lever arms from the neck pivot.
function headDepth(actor, x, y, span, lash) {
  const [cx,cy,rx,ry,depth] = actor.center;
  const k = actor.size;
  function volume(x0,y0,w,h) {
    return Math.exp(-(((x-x0)/w)**2+((y-y0)/h)**2));
  }
  const cranium = 1-((x-cx)/rx)**2-((y-cy)/ry)**2;
  // A soft rim avoids the abrupt change of slope at an ellipsoid's
  // silhouette. The swept hair sits on a broader shell above that rim.
  const radius = .5*(cranium+Math.hypot(cranium,.13));
  let facial = depth*Math.sqrt(.12+.88*radius);
  // Match the shallower relief of the portrait meshes. A narrow depth
  // spike here stretches the far nostril sideways on a three-quarter turn.
  const [nx,ny]=actor.tipOfNose;
  facial += 29*k*volume(nx,ny,42*k,31*k)+20*k*volume(nx,ny-34*k,32*k,59*k);
  facial += 62*k*volume(...actor.chin,104*k,74*k);
  const oralX = (actor.mouth[0][0]+actor.mouth.at(-1)[0])/2;
  facial += 47*k*volume(oralX,ny+68*k,73*k,54*k);
  facial += 8*k*volume(oralX,ny+61*k,39*k,12*k);
  for (const socket of actor.sockets) {
    const [sx,sy] = socket[Math.floor(socket.length/2)];
    facial += 23*k*volume(sx,sy-36*k,54*k,20*k)-12*k*volume(sx,sy,40*k,21*k);
    facial += 22*k*volume(sx,sy+60*k,68*k,49*k);
  }
  facial += span*.24*Math.exp(-((lash-6)**2/99));
  const crown = 1-smooth((y-92)/95);
  const temples = smooth((Math.abs(x-cx)-.53*rx)/(.37*rx))*(1-smooth((y-224)/110));
  const hair = Math.max(crown,temples);
  const shell = depth*(.81+.15*volume(cx,cy-58,1.17*rx,1.4*ry));
  facial += hair*(shell-facial);
  const plane = depth*(1.06+.11*(actor===captain ? 1 : -1)*(x-cx)/rx);
  facial += .66*(1-hair)*(plane-facial);
  // The earpiece and the stem behind the index finger sit in the
  // microphone's plane. Preserve the relief of the cheek beside it.
  const bud=actor===captain ? volume(569,231,33,51)
    : Math.max(volume(294,267,31,48),volume(319,311,19,24));
  return facial+(actor.tip[2]-facial)*smooth(bud*2);
}

// One independent grid per surface. The body includes the upper sleeves
// and the planted arm. The forearm passes in front of the body, never
// sharing a triangle with the uniform or the face.
function torso(actor,x,y) {
  const [cx]=actor.center;
  const chest=boneWeight(actor.chest,x,y,59);
  const upper=actor.upper ? boneWeight(actor.upper,x,y,51) : 0;
  const brace=actor.brace ? boneWeight(actor.brace.outline,x,y,51) : 0;
  const depth=83+39*Math.exp(-(((x-cx)/286)**2+((y-501)/177)**2));
  let z=depth+brace*(83+195*smooth((y-339)/304)-depth);
  if (actor.upper) {
    const [,sy,sz]=actor.shoulder, [,ey,ez]=actor.elbow;
    const sleeve=sz+(ez-sz)*smooth((y-sy)/(ey-sy));
    z+=upper*(sleeve-z);
  }
  return [x,y,z,5,chest,upper,brace,smooth((y-469)/77)];
}

function grip(actor,x,y) {
  const [wx,wy,wz]=actor.wrist;
  const [,ey,ez]=actor.elbow;
  const forearm=smooth((y-wy+31+(actor===captain ? .56 : -.28)*(x-wx))/62);
  const handDepth=actor.tip[2]+(wz-actor.tip[2])*smooth((y-actor.tip[1])/(wy-actor.tip[1]));
  const armDepth=wz+(ez-wz)*smooth((y-wy)/(ey-wy));
  return [x,y,handDepth+(armDepth-handDepth)*forearm,6,forearm];
}

export const receiverStride = 17;

// Concentrate samples along the lash line and the two wet margins.
// Otherwise one coarse triangle spans the moving fold and the fixed brow.
function bandPosition(band, v) {
  if (band===0) return 1-(1-v)**1.65;
  if (band===2) return v*(.33+.67*v*(3-2*v));
  if (band===4) return v**1.6;
  return v;
}

export function receiverMesh(scene) {
  const actor = scene === 'signal' ? captain : engineer;
  const points = new Float32Array(65535*receiverStride);
  const indices = new Uint16Array(65535*6);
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

  const steps=[38,15,34,7,38];
  const stride=steps.reduce((sum,n)=>sum+n+1,0);
  const left=actor.mouth[0][0], right=actor.mouth.at(-1)[0];
  // Extend the crown beyond the viewport. Cropping is the camera's
  // responsibility. The hair is never pinned against the top edge.
  for (let x=92;x<=730;x+=x<180||x>=510 ? 5 : x>=240&&x<475 ? 1.5 : 4) {
    const [lash,sill,span,offset,closing]=eyelid(actor.sockets,x);
    const a=interpolate(actor.mouth,x,1), b=interpolate(actor.mouth,x,2);
    const eyeDepth=headDepth(actor,x,(lash+sill)/2,span,span/2);
    const lipDepth=headDepth(actor,x,a+.44*(b-a),0,0);
    const rows=[-32,lash,sill,a,b,506];
    for (const [band,n] of steps.entries()) {
      for (let j=0;j<=n;j++) {
        const v=j/n;
        const y=rows[band]+(rows[band+1]-rows[band])*bandPosition(band,v);
        const z=headDepth(actor,x,y,span,y-lash);
        const socket=smooth(span/4)*smooth(1-Math.max(0,lash-y,y-sill)/14);
        const oral=smooth((b-a)/2)*smooth(1-Math.max(0,a-y,y-b)/16);
        const depth=z+(eyeDepth-z)*socket+(lipDepth-z)*oral;
        add([x,y,depth,band,0,0,0,0,
          y-lash,span,offset,v, y-a,2*(x-left)/(right-left)-1,b-a,0,closing],stride,j && x>92);
      }
    }
  }

  if (actor === captain) grid(grip,492,940,196,756,7);
  else {
    grid(grip,110,365,282,690,6);
    grid((a,x,y) => [x,y,a.tip[2],7],282,414,302,368,6);
  }
  return {actor, points:points.subarray(0,vertex*receiverStride), indices:indices.subarray(0,index)};
}
