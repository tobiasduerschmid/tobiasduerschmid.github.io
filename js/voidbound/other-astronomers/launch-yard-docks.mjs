// The port terraces follow the sea wall, opening out in the middle towards
// the launch. Distances are surveyed in the same frame as the tracking heads.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { amber, bronze, chamber, fibre, foil, foundry, grille, lantern,
  panes, radial, row, shell, turn } from './launch-yard-metal.mjs';

function conduit(kit,a,b,sag) {
  const arc=(t,rise=0)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-4*sag*t*(1-t)+rise,a[2]+(b[2]-a[2])*t];
  kit.strand(shell,.59,22,7,t=>arc(t));
  kit.strand(fibre,.17,22,5,t=>arc(t,.53));
  for(let i=1;i<10;i++){
    kit.lens(bronze,arc(i/10),[.85,.85,.85],8,4);
    if(i%3===2) kit.lens(amber,arc(i/10,.81),[.23,.30,.23],8,4);
  }
  return arc;
}

// Two folded bus bars under the feed. Cross braces land on the same set
// of collars, keeping an uninterrupted optical strand above the structure.
function truss(kit,arc) {
  for(const side of [-1,1]){
    function rail(t) {
      const [x,y,z]=arc(t);
      return [x,y-.45-1.24*Math.sin(Math.PI*t),z+.61*side];
    }
    kit.strand(foil,.18,20,6,rail);
    for(let i=0;i<10;i++){
      const p=rail((i+.5)/10);
      kit.strand(bronze,.14,2,5,t=>t===.5?p:arc((i+t)/10));
    }
  }
}

function suspension(kit,arc,sag) {
  const bow=t=>arc(t,sag*6*t*(1-t));
  kit.strand(bronze,.34,26,6,bow);
  for(let i=1;i<12;i++){
    const u=i/12;
    kit.strand(foil,.14,2,5,t=>arc(u,t*sag*6*u*(1-u)));
    if(i%3===0) kit.lens(lantern,bow(u),[.64,1.24,.64],9,6);
  }
}

export function linkBanks(material,banks) {
  const kit=foundry(16);
  const deck=([x,z,height],level)=>[x,level*height,z];
  banks.forEach(bank=>{
    for(const [a,b,level,sag] of [[0,1,43.6,7],[1,2,21.6,4],[2,3,43.6,6],
      [2,6,21.6,4],[3,4,21.6,4],[4,5,43.6,6]]){
      const arc=conduit(kit,deck(bank[a],level),deck(bank[b],level),sag);
      if(level>30) suspension(kit,arc,sag);
      else truss(kit,arc);
    }
  });
  return new T.Mesh(kit.geometry(),material);
}

// Three families of shell. The moulds are measured from seabed to crest,
// the four entries of a site are east, north, height and breadth.
const dwellings=[
  [-93,96,88,1.4],[-76,114,66,1.1],[-91,164,79,1.27],[-114,186,114,1.3],
  [-132,150,86,1.13],[-81,221,31,.89],[-116,110,108,.89],[-122,72,98,.97],
  [73,128,71,1.18],[88,89,76,1.11],[51,138,79,1.1],[36,209,89,.95],
  [111,76,105,1.3],[74,164,93,.94],[71,83,72,.91],[98,190,78,1.18],
];
const distillers=[
  [-45,171,47,.62],[-67,136,97,1.19],[-104,87,109,1.02],[-106,208,57,.84],
  [-124,95,123,1.21],[-129,180,111,1.11],[-57,99,82,1.15],[-85,202,51,.94],
  [33,132,76,1.08],[60,109,108,1.1],[8,169,89,.74],[84,216,106,.95],
  [102,136,124,1.04],[20,193,114,.81],[93,112,117,1.34],[59,169,104,1.24],
];
const masts=[
  [-107,156,142,.91],[-95,117,129,.83],[-76,87,122,.89],[-117,126,128,1.12],
  [-135,68,127,1.15],[-134,104,117,1.12],[-92,248,108,1.08],
  [68,144,141,.85],[106,96,134,1.13],[56,97,117,.95],[113,182,124,.73],
  [22,127,122,.63],[86,128,106,1.02],[48,192,116,1.03],
];

