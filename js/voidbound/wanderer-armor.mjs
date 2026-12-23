import {
  mix, skin, shaded, frames,
  iron, steel, brass, silver, cavity, amber, windows, lamp, ceramic, foil, tempered,
} from './wanderer-mesh.mjs';
import { lettering, paintedField, warningBand } from './wanderer-markings.mjs';

// Neighbouring plates come from different batches of ceramic.
const batch = n => .45+.4*(Math.abs(Math.sin(n*12.9898)*43758.5453)%1);

/** Large calm plates with dark gaps between them. The machinery shows only where a plate is missing. */
export function armorCourses(mesh) {
  const { panel, plate, conduit } = mesh;
  function course(stations, low, high, {rise, rake = 0, open = []}) {
    stations.slice(1).forEach((end,i) => {
      const from = stations[i], gap = 2.3;
      if (open.includes(i)) {
        plate(cavity,from,end,low,high,.2,1.5,rake);
        return;
      }
      const cut = [9/(end-from-gap),.16];
      panel(shaded(ceramic,batch(from+low)),{from:from+gap,to:end,low,high,level:.4,rise,rake,
        ...i%2 ? {fore:cut} : {aft:cut}});
    });
  }
  // Spine deck, between the heat exchangers.
  course([506,548,598],-.4,.4,{rise:5});
  for (const side of [1,-1]) {
    const flank = (stations,low,high,look) => side > 0 ? course(stations,low,high,look)
      : course(stations,-high,-low,{...look,rake:-look.rake});
    flank([788,836,872,914,968,1010],.5,.93,{rise:6.2,rake:6,open:[1]});
    flank([747,818,886,942,1004],2.2,2.64,{rise:5,rake:-9});
  }
  // The missing plate on the shoulder: pumps and pipes on a bed of cold rails.
  for (let i=0; i<4; i++) conduit(i%2 ? brass : steel,1.1,[[838,.55+.1*i,1],[843,.55+.1*i,5],[869,.55+.1*i,5],[874,.55+.1*i,1]]);
  for (const x of [845,856,867]) plate(iron,x,x+3,.53,.91,2,4.6,4);
}

/** Her name at the bow, where the shuttles approach. It has a dark plate of its own and two lamps. */
export function nameplates(mesh) {
  const { panel, pipe, lathe } = mesh;
  for (const side of [1,-1]) {
    const band = (low,high) => side > 0 ? {low,high} : {low:-high,high:-low};
    panel(shaded(ceramic,.4),{from:1014,to:1120,...band(.77,1.2),level:.4,rise:4.6,fore:[.06,.2]});
    paintedField(mesh,{from:1021,to:1111,...band(.815,1.165),lift:5.4});
    lettering(mesh,'STARGAZER',{from:1026,to:1106,...band(.865,1.11),lift:5.8});
    for (const x of [1045,1087]) {
      const foot = skin(x,.775*side,4), elbow = skin(x,.77*side,11), head = skin(x,.83*side,11.5);
      pipe(steel,.45,[foot,elbow,head],5);
      lathe(head,[0,1,0],[[-1,0],[-1,1,iron],[1,1.5,iron],[1,0,lamp]],8);
    }
  }
}

/** A strip of real windows, one unit of the light for each pane. */
function windowRow({ quad }, from, to, angle, height, lift, seed, pane = 2.3) {
  const stops = [from,...frames.map(([x]) => x).filter(x => x > from && x < to),to];
  stops.slice(1).forEach((end,i) => {
    const start = stops[i], a = seed+(start-from)/pane, b = seed+(end-from)/pane;
    quad(windows,[...skin(start,angle,lift),a],[...skin(end,angle,lift),b],
      [...skin(end,angle+height,lift),b],[...skin(start,angle+height,lift),a]);
  });
}

/** Three decks of cabins between the jump drive and the bow. Each window is as wide as a person. */
export function habitat(mesh) {
  const { panel, plate } = mesh;
  const [aft, fore] = [992,1136];
  panel(cavity,{from:aft,to:fore,low:1.225,high:1.72,level:.2,rise:1.6});
  for (let deck=0; deck<3; deck++) {
    const a = 1.29+deck*.135;
    windowRow(mesh,aft+7+deck*3,fore-6-deck*7,a+.006,.032,2.4,deck*31.7);
    panel(shaded(ceramic,.75-.2*deck),{from:aft+2,to:fore-2-deck*6,low:a+.066,high:a+.12,level:1.4,rise:4.2,bevel:.8});
  }
  panel(shaded(ceramic,.8),{from:aft-2,to:fore,low:1.215,high:1.275,level:1,rise:5,bevel:.9});
  // Bulkheads divide the decks into cabins, common rooms and stairs.
  for (const x of [aft-2,aft+34,aft+76,aft+112]) {
    panel(shaded(ceramic,.45),{from:x,to:x+5,low:1.215,high:1.7,level:1,rise:6,bevel:.9});
  }
  plate(lamp,aft+38,aft+39,1.24,1.66,6.4,.3);
}

