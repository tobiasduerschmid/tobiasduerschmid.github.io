// One aperture, from the first laboratory bench to the great hall.
// Size the whole instrument in the caller. The centres and threads remain in register.
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { bronze, glass, nacre } from '/js/materials.mjs';
import { greatRing } from './reflection-hall.mjs';
import { grow, hoop, pose, scatter, tau } from './film-forms.mjs';

const around=(r,a,z=0)=>[r*Math.cos(a),r*Math.sin(a),z];
const even=(n,place)=>Array.from({length:n},(_,i)=>place(tau*i/n,i));

export async function aperture({lights,quality='stage',glow=.02,threads=true}) {
  const root=greatRing(11.4,lights);
  const sockets=await model('film-clasp');
  const dull=bronze({metalness:.72,silt:.15,scale:.63,wear:.91,roughness:.88});
  const bright=bronze({metalness:.81,silt:.04,scale:.41,wear:1.3,roughness:.49});
  const glazing=glass({thick:1.48,side:T.DoubleSide});
  const jewel=nacre({color:0xa9ceef,glow,scale:.24});
  const setting=(z,tilt=0,scale=1)=>even(12,a=>pose(around(10.85,a,z),[0,tilt,a,'ZYX'],[scale,scale,scale]));
  scatter(root,sockets[quality],dull,setting(0));
  scatter(root,new T.TorusGeometry(.314,.016,10,48),bright,setting(.244));
  scatter(root,new T.TorusGeometry(.341,.024,8,48),bright,setting(-.12));
  scatter(root,new T.SphereGeometry(.318,32,16).scale(1,1,.33),glazing,setting(.202));
  scatter(root,new T.SphereGeometry(.075,20,10),jewel,setting(.09));

  if(threads){
    const anchors=[];
    for(let k=0; k<12; k++) for(let j=0; j<6; j++) {
      const a=k*tau/12,b=j*tau/6;
      const [x,y]=around(10.85,a);
      anchors.push(pose([x+.31*Math.cos(b+a),y+.31*Math.sin(b+a),.26],[0,0,b+a],[1.1,1,.83]));
    }
    scatter(root,new T.SphereGeometry(.035,16,10),bright,anchors);
    for(const sign of [-1,1]) {
      const z=.18*sign;
      hoop(root,bright,{radius:10.112,gauge:.017,segments:320,at:[0,0,z]});
      const strand=even(336,a=>around(10.33+.215*Math.cos(12*a),a,z+.09*Math.sin(24*a)));
      grow(root,glazing,strand,.034,{steps:720,sides:8,closed:true});
      grow(root,bright,strand.map(([x,y,w])=>[x,y,w+.048]),.012,{steps:720,sides:7,closed:true});
    }
    // Glass fibres are held by the lower hoop. They catch the light only at grazing angles.
    const lacings=even(144,a=>pose(around(10.045,a,0),[0,0,a],[1,1,1]));
    scatter(root,new T.CylinderGeometry(.016,.009,.395,6).rotateX(Math.PI/2),bright,lacings);
  }
  return root;
}
