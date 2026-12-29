import { polygon, facing, plus, minus, between, unit, length, sequence } from './model-kit.mjs';
import { finishes as f } from './space-telescope-finishes.mjs';
import { labelArea, labelAspect, segmentLabels } from './space-telescope-labels.mjs';

// The optical half of the space telescope: eighteen mirror segments on
// their actuators, the carbon frame that holds them, and the secondary
// mirror on its three struts. Everything is in metres and looks along +Z.
const tau=Math.PI*2;
/** From the middle of a mirror segment to its corners. */
export const pitch=.68;
const sag=.043;
const bowl=(x,y)=>(x*x+y*y)*sag;
const segments=[];
for (let q=-2;q<=2;q++) for (let r=-2;r<=2;r++) {
  if (Math.abs(q+r)<=2 && (q || r)) segments.push([1.5*pitch*q,Math.sqrt(3)*pitch*(r+.5*q)]);
}
// Seen from its own back: heights grow away from the polished side.
const back=.125, pocketFloor=.088;
export const backing={sag,back,pocketFloor,steps:3};
const grown=(outline,k)=>outline.map(([x,y])=>[k*x,k*y]);

// The rim shows a line of gold where the coating wraps around the edge.
function slab(kit) {
  const hex=polygon(6,pitch);
  const steps=[[.955,0,f.primary],[.968,.002,f.gold],[.978,.007,f.gold],[.984,.016,f.gold],[.984,.044,f.gold],[.979,.054,f.gold],[.970,.058,f.beryllium],
    [.970,back-.014,f.beryllium],[.953,back,f.beryllium],[.90,back,f.beryllium]];
  kit.face(grown(hex,.955).map(p=>[...p,0]),f.primary);
  for (let i=1;i<steps.length;i++) {
    const [k,h]=steps[i-1], [l,g,finish]=steps[i];
    kit.band(grown(hex,k),h,grown(hex,l),g,finish);
  }
}
// Triangular pockets take the weight out of the back and leave the ribs.
function ribs(kit) {
  const n=backing.steps, edge=.90*pitch/n;
  const at=(a,b,i,j)=>[edge*(a[0]*i+b[0]*j),edge*(a[1]*i+b[1]*j)];
  const corners=polygon(6,1);
  for (let k=0;k<6;k++) {
    const a=corners[k], b=corners[(k+1)%6];
    for (let i=0;i<n;i++) for (let j=0;i+j<n;j++) {
      pocket(kit,[at(a,b,i,j),at(a,b,i+1,j),at(a,b,i,j+1)]);
      if (i+j<n-1) pocket(kit,[at(a,b,i+1,j),at(a,b,i+1,j+1),at(a,b,i,j+1)]);
    }
  }
}
function pocket(kit,tri) {
  const m=[0,1].map(i=>(tri[0][i]+tri[1][i]+tri[2][i])/3);
  const inset=k=>{
    const q=tri.map(p=>[m[0]+k*(p[0]-m[0]),m[1]+k*(p[1]-m[1])]);
    const cut=(a,b)=>[a[0]+.16*(b[0]-a[0]),a[1]+.16*(b[1]-a[1])];
    return [0,1,2].flatMap(i=>[cut(q[i],q[(i+2)%3]),cut(q[i],q[(i+1)%3])]);
  };
  const mouth=inset(.84), throat=inset(.80), floor=inset(.77);
  const up=(p,h)=>[...p,h];
  for (let i=0;i<3;i++) {
    const j=(i+1)%3;
    kit.face([up(tri[i],back),up(tri[j],back),up(mouth[2*j],back),up(mouth[2*i+1],back)],f.beryllium);
    kit.face([up(tri[i],back),up(mouth[2*i+1],back),up(mouth[2*i],back)],f.beryllium);
  }
  kit.band(mouth,back,throat,back-.006,f.beryllium);
  kit.band(throat,back-.006,floor,pocketFloor,f.beryllium);
  kit.face(floor.map(p=>up(p,pocketFloor)),f.beryllium);
}

function actuator(kit,a,b) {
  const at=t=>between(a,b,t);
  kit.rod(a,b,.0075,f.steel,8);
  kit.rod(at(.20),at(.66),.021,f.anodized,14);
  kit.rod(at(.17),at(.23),.024,f.steel,14);
  kit.rod(at(.60),at(.68),.0245,f.brass,14);
  for (const end of [a,b]) kit.within([[1,0,0],[0,1,0],[0,0,1],end],()=>{
    kit.lathe([[0,-.017],[.012,-.012],[.017,0],[.012,.012],[0,.017]],f.steel,{sides:10,soft:true});
  });
}

