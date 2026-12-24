import {
  tau, mix, skin, unit, shaded,
  iron, steel, brass, silver, cavity, carbon, weathered, lamp, beacon, windows,
  ceramic, foil, portLight, starboardLight, strobe,
} from './wanderer-mesh.mjs';
import { instrumentPivots } from './wanderer-frame.mjs';

const upward = [0,-1,0];
const lightAt = (mesh,[x,y,z],finish,size = 1.7) =>
  mesh.lathe([x,y,z],upward,[[-size,0],[-.7*size,.7*size,finish],[0,size,finish],[.7*size,.7*size,finish],[size,0,finish]],8);

/** The reason for the voyage: a dome with the great telescope, open towards the stars. */
export function observatory(mesh) {
  const { lathe, sweep, pipe } = mesh;
  const x = instrumentPivots[1], foot = skin(x,0)[1];
  // A well in the deck holds the drum. Eight mounts reach down to the frames.
  lathe([x,foot+4,0],upward,[[0,29],[8,29,iron],[9.5,27,steel],[9.5,23.5,steel],[2,22.5,cavity],[2,19,lamp],
    [11,19,shaded(ceramic,.4)],[11,20.4,brass],[12.6,20.4,brass],[12.6,17,cavity]],36);
  for (let i=0; i<8; i++) {
    const a = (i+.5)*tau/8;
    mesh.casting(i%2 ? steel : iron,(u,v,h) => {
      const r = mix(31,20,u), b = a+mix(-.1,.1,v);
      return [x+r*Math.cos(b),foot+mix(6,-7,u)-h,r*Math.sin(b)];
    },3,.08);
  }
  for (let i=0; i<20; i++) {
    const a = i*tau/20, at = (r,y,da) => [x+r*Math.cos(a+da),foot-y,r*Math.sin(a+da)];
    mesh.quad(i%7 === 2 ? iron : lamp,at(19.2,3.4,-.06),at(19.2,3.4,.06),at(19.2,5.4,.06),at(19.2,5.4,-.06));
  }
  // The slit runs over the top. It looks to starboard, clear of the arches.
  const radius = 17, middle = [x,foot-8.4,0], heading = 1.95, half = 4.6;
  const [cx,sx] = [Math.cos(heading),Math.sin(heading)];
  const shell = (r,lift,across) => {
    const span = Math.sqrt(Math.max(0,r*r-across*across));
    const [along,up] = [span*Math.cos(lift),span*Math.sin(lift)];
    return [middle[0]+along*cx-across*sx,middle[1]-up,middle[2]+along*sx+across*cx];
  };
  const rings = 9;
  mesh.turning(2,() => {
    for (const side of [-1,1]) {
      for (let i=0; i<rings; i++) {
        const [a,b] = [i,i+1].map(k => side*mix(half,radius,Math.sin(k/rings*Math.PI/2)));
        sweep(shaded(ceramic,i%3 === 2 ? .3 : .55),20,t => [shell(radius,t,a),shell(radius,t,b)],0,Math.PI);
      }
      // Rails of the shutter, and the shutter pushed back over the crown.
      sweep(steel,20,t => [shell(radius,t,side*half),shell(radius+1.6,t,side*half)],0,Math.PI);
      sweep(brass,20,t => [shell(radius+1.6,t,side*half),shell(radius+1.6,t,side*(half+1.5))],0,Math.PI);
    }
    sweep(shaded(ceramic,.2),12,t => [shell(radius+.8,t,-half),shell(radius+.8,t,half)],1.75,Math.PI);
    sweep(carbon,20,t => [shell(radius-7,t,-half),shell(radius-7,t,half)],0,1.8);
    const aim = unit([cx*.8,-.62,sx*.8]);
    const eye = middle.map((v,k) => v+aim[k]*5.6);
    lathe(eye,aim,[[0,4.2],[13,4.2,shaded(foil,.7)],[13,4.8,brass],[15.5,4.8,brass],[15.5,3.8,steel],[12,3.4,carbon],[12,0,carbon]],16);
    pipe(steel,.45,[[x-20,foot-7,-5],[x-21,foot-13,-5],[x-21,foot-13,5],[x-20,foot-7,5]],4);
  });
}

