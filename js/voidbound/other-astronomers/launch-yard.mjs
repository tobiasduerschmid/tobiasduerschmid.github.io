// Two instrument banks watch the same hull. The tower at the left houses
// the pilots' gallery, the one at the right the fuel works. The smaller
// relays keep the launch in sight as it clears the water.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { amber, bronze, fibre, finish, foil, foundry, grille, lantern, moving,
  nacre, opal, panes, pivot, radial, row, shell, turn } from './launch-yard-metal.mjs';
import { tideWorks } from './launch-current.mjs';
import { express } from './launch-express.mjs';
import { harbour, linkBanks } from './launch-yard-docks.mjs';
import { serviceCraft } from './launch-yard-traffic.mjs';
import { bankOffset, harbourBearing } from './launch-channel.mjs';

// Metres along and behind the two banks, height and width relative to the
// mould, then the level of the hull each instrument follows.
const banks = [
  [[-39,112,1.08,1.15,40],[-51,145,1.25,1.02,-9],[-67,165,.84,.94,36],
    [-63,191,.78,.82,-29],[-85,143,.98,1.16,13],[-113,138,1.71,1.36,7],[-94,187,.91,.85,-33]],
  [[39,115,1.26,1.2,11],[41,155,1.28,1.18,42],[29,181,1.48,1.16,-26],
    [4,216,1.26,1.1,33],[72,185,1.88,1.27,-23],[91,151,1.54,1.21,20],[58,207,1.36,1.4,6]],
];

function lookoutDecks(kit,{decks,arches}) {
  const {cast,ring}=kit;
  for(const [h,r] of decks){
    cast(bronze,[[h-3,2.8],[h-1,r*.9],[h-.55,r*1.07],[h,r*1.07],[h+.16,r*.89]]);
    cast(panes,[[h,r*.95],[h+2.2,r],[h+4.4,r*.97]]);
    cast(bronze,[[h+4.23,r*.86],[h+4.42,r*1.09],[h+5,r*1.05],[h+6.85,r*.46]]);
    ring(fibre,h-.25,r*1.067,.16);
    ring(foil,h+2.22,r*1.051,.13);
    for(let j=0;j<8;j++) {
      const a=turn*(j+.5)/8;
      kit.strand(bronze,.20,5,5,t=>radial(a,r*(1.03+.045*Math.sin(t*Math.PI)),h-.46+5*t));
      if(arches) for(const hand of [-1,1]) {
        kit.strand(bronze,.105,6,5,t=>radial(a+hand*t*t*.39,r*(1.045+.03*Math.sin(t*Math.PI)),h+2.1+t*2.47));
      }
    }
  }
}

// A suspended landing curves out beyond the glass. Gallery rafters line up
// with the roof bearings above it. Each carries its own small amber lamp.
function balcony(kit,h,r) {
  kit.ring(grille,h,r,.39);
  kit.ring(foil,h+1.22,r,.135);
  for(let j=0;j<24;j++){
    const a=turn*j/24;
    kit.strand(bronze,.115,2,5,t=>radial(a,r,h+t*1.22));
    kit.strand(bronze,.16,4,5,t=>radial(a,r-2.1*t,h-2.7*t*t));
    if(j%3===0) kit.lens(amber,radial(a,r,h+1.32),[.21,.26,.21],7,4);
  }
}

// The pilots' balcony is reached along a spiral ramp. Between the landings
// the dry routes and the power lines wind round the opposite side.
function pilotHouse(kit) {
  lookoutDecks(kit,{decks:[[22,6.25],[44,7.1]],arches:true});
  balcony(kit,43.3,8.05);
  for(let j=0;j<6;j++){
    const trace=(t,r)=>radial(j*turn/6+.63*t,r+5.8-2.75*Math.sin(t*Math.PI),26.6+16.4*t);
    kit.strand(bronze,.51,13,6,t=>trace(t,0));
    kit.strand(fibre,.18,13,5,t=>trace(t,.46));
    kit.strand(grille,.61,10,6,t=>radial(j*turn/6-.28*t,6.8-3.3*Math.sin(2.8*t),2+19*t));
  }
  const spiral=(t,y)=>radial(t*turn*1.15+.83,6.4+.44*t,26+18*t+y);
  kit.strand(grille,.52,64,7,t=>spiral(t,0));
  kit.strand(foil,.14,64,5,t=>spiral(t,.53));
  for(let i=0;i<12;i++) kit.strand(bronze,.19,4,5,t=>{
    const u=(i+.5)/12;
    return radial(u*turn*1.15+.83,6.4+.44*u-4.15*t,26+18*u-t*2);
  });
}