/** Frames around the machinery on the flank turn an even crust into rooms with a purpose. They feed the ribbed trunk before them. */
export function machineryBays(mesh) {
  const { panel, plate, lathe, conduit } = mesh;
  for (const {from,to,low,high,tanks} of [
    {from:514,to:551,low:1.375,high:1.66,tanks:2},
    {from:554,to:577,low:1.375,high:1.66,tanks:1},
  ]) {
    panel(cavity,{from,to,low,high,level:.2,rise:1.4});
    // Lintel, sill and posts stand proud of everything inside.
    for (const a of [low-.03,high-.02]) panel(shaded(ceramic,.5),{from:from-2,to:to+2,low:a,high:a+.05,level:.4,rise:8,bevel:.8});
    for (const x of [from-2,to-1]) panel(shaded(ceramic,.4),{from:x,to:x+3,low,high,level:.4,rise:7.4,bevel:.8});
    for (let i=0; i<tanks; i++) {
      const a = mix(low,high,(i+.55)/(tanks+.6));
      const at = skin(from+6,a,4), way = skin(to-5,a,4).map((v,k) => v-at[k]), length = Math.hypot(...way);
      lathe(at,way,[[-1.5,0],[-1.5,2.4,steel],[0,3.4,silver],[.4*length,3.4,silver],[.4*length,3.9,brass],
        [.46*length,3.9,brass],[.46*length,3.4,iron],[length,3.4,silver],[length+1.5,2,steel],[length+1.5,0,steel]],10);
    }
    warningBand(mesh,{from,to,low:high-.005,high:high+.017,lift:8.7});
    const a = high-.05;
    conduit(brass,.8,[[from+1,a,2],[from+4,a,5],[to-6,a,5],[to-3,a-.05,3]]);
    for (let x=from+8; x<to-6; x+=9) plate(x%2 > 1 ? iron : steel,x,x+4,a-.035,a+.012,2,5.4);
    plate(amber,to-6,to-3,low+.03,low+.045,2,3);
  }
}

/** Long blades of armor close around a row of instruments. The spar with the field emitter runs through collars. */
export function bow(mesh) {
  const { panel, plate, sweep, pipe, conduit } = mesh;
  for (const side of [1,-1]) {
    const band = (low,high) => side > 0 ? {low,high} : {low:-high,high:-low};
    panel(shaded(ceramic,.6),{from:1124,to:1203,...band(.86,1.27),level:.3,rise:4,rake:side*5,fore:[.5,.42]});
    panel(shaded(ceramic,.35),{from:1140,to:1214,...band(1.5,1.78),level:.3,rise:3.4,fore:[.4,.4]});
    // The slot between the blades.
    panel(cavity,{from:1128,to:1206,...band(1.29,1.48),level:.1,rise:.9});
    conduit(brass,.6,[[1130,1.44*side,2],[1204,1.44*side,2]]);
    for (let i=0; i<7; i++) {
      const x = 1136+i*10;
      plate(i%3 ? silver : iron,x,x+5.5,side*1.32,side*1.41,1,2.2);
    }
  }
  const collar = (x,length,rise,id) => {
    const ring = (at,a,lift) => skin(at,a,lift);
    sweep(iron,20,a => [ring(x-1,a,0),ring(x,a,rise)]);
    sweep(id,20,a => [ring(x,a,rise),ring(x+length,a,rise*.9)]);
    sweep(iron,20,a => [ring(x+length,a,rise*.9),ring(x+length+1,a,0)]);
  };
  collar(1212,5,3.4,steel);
  collar(1219,1.6,3.1,brass);
  collar(1244,4,3,tempered);
  collar(1262,2.4,2.6,brass);
  // Four particle probes stand around the spar and frame the light at its tip.
  for (const a of [.8,2.3,-.8,-2.3]) {
    const start = skin(1214,a,2), end = [1262,skin(1262,a,12)[1],skin(1262,a,12)[2]];
    const middle = start.map((v,k) => mix(v,end[k],.55));
    pipe(silver,.62,[start,middle,end],5);
    pipe(shaded(foil,.6),1.5,[middle.map((v,k) => mix(v,end[k],.25)),middle.map((v,k) => mix(v,end[k],.55))],6);
  }
}