// Three load spreaders, six actuators, the frame they push against, and a
// central strut with six thin spokes that sets the curvature.
const seat=.335;
function mount(kit,index,random) {
  const turn=tau/6*Math.floor(6*random())+tau/12;
  const feet=polygon(3,.315,turn), frame=polygon(3,.215,turn+tau/6);
  for (const [i,[x,y]] of feet.entries()) {
    const angle=turn+tau*i/3;
    kit.within([[Math.cos(angle),Math.sin(angle),0],[-Math.sin(angle),Math.cos(angle),0],[0,0,1],[x,y,0]],()=>{
      const pads=polygon(3,.088);
      kit.plate(polygon(6,.105,.5),back+.026,back+.038,f.titanium);
      for (const [u,v] of pads) {
        kit.within([[1,0,0],[0,1,0],[0,0,1],[u*.8,v*.8,0]],()=>{
          kit.cylinder(.012,back-.01,back+.03,f.steel,10);
          kit.bolt(0,0,back+.038,.0065,f.steel);
        });
      }
      kit.cylinder(.030,back+.036,back+.058,f.anodized,16);
    });
  }
  for (let i=0;i<3;i++) for (const side of [0,1]) {
    const corner=frame[(i+2*side)%3];
    const lean=side ? 1 : -1, away=[-feet[i][1],feet[i][0]].map(v=>.09*v*lean);
    actuator(kit,[feet[i][0]+away[0],feet[i][1]+away[1],back+.062],[corner[0]-.4*away[0],corner[1]-.4*away[1],seat-.012]);
  }
  for (let i=0;i<3;i++) {
    const a=[...frame[i],seat], b=[...frame[(i+1)%3],seat];
    kit.beam(a,b,.040,.026,f.anodized,[0,0,1]);
    kit.within([[1,0,0],[0,1,0],[0,0,1],a],()=>{
      kit.cylinder(.038,-.019,.019,f.titanium,18);
      kit.bolt(0,0,.019,.011,f.steel);
    });
    kit.beam([0,0,seat],a,.030,.020,f.anodized,[0,0,1]);
  }
  kit.cylinder(.030,back-.01,back+.05,f.titanium,18);
  kit.cylinder(.019,back+.04,seat+.03,f.steel,16);
  kit.cylinder(.027,back+.085,back+.13,f.brass,18);
  kit.cylinder(.048,seat-.02,seat+.022,f.titanium,20);
  kit.boltRing(6,.036,seat+.022,.0055,f.steel);
  for (const [x,y] of polygon(6,.915*pitch)) {
    kit.rod([.03*x,.03*y,back+.105],[x,y,back+.012],.0042,f.steel,6);
    kit.block([x,y,back+.008],[.026,.026,.016],f.titanium,.003);
  }
  electronics(kit,index,frame,feet,random);
  return frame.map(p=>[...p,seat]);
}
function electronics(kit,index,frame,feet,random) {
  const side=Math.floor(3*random());
  const [a,b]=[frame[side],frame[(side+1)%3]];
  const middle=[(a[0]+b[0])/2,(a[1]+b[1])/2], angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
  const w=.15+.05*random(), h=.105+.02*random();
  const axis=[Math.cos(angle),Math.sin(angle),0], out=[Math.sin(angle),-Math.cos(angle),0];
  kit.within([axis,[-out[0],-out[1],0],[0,0,1],[middle[0]+.035*out[0],middle[1]+.035*out[1],seat]],()=>{
    kit.block([0,0,.045],[w,h,.052],f.blackBox,.005);
    kit.block([0,0,.073],[w-.02,h-.02,.006],f.anodized,.002);
    for (const x of [-1,1]) for (const y of [-1,1]) kit.bolt(x*(w/2-.017),y*(h/2-.017),.076,.0042,f.steel);
    const label=segmentLabels[index];
    kit.picture(-.012,.006,.0775,.052*labelAspect(label),.052,f.label,labelArea(label));
  });
  const box=[middle[0]+.035*out[0],middle[1]+.035*out[1],seat+.045];
  // One wire to each actuator, tied together at the box.
  feet.forEach(([x,y],i)=>{
    const from=[box[0]+axis[0]*(i-1)*.028-out[0]*h/2,box[1]+axis[1]*(i-1)*.028-out[1]*h/2,box[2]-.008];
    kit.within([axis,[0,0,1],[-out[0],-out[1],0],from],()=>kit.cylinder(.010,-.004,.016,f.brass,10));
    const bend=plus(from,[-out[0]*.05,-out[1]*.05,-.02-.02*random()]);
    const to=[.72*x+.05*(random()-.5),.72*y+.05*(random()-.5),back+.075];
    kit.cable([from,bend,plus(between(bend,to,.55),[.04*(random()-.5),.04*(random()-.5),-.03]),to],.0042,i%2 ? f.amberWire : f.whiteWire);
  });
}

