// Dinner interrupted. Every open wing faces the source above the garden.
import * as T from '/three/three.module.js';
import { facing, lots } from './draft-kit.mjs';
import { put } from './film-forms.mjs';
import { company } from './film-school.mjs';
import { swimmer } from './film-swimmers.mjs';
import { backlight } from './film-garden-backlight.mjs';

const origin=[9,-22.2,62.3];
// These lay a hand on something: a stem, the sand, a lamp, a bowl, a friend's hands. Then the stroke of the wings must not move the hand.
const handy=new Set([2,7,9,10,15,17].map(index=>index+52));

async function guest(parent,random,number,[x,h,z,size,lean,twist,child=0]) {
  const nose=[lean,.91+random()*.39,-.62-.74*random()];
  const back=[twist,1,.56+random()*.51];
  const one=await swimmer(parent,{
    number,at:[x,h,z],kind:child?undefined:'skeptics',child,nose,back,size,level:0,
    strength:(child ? .49 : .51)+.42*random(),transmission:.53,scattered:child?2.66:.45,
    posture:{energy:.27+.48*random(),left:.39+.66*random(),right:.3+.69*random(),
      bank:twist*.46,look:.62+.31*random(),spread:.77+.22*random(),held:handy.has(number)?{}:undefined},phase:random()*8.
  });
  backlight(one);
  one.root.name=(child?'Child ':'At the table ')+number;
  return one;
}

function families(parent,random) {
  const groups=[[],[],[]];
  for(let k=0;k<39;k++){
    // Follow the crescent in three loose rows. Keep enough depth for
    // an outstretched hand and a full stroke by the family in front.
    const t=k/39,lane=k%3;
    // Open a small aisle where the two middle families turn past each other.
    const x=(t-.5)*37.1+.37*random()+.44*Math.tanh((k-16.5)*.9);
    const h=2.53+random()*2.79+.39*Math.sin(6.3*t);
    const z=-17.4-4.16*lane+.75*(random()-.5)+1.72*Math.cos(t*6.28);
    const nose=[-.38+.81*random(),.46+.89*random(),-.76-.56*random()];
    const back=[random()-.5,.84,.71];
    groups[lane].push(facing([x,h,z],nose,back,.62+.36*random()));
  }
  return groups.map((places,i)=>company(parent,'skeptics',places,{
    level:0,seed:84+13*i,strength:.55+i*.092,energy:.44,left:[.53,.83,.98][i],
    right:[.98,.46,.33][i],phase:1+2.45*i,look:.71
  }));
}

export async function atSupper(scene) {
  const guests=put(scene,new T.Group(),origin);
  guests.name='People over the crescent';
  const random=lots(241);
  const distant=families(guests,random);
  const invited=[
    [-9.72,3.07,-8.34,1.22,0.66,0.27],[-8.97,5.56,-11.06,0.89,0.11,0.62],
    [-7.04,2.94,-10.35,0.87,-0.03,0.16],[-4.78,4.36,-13.84,0.98,0.66,-0.28],
    [-3.47,3.38,-9.71,1.12,0.43,0.38],[-1.97,4.92,-13.42,0.87,0.48,-0.66],
    [-0.56,2.25,-9.65,0.94,0.21,-0.62],[0.77,4.25,-10.43,1.12,-0.31,0.12],
    [2.24,4.94,-9.17,0.58,0.44,-0.29,0.93],[3.5,2.83,-10.19,0.85,-0.71,-0.52],
    [5.01,4.57,-9.49,1.12,-0.38,0.23],[7.12,2.86,-9.31,1.16,-0.08,0.71],
    [10.64,4.32,-8.84,1.14,-0.65,0.28],[11.92,2.14,-7.4,0.66,-0.47,-0.52,0.76],
    [-5.96,2.08,-5.9,0.71,0.66,-0.33,0.89],[-4.1,3.57,-5.36,1.16,0.55,0.4],
    [-1.6,2.77,-7.89,0.59,0.42,0.2,0.85],[2.55,2.41,-5.67,1.13,-0.62,-0.24],
    [4.08,2.25,-3.87,0.65,-0.58,0.23,0.95],[5.98,3.29,-4.26,1.02,-0.86,0.19],
  ];
  const guestsAtTable=[];
  for(const [i,pose] of invited.entries())guestsAtTable.push(await guest(guests,random,i+52,pose));
  const friend=await swimmer(guests,{
    number:14,kind:'skeptics',size:1.17,at:[-.42,2.35,-3.37],
    nose:[-.14,.92,-.65],back:[.16,.76,1.],build:[1.06,.73,1.05,1.],
    strength:1.26,transmission:.92,phase:3.82,
    posture:{energy:.39,left:.965,right:.115,palm:.71,bank:-.14,look:.68,spread:1.}
  });
  backlight(friend);
  friend.root.name='The one who stayed';
  return {guests,guestsAtTable,friend,distant};
}
