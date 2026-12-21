const tau = Math.PI * 2;
const [hull, iron, silver, brass, turbine, windows, lamp, beacon, conductor, copper] = [0,1,2,3,4,5,6,7,8,9];
// 10–13 are the additive lights. Each other material writes depth.
const [armor, cavity, steel, carbon, weathered, amber, plasma, flux] = [14,15,16,17,18,19,20,21];

const mix = (a, b, t) => a + (b - a) * t;
const cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
function unit(vector) {
  const length = Math.hypot(...vector);
  return vector.map(x => x / length);
}

// Longitudinal frames give the upper pressure hull and lower hangar
// different tapers. The last frame is the tip of the navigation boom.
const frames = [
  [501,318,431,48], [520,305,446,77], [566,304,457,86], [614,308,460,93],
  [690,315,459,89], [743,320,453,84], [817,331,439,73], [880,338,430,66],
  [956,345,423,62], [1023,352,419,53], [1087,355,412,46], [1152,363,402,37],
  [1210,369,391,24], [1286,377,379,1],
];

// The bell, armored sleeve and exhaust of each engine share a centerline.
// The upper engine sits in the spine, high above the two outboard engines.
const engines = [[469,346,0], [473,420,64], [465,400,-64]];
const bellScale = 1.22;

function section([x,top,bottom,width],angle,offset = 0) {
  const y = (bottom + top)/2 - (.5*(bottom-top) + offset)*Math.cos(angle);
  const step = Math.sin(angle);
  return [x,y,(width + offset)*step,x/5,angle];
}

// Sample any location between the frames. Angles measure from the spine
// around the near side. Positive lift moves a casting out from the skin.
function skin(x, angle, lift = 0) {
  let i = 1;
  while (i < frames.length-1 && frames[i][0] < x) i++;
  const a = frames[i-1], b = frames[i];
  const t = (x-a[0])/(b[0]-a[0]);
  const top = mix(a[1],b[1],t);
  const bottom = mix(a[2],b[2],t);
  return [x, (top+bottom)*.5 - ((bottom-top)*.5+lift)*Math.cos(angle),
    (mix(a[3],b[3],t)+lift)*Math.sin(angle)];
}

// The two camera views share one vertex format. Keep the opaque and additive
// ranges contiguous so each frame needs just two draw calls.
function geometry() {
  let data = new Float32Array(1 << 20);
  let used = 0;
  function vertex(id, point, u, v) {
    data[used++] = point[0];
    data[used++] = point[1];
    data[used++] = point[2];
    data[used++] = id;
    data[used++] = point[3] ?? u;
    data[used++] = point[4] ?? v;
  }
  function quad(id, a, b, c, d) {
    if (used+36 > data.length) {
      const next = new Float32Array(data.length * 2);
      next.set(data);
      data = next;
    }
    vertex(id,a,0,0);
    vertex(id,b,1,0);
    vertex(id,c,1,1);
    vertex(id,a,0,0);
    vertex(id,c,1,1);
    vertex(id,d,0,1);
  }
  function sweep(id, count, section, start = 0, end = tau) {
    let [a,b] = section(start);
    for (let i = 1; i <= count; i++) {
      const [d,c] = section(start + (end-start)*i/count);
      quad(id,a,b,c,d);
      a = d;
      b = c;
    }
  }
  // The visible face is trimmed back from the lower footprint. Four sloping
  // walls catch the light independently of the painted top of the casting.
  function casting(id, point, rise, bevel = .06, rim = iron) {
    const corners = [[0,0],[1,0],[1,1],[0,1]];
    const foot = corners.map(([u,v]) => point(u,v,0));
    const cap = corners.map(([u,v]) => point(mix(bevel,1-bevel,u),mix(bevel,1-bevel,v),rise));
    quad(id,...cap);
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      quad(i === 3 ? steel : rim, foot[i],foot[j],cap[j],cap[i]);
    }
  }
  // Cross sections normal to the pipe tangents keep the bends watertight.
  function pipe(id, radius, path, sides = 5) {
    let previous;
    let up = Math.abs(path.at(-1)[1]-path[0][1]) > 5 ? [0,0,1] : [0,1,0];
    for (let i = 0; i < path.length; i++) {
      const left = path[i-1] ?? path[i];
      const right = path[i+1] ?? path[i];
      const tangent = unit([right[0]-left[0],right[1]-left[1],right[2]-left[2]]);
      const offset = cross(tangent,up);
      const across = unit(Math.hypot(...offset) > .001 ? offset : cross(tangent,[1,0,0]));
      up = cross(across,tangent);
      const ring = [];
      for (let j = 0; j < sides; j++) {
        const t = j*tau/sides, c = radius*Math.cos(t), s = radius*Math.sin(t);
        ring.push([0,1,2].map(k => path[i][k] + c*up[k] + s*across[k]));
      }
      if (previous) {
        for (let j = 0; j < sides; j++) {
          const next = (j+1)%sides;
          quad(id,previous[j],ring[j],ring[next],previous[next]);
        }
      }
      previous = ring;
    }
  }
  function tower(x, y, z, profile) {
    const point = ([dy,r],a) => [x + r*Math.cos(a), y + dy, z + .58*r*Math.sin(a),a*r*.225];
    profile.slice(1).forEach((ring,i) => {
      sweep(ring[2],ring[1] < 4 ? 8 : 48,a => [point(profile[i],a),point(ring,a)]);
    });
  }
  function plate(id, x, end, low, high, level, rise, rake = 0, rim = iron) {
    const patch = (u,v,h) => skin(mix(x,end,u)+rake*v, mix(low,high,v), level+h);
    casting(id,patch,rise,.035,rim);
  }
  function conduit(id,radius,path) {
    pipe(id,radius,path.map(([x,a,r]) => skin(x,a,r)));
  }
  function finish() {
    const opaque = used/6;
    // Additive light cards sit at the nozzles and the starboard docking port.
    function light(id,x,y,z) {
      quad(id,[x,y,z,-284,-64],[x,y,z,104,-64],[x,y,z,104,64],[x,y,z,-284,64]);
    }
    engines.forEach(([x,y,z],i) => light(10+i,x+1,y,z));
    light(13,706,408,79);
    return {points: data.subarray(0,used), opaque};
  }
  return { quad, sweep, pipe, casting, tower, plate, conduit, finish };
}