// The frame follows the gaps between the segments, so that each of them
// sits in its own deep cell. Beams meet only at nodes.
function latticeNodes() {
  const found=new Map();
  for (const [x,y] of segments) for (const [u,v] of polygon(6,pitch)) {
    const key=Math.round((x+u)*50)+','+Math.round((y+v)*50);
    const node=found.get(key) ?? {x:x+u,y:y+v,shared:0};
    node.shared++;
    found.set(key,node);
  }
  return [...found.values()].filter(n=>n.shared>1).map(({x,y})=>{
    const r=Math.hypot(x,y), front=bowl(x,y)-.40;
    return {x,y,front:[x,y,front],rear:[x,y,front-.44+.055*r]};
  });
}
function member(kit,a,b,w,hint) {
  const axis=unit(minus(b,a)), n=length(minus(b,a));
  const at=d=>plus(a,axis,d);
  kit.beam(at(.05),at(n-.05),w,w,f.carbon,hint);
  for (const [from,to] of [[.035,.135],[n-.135,n-.035]]) {
    kit.beam(at(from),at(to),w+.009,w+.009,f.titanium,hint);
    const frame=facing(at((from+to)/2),hint,axis);
    kit.within(frame,()=>{ for (const s of [-1,1]) for (const x of [-.026,.026]) {
      kit.within([[1,0,0],[0,s,0],[0,0,s],[x,0,0]],()=>kit.bolt(0,0,w/2+.0045,.0062,f.steel));
    } });
  }
}
function brace(kit,a,b,r=.0125) {
  const at=t=>between(a,b,t), n=length(minus(b,a));
  kit.rod(at(.05/n),at(1-.05/n),r,f.carbon,10);
  for (const [from,to] of [[.04,.11],[n-.11,n-.04]]) kit.rod(at(from/n),at(to/n),r+.005,f.steel,12);
}
function backplane(kit) {
  const nodes=latticeNodes();
  for (const node of nodes) {
    kit.rod(plus(node.front,[0,0,.05]),plus(node.rear,[0,0,-.045]),.034,f.titanium,16);
    kit.beam(plus(node.front,[0,0,-.06]),plus(node.rear,[0,0,.06]),.052,.052,f.carbon,[1,0,0]);
    for (const [end,s] of [[node.front,1],[node.rear,-1]]) {
      kit.within([[1,0,0],[0,s,0],[0,0,s],end],()=>{
        kit.cylinder(.066,-.034,.034,f.titanium,24,.006);
        kit.cylinder(.040,.03,.050,f.steel,20);
        kit.boltRing(6,.051,.034,.0062,f.steel);
      });
    }
  }
  let crossing=0;
  nodes.forEach((a,i)=>nodes.slice(i+1).forEach(b=>{
    if (Math.hypot(a.x-b.x,a.y-b.y)>1.05*pitch) return;
    member(kit,a.front,b.front,.042,[0,0,1]);
    member(kit,a.rear,b.rear,.052,[0,0,1]);
    if (crossing++%2) brace(kit,a.front,b.rear);
    else brace(kit,b.front,a.rear);
    gusset(kit,a.rear,b.rear);
    gusset(kit,b.rear,a.rear);
  }));
  return nodes;
}
// A bolted plate in the corner between a beam and its post.
function gusset(kit,node,towards) {
  const axis=unit(minus([towards[0],towards[1],node[2]],node));
  kit.within([axis,[0,0,1],[axis[1],-axis[0],0],node],()=>{
    kit.plate([[.03,.02],[.145,.02],[.145,.045],[.055,.135],[.03,.135]],-.005,.005,f.aluminium,.0025);
    for (const [x,y] of [[.115,.036],[.05,.105],[.062,.048]]) kit.bolt(x,y,.005,.0056,f.steel);
  });
}