// Condensers sit in sealed cages. A bundle at each end returns to the
// riser inside the central shaft. The outer band bears the lifting load.
function condenser(kit,a) {
  const q=(x,y,z)=>[x*Math.cos(a)-z*Math.sin(a),y,x*Math.sin(a)+z*Math.cos(a)];
  kit.lens(nacre,q(5.9,35,0),[1.48,6.7,1.48],14,12);
  for(const h of [-1,1]){
    kit.strand(grille,.68,6,7,t=>q(5.9-2.7*t*t,35+h*(6.35+2.68*t),0));
    kit.lens(foil,q(5.9,35+6.15*h,0),[1.11,.84,1.11],10,6);
    kit.strand(bronze,.20,16,5,t=>q(5.9+1.4*Math.cos(turn*t),35+h*2.38,1.4*Math.sin(turn*t)),true);
  }
  for(let i=0;i<4;i++) kit.strand(bronze,.12,11,5,t=>{
    const r=1.52*Math.sin(Math.PI*t), angle=.79+i*turn/4+.48*t;
    return q(5.9+r*Math.cos(angle),35-6.77*Math.cos(Math.PI*t),r*Math.sin(angle));
  });
}

function fuelWorks(kit) {
  lookoutDecks(kit,{decks:[[22,7.24],[44,5.73]],arches:true});
  balcony(kit,21.3,8.18);
  kit.ring(bronze,36.2,7.73,.35);
  kit.ring(fibre,36.44,7.84,.17);
  for(let j=0;j<6;j++){
    const a=turn*j/6;
    condenser(kit,a);
    kit.strand(bronze,.47,9,6,t=>radial(a,7.42-3.74*Math.sin(t*Math.PI),2+19*t));
    kit.strand(bronze,.28,4,5,t=>radial(a+.45,2+5.87*t,34+2.2*t));
  }
}

// Lighter relays use pressure hulls slung low between the decks. The spaces
// between the spokes remain open to the sea all the way through the frame.
function relay(kit) {
  lookoutDecks(kit,{decks:[[22,5.48],[44,5.3]],arches:false});
  kit.lens(lantern,[0,34.8,0],[3.07,5.08,3.07],14,8);
  kit.ring(bronze,34.8,3.15,.26);
  kit.ring(fibre,35.03,3.19,.105);
  for(let j=0;j<6;j++) {
    // Tie each leg into the flared footing and the gallery sill above.
    const a=j*turn/6;
    kit.strand(bronze,t=>.58-.31*t,6,5,t=>
      radial(a-.45*t,6.48-2.98*Math.sin(2.72*t),1+20.1*t));
  }
  for(let j=0;j<5;j++){
    kit.strand(foil,.28,7,5,t=>radial(j*turn/5+.93*t,4.95-.91*Math.sin(t*Math.PI),26.9+16*t));
  }
}

function telescope(kit,steps) {
  for(const side of [-1,1]){
    const horn=(t,dr)=>[side*(4.4+2.8*Math.sin(4.5*t)-.63*t+dr),49+21*t,t*1.9];
    kit.strand(bronze,t=>.87-.74*t,steps,6,t=>horn(t,0));
    kit.strand(fibre,t=>.21-.10*t,steps,5,t=>horn(t,-.83+.72*t));
    kit.lens(amber,horn(1,0),[.21,.41,.21],8,4);
    kit.strand(bronze,.31,2,6,t=>[side*(4.5+2.4*t),pivot,t*.8]);
    // The upper vanes carry a cascade of signal lanterns above the glass.
    if(steps>20) for(let i=0;i<5;i++){
      const u=.27+i*.105, [x,y,z]=horn(u,0);
      kit.strand(foil,.15,5,5,t=>[x+side*t*2.36,y+2.65*t*t,z-1.28*t]);
      kit.lens(i%2?fibre:amber,[x+side*2.36,y+2.65,z-1.28],[.27,.51,.27],8,5);
    }
  }
}