function pressureHull({ sweep, plate, quad, conduit }) {
  sweep(iron,56,a => [[501,375,0],section(frames[0],a)]);
  for (let i = 1; i < frames.length; i++) {
    const back = frames[i-1], front = frames[i];
    const strip = (id, a, b, raise) => sweep(id,Math.max(1,Math.ceil((b-a)*9)),
      theta => [section(back,theta,raise),section(front,theta,raise)],a,b);
    strip(hull,0,tau,0);
    if ([3,4,5,9,11].includes(i)) {
      strip(iron,.61,.683,1);
      strip(windows,.636,.664,1.3);
    }
    if ([3,4,7,8,10].includes(i)) {
      strip(windows,1.954,1.982,1.2);
    }
    if ([3,5,7,9,11].includes(i)) {
      const band = [back[0]+1.4,back[1],back[2],back[3]];
      sweep(iron,44,a => [section(back,a,.9),section(band,a,1.1)],-.43,.45);
      sweep(iron,44,a => [section(back,a,.9),section(band,a,1.1)],2.28,3.4);
    }
  }
  // Curved pressure doors and crash panels overlap the service channels.
  // Vary the frame spacing and depth at reinforced bulkheads. Leave open
  // service hatches in the otherwise regular double rows of ceramic armor.
  function shields(stations, low, high, height, rake) {
    const mid = mix(low,high,.51);
    for (let i = 1; i < stations.length; i++) {
      const first = stations[i-1], last = stations[i];
      const lift = height + Math.sin(i*2.58 + low)*1.35;
      const inset = i%4 === 0;
      const aft = first + (inset ? 3 : .2);
      const face = i%3 === 0 ? weathered : armor;
      const step = i%3 === 2 ? .083 : 0;
      const seam = mid + .052*Math.sin(first);
      plate(face,aft,last,low+step,seam,-.2,lift,rake*.5);
      const overlap = i%5 === 2 ? 4.6 : 0;
      plate(i%4 === 1 ? weathered : face,aft+rake*.5-overlap,last+rake*.5,
        seam,high-.72*step,-.1,lift-.76+overlap*.4,rake*.5);
      if (inset) plate(cavity,first-.7,first+3,low,high,.5,2.4,rake);
      // A fastener, a lift eye and an occasional replacement patch.
      plate(steel,aft+2,aft+5,low+.059,low+.082,lift,.45,rake*.12);
      if (i%2) plate(iron,last-7+rake,last-2+rake,high-.067,high-.036,lift-.81,.55);
      if (step) {
        plate(cavity,first+2,last-1,low-.014,low+.082,.7,1.8);
        for (let x=first+4; x<last-4; x+=3.1) plate(steel,x,x+1,low+.016,low+.07,2.5,.6);
      }
    }
  }
  shields([506,535,558,591,621,642,678,717,754,779],-.11,.405,5.6,9);
  shields([513,538,572,596,639,672,695,735,767],.76,1.15,8.7,12);
  shields([588,620,640,671,707,737,760],2.11,2.72,7.6,-13);
  shields([788,817,834,862,889,912,942,970,1009],.49,.94,6.1,7);
  shields([747,775,810,839,881,904,936,964,1003],2.26,2.65,4.9,-9);
  shields([997,1020,1043,1081,1104,1123,1153,1174,1202],.79,1.28,4.2,8);
  shields([1034,1060,1084,1123,1154,1184,1205],1.85,2.33,3.1,-7);

  // Longitudinal cutaways under the primary armor. Discontinuous banks of
  // lamps are set well back from the overhangs, behind diagonal ribs.
  function gallery(start, end, angle, height, count) {
    const pitch = (end-start)/count;
    for (let i = 0; i < count; i++) {
      const a = start+i*pitch;
      plate(cavity,a,a+pitch,angle,angle+height,0,1.8);
      for (let j = 0; j < 2; j++) {
        const v = angle + height*(j ? .56 : .232);
        const left = a+1.6 + (i%5 === j ? 4 : 0);
        const right = a+pitch-1 - (i%4 === j+2 ? 6 : 0);
        const lower = v+height*(j ? .128 : .104);
        const phase = i*7.17 + j*.15;
        const last = phase + (right-left)/3.15;
        quad(windows,[...skin(left,v,2.35),phase],[...skin(right,v,2.35),last],
          [...skin(right,lower,2.35),last],[...skin(left,lower,2.35),phase]);
      }
      plate(i%4 === 0 ? weathered : iron,a,a+1.6,angle-.014,angle+height+.02,0,4.7,
        i%2 ? 1.4 : -1.4);
      if (i%5 === 2) plate(iron,a-5.5,a+1.5,angle-.04,angle+height+.018,0,5.4,1.4);
    }
  }
  gallery(509,718,1.16,.185,10);
  gallery(530,757,.43,.217,10);
  gallery(785,915,1.82,.184,6);
  gallery(987,1131,1.38,.171,7);
  gallery(595,664,1.88,.138,4);

  // The longitudinal keel is a bundle of coolant pipes and service trays,
  // bridged by larger junction boxes and regularly spaced cross clamps.
  for (const [start,end,angle] of [[543,770,.695],[761,1016,.21],[599,731,2.93],[976,1194,1.71]]) {
    const stations = frames.map(f => f[0]).filter(x => x > start && x < end);
    for (let i = 0; i < 3; i++) {
      const a = angle + (i-1)*.035;
      const path = [[start,a,.1],[start+5,a,3.8],
        ...stations.map(x => [x,a,3.8]),[end-5,a,3.6],[end,a,.1]];
      conduit(i === 1 ? brass : steel,.73,path);
    }
    for (let x=start+10; x<end-10; x+=17) plate(iron,x,x+2,angle-.061,angle+.061,.7,4.5);
  }
  for (const [start,end] of [[525,604],[641,687],[726,787],[833,893],[941,1013],[1112,1198]]) {
    for (let x=start; x<end-8; x+=12) {
      const rise = 7 + 2.8*Math.sin(x);
      plate(iron,x,x+10,-.16,.06,2,rise);
      plate(steel,x+1,x+8,-.13,.056,2+rise,.87);
      plate(weathered,x+2,x+7,.028,.156,3,rise*.67);
    }
  }
}

