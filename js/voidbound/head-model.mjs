// Optional editor export. The player imports portrait-heads directly,
// so an experimental strand groom can never overlap the textured hair.
import { headFor } from './portrait-heads.mjs';
import { project } from '../face-engine/head.mjs';
import { groom, roots } from '../face-engine/hair.mjs';
import { outerSkin } from '../face-engine/skeleton.mjs';
export { headFor };
import { captainHair } from './captain-hair.mjs';
import { sophiaHair } from './sophia-hair.mjs';
import data from './head-data.mjs';

// One style per person, independent of camera. Dimensions in millimetres.
// The nape, pinned hair and free curls are distinct from the crown.
// Guides remain in the same head space when the film switches cameras.
const hair = {
  engineer:{volume:20,breadth:5,locks:27,sweep:.25,curl:4,knot:[-41,-120,-83,46],loose:[
    {from:-.61,to:-1.13,drop:20,spread:.19,depth:13,count:28},
    {from:.59,to:1.05,drop:18,spread:.19,depth:12,count:25},
  ],
    bundles:[
      {guide:[[-61,-85,-83,15],[-71,-52,-72,20],[-69,-1,-71,19],[-61,25,-73,13],[-57,37,-72,6],[-55,49,-68,0]]},
      ...Array.from({length:12},(_,i)=>{
        const phase=2.4*i,w=Math.cos(phase), depth=Math.sin(phase);
        const guide=Array.from({length:13},(_,j)=>{
          const t=j/12, arc=13*t+phase;
          return [57+22*Math.sin(Math.min(t*4,1.7))+w*5+5*Math.sin(arc),
            -72+(137+18*w)*t,25+depth*8+6*Math.cos(arc),
            (1.82+1.56*Math.sin(i*5))*(1-t*t)];
        });
        return {guide,bend:.67+.29*w};
      }),
      {guide:[[-52,-84,49,4],[-68,-56,58,3],[-65,-30,59,2.2],[-74,-6,56,1.6],[-71,19,54,0]],bend:.86},
    ]},
  captain:captainHair,
  pilot:{volume:7,locks:34,sweep:.06,curl:2.6,length:.26,recession:.025,short:true},
  hana:sophiaHair,
};

export function headModel(view,compact=false) {
  const { layers, ...head }=headFor(view).geometry(compact);
  const style=hair[head.person];
  const cap={positions:head.positions,indices:outerSkin(head).triangles};
  head.roots=roots(cap,style.short?1.7:3.8);
  head.hair=groom(head.positions,style,compact);
  for (const part of [head.roots,head.hair]) part.camera=project(part.positions,data.cameras[view]);
  return head;
}