/** The dish that keeps the line to Earth. It looks back past the engines. */
export function highGainAntenna({ lathe, pipe, casting, turning }) {
  const x = instrumentPivots[0], foot = skin(x,0)[1]+1;
  casting(iron,(u,v,h) => [x+mix(-17,17,u),foot+3-h,mix(-13.5,13.5,v)],6,.1);
  casting(shaded(ceramic,.3),(u,v,h) => [x+mix(-10,10,u),foot-3-h,mix(-8,8,v)],6,.14);
  for (const side of [-1,1]) for (const dx of [-14,14]) {
    pipe(steel,.9,[[x+dx,foot-1,side*11],[x+.25*dx,foot-13,side*2]],5);
  }
  const hub = [x,foot-19,0], axis = unit([-.5,-.42,.72]);
  lathe([x,foot-9,0],upward,[[0,5],[3,5,iron],[4,3,steel],[8,2.4,shaded(ceramic,.6)],[10,3.6,brass],[13,3.2,iron],[13,0,iron]],12);
  const dish = [[-3,0],[-3,3.4,iron],[0,4,iron]], bowl = [];
  for (let i=0; i<=6; i++) {
    const r = 12.5*i/6;
    bowl.push([1+r*r/29,r,shaded(ceramic,i%3 ? .8 : .1)]);
  }
  turning(1,() => {
    lathe(hub,axis,dish,12);
    lathe(hub,axis,bowl,32);
    lathe(hub,axis,[[bowl[6][0],12.5],[bowl[6][0]+.8,12.9,brass],[bowl[6][0]-.6,12.9,steel],[-1,5,shaded(ceramic,.1)]],32);
    for (let j=0; j<12; j++) {
      const a = j*tau/12;
      lathe(hub,axis,bowl.slice(1).map(([way,r]) => [way+.7,r,steel]),1,a-.022,a+.022);
    }
    const focus = hub.map((v,k) => v+axis[k]*11);
    for (let i=0; i<3; i++) {
      const a = i*tau/3+.5, side = unit([axis[1],-axis[0],0]);
      const up = [axis[1]*side[2]-axis[2]*side[1],axis[2]*side[0]-axis[0]*side[2],axis[0]*side[1]-axis[1]*side[0]];
      const rim = hub.map((v,k) => v+axis[k]*3.7+8.8*(Math.cos(a)*side[k]+Math.sin(a)*up[k]));
      pipe(steel,.42,[rim,focus],4);
    }
    lathe(focus,axis,[[-1.6,0],[-1.6,1.9,brass],[1.4,1.5,shaded(foil,.6)],[1.4,0,iron]],8);
  });
}

/** A slim mast on a small deckhouse: stays, yards with instruments, a light at the truck. */
export function mast(mesh, x, foot, tip, light = beacon) {
  const { casting, pipe } = mesh;
  const height = foot-tip, at = (dx,share,z) => [x+dx,foot-height*share,z];
  const house = Math.min(9,.2*height);
  casting(shaded(ceramic,.55),(u,v,h) => [x+mix(-10,9,u),foot+3-h,mix(-7,7,v)],house+3,.1);
  casting(shaded(ceramic,.25),(u,v,h) => [x+mix(-7,4,u),foot-house-h,mix(-4.5,4.5,v)],.6*house,.12);
  pipe(silver,1.15,[at(-1,.2,0),at(-1,.62,0)],6);
  pipe(silver,.62,[at(-1,.62,0),at(-1,1,0)],5);
  for (const z of [-5,5]) pipe(steel,.5,[at(-8,.18,z),at(-1.4,.58,0)],4);
  pipe(steel,.5,[at(8,.18,0),at(-.6,.58,0)],4);
  const spread = Math.min(9,.24*height);
  for (const [share,size] of [[.5,spread],[.66,.72*spread],[.8,.4*spread]]) {
    pipe(steel,.5,[at(-1,share,-size),at(-1,share,size)],4);
    for (const side of [-1,1]) mesh.lathe(at(-1,share,side*size),upward,[[-1.3,0],[-1.3,1,brass],[1.6,1,shaded(foil,.5)],[1.6,0,iron]],6);
  }
  casting(steel,(u,v,h) => at(-3.2+h,mix(.55,.62,u),mix(-3.4,3.4,v)),1.2,.1);
  lightAt(mesh,at(-1,1.02,0),light,1.25);
}