function recoveryBay({ plate, conduit }) {
  // Starboard flight hangar. The stepped cheek plates enclose an open
  // trench containing the landing lane, crane rails and recovery lights.
  for (const [start,end,skew] of [[743,792,8],[792,856,-6],[856,918,1],[918,978,-11]]) {
    plate(cavity,start,end,1.3,1.81,-1,3.1,-9);
    plate(iron,start,end,1.215,1.35,0,9,4);
    plate(weathered,start,end,1.172,1.287,5.1,6.7,skew);
    plate(iron,start-6,end-6,1.78,1.946,-1,8,-7);
    for (const a of [1.38,1.734]) {
      conduit(iron,.82,[[start-2,a,4.1],[end-2,a,4.1]]);
      for (let x=start; x<end-6; x+=5) {
        if (Math.sin(x*.632) > -.27) plate(amber,x,x+2.1,a+.016,a+.036,3,.58);
      }
    }
    for (let x=start+4; x<end-5; x+=9) {
      const offset = .049*Math.cos(x);
      plate(iron,x,x+7,1.52+offset,1.66,1,4.7,-3);
      if (x%3 !== 1) plate(brass,x+1,x+2,1.47,1.68,2,4.5,-3);
      if (x%4 !== 0) plate(amber,x+1,x+3,1.551+offset,1.57+offset,5.9,.63);
    }
    plate(start%2 ? weathered : hull,start+3,end-8,1.81,2.033,3,6,skew);
    plate(iron,start+16,end-12,1.946,2.052,7,3,-4);
    plate(steel,start+6,start+12,1.781,2.041,3,6.7,skew);
  }
  for (const [x,lean,width] of [[754,-28,13],[846,-19,7],[952,10,18]]) {
    plate(cavity,x-5,x+width+5,1.07,1.87,0,8,lean);
    plate(x === 846 ? iron : armor,x,x+width,1.12,1.83,6,7.2,lean);
    plate(steel,x+width-2,x+width,1.12,1.83,9,5,lean);
    plate(weathered,x+lean,x+lean+width,1.82,2.12,1,11,-lean*.4);
  }
  for (const [start,end] of [[772,805],[819,838],[861,881],[885,904],[922,947]]) {
    plate(cavity,start-2,end+1,1.319,1.451,1,6.1);
    for (let x=start; x<end-2; x+=4.35) {
      plate(x%9>5 ? lamp : amber,x,x+3.2,1.36,1.407,7.2,.83);
    }
    plate(brass,start-2,end,1.435,1.46,6,2.3);
  }
  // Exposed cross-feed header below the bridge. Clamp sets and elbow
  // joints interrupt the long run of pale panels toward the bow.
  for (const [x,end] of [[924,961],[960,998],[997,1034]]) {
    plate(cavity,x,end,.622,.881,1.1,10,-3);
    for (let j=0; j<4; j++) {
      const a = .644 + .06*j;
      conduit(j===1 ? brass : j===2 ? iron : steel,.72,
        [[x-2,a,11.7],[x+6,a,12.6],[x+10,a+.032,12.6],[end-2,a+.032,11.7]]);
    }
    for (const dx of [1,5,23]) plate(iron,x+dx,x+dx+1.8,.612,.871,8,6,-2);
    plate(weathered,x+12,x+18,.749,.962,7,7,-2);
    plate(amber,x+17,x+20,.812,.848,12.8,.42);
  }
  // Splayed forward armor fades into the bearing of the navigation spar.
  for (const x of [1130,1152,1178,1193,1207,1220,1235,1250]) {
    plate(weathered,x,x+11,.01,.62,.1,3.3,3);
    plate(steel,x,x+2,.12,1.74,.2,2.3,2);
    plate(amber,x,x+4,1.41,1.51,2.4,.36);
  }
}