function terracedHouse() {
  const kit=foundry(36);
  kit.cast(shell,[[-48,10],[-5,10],[27,6],[52,4.3],[80,3],[93,.2]]);
  for(const [h,r] of [[27,8.7],[52,7.3],[73,6.45]]) {
    kit.cast(bronze,[[h-5,3],[h-1,r+.5],[h,r]]);
    kit.cast(panes,[[h-.3,r],[h+6,r*.94],[h+11,r*.77]]);
    kit.cast(grille,[[h+10.5,r*.77],[h+11,r*.86],[h+15,2.1]]);
    kit.ring(fibre,h-.6,r+.25,.17);
    kit.ring(foil,h-1.1,r+.45,.12);
    kit.ring(bronze,h+6,r*.94,.19);
    kit.ring(foil,h+11.3,r*.80,.12);
    for(let i=0;i<12;i++) {
      const a=i*turn/12;
      kit.strand(bronze,.19,9,6,t=>radial(a,r*(1.02-.24*t*t),h-.17+11.45*t));
      kit.strand(grille,.21,7,5,t=>radial(a+.15*t,(r+.17)*(1-t)+3.75*t,h-1-3.8*t*t));
      if(i%3===0) kit.lens(amber,radial(a,r+.37,h-.06),[.22,.25,.22]);
    }
  }
  kit.lens(lantern,[0,91,0],[2.19,6.2,2.19],24,12);
  for(let i=0;i<4;i++) kit.strand(bronze,.37,22,6,t=>
    radial(i*turn/4+.44*t,5.3*Math.sin(t*Math.PI),86+14*t));
  return kit.geometry();
}

function still() {
  const kit=foundry(36);
  kit.cast(grille,[[-48,6.4],[-6,6.4],[37,2.3],[46,5.4],[57,3.4]]);
  kit.cast(panes,[[45,5.2],[49,5.82],[55,5.65]]);
  kit.ring(foil,54.92,5.73,.46);
  kit.lens(chamber,[0,72,0],[6.94,17.83,6.94],56,36);
  for(const h of [56.8,60.4,66.1,77.9,83.6,87.2]) {
    const radius=6.94*Math.sqrt(1-((h-72)/17.83)**2);
    kit.ring(bronze,h,radius+.11,.16);
    kit.ring(foil,h+.10,radius+.14,.068);
  }
  // Sweep the same phase used in the glass all the way to the cap. Three
  // threads form a shallow truss, riveted where it meets a raised collar.
  for(let i=0;i<6;i++) {
    const at=(t,offset=0,dr=0)=>{
      const h=-Math.cos(Math.PI*t), r=7.21*Math.sin(t*Math.PI)+dr;
      return radial(i*turn/6+.64*(1+h)+offset,r,72+17.87*h);
    };
    kit.strand(bronze,.21,35,6,t=>at(t));
    for(const hand of [-1,1]) {
      kit.strand(foil,.075,35,5,t=>at(t,.067*hand));
      kit.strand(grille,.104,35,5,t=>at(t,.48*hand*Math.sin(t*turn),-.058));
    }
    for(const t of [.227,.394,.606,.773]) {
      kit.lens(foil,at(t),[.31,.29,.31],8,5);
      kit.lens(i%2?amber:fibre,at(t,0,.24),[.154,.184,.154],8,5);
    }
    kit.strand(foil,t=>.13-.07*t,13,6,t=>
      radial(i*turn/6+1.27+.33*t,4.56*(1-t)**1.67+.37,86.12+12.72*t));
  }
  kit.cast(bronze,[[86,4.55],[89,3.53],[94,.74],[99,.37]]);
  kit.lens(amber,[0,99,0],[.57,.91,.57],14,8);
  return kit.geometry();
}

function mast() {
  const kit=foundry(36);
  kit.cast(shell,[[-48,5.9],[-6,5.9],[44,2.72],[58,4.21],[65,2.76],[75,1.39],[93,.05]]);
  kit.cast(bronze,[[38,2.9],[41,5.5],[42.2,4.87]]);
  kit.cast(panes,[[42,5],[61,4.49],[71,2.75]]);
  kit.cast(foil,[[70.8,2.64],[71,2.89],[73,1.5]]);
  kit.ring(foil,61,4.47,.28);
  for(const [h,r] of [[41.55,5.25],[55,4.81],[61,4.99],[68.8,3.28]]){
    kit.ring(bronze,h,r,.21);
    kit.ring(fibre,h-.25,r,.089);
  }
  for(let i=0;i<12;i++) {
    const a=i*turn/12;
    kit.strand(bronze,.15,12,6,t=>radial(a,5.14-.55*t-.62*t*t,41.8+22.6*t));
    kit.lens(i%2?fibre:amber,radial(a,5.06,61),[.23,.37,.23]);
  }
  for(let i=0;i<3;i++){
    const a=i*turn/3, h=41-i*4;
    const spine=t=>radial(a+.72*t,4.9+3.7*Math.sin(3.9*t),59+h*t);
    kit.strand(bronze,t=>1.09-.83*t,22,6,spine);
    kit.strand(fibre,.21,22,6,t=>radial(a+.72*t,5.7-.69*t+3.7*Math.sin(3.9*t),59+h*t));
    kit.lens(i===1?amber:lantern,spine(1),[.52,1.19,.52],12,8);
  }
  return kit.geometry();
}

export function harbour(material) {
  return [[dwellings,terracedHouse],[distillers,still],[masts,mast]].map(([sites,build])=>{
    const places=sites.map(([x,z,h,r])=>[x,z,h/100,r,0]);
    return row(build(),places,material);
  });
}
