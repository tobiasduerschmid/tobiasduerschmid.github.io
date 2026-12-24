import { bindHead, project } from '../face-engine/head.mjs';
import { skinBinding } from '../face-engine/skin-binding.mjs';
import { eyelid } from '../face-engine/geometry.mjs';
import { margins } from './head-loops.mjs';
import data from './head-data.mjs';
import { eyes as traced, heightAt } from './young-sophia-eyes.mjs';

// Separate age sculpt on the Ko topology. Shorter lower face, wider
// cheekbones, shallower profile and taller cranium in neutral millimetres.
function childhood(p, i) {
  p[i] *= 1.035;
  p[i+1] *= p[i+1] > 0 ? .89 : 1.06;
  p[i+2] *= .937;
}

// 25 sites fitted against wonder.webp with the same local landmark
// calibration as the adult cast. The last two columns are lens residuals.
const lens = {
  origin: [997.6799,381.9932,-2.9335],
  axes: [2.626632,0.230892,1.064777,-0.61195,2.611926,0.943197,-1.370789,-1.141618,2.272026],
  radius: 22,
  guides: [
    [-46.87853, -20.4225, 57.07204, -32.57319, 35.0749],
    [-18.47334, -16.21993, 62.29693, -32.27718, 6.51731],
    [-34.03141, -27.19485, 66.90022, -19.37013, 48.95114],
    [-34.68623, -11.88408, 64.75866, 64.58449, -67.71245],
    [46.62223, -20.27952, 57.46531, -6.82228, 24.36977],
    [18.23518, -16.27023, 62.42058, 8.55158, 19.45077],
    [33.85033, -27.25631, 67.10067, -54.95163, 56.99573],
    [34.567, -12.01542, 64.93692, 12.02504, -72.95625],
    [39.18208, -42.31638, 67.80203, 37.16293, -36.16245],
    [-39.68168, -42.13652, 68.03847, 40.49828, -23.45074],
    [-13.55862, -39.82182, 72.50516, -8.80016, -5.39834],
    [13.37446, -39.89459, 72.62257, 6.75363, -12.3454],
    [0.01458, -9.28309, 76.03722, 16.32805, -37.10414],
    [-0.08799, 14.59586, 90.89466, -15.86793, -0.64127],
    [-0.24338, 24.69432, 80.88692, -32.27838, -57.93393],
    [15.53411, 17.82105, 75.96995, 1.12362, 72.42811],
    [-15.45021, 17.86627, 75.85661, -3.41851, 65.25392],
    [-26.12181, 46.69852, 66.88142, 9.37244, -8.05749],
    [26.09851, 46.29165, 66.87106, -15.05073, -17.96903],
    [0.01292, 44.06936, 78.20257, -43.61751, -88.7662],
    [0.02713, 54.33487, 82.34717, 22.29727, 68.95008],
    [0.00361, 37.45874, 84.67124, 64.40408, -0.03842],
    [0.12095, 78.21722, 71.96008, 16.37279, 66.20348],
    [-60.93541, 54.90714, 2.92503, -12.73798, -18.62612],
    [61.00028, 54.63553, 3.24118, -34.58816, 1.05137],
  ],
};

// Each eye as rows of [x, fold of the upper lid, edge of the lower lid], from
// left to right. The two lines meet in the corners.
const eyes = traced.map(({ fold,lower }) => fold.map(([x,y],i) => {
  const low = heightAt(lower,x), corner = i === 0 || i === fold.length-1;
  return corner ? [x,(y+low)/2,(y+low)/2] : [x,y,low];
}).sort((a,b) => a[0]-b[0]));

// The wet edges of her lips, traced from the left to the right corner.
const upperLip = [[817.3,427.6],[820,424.8],[824,423.5],[828,422.3],[832,419.8],[835,416.5],[838,412.7],[841,410],
  [844,408.3],[847,407.1],[850,406.3],[855,406],[860,406.3],[866,407.4],[872,407.5],[877,407.6],[882,408],
  [886,408.9],[889,410.6],[892,412.4],[896,413.5],[900,414.7],[904,416.8],[908,419.5],[911,421.6],[915,424],
  [919,427],[923,430.2],[927,432.4],[931,434],[934,435.5],[937.2,438.3]];
const lowerLip = [[817.3,427.6],[820,431],[823,433.2],[826,433.8],[829,432.6],[835,430.1],[840,429.1],[845,428.8],
  [850,428.9],[855,429.5],[860,430.4],[865,431],[870,431.4],[875,431.8],[880,432.6],[885,433.7],[890,434.9],
  [895,436.2],[900,437.6],[905,438.8],[910,440],[915,441],[920,441.8],[925,442.1],[930,441.5],[934,440.5],[937.2,438.3]];