function dockingPort({ plate, sweep, conduit, casting }) {
  // Raised starboard docking socket and its bronze retaining ring.
  const socket = [[-9,19],[3,19,iron],[6,17,cavity],[7,14,iron],[8,12,steel],
    [8,10,cavity],[6,9,iron],[7,8,brass],[6,6,iron],[5,4,lamp],[5,0,lamp]];
  const port = ([lift,radius],angle) =>
    [695 + radius*Math.cos(angle),408 + radius*Math.sin(angle),88+lift];
  socket.slice(1).forEach((ring,i) => {
    sweep(ring[2],60,angle => [port(socket[i],angle),port(ring,angle)]);
  });
  // Recessed alignment track with separately raised capture jaws.
  sweep(brass,60,t => [port([6,17],t),port([5,18.5],t)]);
  for (let i=0; i<12; i++) {
    const a = tau*i/12;
    sweep(i%3 ? amber : flux,4,t => [port([8.3,11],t),port([8.3,12.2],t)],a+.05,a+.41);
    casting(i%3 ? steel : brass,(u,v,h) => port([6+h,13+5*v],a+.14*u),3.5);
  }
  for (const [a,b] of [[1.355,1.477],[1.52,1.785],[1.797,1.872]]) {
    plate(weathered,594,661,a,b,1,7.8,-4);
    plate(armor,662,680,a,b,1,8.6,-7);
    conduit(steel,.8,[[585,a,3],[594,a,9],[660,a,9],[666,a,8],[676,a,6]]);
  }
  // The recessed service trunk sweeps up from the engine to the socket.
  plate(cavity,586,678,1.485,1.711,4,7,-13);
  for (const a of [1.5,1.64]) {
    conduit(a===1.5 ? brass : steel,1.15,[[573,a,7],[604,a,13],[649,a,14],[674,a,10]]);
  }
  for (let i=0; i<8; i++) {
    const x = 594+i*10;
    plate(i%3 ? armor : steel,x,x+5.7,1.466,1.729,10,6.4,-9);
    plate(i%3 ? amber : flux,x+1,x+4.5,1.532,1.569,16,1.1,-1);
  }
  // Deep overlapping ventral shields leave the edge of the keel visible.
  for (const [x,length] of [[584,48],[628,51],[676,37]]) {
    plate(iron,x,x+length,2.18,2.69,4,10,-27);
    plate(armor,x+2,x+length-2,2.21,2.54,11,6.5,-18);
    plate(brass,x-16,x+length-21,2.553,2.611,11,4.5,-4);
    plate(steel,x+6,x+10,2.24,2.53,15,4,-17);
  }
  // An armored cable race curls from the recovery bay to the keel.
  const race = (a,shift,above) => {
    const station = 766 - 57 * (1 - Math.exp(-3.5*(a-1.26)));
    const p = skin(station+shift,a,above*Math.min(1,(3.12-a)*2.15));
    p.push(a/tau);
    return p;
  };
  for (const [id,left,right,lift] of [[iron,-8,8,10],[copper,-5,4,10.4],[brass,4,5,10.7]]) {
    sweep(id,36,a => [race(a,left,lift),race(a,right,lift)],1.26,3.12);
  }
  for (const width of [-8,8]) {
    sweep(iron,36,a => [race(a,width,0),race(a,width,10)],1.26,3.12);
  }
  for (let i = 0; i < 13; i++) {
    const a = 1.4+i*.13;
    sweep(steel,1,t => [race(t,-4,10.9),race(t,4,10.9)],a,a+.009);
  }
}

