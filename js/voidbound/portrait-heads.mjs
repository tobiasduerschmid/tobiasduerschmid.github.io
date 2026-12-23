import { bindHead } from '../face-engine/head.mjs';
import { margins } from './head-loops.mjs';
import data from './head-data.mjs';

// Millimetres in the neutral skull. Roll the malar pad towards the
// smile and soften the line into the chin without moving the wet margins,
// eye sockets, jaw joint, neck or any of the hardware.
function sophia(points,i) {
  const x=points[i], y=points[i+1], z=points[i+2];
  if (z<26 || y<0 || y>108) return;
  const front=Math.min(1,(z-26)/24);
  const cheek=front*Math.exp(-(((Math.abs(x)-42)/18)**2+((y-27)/21)**2))
    *Math.min(1,y/15);
  const chin=front*Math.exp(-((x/26)**2+((y-85)/12)**2));
  points[i]+=1.55*cheek*Math.sign(x);
  points[i+1]-=.55*cheek+1.35*chin;
  points[i+2]+=1.85*cheek-.5*chin;
}

// Capture coordinates of the three independent textured hair meshes.
// The sweep changes side in the reverse angle on the bridge.
const layers={
  hana:{bounds:[76,0,585,465],part:287,ear:101,
    tips:{gathered:true,start:158,length:160,flex:.15}},
  captain:{bounds:[70,0,595,477],part:238,ear:64},
  engineer:{bounds:[61,0,637,490],part:274,ear:97},
  pilot:{bounds:[150,0,579,376],part:260,ear:62},
  signal:{bounds:[143,-36,695,345],part:536,ear:62,reverse:true},
  blackout:{bounds:[170,-34,569,345],part:318,ear:119},
};
export function headFor(view) {
  const {person}=data.cameras[view];
  return bindHead(data,view,layers[view],margins,person==='hana'?sophia:undefined);
}