// The opening between them as rows of [x, upper lip, lower lip].
export const mouth = [...new Set([...upperLip,...lowerLip].map(([x]) => x))].sort((a,b) => a-b)
  .map(x => [x,heightAt(upperLip,x),heightAt(lowerLip,x)]);

function margin(index, t) {
  const lip = index === 2;
  const curve = lip ? mouth : eyes[index];
  const x = curve[0][0]+t*(curve.at(-1)[0]-curve[0][0]);
  const [top,bottom] = eyelid(lip ? [mouth,mouth] : eyes,x);
  return [x,top,bottom];
}

export const anatomy = lens.axes;

// She keeps the sculpt from before the grown-up head was matched to its portrait.
const models = { ...data, models:{ hana:data.models.girl } };
function youngSophia(compact) {
  const head = bindHead(models,'hana',null,margins,childhood).geometry(compact);
  head.camera = flatterNose(head.positions,project(head.positions,lens));
  head.axes = lens.axes;
  return head;
}

// Her close-up was fitted with a flatter nose than the sculpt has. Millimetres of
// the sculpt, towards the cheeks less and less.
function flatterNose(positions, camera) {
  for (let i=0; i<positions.length; i+=3) {
    const x=positions[i], y=positions[i+1], z=positions[i+2];
    const flatter=1.2*Math.exp(-((y-11)**2/870+x*x/760))*Math.max(0,z-55);
    camera[i]-=flatter*lens.axes[6];
    camera[i+1]-=flatter*lens.axes[7];
  }
  return camera;
}

// The temple, jaw contour and crown continue beyond the exposed skin
// of the fitted face. Each section is [height, left, right, depth, radius].
const sections = [
    [0,813,1345,-25,123],[56,754,1361,-8,151],[152,690,1376,-5,177],
    [223,684,1380,-9,200],[326,686,1372,-13,201],[419,678,1345,-18,220],
    [477,690,1320,-14,215],[510,704,1294,-12,210],[526,722,1240,21,183],
    [544,753,1114,39,155],[560,775,1057,70,138],[577,849,998,94,109],
  ];

function smooth(t) {
  t=Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}

function profile(x,y) {
  let row=1;
  while (row<sections.length-1 && y>sections[row][0]) row++;
  const a=sections[row-1], b=sections[row];
  const t=(y-a[0])/(b[0]-a[0]);
  const at=i=>a[i]+(b[i]-a[i])*t;
  const u=(2*x-at(1)-at(2))/(at(2)-at(1));
  return at(3)+at(4)*Math.sqrt(Math.max(0,1-u*u));
}

// How far the skin under an eye goes along with the lower lid: 1 on its edge,
// 0 where nothing pulls any more. The skin above an eye rests in a blink.
const lidReach = { below:30, beside:18 };
function lidPull(x, y, upper, lower) {
  if (y<=(upper+lower)/2) return 0;
  const beside=Math.min(...eyes.map(loop=>Math.max(0,loop[0][0]-x,x-loop.at(-1)[0])));
  return smooth(1-beside/lidReach.beside)*Math.max(0,1-(y-lower)/lidReach.below);
}

// Where the lips meet when they close, as a share of the way down from the
// upper lip. The lower one, which hangs on the jaw, does more of the work.
export const seam = .38;
const lipReach = { above:40, below:44 };
// How far a point of the skin goes until the lips touch, in pixels down.
// The red of a lip moves as a whole. Beyond it the skin gives way.
function lipTravel(y, lip, sill) {
  const gap=sill-lip;
  return y<=(lip+sill)/2 ? seam*gap*(1-smooth((lip-y-12)/(lipReach.above-12)))
    : (seam-1)*gap*(1-smooth((y-sill-12)/(lipReach.below-12)));
}

// Pixels from a point of the skin to the border of the nearest opening. The
// skin melts away towards that border.
const farAway = 40;
function borderDistance(x, y, loops, above, below) {
  const beside=Math.min(...loops.map(loop=>Math.max(0,loop[0][0]-x,x-loop.at(-1)[0])));
  return Math.min(farAway,Math.hypot(beside,y<=(above+below)/2 ? above-y : y-below));
}
// The same around an eye, in widths of the soft edge that the skin has there.
// Above an eye it melts slowly into the lid, which has its colours. In the
// corners and beside them it must not melt at all.
const softEdge = { above:3.5, below:1.2 };
function eyeBorder(x, y, upper, lower) {
  const closed=upper===lower ? 1 : 0;
  return closed+borderDistance(x,y,eyes,upper,lower)/(y<=(upper+lower)/2 ? softEdge.above : softEdge.below);
}

