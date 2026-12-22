import { bindHead, project } from '../face-engine/head.mjs';
import { skinBinding } from '../face-engine/skin-binding.mjs';
import { eyelid } from '../face-engine/geometry.mjs';
import { margins } from './head-loops.mjs';
import data from './head-data.mjs';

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

const eyes = [
  [[810,265,265],[821,245,262],[833,236,262],[845,234,262],
    [857,240,262],[866,251,263],[872,264,264]],
  [[960,272,272],[973,251,271],[988,243,272],[1001,244,273],
    [1016,252,274],[1030,264,276],[1043,280,280]],
];
const mouth = [[816,432,432],[832,417,429],[850,408,428],[866,409,430],
  [880,411,433],[901,417,439],[918,427,441],[935,440,440]];

function margin(index, t) {
  const lip = index === 2;
  const curve = lip ? mouth : eyes[index];
  const x = curve[0][0]+t*(curve.at(-1)[0]-curve[0][0]);
  const [top,bottom] = eyelid(lip ? [mouth,mouth] : eyes,x);
  return [x,top,bottom];
}

export const anatomy = lens.axes;

function youngSophia(compact) {
  const head = bindHead(data,'hana',null,margins,childhood).geometry(compact);
  head.camera = project(head.positions,lens);
  head.axes = lens.axes;
  return head;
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
  const normal=Math.sqrt(Math.max(0,1-u*u));
  return [at(3)+at(4)*normal,normal];
}

// One skin from crown to chin. The mesh changes resolution at the eye
// and lip loops. There is no second portrait behind the movable features.
// Both lid rims bind at the same depth, including when the head turns.
function columnAt(x, sample, put) {
  const [upper,lower,,,contact]=eyelid(eyes,x);
  const [lip,sill]=eyelid([mouth,mouth],x);
  const middle=(upper+lower)/2;

  function vertex(y,globe) {
    const distance=y-Math.max(upper,Math.min(y,lower));
    const tether=Math.exp(-((distance/(distance<0?24:32))**2));
    // The lash line rolls towards the camera as the upper lid drops.
    // Foreshorten the fringe in projection, then spread the unfolding
    // skin over the brow side of the lid. At the rim this factor is 1,
    // exactly matching the edge of the eye aperture throughout the blink.
    const above=Math.max(0,-distance);
    const roll=1+.33*Math.tanh(above/12.5);
    const upperTravel=contact*roll*(1-smooth((above-12)/40));
    const travel=globe ? upper+contact-y
      : y<middle ? upperTravel : (upper+contact-lower)*tether;
    const neutralY=distance===0 ? middle : y+(middle-y)*tether;
    const [base,edge]=profile(x,neutralY);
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
    return put(x,y,z,globe?1:0,travel,jaw,edge,Y,Z);
  }

  return {vertex,upper,lower,lip,sill};
}

// Keep both corners of every aperture at an exact column at either LOD.
const columns = [[670,18],[782,8],[810,3],[816,26],[872,20],[935,8],[960,30],[1043,16],[1108,36],[1384]];
export function faceGeometry(compact,put) {
  const sample=skinBinding(youngSophia(compact),margin,[744,80,1120,600]);
  const triangles=[];
  let previous;
  const count=n=>compact?Math.ceil(n/2):n;
  function column(x) {
    const {vertex,upper,lower,lip,sill}=columnAt(x,sample,put);
    const row=[];
    const socket=eyes.some(loop=>x>=loop[0][0] && x<=loop.at(-1)[0]);
    let tip=vertex(0,false);
    function band(start,end,steps,globe=false) {
      const n=count(steps);
      // Reuse the previous skin edge. Only the globe has its own
      // material, with matching positions at the two lid rims.
      let b=globe && socket ? vertex(start,true) : tip;
      for (let j=1;j<=n;j++) {
        const y=j===n ? end : start+(end-start)*j/n;
        const c=start===end ? b : vertex(y,globe);
        const k=row.length;
        if (previous) {
          const a=previous[k], d=previous[k+1];
          if (b!==c) triangles.push(a,b,c);
          if (a!==d) triangles.push(a,c,d);
        }
        row.push(b,c);
        b=c;
      }
      if (!globe) tip=b;
      else if (end!==start) tip=vertex(end,false);
    }
    band(0,164,19);
    band(164,upper,30);
    band(upper,lower,12,true);
    band(lower,311,17);
    band(311,lip,30);
    band(lip,sill,10);
    band(sill,476,15);
    band(476,577,24);
    previous=row;
  }
  column(columns[0][0]);
  for (let i=1;i<columns.length;i++) {
    const [start,n]=columns[i-1], end=columns[i][0];
    const steps=count(n);
    for (let j=1;j<=steps;j++) column(start+(end-start)*j/steps);
  }
  return triangles;
}