function thrustChambers({ casting, pipe, sweep, quad }) {
  // Each nozzle starts at a recessed luminous throat. Deep tapering louvers
  // surround it, with a segmented exit collar and two armored fuel manifolds.
  function propulsion(x, y, z) {
    const at = (dx, r, a) => [x+dx, y-bellScale*r*Math.cos(a), z+bellScale*r*Math.sin(a)];
    const profile = [
      [5,0],[5,16.8,turbine],[4,17.4,plasma],[3.6,18.6,carbon],
      [1,19.2,steel],[-6,22.9,carbon],[-6.6,23.4,steel],[-6.6,24.4,iron],
      [-5,25.4,carbon],[-5,27.3,iron],[-4,28.4,steel],[1,28.4,iron],
      [2,27.8,cavity],[4,28.6,iron],[13,28.6,carbon],[14,29.2,steel],
      [17,29.2,iron],[18,25.9,cavity],[20,25.9,brass],[21,27.4,steel],
      [24,27.4,iron],[25,26.6,cavity],[46,26.6,iron],[47,30.6,iron],
      [49,31.1,steel],[52,31.1,iron],[53,28.4,cavity],[65,28.4,iron],
      [69,33,weathered],[118,33,hull],[144,26,hull],[152,0,iron],
    ];
    profile.slice(1).forEach(([dx,r,id],i) => {
      const point = ([depth,radius],a) => {
        const p = at(depth,radius,a);
        if (id === turbine) p.push(radius*Math.cos(a)/17,radius*Math.sin(a)/17);
        return p;
      };
      sweep(id,56,a => [point(profile[i],a),point([dx,r],a)]);
    });
    // Bend each plate around the actual bell. Keep one set of bevels and
    // texture coordinates across the arc, including its rolled leading edge.
    function jacket(id, dx, end, radius, a, span, lift, edge = iron, taper = 0) {
      const point = (u,v,h) => at(mix(dx,end,u),radius+h-taper*u,a+span*v);
      if (span < .25) return casting(id,point,lift,.052,edge);
      const arc = (u,v) => [...point(.042+.916*u,.036+.928*v,lift),u,v];
      const steps = Math.ceil(span/.105);
      sweep(id,steps,v => [arc(0,v),arc(1,v)],0,1);
      for (const side of [0,1]) {
        sweep(side ? edge : steel,steps,v => [point(side,v,0),arc(side,v)],0,1);
        quad(edge,point(0,side,0),point(1,side,0),arc(1,side),arc(0,side));
      }
    }
    const blades = 36;
    for (let j = 0; j < blades; j++) {
      const a = j*tau/blades;
      // Slant the blade roots. Gaps between stators expose the induction ring.
      quad(carbon,at(4,15.4,a),at(-5.9,22.9,a+.14),at(-5.9,22.9,a+.21),at(4,15.4,a+.08));
      quad(j%3 ? steel : plasma,at(4,15.4,a),at(-5.9,22.9,a+.14),
        at(-4.9,22.5,a+.135),at(3,15.1,a));
      if (j%2) {
        casting(j%6 === 3 ? steel : iron,(u,v,h) => at(-5-h,25.5+2.6*v,a+u*.24),1.5);
        jacket(j%4 === 3 ? carbon : iron,3,13.5,28.2,a,.31,1.3,carbon);
      }
    }
    // A stepped annular lip and insulated injector segments stand proud of
    // the exhaust louvers. The breaks expose the dark pressure seal.
    sweep(steel,80,a => [at(-6.7,23.5,a),at(-8.2,24.3,a)]);
    sweep(carbon,80,a => [at(-8.2,24.3,a),at(-8.2,26.3,a)]);
    sweep(brass,80,a => [at(-8.2,26.3,a),at(-6.1,26.8,a)]);
    for (let j = 0; j < 12; j++) {
      const a = j*tau/12;
      sweep(flux,6,t => [at(-8.3,24.61,t),at(-8.3,25.71,t)],a+.046,a+.474);
      jacket(j%3 ? steel : brass,-6.5,3,27.8,a-.048,.096,2.2);
      jacket(flux,14,16.1,29.1,a+.07,.36,.63);
      jacket(iron,24,47,26.4,a,.47,3.9,cavity);
      jacket(steel,22,48,28.3,a,.063,3);
      if (j%3 === 0) {
        jacket(brass,31,46,30,a+.09,.31,2);
        for (let k = 0; k < 3; k++) jacket(amber,33,43,32,a+.13+k*.09,.04,.3);
      } else {
        jacket(cavity,24,46,30,a+.08,.34,1.1);
        for (let k = 0; k < 4; k++) {
          const rib = 25+5*k;
          jacket(steel,rib,rib+3.6,31,a+.085,.34,2.1,carbon,1.95);
        }
      }
      const lead = a+.016;
      pipe(j%3 ? steel : brass,.9,[at(14,28,lead),at(19,31,lead),at(37,32.4,lead),
        at(42,33,lead+.04),at(53,33.5,lead+.04),at(60,29,lead+.04)],8);
    }
    // The nacelle tapers into the flank in three courses of curved armor.
    // Leave a recessed row of ports below the outboard shoulder.
    const span = tau/18;
    for (let j=0; j<18; ++j) {
      const a = j*span;
      const aft = j%4 ? 59 : 54;
      if (z !== 0 && (j === 5 || j === 12)) {
        jacket(iron,aft,118,32.8,a,span,1.4);
        for (let k=0; k<12; k++) {
          jacket(amber,aft+5*k,aft+5*k+3.6,34.1,a+.13,.052,.53);
        }
        continue;
      }
      jacket(armor,aft,87,32.1,a,span,4.8);
      jacket(j%3 ? armor : weathered,87,117,32.6,a,span,4.1);
      jacket(armor,117,165,32.6,a,span,3.8,iron,16);
      jacket(iron,aft-3,aft+1,32.2,a,span,4.6);
      if (j%3 === 1) {
        jacket(cavity,89,114,36.3,a+.071,.178,1.25);
        jacket(j%2 ? brass : silver,90,112,37.2,a+.09,.039,.84);
        for (let i=0;i<5;i++) jacket(steel,92+4*i,94+4*i,37.2,a+.15,.082,.76);
      }
      jacket(steel,aft+4,aft+7,36.6,a+.095,.1,.65);
    }
  }
  engines.forEach(center => propulsion(...center));
  // Roll the hood over the top bell and fair it into the dorsal spine.
  const [,crown] = engines[0];
  for (const [back,front,start,end] of [[475,494,34,38],[494,520,38,39],[520,561,39,37]]) {
    for (let i = -3; i <= 3; i++) {
      casting(i%2 ? weathered : armor,(u,v,h) => {
        const a = (i+v-.5)*.235;
        const r = bellScale*(mix(start,end,u)+h);
        return [mix(back,front,u)+15*a*a,crown-r*Math.cos(a),r*Math.sin(a)];
      },4,.06,cavity);
    }
  }
  // The three bells share a pressure manifold and a paired feed line.
  for (let row=0; row<3; row++) {
    const x = 491 + row*7;
    pipe(row === 1 ? brass : steel,1.55,[[x,408,-34],[x-6,389,-24],[x-5,376,5],
      [x,376,15],[x-2,386,30],[x,404,39]]);
    pipe(iron,2.2,[[x,356,29],[x+14,360,51],[x+26,371,69],[x+29,391,81]]);
  }
}

