import { surveyBuoy } from './rescue-geometry.mjs';

// Position the folds using the camera's own projection of each crease. The
// paint stays on the captured surface while the facets respond to cabin light.
function origami(bridge) {
  const faces = [];
  const point = (x,y,z) => [(bridge ? 385 : 790) + x/3, (bridge ? 417 : 420) + y/3, z];
  const fold = (a,b,c,tone) => {
    for (const p of [a,b,c]) faces.push(...p, 0, tone);
  };
  if (bridge) {
    const tip = point(112,153,2), upper = point(353,222,-5);
    const seam = point(328,310,-14), shoulder = point(420,315,-8);
    const lower = point(339,371,-17), elbow = point(239,265,-5);
    const tail = point(183,441,4), base = point(323,428,1);
    const breast = point(467,390,-5), keel = point(408,437,1);
    const neck = point(451,295,-3), crown = point(491,241,1);
    const chin = point(513,281,0);
    fold(tip,upper,seam,.57);
    fold(tip,seam,elbow,.41);
    fold(elbow,seam,lower,.45);
    fold(upper,shoulder,seam,.67);
    fold(seam,shoulder,lower,.45);
    fold(tail,lower,base,.4);
    fold(lower,shoulder,breast,.62);
    fold(lower,breast,base,.42);
    fold(base,breast,keel,.39);
    fold(shoulder,neck,breast,.68);
    fold(neck,crown,chin,.64);
    fold(neck,chin,breast,.56);
  } else {
    const bill = point(139,187,3), crown = point(193,133,0);
    const nape = point(221,142,1), chin = point(205,153,-7);
    const back = point(320,311,4), chest = point(286,429,-15);
    const front = point(267,411,0), wing = point(500,84,36);
    const elbow = point(434,323,4), joint = point(348,288,-8);
    const rump = point(310,371,-19), root = point(393,335,-12);
    const tail = point(644,348,-10), feather = point(430,392,-24);
    const far = point(115,294,25), farRoot = point(237,311,3);
    fold(bill,crown,chin,.56);
    fold(crown,nape,chin,.74);
    fold(chin,nape,chest,.56);
    fold(nape,back,chest,.97);
    fold(chin,chest,front,.37);
    fold(far,farRoot,point(242,353,8),.91);
    fold(wing,elbow,joint,.87);
    fold(wing,joint,point(321,295,-1),.78);
    fold(chest,joint,rump,.57);
    fold(rump,joint,root,.78);
    fold(rump,root,elbow,.68);
    fold(rump,elbow,feather,.43);
    fold(elbow,tail,feather,.73);
    fold(rump,feather,chest,.49);
  }
  return new Float32Array(faces);
}

// A torn, armoured power feed, seen from the rail under the overhead gantry.
// Each cross-section follows the same center line as the exposed conductors.
function conduit() {
  const data = [];
  const tau = Math.PI * 2;
  const sleeve = 6, steel = 7, copper = 8, braid = 9, ceramic = 10;
  function sweep(section, profile, count, material, tone = 1, start = 0, finish = tau) {
    const ring = angle => profile.map(([y,r]) => section(y,r,angle));
    let near = ring(start);
    for (let i=1; i<=count; i++) {
      const far = ring(start + (finish - start)*i/count);
      for (let j=1; j<profile.length; j++) {
        for (const p of [near[j-1],near[j],far[j],near[j-1],far[j],far[j-1]]) {
          data.push(...p,material,tone);
        }
      }
      near = far;
    }
  }
  const cable = (y,r,a) => {
    const x = 780 - .0025 * (y-110) ** 2;
    const slope = .005*(110-y);
    const offset = r * Math.cos(a) / Math.hypot(1,slope);
    return [x+offset,y-slope*offset,r*Math.sin(a)];
  };
  const jacket = Array.from({length:20}, (_,i) => [-13+5*i,9.6]);
  sweep(cable,jacket,22,sleeve);
  for (let i=0; i<17; i++) {
    const y = i*4.8;
    sweep(cable,[[y,9.52],[y+.7,10.31],[y+1.55,10.31],[y+2.9,9.52]],18,braid);
  }
  sweep(cable,[[72,10],[76,13],[81,13],[84,11.1],[113,11.1],[117,9.6],[119,7.3],[119,0]],24,steel);
  for (const y of [78,84,104,109,114]) {
    sweep(cable,[[y,10.7],[y+.6,13],[y+2,13],[y+2.55,10.7]],28,y===104?copper:sleeve);
  }
  for (let i=0; i<14; i++) {
    const a = tau*i/14;
    sweep(cable,[[87,11.2],[88.6,12.46],[101,12.46],[103.4,11.2]],3,
      i%4 ? steel : ceramic,.44+.48*(i%3)/2,a,a+.37);
  }
  for (let i=0; i<16; i++) {
    const phase = i*2.4;
    const strand = (y,r,a) => {
      const t = (y-117)/24;
      const width = 6 + 3*Math.sin(phase + t*4);
      const [x,v,z] = cable(y,width,phase+.61*t);
      return [x+Math.cos(a)*r,v,z+Math.sin(a)*r];
    };
    const end = 134+6*Math.sin(phase);
    sweep(strand,[[116,1.54],[122,1.42],[end,1.35]],7,i%3 ? sleeve : ceramic);
    sweep(strand,[[end,.93],[end+3,.73],[end+8,.41],[end+9,0]],7,copper);
  }
  return new Float32Array(data);
}

export function cabinGeometry(scene) {
  if (scene === 'orders') {
    // Use the very same instrument that appears outside the bridge later.
    // The cabin shader expects one extra number for the local reflectance.
    const model = surveyBuoy();
    const faces = new Float32Array(model.length / 4 * 5);
    for (let i=0, j=0; i<model.length; i+=4, j+=5) {
      faces.set(model.subarray(i,i+4),j);
      faces[j+4] = 1;
    }
    return faces;
  }
  if (scene === 'blackout') return conduit();
  return origami(scene === 'signal');
}
