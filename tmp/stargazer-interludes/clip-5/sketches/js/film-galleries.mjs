import * as T from '/three/three.module.js';
import { bronze, glass } from '/js/materials.mjs';
import { hall } from './reflection-hall.mjs';
import { company } from './film-school.mjs';
import { facing, lots } from './draft-kit.mjs';
import { grow, hoop, pose, put, scatter, tau, vec } from './film-forms.mjs';

const polar=(r,a,y)=>[r*Math.sin(a),y,r*Math.cos(a)];
const metal=()=>bronze({scale:1.7,silt:.21,wear:.92,metalness:.67,roughness:.84});
const rise=[4.9,10.7,16.5,22.3];

/** The inside of each panel is pressed into a lens. The sides of adjacent panels meet at the seam. */
export function cells(parent,{radius=29,layers=8,bays=42,base=1.3,thickness=.065,lit=.1}={}) {
  const rims=[], panes=[], bright=[],rnd=lots(97);
  const half=radius*tau/bays/Math.sqrt(3);
  const side=metal(), pane=glass({thick:.62,roughness:.43,color:0x8985c3});
  const back=new T.MeshStandardMaterial({
    color:0x0a0913,roughness:.74,metalness:.20,emissive:0x3d3471,emissiveIntensity:lit,side:T.DoubleSide
  });
  for(let row=0;row<layers;row++)for(let i=0;i<bays;i++){
    const a=tau*(i+.5*(row%2))/bays, y=base+row*1.5*half;
    const rot=[0,a,0];
    rims.push(pose(polar(radius,a,y),rot));
    panes.push(pose(polar(radius+.063,a,y),rot,[.988,.988,.7+rnd()*.6]));
    bright.push(pose(polar(radius+.38,a,y),rot,[1.013,1.013,1]));
  }
  const edges=Array.from({length:6},(_,i)=>{
    const a=i*tau/6;
    return vec(half*Math.sin(a),half*Math.cos(a),0);
  });
  const frame=new T.TubeGeometry(new T.CatmullRomCurve3(edges,true,'catmullrom',.28),48,thickness,8,true);
  scatter(parent,frame,side,rims);
  const lens=new T.SphereGeometry(half,6,10,Math.PI/2).scale(1,.083,1).rotateX(Math.PI/2);
  scatter(parent,lens,pane,panes);
  scatter(parent,new T.CircleGeometry(half,6,Math.PI/2),back,bright);
}

export function galleries(scene,{spectators=0,illumination=.06,low=false,pool=false}={}) {
  const {root,floor}=hall({ribs:24,wide:27,high:36});
  put(scene,root);
  floor.receiveShadow=true;
  if(pool)for(const part of root.children)if(part===floor||part.position.y<3 && part.geometry.type==='TorusGeometry')part.visible=false;
  cells(root,{lit:illumination});
  const gilt=metal(), strip=bronze({metalness:.77,wear:1.21,silt:.28,scale:1});
  const buttress=[], balusters=[], hands=[], rnd=lots(785);
  for(const [level,y] of rise.entries()) {
    const r=level===3 ? 21.4 : 23.6;
    const section=[[r,y-.34],[r+.26,y-.53],[r+2.9,y-.95],[r+4.4,y-.2],[r+4.4,y],[r+.22,y],[r,y-.09],[r,y-.34]];
    put(root,new T.Mesh(new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),192),gilt));
    for(const [h,gauge] of [[.01,.085],[.83,.092],[-.29,.11],[-.45,.05]]) {
      hoop(root,strip,{radius:r,gauge,segments:228,sides:8,at:[0,y+h,0]}).rotation.x=Math.PI/2;
    }
    for(let j=0;j<96;j++){
      const a=j*tau/96;
      balusters.push(pose(polar(r,a,y+.45),[0,a,0]));
      if(j%4===2)buttress.push(pose(polar(r,a,y),[0,a,0]));
    }
    const seats=54;
    if(spectators)for(let j=0;j<seats;j++) {
      const a=(j+.22)*tau/seats;
      if(Math.cos(a)>.90||rnd()>.90||Math.abs(a-Math.PI)<.505)continue;
      // Hover in front of the sill. As they lean toward the light their
      // long tails sweep backwards past the balusters and the lamp hoods.
      const p=polar(r-1.73,a,y+3.06+.15*rnd());
      hands.push(facing(p,[-.157*Math.sin(a),1,-.164*Math.cos(a)-.063],[-Math.sin(a),0,-Math.cos(a)],.99+.16*rnd()));
    }
  }
  scatter(root,new T.CylinderGeometry(.035,.069,.91,7),strip,balusters);
  const cradle=new T.Group();
  for(const s of [-1,1]) {
    const rib=grow(cradle,gilt,[[.03,0,0],[s*.28,-.62,.81],[s*.45,-1.32,1.6],[s*.09,-2.78,2.74]],t=>.08+.19*t*t,{steps:24});
    scatter(root,rib.geometry,gilt,buttress);
  }
  if(spectators)company(root,'architects',hands,{ordered:true,strength:spectators,energy:.04,left:.75,right:.45,look:.63});
  // The two bronze return lines disappear beneath the silt before reaching the far wall.
  if(!pool) for(const s of [-1,1]) {
    const cable=grow(root,gilt,[[-10.3,.22,-8.5],[-9.75,.51,-7.1],[-8,.43,-6],[-4.2,.21,-5.4],[-2,.16,-5],[1.7,.015,-3.9],[4.83,.11,-1.3],[6.8,.24,-.31],[8.1,.25,4.57],[10,.15,7]],.056,{steps:120});
    cable.position.z=s*.084;
  }
  if(low) {
    // Taller joints along the lower buttresses.
    for(let i=0;i<24;i++) {
      const a=tau*(i+.5)/24;
      grow(root,gilt,[polar(23,a,1.9),polar(25,a,4.2),polar(26.7,a,9.4),polar(26.2,a,21.8)],t=>.1+.4*(1-t)**5);
    }
  }
  return root;
}