/** Red to port and green to starboard on the wings of the bridge, as on every ship. White at bow and stern. */
export function navigationLights(mesh) {
  const [wing, deck] = [32.4,330];
  lightAt(mesh,[1076,deck,wing],starboardLight,1.5);
  lightAt(mesh,[1076,deck,-wing],portLight,1.5);
  lightAt(mesh,skin(1226,0,3),strobe,1.4);
  lightAt(mesh,skin(520,0,11.5),strobe,1.6);
}

/** The bridge stands on a neck, above a balcony. Radar and the lookout crown it. */
export function bridgeTower(mesh, bridge) {
  const { casting, lathe, pipe, sweep, quad } = mesh;
  // A raked neck fairs the saucer into the deck below it.
  for (const [sign,reach] of [[-1,34],[1,40]]) {
    for (const z of [-1,1]) {
      casting(shaded(ceramic,.6),(u,v,h) => {
        const x = 1076+sign*mix(mix(12,20,v),mix(reach-6,reach+14,v),u);
        return [x,mix(342,358,v)-(1-v)*u*6,z*(mix(9,14,v)+h)];
      },2.4,.05);
    }
  }
  // Three steps up from the roof. The top one is glass all around.
  const step = (r,y0,y1,id) => sweep(id,36,a => [bridge(r[0],a,y0),bridge(r[1],a,y1)]);
  step([25,24],-6,-13,shaded(ceramic,.5));
  step([24,17],-13,-14,shaded(ceramic,.4));
  step([15.5,16.5],-14,-19,iron);
  for (let i=0; i<14; i++) {
    const a = i*tau/14;
    quad(windows,[...bridge(16.6,a+.04,-14.8),i*3+.1],[...bridge(16.6,a+.4,-14.8),i*3+1.6],
      [...bridge(17.2,a+.4,-18.4),i*3+1.6],[...bridge(17.2,a+.04,-18.4),i*3+.1]);
  }
  step([16.5,19],-19,-19.6,brass);
  step([19,18],-19.6,-21.4,shaded(ceramic,.55));
  step([18,0],-21.4,-22.6,shaded(ceramic,.55));
  // Lattice mast with a turning radar beam at rest.
  const top = 257.5-330, legs = [[-5,-4],[-5,4],[5,0]];
  for (const [dx,z] of legs) pipe(silver,.75,[[1074+dx,330-22,z],[1074+.2*dx,330-52,.2*z]],5);
  for (const h of [-29,-36,-43]) {
    const share = 1+(h+22)/38;
    for (let i=0; i<3; i++) pipe(steel,.42,[i,(i+1)%3].map((k,j) => {
      const s = share-(j ? .1 : 0);
      return [1074+legs[k][0]*s,330+h-(j ? 3 : 0),legs[k][1]*s];
    }),4);
  }
  pipe(silver,.6,[[1074,278,0],[1074,330+top,0]],5);
  casting(shaded(ceramic,.6),(u,v,h) => [1079+h,mix(294,299,v),mix(-11,11,u)],1.6,.06);
  pipe(steel,.5,[[1074,283,-8],[1074,283,8]],4);
  lathe([1074,277,0],upward,[[-2,0],[-2,2.6,brass],[2,2.6,shaded(foil,.6)],[2,0,iron]],8);
  lightAt(mesh,[1074,330+top,0],strobe,1.3);
  observationDeck(mesh,bridge);
  // The balcony rail, at the height of a person.
  const rail = [];
  for (let i=0; i<=36; i++) rail.push(bridge(51,i*tau/36,-6.5));
  pipe(steel,.38,rail,4);
  for (let i=0; i<18; i++) pipe(steel,.32,[bridge(51,i*tau/18,-1.5),bridge(51,i*tau/18,-6.5)],3);
}

/**
 * What makes the observation deck a place where people work: plated roofs, a second gallery of windows under the
 * overhang, lamps along the rim, curved buttresses down to the hull, instruments and three needles aft.
 */