// An exposed fork leaves the upper horizon unobstructed, with a pair of
// navigation beacons standing outboard of the bearing.
function fork(kit) {
  for(const side of [-1,1]) {
    const arm=(t,r)=>[side*(3.14+4.4*Math.sin(t*1.32)+r),49+9*t,t*.38];
    kit.strand(grille,t=>1.2-.47*t,10,7,t=>arm(t,0));
    kit.strand(foil,.18,10,5,t=>arm(t,.87-.26*t));
    kit.strand(bronze,.42,2,6,t=>[side*(4.7+t*2.8),pivot,.38*t]);
    kit.lens(bronze,arm(1,0),[1.1,.98,1.1],10,5);
    kit.strand(foil,t=>.55-.43*t,8,5,t=>[side*(7.28-.48*t),pivot+5*t,.38]);
    kit.lens(amber,[side*6.8,pivot+5,.38],[.24,.42,.24],8,4);
  }
}

function station(places,house,head,sides,settings) {
  const kit=foundry(sides), steps=sides-4;
  kit.cast(shell,[[-48,8],[-7,8],[1,7.5],[6,4.6],[15,3.1],[21,4.3],[26,4.3],
    [31,2.4],[37,2.2],[43,3.7],[47,4.4],[50,3.9],[52,2.5],[53,.05]]);
  kit.cast(grille,[[6.2,4.27],[7,4.74],[8.47,4.53],[9.5,3.8]]);
  kit.ring(foil,7.4,4.66,.16);
  house(kit);
  head(kit,steps);
  // The silhouette of the bearing stays round in the closer travelling shot.
  const rim=Math.max(28,steps);
  kit.hoop(bronze,[0,pivot,0],4.81,.39,rim,7);
  kit.hoop(fibre,[0,pivot,.22],4.52,.14,rim,5);
  for(const side of [-1,1]) kit.lens(amber,[side*4.81,pivot,.35],[.39,.39,.33],10,5);
  iris(kit,steps);
  return row(kit.geometry(),places,settings.material,settings.ground);
}

function iris(kit,steps){
  kit.lens(moving+opal,[0,pivot,0],[1.48,3.64,1.48],steps,steps/2);
  for(const side of [-1,1]){
    kit.strand(moving+bronze,.31,2,6,t=>[0,pivot+side*(3.21+t*1.65),0]);
    kit.lens(moving+bronze,[0,pivot+side*3.54,0],[.75,.61,.75],10,6);
    kit.strand(moving+foil,.15,steps/2,6,t=>{
      const a=t*Math.PI, twist=.94*Math.cos(a), r=1.54*Math.sin(a)*side;
      return [r*Math.sin(twist),pivot-3.65*Math.cos(a),r*Math.cos(twist)];
    });
    kit.strand(moving+bronze,.12,steps/2,5,t=>[side*2.27*Math.sin(t*Math.PI),pivot-4.05*Math.cos(t*Math.PI),0]);
  }
}

/** Install the two banks on the original seabed. Bearings are measured
 * before the yard turns. Travel and time are both absolute within the shot. */
export function launchYard({ground},body,middle) {
  const root=new T.Group(), rise={value:0}, material=finish(body,rise,middle+ground);
  const settings={material,ground}, [west,east]=banks;
  root.position.y=ground;
  root.rotation.y=harbourBearing;
  const port=new T.Group();
  port.position.fromArray(bankOffset);
  root.add(port);
  port.add(station([west[0]],pilotHouse,telescope,40,settings),
    station([east[0]],fuelWorks,fork,40,settings),
    station([west[1],west[3],west[5],east[2],east[4],east[6]],relay,fork,36,settings),
    station([east[1],east[3],east[5],west[2],west[4],west[6]],relay,telescope,36,settings));
  const current=tideWorks(root,material);
  const traffic=serviceCraft(material), trains=express(port,material,banks);
  port.add(linkBanks(material,banks),...harbour(material),traffic.mesh);
  return {root,port,track(y,seconds=0){
    // When the last gallery is behind the lens, omit the whole port,
    // including its small craft, from the upward view and shadow map.
    port.visible=seconds<3.48;
    rise.value=y;
    current(seconds);
    traffic.move(seconds);
    trains(seconds);
  }};
}
