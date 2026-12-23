import { chance, eddy, windAt } from './hill-wind.mjs';
import { joints, leaves, tieAt } from './hill-ponytail.mjs';
import { headMiddle, onSkull } from './hill-scalp.mjs';
import { headPoint, placed } from './hill-stance.mjs';

// Hair that no comb holds: short ones at the temple, the ear and the nape, a
// few that stand up at the crown, long ones that slipped out of the tie.
// They are so light that they follow the air at once, so where they are
// depends on the wind of this moment alone.

const mix = (a,b,t) => a+(b-a)*t;
const degrees = Math.PI/180;

//   roots    the line in the painting along which they grow
//   heading  direction at the first and the last root, 0 to the right, 90 down
//   spread   how far a single hair may depart from it, in degrees
//   curl     how far a hair turns from root to tip, in degrees
//   wave     how far a long one swings to and fro on its way, in degrees
//   give     how easily the wind turns it
//   wide     how thick a hair is, in pixels of the painting
const growths = [
  { count:4, roots:[[1013,234.4],[1032,234.8]], heading:[-40,-6], spread:12, length:[7,16], curl:64, give:.4, wide:[.14,.22] },
  { count:4, roots:[[1040,240],[1057.6,264]], heading:[36,66], spread:13, length:[26,64], curl:52, wave:26, give:.55, wide:[.16,.34] },
  { count:9, roots:[[1034,235],[1058.6,264]], heading:[14,70], spread:9, length:[7,17], curl:26, give:.24, wide:[.12,.22] },
  { count:6, roots:[[999,241.4],[1021,232.3]], heading:[-42,-6], spread:9, length:[5,12], curl:26, give:.24, wide:[.12,.2] },
  { count:5, roots:[[1059.8,268],[1055.6,287]], heading:[76,104], spread:14, length:[5,14], curl:26, give:.36, wide:[.14,.24] },
  { count:6, roots:[[994.6,256],[995,271]], heading:[112,92], spread:14, length:[5,11], curl:26, give:.24, wide:[.1,.17] },
  { count:3, roots:[[996,270.6],[998,273]], heading:[106,94], spread:9, length:[8,14], curl:22, give:.24, wide:[.12,.2] },
  { count:9, roots:[[1003.4,284],[1009.6,303]], heading:[94,102], spread:16, length:[5,13], curl:30, give:.3, wide:[.1,.18] },
  { count:6, roots:[[1026,310.5],[1044.8,302.6]], heading:[80,40], spread:16, length:[6,15], curl:36, give:.5, wide:[.14,.24] },
];

function plant({ count,roots:[from,to],heading,spread,length,curl,wave = 0,give,wide }, row) {
  return Array.from({ length:count },(_,n) => {
    const vary = k => chance(n+64*row,800+k), u = (n+vary(0))/count;
    const at = from.map((v,k) => mix(v,to[k],u)+(k ? 1 : -1)*.8*(vary(1)-.5));
    return {
      root:onSkull(at,1.2), length:mix(...length,vary(2)**1.6), give:give*mix(.7,1.4,vary(3)), seed:n+64*row,
      heading:(mix(...heading,u)+2*spread*(vary(4)-.5))*degrees, curl:2*curl*(vary(5)-.5)*degrees, wave:wave*(.5+vary(8))*degrees, phase:6.2832*vary(9),
      wide:mix(...wide,vary(6)), grain:vary(7),
    };
  });
}

export function looseHairs(compact) {
  return growths.flatMap(plant).filter((_,n) => !compact || n%2 === 0);
}

// The tie is wound around her hair a few times, not quite evenly.
export function tieWindings() {
  const [ax,ay,az] = leaves, across = [ay,-ax,0].map(c => c/Math.hypot(ax,ay)), tie = placed(tieAt,26);
  return [-1.5,-.1,1.3].map((along,n) => Array.from({ length:joints },(_,j) => {
    const t = (j/(joints-1)-.5)*Math.PI*1.12, wide = 4.7+.35*n, tilt = .5*(n-1);
    return [ax,ay,az].map((a,k) => tie[k]+across[k]*wide*Math.sin(t)+a*(along+1.6*Math.cos(t)+tilt*Math.sin(t))+(k === 2 ? 5*Math.cos(t) : 0));
  }));
}

// Fills INTO with the joints of every hair as places from the tie.
export function blowLoose(hairs, time, stance, [tx,ty,tz], into) {
  const winds = Float64Array.from({ length:joints },(_,j) => windAt(time-.02-.012*j));
  hairs.forEach(({ root,length,give,seed,heading,curl,wave,phase },n) => {
    let [x,y,z] = headPoint(root,headMiddle[1],stance);
    const step = length/(joints-1), unrest = eddy(5.3*time,seed*1.7,21)+.6*eddy(11.7*time,seed*2.3,22);
    for (let j = 0, o = n*joints*3; j < joints; j++, o += 3) {
      into[o] = x-tx; into[o+1] = y-ty; into[o+2] = z-tz;
      const s = j/(joints-1), wind = winds[j], angle = heading+curl*s*s+wave*s*Math.sin(5.2*s+phase);
      // The wind blows to the right and turns a hair that way, most where
      // the hair lies across it.
      const turn = give*s*wind*(-1.5*Math.sin(angle)+.9*unrest*Math.min(1,length/9));
      x += step*Math.cos(angle+turn);
      y += step*Math.sin(angle+turn);
    }
  });
}
