import {
  tau, mix, skin, unit, shaded,
  iron, steel, brass, silver, cavity, carbon, lamp, beacon,
  ceramic, foil, portLight, starboardLight, strobe,
} from './wanderer-mesh.mjs';
import { drawingPoint, instrumentPivots } from './wanderer-frame.mjs';

const upward = [0,-1,0];
const lightAt = (mesh,[x,y,z],finish,size = 1.7) =>
  mesh.globe([x,y,z],upward,[[-size,0],[-.7*size,.7*size,finish],[0,size,finish],[.7*size,.7*size,finish],[size,0,finish]],8);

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

// Mount the red and green lights on the bridge lip, the strobe on its tallest aerial.
const bridgeLights = {
  port: drawingPoint([1035,128.3,-52.9]),
  starboard: drawingPoint([1035,128.3,52.9]),
  masthead: drawingPoint([1033,197.39,0]),
};

/** Red to port and green to starboard on the wings of the bridge, as on every ship. White at bow and stern. */
export function navigationLights(mesh) {
  const { port, starboard, masthead } = bridgeLights;
  lightAt(mesh,starboard,starboardLight,.52);
  lightAt(mesh,port,portLight,.52);
  lightAt(mesh,masthead,strobe,.18);
  lightAt(mesh,skin(1226,0,3),strobe,1.4);
  lightAt(mesh,skin(520,0,11.5),strobe,1.6);
}