function jumpCoils({ casting, sweep, pipe, plate }) {
  // Twin jump coils. The return, outside face, running conductor and two
  // polished lips are separate, so a light can travel under the arch.
  for (const [x,cy,r,height] of [[823,382,85,94],[931,382,76,84]]) {
    const edge = (a,dx,dr) => {
      const reach = Math.max(0,-Math.sin(a));
      const flare = r === 85 ? 9 : 7;
      const web = reach * (dx > 0 ? flare : 0);
      const depth = a > 0 ? 1.145 : r === 85 ? 1.04 : 1.31;
      return [x+.82*dx+web,cy-(height+dr)*Math.cos(a), (r+dr)*Math.sin(a)*depth,a/tau];
    };
    const profile = [[-9,-6],[-9,-4,iron],[-9,-2,conductor],[-9,0,copper],
      [-7,1,brass],[-5,1,silver],[6,1,copper],[9,0,brass],[9,-6,brass],[-9,-6,iron]];
    profile.slice(1).forEach(([x2,r2,id],i) => {
      const [x1,r1] = profile[i];
      sweep(id,88,a => [edge(a,x1,r1),edge(a,x2,r2)],-1.43,1.365);
    });
    // An inner superconducting loop hangs from the bronze compression
    // arch. Open space between the rings stays visible from both cameras.
    sweep(carbon,80,t => [edge(t,-5,-11),edge(t,4,-11)],-1.41,1.35);
    sweep(flux,80,t => [edge(t,-5,-11),edge(t,-5,-13.2)],-1.41,1.35);
    sweep(steel,80,t => [edge(t,-5,-13.2),edge(t,4,-13.2)],-1.41,1.35);
    for (let k=-6; k<=6; k++) {
      const theta = k*.203;
      casting(brass,(u,v,h) => edge(theta+.041*(v-.5),mix(-6,5,u),-12.8+h),7.4,.08);
      sweep(k%3 ? steel : brass,3,t => [edge(t,-9,1.6),edge(t,9,1.6)],theta-.014,theta+.014);
    }
    // Reinforced saddles with narrow running lights on the near side.
    for (const [id,a,b,raise] of [[iron,1.25,1.4,3],[brass,1.26,1.29,4],[lamp,1.34,1.35,4]]) {
      sweep(id,4,angle => [edge(angle,-13,raise),edge(angle,13,raise)],a,b);
    }
    // Individual conductors and sliding pads interrupt the broad bronze face.
    for (let i=-10; i<=10; i++) {
      const a = i*.119;
      sweep(i%4 ? iron : brass,1,t => [edge(t,-7,1.24),edge(t,7,1.24)],a,a+.007);
      sweep(i%3 ? brass : iron,1,t => [edge(t,-7,-6.7),edge(t,7,-6.7)],a-.022,a+.022);
      if (i%2) sweep(amber,1,t => [edge(t,-4,-6.85),edge(t,-1,-6.85)],a-.016,a+.012);
    }
    for (const dx of [-6,4]) {
      sweep(steel,44,t => [edge(t,dx,1.17),edge(t,dx+.82,1.17)],-.96,1.24);
    }
    for (const a of [.16,.66,1.04]) {
      sweep(iron,2,t => [edge(t,-5.5,1.34),edge(t,3.5,1.34)],a,a+.086);
      for (let i=0; i<3; i++) {
        const at = a+.013+i*.026;
        sweep(i ? brass : steel,1,t => [edge(t,-5.5,1.68),edge(t,3.5,1.68)],at,at+.008);
      }
    }
    const seat = edge(1.35,0,0);
    const foot = skin(x,1.14,6);
    for (const side of [-1,1]) {
      const from = [x+side*10,seat[1],seat[2]];
      const to = [x+side*29,foot[1]-5,foot[2]];
      pipe(iron,5,[from,to],6);
      pipe(steel,1.5,[[from[0],from[1]-4,from[2]],[to[0],to[1]-5,to[2]]]);
      plate(weathered,x+side*28-7,x+side*28+8,.69,1.32,3,10,side*8);
      const bottom = skin(x+side*15,1.63,9);
      pipe(brass,1.9,[from,[from[0],from[1]+6,from[2]-3],bottom]);
    }
    casting(iron,(u,v,h) => [x+mix(-12,12,u),mix(foot[1]-6,seat[1]+3,v)+h,
      mix(foot[2]-2,seat[2]+2,v)],9);
  }
}

