import {
  tau, mix, frames, engines, bellScale, section, skin, geometry,
  hull, iron, silver, brass, turbine, windows, lamp, beacon, conductor, copper,
  armor, cavity, steel, carbon, weathered, amber, plasma, flux,
  ceramic, tempered, energy, shaded,
} from './wanderer-mesh.mjs';
import { ringArms } from './ring-arms.mjs';
import { energyLines } from './energy-lines.mjs';
import { armorCourses, bow, habitat, machineryBays, nameplates } from './wanderer-armor.mjs';
import { bridgeTower, highGainAntenna, mast, navigationLights, observatory } from './wanderer-instruments.mjs';
import { archPoint, jumpArches, ribs } from './jump-arches.mjs';

function pressureHull({ sweep, plate, quad, conduit }) {
  sweep(iron,56,a => [[501,375,0],section(frames[0],a)]);
  for (let i = 1; i < frames.length; i++) {
    const back = frames[i-1], front = frames[i];
    const strip = (id, a, b, raise) => sweep(id,Math.max(1,Math.ceil((b-a)*9)),
      theta => [section(back,theta,raise),section(front,theta,raise)],a,b);
    strip(hull,0,tau,0);
    if ([3,4,5,9].includes(i)) {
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
  shields([588,620,640,671,707,737,760],2.11,2.72,7.6,-13);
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
        const lower = v+height*(j ? .168 : .15);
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

function recoveryBay(mesh, { bayWindows }) {
  const { plate, conduit, panel } = mesh;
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
        if (Math.sin(x*.632) > -.27) plate(amber,x,x+3.2,a+.014,a+.046,3,.58);
      }
    }
    for (let x=start+4; x<end-5; x+=9) {
      const offset = .049*Math.cos(x);
      plate(iron,x,x+7,1.52+offset,1.66,1,4.7,-3);
      if (x%3 !== 1) plate(brass,x+1,x+2,1.47,1.68,2,4.5,-3);
      if (x%4 !== 0) plate(amber,x+1,x+3,1.551+offset,1.57+offset,5.9,.63);
    }
    panel(shaded(ceramic,start%2 ? .3 : .6),{from:start+3,to:end-6,low:1.84,high:2.1,level:3,rise:5,rake:-7,fore:[.14,.3]});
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
    bayWindows(mesh,start,end);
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

function dockingPort(mesh, { portDoor, portLight, cableRace }) {
  const { plate, sweep, conduit, casting } = mesh;
  // Raised starboard docking socket and its bronze retaining ring.
  const socket = [[-9,19],[3,19,iron],[6,17,cavity],[7,14,iron],[8,12,steel],...portDoor];
  const port = ([lift,radius],angle) =>
    [695 + radius*Math.cos(angle),408 + radius*Math.sin(angle),88+lift];
  socket.slice(1).forEach((ring,i) => {
    sweep(ring[2],60,angle => [port(socket[i],angle),port(ring,angle)]);
  });
  // Recessed alignment track with separately raised capture jaws.
  sweep(brass,60,t => [port([6,17],t),port([5,18.5],t)]);
  for (let i=0; i<12; i++) {
    const a = tau*i/12;
    portLight(mesh,port,i,a);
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
  for (const [id,left,right,lift] of [[iron,-8,8,10],...cableRace]) {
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
      [1,19.2,steel],[-6,22.9,carbon],[-6.6,23.4,shaded(tempered,.9)],[-6.6,24.4,iron],
      [-5,25.4,carbon],[-5,27.3,iron],[-4,28.4,steel],[1,28.4,iron],
      [2,27.8,cavity],[4,28.6,iron],[13,28.6,shaded(tempered,.6)],[14,29.2,steel],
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
      sweep(id,48,a => [point(profile[i],a),point([dx,r],a)]);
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
      sweep(flux,6,t => [at(-8.3,24.45,t),at(-8.3,26.1,t)],a+.03,a+.49);
      jacket(j%3 ? shaded(tempered,.4) : brass,-6.5,3,27.8,a-.048,.096,2.2);
      jacket(flux,13.6,17.6,29.1,a+.05,.40,.63);
      jacket(iron,24,47,26.4,a,.47,3.9,cavity);
      jacket(steel,22,48,28.3,a,.063,3);
      if (j%3 === 0) {
        jacket(brass,31,46,30,a+.09,.31,2);
        for (let k = 0; k < 3; k++) jacket(amber,32.4,44,32,a+.115+k*.09,.066,.3);
      } else {
        jacket(cavity,24,46,30,a+.08,.34,1.1);
        for (let k = 0; k < 4; k++) {
          const rib = 25+5*k;
          jacket(steel,rib,rib+3.6,31,a+.085,.34,2.1,carbon,1.95);
        }
      }
      const lead = a+.016;
      pipe(j%3 ? steel : brass,.9,[at(14,28,lead),at(19,31,lead),at(37,32.4,lead),
        at(42,33,lead+.04),at(53,33.5,lead+.04),at(60,29,lead+.04)],5);
    }
    // Four gimbal struts swing the bell. Sleeve, piston and both hinges show.
    for (let j=0; j<4; j++) {
      const a = (j+.5)*tau/4+.11;
      pipe(iron,2.6,[at(57,37.5,a),at(33,38.6,a)],8);
      pipe(silver,1.5,[at(34,38.6,a),at(9,34.6,a)],8);
      for (const [dx,end,radius] of [[4,13,29],[52,63,32]]) jacket(steel,dx,end,radius,a-.075,.15,6.4,iron);
      jacket(brass,31,35,34,a-.075,.15,6.6);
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
          jacket(amber,aft+5*k,aft+5*k+4,34.1,a+.11,.092,.53);
        }
        continue;
      }
      jacket(armor,aft,85.4,32.1,a,span,4.8);
      const shade = .3+.14*(j%4);
      // The drive shines out between the courses, except behind the pump covers.
      if (j%5 !== 3) for (const dx of [87.3,117.3]) {
        sweep(shaded(energy,(j*.21)%1),3,t => [[...at(dx-2,34.2,t),dx-60,-1],[...at(dx+2,34.2,t),dx-60,1]],a,a+span*(j%2 ? .8 : 1));
      }
      jacket(shaded(ceramic,shade),89.4,115.6,32.6,a,span,4.1);
      jacket(shaded(ceramic,shade),119.4,165,32.6,a,span,3.8,iron,16);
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

function jumpCoils({ casting, sweep, pipe, plate }, { saddleLight }) {
  // Twin jump coils. The return, outside face, running conductor and two
  // polished lips are separate, so a light can travel under the arch.
  for (const arch of jumpArches) {
    const x = arch.station;
    const edge = (a,dx,dr) => archPoint(arch,a,dx,dr);
    const profile = [[-9,-6],[-9,-4,iron],[-9,-2,conductor],[-9,0,copper],
      [-7,1,brass],[-5,1,silver],[6,1,copper],[9,0,brass],[9,-6,brass],[-9,-6,iron]];
    profile.slice(1).forEach(([x2,r2,id],i) => {
      const [x1,r1] = profile[i];
      sweep(id,88,a => [edge(a,x1,r1),edge(a,x2,r2)],-1.43,1.365);
    });
    // An inner superconducting loop hangs from the bronze compression
    // arch. Open space between the rings stays visible from both cameras.
    sweep(carbon,80,t => [edge(t,-5,-11),edge(t,4,-11)],-1.41,1.35);
    sweep(flux,80,t => [edge(t,-5,-10.6),edge(t,-5,-14.8)],-1.41,1.35);
    sweep(steel,80,t => [edge(t,-5,-14.8),edge(t,4,-14.8)],-1.41,1.35);
    for (let k=-(ribs.count-1)/2; k<=(ribs.count-1)/2; k++) {
      const theta = k*ribs.apart;
      casting(brass,(u,v,h) => edge(theta+.041*(v-.5),mix(-6,5,u),-12.8+h),7.4,.08);
      sweep(k%3 ? steel : brass,3,t => [edge(t,-9,1.6),edge(t,9,1.6)],theta-.014,theta+.014);
    }
    // Reinforced saddles with narrow running lights on the near side.
    for (const [id,a,b,raise] of [[iron,1.25,1.4,3],[brass,1.26,1.29,4],...saddleLight]) {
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

function radiators(mesh, { bowStrip }) {
  const { plate, conduit, casting, tower } = mesh;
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
      plate(amber,mid-9,mid+9,.546*side,.594*side,23,1);
    }
    // Swept shoulders on the bow surround a narrow sensor aperture.
    for (const x of [1044,1088,1132,1176]) {
      const lift = 11-(x-1044)*.035;
      plate(iron,x,x+44,.5*side,.83*side,.4,lift,22);
      plate(armor,x+2,x+42,.51*side,.77*side,lift-2,4,21);
      plate(carbon,x+8,x+66,.755*side,.872*side,lift-1.6,1.4,3);
      bowStrip(mesh,x,side,lift);
    }
  }
  // Two narrow, stepped antenna housings flanking the observation deck.
  for (const z of [-14,14]) {
    tower(1050,360,z,[[0,9],[-15,5,armor],[-21,5,iron],[-22,4,brass],
      [-27,3.7,steel],[-29,3.7,flux],[-33,2.3,iron],[-41,0,steel]]);
  }
}

function superstructure(mesh, { galleryRim, galleryBox, bridgeFittings }) {
  const { casting, sweep, tower, pipe } = mesh;
  // The command deck is a stack of oval galleries with a raised glass
  // observation level and paired sensor masts visible from the dock.
  tower(1076,330,0,[
    [34,39],[24,25,iron],[23,27,silver],[21,23,iron],[19,22,brass],[17,21,silver],
    [14,33,iron],[11,36,brass],[8,36,windows],[7,38,iron],[6,42,silver],
    [5,47,iron],[3,47,windows],[1,49,brass],[0,49,lamp],[-4,39,silver],
    [-6,23,hull],
  ]);
  // Layered bridge buttresses, gallery mullions, navigation consoles and
  // dish mounts share the offset ellipse of the observation deck.
  const bridge = (r,a,y) => [1076+r*Math.cos(a),330+y,.58*r*Math.sin(a)];
  // An overhanging observation rim shelters the glass and antenna mounts.
  sweep(steel,80,a => [bridge(40,a,-4),bridge(52,a,-1.6)]);
  sweep(iron,80,a => [bridge(52,a,-1.6),bridge(54,a,-.5)]);
  sweep(galleryRim,80,a => [bridge(54,a,-.5),bridge(53.2,a,1.8)]);
  sweep(brass,80,a => [bridge(53.2,a,1.8),bridge(46,a,3)]);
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
      galleryBox(mesh,(u,v,h) => bridge(36+h,a+u*.1,6+8*v));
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
  bridgeTower(mesh,bridge);
  bridgeFittings(mesh,bridge);
}

function spire({ tower, casting, pipe }, x, foot, tip) {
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

// Foot and tip of the slim masts along the spine. Two spires of her first design stand among them.
const masts = [[640,321,276],[862,341,303],[986,352,312],[1004,353,325]];
const spires = [[665,321,258],[1174,366,336]];

/** The parts of which there is another design, as she was built. The other one is in wanderer-detail.mjs. */
const asBuilt = {
  bayWindows({ plate }, start, end) {
    for (let x=start; x<end-2; x+=4.35) {
      plate(x%9>5 ? lamp : amber,x,x+3.4,1.348,1.418,7.2,.83);
    }
  },
  // Rings of the docking port from its rim to its middle: lift, radius and material.
  portDoor: [[8,10,cavity],[6,9,iron],[7,8,brass],[6,6,iron],[5,4,lamp],[5,0,lamp]],
  portLight({ sweep }, port, i, a) {
    sweep(i%3 ? amber : flux,4,t => [port([8.3,10.5],t),port([8.3,12.7],t)],a+.04,a+.44);
  },
  // Material, left and right edge, and lift.
  cableRace: [[copper,-5,4,10.4],[brass,4,5,10.7]],
  // Material, first and last angle, and lift.
  saddleLight: [[lamp,1.322,1.358,4]],
  bowStrip({ plate }, x, side, lift) {
    plate(flux,x+12,x+62,.772*side,.856*side,lift-1,1.7,3);
  },
  galleryRim: flux,
  galleryBox({ casting }, place) { casting(brass,place,2.4); },
  bridgeFittings() {},
  fittings() {},
};

export function buildShip(design = asBuilt) {
  const mesh = geometry();
  pressureHull(mesh);
  armorCourses(mesh);
  nameplates(mesh);
  recoveryBay(mesh,design);
  dockingPort(mesh,design);
  energyLines(mesh);
  machineryBays(mesh);
  thrustChambers(mesh);
  jumpCoils(mesh,design);
  radiators(mesh,design);
  superstructure(mesh,design);
  observatory(mesh);
  highGainAntenna(mesh);
  for (const [x,foot,tip] of masts) mast(mesh,x,foot,tip);
  for (const [x,foot,tip] of spires) spire(mesh,x,foot,tip);
  habitat(mesh);
  bow(mesh);
  design.fittings(mesh);
  navigationLights(mesh);
  // The arms come last, so that a shot in which they rest can leave them out.
  const resting = mesh.corners();
  ringArms(mesh);
  return { ...mesh.finish(), resting };
}