function observationDeck({ casting, pipe, sweep, quad, tower, lathe }, bridge) {
  // Plates on the balcony roof, with open joints between them. Every fifth is a hatch.
  for (let i=0; i<16; i++) {
    const a = i*tau/16, wide = tau/16*.9, hatch = i%5 === 2;
    casting(shaded(ceramic,.35+.5*Math.abs(Math.sin(i*2.7))),(u,v,h) => bridge(mix(27,hatch ? 36 : 45,u),a+v*wide,mix(-5.7,-3.4,u)-h),1,.05,iron);
    if (hatch) casting(iron,(u,v,h) => bridge(mix(38,44,u),a+(.2+.6*v)*wide,mix(-4.6,-3.6,u)-h),1.5,.12,brass);
  }
  // Ribs over the roof, from the lookout down to the rim.
  for (let i=0; i<6; i++) {
    const a = (i+.5)*tau/6;
    pipe(silver,.62,[bridge(24.6,a,-13.4),bridge(28,a,-8.2),bridge(38,a,-5.8),bridge(50,a,-3)],3);
  }
  // Windows on the upper step.
  for (let i=0; i<16; i++) {
    const a = i*tau/16;
    quad(windows,[...bridge(25.1,a+.03,-8.8),i*4+.1],[...bridge(25.1,a+.35,-8.8),i*4+3.1],
      [...bridge(24.6,a+.35,-11.4),i*4+3.1],[...bridge(24.6,a+.03,-11.4),i*4+.1]);
  }
  // The rim: a fine moulding above the line of light, clamps across it, and lamps below.
  sweep(brass,40,a => [bridge(54.4,a,-1.1),bridge(53.4,a,-1.7)]);
  for (let i=0; i<32; i++) {
    const a = i*tau/32;
    const wide = i%4 ? .02 : .036;
    quad(i%4 ? steel : brass,bridge(53,a,-2.9),bridge(53,a+wide,-2.9),bridge(54.8,a+wide,-1),bridge(54.8,a,-1));
  }
  for (let i=0; i<24; i++) {
    const a = (i+.5)*tau/24;
    quad(lamp,bridge(48.6,a,3.4),bridge(48.6,a+.034,3.4),bridge(50.6,a+.034,3.1),bridge(50.6,a,3.1));
  }
  // The gallery under the overhang, floor by floor.
  for (const [r,y,panes] of [[36.6,8.2,32],[33.4,12,28]]) for (let i=0; i<panes; i++) {
    const a = i*tau/panes, wide = tau/panes*.8;
    quad(windows,[...bridge(r+.5,a,y+2.2),i*2+.1],[...bridge(r+.5,a+wide,y+2.2),i*2+1.9],
      [...bridge(r+.9,a+wide,y),i*2+1.9],[...bridge(r+.9,a,y),i*2+.1]);
  }
  sweep(brass,36,a => [bridge(38.4,a,11),bridge(37.2,a,11.8)]);
  // Buttresses sweep from under the gallery down to the hull and spread at the foot.
  for (let i=0; i<7; i++) {
    const a = (i+.5)*tau/7, line = [[37,11],[27,16],[24.6,22],[30,29],[42,34]];
    line.slice(1).forEach(([r,y],k) => {
      const [r0,y0] = line[k], thick = mix(.07,.13,k/3);
      casting(shaded(ceramic,.45+.3*(i%2)),(u,v,h) => bridge(mix(r0,r,u)+h,a+(v-.5)*thick*30/mix(r0,r,u),mix(y0,y,u)),2.6,.04,iron);
    });
  }
  // Instruments on the roof: two receivers and their boxes.
  for (const [a,tilt] of [[.62,.5],[2.4,-.4]]) {
    const foot = bridge(36,a,-6), head = [foot[0],foot[1]-6,foot[2]];
    pipe(steel,.7,[foot,head],5);
    lathe(head,[tilt,-.8,Math.sin(a)*.6],[[-.6,0],[-.6,1.2,iron],[1.4,4.2,shaded(ceramic,.8)],[1.7,4.2,brass],[.4,.6,shaded(foil,.5)]],8);
  }
  for (let i=0; i<3; i++) {
    const a = 3.6+i*.8, r = 33+5*(i%2);
    casting(i%3 ? weathered : iron,(u,v,h) => bridge(r+3.6*u,a+v*.085,-5.4-h),2.2+1.6*(i%3),.1,brass);
  }
  // Three needles stand aft of the lookout, the middle one tallest.
  for (const [dx,z,height] of [[-13,-7,27],[-17,0,44],[-13,7,31]]) {
    tower(1076+dx,330-13,z,[[0,3.6],[-3.4,2.6,brass],[-.44*height,1.7,shaded(ceramic,.6)],[-.48*height,2.2,brass],[-.5*height,1.1,iron],[-height,.12,silver]]);
    for (const share of [.24,.6]) pipe(steel,.3,[[1076+dx,330-13-share*height,z-3.2],[1076+dx,330-13-share*height,z+3.2]],4);
  }
}