// The secondary mirror looks back at the main mirror, and so at us.
const far=6.6, rim=pitch*2.5*Math.sqrt(3);
export const secondaryMirror={z:far,radius:.70,bulge:.155};
// The reflection in the secondary needs these same endpoints and girth.
export const strutSize={head:secondaryMirror.radius+.03,foot:rim+.02,radius:.058};
function secondary(kit) {
  const {radius:r,bulge}=secondaryMirror;
  const dome=Array.from({length:15},(_,i)=>[r*i/14,far-bulge*(1-(i/14)**2)]);
  kit.lathe(dome,f.secondary,{sides:96,soft:true});
  kit.lathe([[r,far],[r+.008,far-.010],[r+.018,far-.010],[r+.024,far-.002],[r+.024,far+.03],[r+.05,far+.036],
    [r+.05,far+.085],[r+.03,far+.10],[r-.05,far+.12],[.50,far+.30],[.50,far+.42],[.42,far+.45],[0,far+.45]],f.anodized,{sides:96});
  kit.lathe([[r+.0245,far+.002],[r+.029,far+.006],[r+.029,far+.022],[r+.0245,far+.026]],f.gold,{sides:96});
  for (let i=0;i<24;i++) {
    const a=tau*i/24, c=Math.cos(a), s=Math.sin(a);
    kit.within([[-s,c,0],[0,0,1],[c,s,0],[(r+.05)*c,(r+.05)*s,far+.06]],()=>kit.bolt(0,0,0,.009,f.steel));
  }
  // From where we stand no strut crosses the face of the mirror.
  for (let i=0;i<3;i++) strut(kit,tau*(i/3+1/12));
}
function strut(kit,angle) {
  const c=Math.cos(angle), s=Math.sin(angle);
  const foot=[strutSize.foot*c,strutSize.foot*s,.10], head=[strutSize.head*c,strutSize.head*s,far+.10];
  const at=t=>between(foot,head,t), side=[-s,c,0];
  // Hinge on the frame: two cheeks, a pin, and the arm that carries them.
  kit.beam([(rim-.52)*c,(rim-.52)*s,-.17],[(rim+.10)*c,(rim+.10)*s,-.17],.11,.09,f.carbon,[0,0,1]);
  kit.beam([(rim-.10)*c,(rim-.10)*s,-.17],[(rim+.12)*c,(rim+.12)*s,-.17],.125,.105,f.titanium,[0,0,1]);
  for (const k of [-1,1]) kit.beam(plus([(rim+.02)*c,(rim+.02)*s,-.16],side,.075*k),plus(foot,side,.075*k),.10,.018,f.aluminium,side);
  kit.rod(plus([foot[0],foot[1],.05],side,-.105),plus([foot[0],foot[1],.05],side,.105),.026,f.steel,18);
  kit.rod(at(0),at(1),strutSize.radius,f.carbon,32);
  for (const [a,b,w,finish] of [[0,.055,.078,f.titanium],[.055,.068,.070,f.steel],[.47,.53,.071,f.titanium],
    [.492,.508,.078,f.steel],[.925,.94,.070,f.steel],[.94,1,.074,f.titanium]]) kit.rod(at(a),at(b),w,finish,32);
  for (const t of [.485,.515]) for (let k=0;k<8;k++) {
    kit.within(facing(at(t),minus(head,foot)),()=>kit.within([[-Math.sin(tau*k/8),Math.cos(tau*k/8),0],[0,0,1],
      [Math.cos(tau*k/8),Math.sin(tau*k/8),0],[.071*Math.cos(tau*k/8),.071*Math.sin(tau*k/8),0]],()=>kit.bolt(0,0,0,.007,f.steel)));
  }
  // The cable for the secondary mirror's motors runs along one side.
  const lane=unit(plus(side,[0,0,-.5]));
  const points=[];
  for (let t=.02;t<1;t+=.07) points.push(plus(at(t),lane,.069+.006*Math.sin(41*t)));
  for (const k of [-1,1]) kit.cable(points.map(p=>plus(p,[c*k*.008,s*k*.008,0])),.0062,k>0 ? f.whiteWire : f.amberWire);
  for (let t=.09;t<.92;t+=.105) kit.rod(at(t-.0016),at(t+.0016),.0675,f.steel,24);
}

export function mirrors(kit) {
  const nodes=backplane(kit);
  const blank=kit.record(()=>{ slab(kit); ribs(kit); });
  segments.forEach(([x,y],index)=>{
    const random=sequence(911+37*index);
    const n=unit([2*sag*x,2*sag*y,-1]), frame=facing([x,y,bowl(x,y)],n,[1,0,0]);
    let seats;
    kit.within(frame,()=>{
      kit.stamp(blank);
      seats=mount(kit,index,random);
    });
    const place=p=>[0,1,2].map(i=>frame[0][i]*p[0]+frame[1][i]*p[1]+frame[2][i]*p[2]+frame[3][i]);
    carry(kit,seats.map(place),nodes,random);
  });
  secondary(kit);
}
// Struts from the three corners of a mount to the nodes around it.
function carry(kit,corners,nodes,random) {
  for (const corner of corners) {
    const near=[...nodes].sort((a,b)=>length(minus(a.front,corner))-length(minus(b.front,corner)));
    brace(kit,corner,near[0].front,.0135);
  }
  const home=[...nodes].sort((a,b)=>length(minus(a.rear,corners[0]))-length(minus(b.rear,corners[0])))[0];
  const start=corners[0], end=plus(home.rear,[.045,.03,.10]);
  const slack=plus(between(start,end,.5),[.05*(random()-.5),.05*(random()-.5),.05]);
  kit.cable([start,slack,end],.0068,f.blackWire);
  kit.cable([plus(start,[.012,.012,0]),plus(slack,[.012,.02,-.01]),plus(end,[.01,.012,0])],.0048,f.amberWire);
}