// Inspection lamps at the ends of the exchanger rails illuminate the
// service panels. Share the actual lamp centres with the lighting pass.
const exchangers = [[551,619],[631,695],[707,764]];
export const deckLights = exchangers.map(([first,last]) =>
  skin((first+last)*.5,.57,24));

function radiators({ plate, conduit, casting, tower }) {
  // Recessed heat exchangers on the aft shoulders. The external headers
  // follow the taper of the pressure vessel and disappear under the armor.
  for (const side of [-1,1]) {
    for (const [first,last] of exchangers) {
      const mount = (u,v,h) => skin(mix(first,last,u)+v*9,side*mix(.26,.56,v),h);
      casting(cavity,mount,7,.042);
      for (let x=first+3;x<last-4;x+=6) {
        const rise = 2+5*(last-x)/(last-first);
        plate(steel,x,x+3.5,side*.29,side*.53,6.5,rise,7);
      }
      conduit(brass,1.25,[[first,.25*side,4],[first+6,.25*side,14],
        [last-4,.25*side,9],[last+1,.25*side,4]]);
      plate(armor,first-9,first+7,.235*side,.555*side,3,11,10);
      plate(copper,first+7,last+6,.52*side,.579*side,4,6,2);
      const mid = (first+last)*.5;
      plate(steel,mid-4,mid+4,.524*side,.564*side,9,12);
      plate(iron,mid-10,mid+10,.509*side,.59*side,20,3);
      plate(amber,mid-7,mid+7,.556*side,.584*side,23,1);
    }
    // Swept shoulders on the bow surround a narrow sensor aperture.
    for (const x of [1044,1088,1132,1176]) {
      const lift = 11-(x-1044)*.035;
      plate(iron,x,x+44,.5*side,.83*side,.4,lift,22);
      plate(armor,x+2,x+42,.51*side,.77*side,lift-2,4,21);
      plate(flux,x+22,x+57,.787*side,.834*side,lift-1,1.7,3);
    }
  }
  // Two narrow, stepped antenna housings flanking the observation deck.
  for (const z of [-14,14]) {
    tower(1050,360,z,[[0,9],[-15,5,armor],[-21,5,iron],[-22,4,brass],
      [-27,3.7,steel],[-29,3.7,flux],[-33,2.3,iron],[-41,0,steel]]);
  }
}

