import { bindHead } from '../face-engine/head.mjs';
import { margins } from './head-loops.mjs';
import data from './head-data.mjs';

// Capture coordinates of the three independent textured hair meshes.
// The sweep changes side in the reverse angle on the bridge.
export const layers={
  hana:{bounds:[76,0,585,465],part:287,ear:101,
    tips:{gathered:true,start:158,length:160,flex:.15}},
  captain:{bounds:[70,0,595,477],part:238,ear:64,
    tips:{flex:0}},
  engineer:{bounds:[61,0,637,490],part:274,ear:97,worn:{at:[222,300],radii:[46,72],height:50},
    tips:{start:200,length:200,flex:.35}},
  pilot:{bounds:[150,0,579,376],part:260,ear:62,tips:{flex:0}},
  signal:{bounds:[143,-36,695,345],part:536,ear:62,reverse:true},
  blackout:{bounds:[170,-34,569,345],part:318,ear:119},
};
export function headFor(view) {
  return bindHead(data,view,layers[view],margins);
}