// One skin from crown to chin, open at the eyes and the mouth. The mesh
// changes resolution at the borders of these openings. Both borders of an
// opening bind at the same depth, including when the head turns.
function columnAt(x, sample, put) {
  const [upper,lower]=eyelid(eyes,x);
  const [lip,sill]=eyelid([mouth,mouth],x);
  const middle=(upper+lower)/2;

  function vertex(y) {
    const distance=y-Math.max(upper,Math.min(y,lower));
    const tether=Math.exp(-((distance/(distance<0?24:32))**2));
    const neutralY=distance===0 ? middle : y+(middle-y)*tether;
    const base=profile(x,neutralY);
    const site=sample(x,neutralY);
    let z=base, Y=0, Z=0, jaw=0;
    if (site) {
      const [depth,localY,localZ,weight]=site;
      const skin=smooth((x-758)/66)*smooth((1110-x)/72)*smooth((neutralY-94)/88)
        *smooth((602-neutralY)/48)*smooth(weight/.35);
      z+=(depth-base)*skin;
      Y=localY;
      Z=localZ;
      // Keep upper teeth fixed. Extend hinge motion through the lip
      // corners into the cheek and all the way down to the silhouette.
      const cheek=smooth((Math.abs(x-875)-46)/36);
      const chin=smooth((y-lip-.58*(sill-lip))/Math.max(8,.56*(sill-lip)));
      jaw=smooth((Y-25)/39)*smooth((Z-34)/24)
        *smooth((x-718)/90)*smooth((1090-x)/85)*(cheek+(1-cheek)*chin);
    }
    // The eyes and the mouth are far apart, so one number serves both.
    const byEyes=y<faceMiddle;
    const pull=byEyes ? lidPull(x,y,upper,lower) : lipTravel(y,lip,sill);
    const border=byEyes ? eyeBorder(x,y,upper,lower) : borderDistance(x,y,[mouth],lip,sill);
    return put(x,y,z,0,pull,jaw,border,Y,Z);
  }

  return {vertex,upper,lower,lip,sill};
}

// The skin above this height belongs to the eyes, below it to the mouth.
export const faceMiddle = 340;

// Keep both corners of every opening at an exact column at either LOD.
const [far,near,lips]=[...eyes,mouth].map(loop=>[loop[0][0],loop.at(-1)[0]]);
const columns = [[670,18],[782,10],[far[0],4],[lips[0],25],[far[1],28],[lips[1],8],[near[0],34],[near[1],15],[1108,36],[1384]];
// Gives the triangles of the skin and its depth: where it borders on an eye or
// on the mouth at some x, and at any place. Whatever shows in an opening or in
// front of the skin has to lie at this depth, or the camera, which looks past
// the painting's own axis, sees them part.
export function faceGeometry(compact,put) {
  const sample=skinBinding(youngSophia(compact),margin,[744,80,1120,600]);
  const triangles=[];
  const depthAt=(x,place)=>{
    let depth;
    const column=columnAt(x,sample,(px,py,z)=>{ depth=z; });
    column.vertex(place(column));
    return depth;
  };
  let previous;
  const count=n=>compact?Math.ceil(n/2):n;
  function column(x) {
    const {vertex,upper,lower,lip,sill}=columnAt(x,sample,put);
    const row=[];
    let y=0, tip=vertex(0);
    function band(end,steps) {
      const start=y, n=count(steps);
      for (let j=1;j<=n;j++) {
        y=j===n ? end : start+(end-start)*j/n;
        const next=vertex(y), k=row.length;
        if (previous) {
          const a=previous[k], d=previous[k+1];
          triangles.push(a,tip,next,a,next,d);
        }
        row.push(tip,next);
        tip=next;
      }
    }
    // Leave an opening, or go on with the same point where there is none.
    function open(to) {
      if (to!==y) tip=vertex(to);
      y=to;
    }
    band(164,19);
    band(upper,30);
    open(lower);
    band(311,17);
    band(lip,30);
    open(sill);
    band(476,15);
    band(577,24);
    previous=row;
  }
  column(columns[0][0]);
  for (let i=1;i<columns.length;i++) {
    const [start,n]=columns[i-1], end=columns[i][0];
    const steps=count(n);
    for (let j=1;j<=steps;j++) column(j===steps ? end : start+(end-start)*j/steps);
  }
  return {
    triangles,
    eyeDepth:x=>depthAt(x,({upper})=>upper), mouthDepth:x=>depthAt(x,({lip})=>lip), skinDepth:(x,y)=>depthAt(x,()=>y),
  };
}