function superstructure({ casting, sweep, tower, pipe }) {
  // The command deck is a stack of oval galleries with a raised glass
  // observation level and paired sensor masts visible from the dock.
  tower(1076,330,0,[
    [34,39],[24,25,iron],[23,27,silver],[21,23,iron],[19,22,brass],[17,21,silver],
    [14,33,iron],[11,36,brass],[8,36,windows],[7,38,iron],[6,42,silver],
    [5,47,iron],[3,47,windows],[1,49,brass],[0,49,lamp],[-4,39,silver],
    [-6,23,hull],[-8,20,brass],[-9,16,silver],[-12,8,iron],[-12,0,silver],
  ]);
  // Layered bridge buttresses, gallery mullions, navigation consoles and
  // dish mounts share the offset ellipse of the observation deck.
  const bridge = (r,a,y) => [1076+r*Math.cos(a),330+y,.58*r*Math.sin(a)];
  // An overhanging observation rim shelters the glass and antenna mounts.
  sweep(steel,80,a => [bridge(40,a,-4),bridge(52,a,-1.6)]);
  sweep(iron,80,a => [bridge(52,a,-1.6),bridge(54,a,.8)]);
  sweep(flux,80,a => [bridge(54,a,.8),bridge(53,a,1.8)]);
  sweep(brass,80,a => [bridge(53,a,1.8),bridge(46,a,3)]);
  for (let j=0; j<24; j++) {
    const a = j*tau/24;
    const width = j%4 === 0 ? .117 : .039;
    casting(iron,(u,v,h) => bridge(46+h,a+u*width,1+5*v),2.33);
    if (j%2) {
      casting(weathered,(u,v,h) => bridge(36+9*u,a+v*.19,-3-h),2+Math.cos(j));
      pipe(steel,1.04,[bridge(36,a,11),bridge(23,a,19),bridge(38,a,29)]);
    } else {
      const pos = bridge(29,a,-5);
      tower(...pos,[[0,4],[-3,3,iron],[-4,2,weathered],[-4,0,steel]]);
      if (j%6 === 0) tower(...pos,[[-4,1.4],[-8,1,steel],[-9,0,amber]]);
      pipe(iron,1.65,[bridge(33,a,12),bridge(39,a,15),bridge(31,a,18),bridge(43,a,28)]);
    }
    if (j%3 === 1) {
      casting(brass,(u,v,h) => bridge(36+h,a+u*.1,6+8*v),2.4);
      const lead = bridge(46,a,-2);
      pipe(steel,.44,[lead,[lead[0]+Math.sin(j)*3,lead[1]-6,lead[2]]]);
    }
  }
  // Radiator slats sit slightly proud of their narrow inset strips.
  for (const [index,count] of [[3,7],[5,5],[8,9],[10,6]]) {
    const a = frames[index-1], b = frames[index];
    const rail = t => a.map((start,i) => start+(b[i]-start)*t);
    sweep(iron,3,angle => [section(rail(.18),angle,1.5),section(rail(.8),angle,1.5)],.19,.35);
    for (let j=0; j<count; j++) {
      const pos = .18+.62*j/count;
      sweep(j ? silver : brass,3,angle => [section(rail(pos),angle,2),
        section(rail(pos+.26/count),angle,2.6)],.19,.35);
    }
  }
  for (const [x,foot,tip] of [[603,318,277],[611,320,297],[638,321,270],[665,321,258],
    [673,325,280],[862,341,300],[918,346,323],[986,352,310],[997,352,320],
    [1064,326,298],[1073,321,281],[1081,322,298],[1174,366,336]]) {
    const height = tip-foot;
    tower(x,foot,0,[[0,7],[-7,5,silver],[-11,4,iron],[height*.55,2.4,armor],
      [height*.62,1.3,brass],[height,.48,silver],[height-1,0,beacon]]);
    if (height < -29) {
      tower(x,foot+height*.48,0,[[5,4],[2,4,brass],[.4,4,iron],[-1,4,amber],[-2,2,steel]]);
      for (const side of [-1,1]) {
        // Swept antenna blades have a chamfered foot and a narrow tip.
        casting(armor,(u,v,h) => [x+mix(-12,7,u)*(1-.85*v)-3*v,
          foot+height*(.18+.59*v),side*(3+4*(1-v)+h)],1.8,.09,brass);
      }
      tower(x-5,foot,2,[[0,2],[-6,1.7,iron],[-10,.83,silver],[height*.67,.46,brass],[height*.68,0,lamp]]);
      for (let j=-1; j<=1; j+=2) {
        const dx = j*(4 + Math.abs(Math.cos(x)) * 4);
        const point = [x+dx,foot+height*.35,j*5];
        pipe(steel,.67,[[x+dx*1.7,foot-2,j*12],point,[x,foot+height*.61,0]]);
        tower(...point,[[4,2],[1,2,iron],[-1,2.5,weathered],[-1,0,steel]]);
      }
    }
  }
}

export function buildShip() {
  const mesh = geometry();
  pressureHull(mesh);
  recoveryBay(mesh);
  dockingPort(mesh);
  thrustChambers(mesh);
  jumpCoils(mesh);
  radiators(mesh);
  superstructure(mesh);
  return mesh.finish();
}
