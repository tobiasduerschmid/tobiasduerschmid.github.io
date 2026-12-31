// Aisles of shallow test ponds. A black glass bed, a spun rim, three beads.
// Shoulder to shoulder, the small ponds are versions of the big one in the hall.
import * as T from '/three/three.module.js';
import { place } from './film-blocking.mjs';
import { bronze, glass } from '/js/materials.mjs';
import { lots, facing, halo } from './draft-kit.mjs';
import { stage, beam, still } from './film-light.mjs';
import { grow, put, form, hoop, oval, pose, scatter, tau, vec, moteField } from './film-forms.mjs';
import { cells } from './film-galleries.mjs';
import { swimmer, hand } from './film-swimmers.mjs';
import { company } from './film-school.mjs';
import { aperture } from './film-ring.mjs';
import { worlds } from './film-worlds.mjs';
import { footlights, waterBounce } from './film-sconces.mjs';

const eye=[-1.51,3.42,5.66], aim=[.44,.09,-.87];
function stations() {
  const random=lots(715), list=[];
  for(let row=0;row<11;row++) for(let column=-6;column<=7;column++){
    const x=(column+.5*(row%2))*4.34, z=-row*3.81;
    const odd=row===0&&column===0 ? 'close':row===0&&column===-1 ? 'dark':row===1&&column===-1?'point':null;
    const id=odd==='point'?0:odd==='dark'?2:odd==='close'?1:Math.floor(random()*8);
    if(Math.hypot(x,z)>36||row===0&&Math.abs(column)>3)continue;
    // Behind the ring that collapses, somebody works from the far side of the pond, clear of the maker who leans over that ring.
    const rear=row===2&&column===-1;
    const seat=rear?2.87:undefined;
    // The two operators work on the far lip. Mount each bow by the
    // working hand, leaving the near side open to the camera.
    const maker=odd==='point'?'strong':odd==='dark'?'dark':null;
    const other=rear||(row===1&&column===-2)?2.08:1.08;
    const bow=maker?{strong:-2.86,dark:-2.955}[maker]:other;
    list.push({x,z,id,odd,seat,bow,maker});
  }
  return list;
}

// Pick the closest free arc of this bench. Both the reaching hands and
// the end of the tail must stay on this side of the honeycomb wall.
function roomAtBench(x,z,start,p,nose,size,seats) {
  const across=p[0]-x-1.94*Math.cos(start);
  for(let i=0;i<32;i++){
    const a=start+(i%2 ? 1 : -1)*Math.ceil(i/2)*tau/32;
    const dx=Math.cos(a),dz=Math.sin(a);
    const ax=x+1.94*dx+across,az=z+1.94*dz;
    if(Math.hypot(ax,az)+size*1.28>36.6 ||
       Math.hypot(ax+2.9*size*dx,az+2.9*size*dz)>36.1)continue;
    if(seats.some(({elements:m})=>Math.hypot(m[12]-ax,m[14]-az)<2.21))continue;
    p[0]=ax;
    p[2]=az;
    nose[0]=-dx;
    nose[2]=-dz;
    return;
  }
  throw Error('No working room at basin '+[x,z]);
}

async function benches(scene,positions,capture) {
  const shelf=bronze({scale:.63,silt:.33,roughness:.95,metalness:.61});
  const burnished=bronze({scale:.32,silt:.065,roughness:.58,metalness:.81,wear:1.14});
  const dark=new T.MeshBasicMaterial({color:0x030314,side:T.BackSide,fog:true});
  const quartz=glass({thick:.34,roughness:.12,side:T.DoubleSide});
  // A fluted lip keeps the denser liquid from spilling out of its shallow well.
  const profile=[[1.786,-.18],[1.657,-.06],[1.59,-.04],[1.57,-.014],[1.57,0],[1.62,.025],
    [1.67,.046],[1.81,.037],[1.85,-.012],[1.936,-.027],[2.03,-.17],[1.95,-.22],[1.76,-.29],[1.36,-1.22],[1.09,-2.57]];
  const pots=positions.map(({x,z})=>pose([x,0,z]));
  const lathe=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),128);
  shelf.side=T.DoubleSide;
  scatter(scene,lathe,shelf,pots).name='Fluted vessel';
  const poolBottom=new T.SphereGeometry(1.652,100,36,0,tau,Math.PI/2,Math.PI/2).scale(1,.65,1);
  dark.side=T.BackSide;
  scatter(scene,poolBottom,dark,pots).name='Obsidian';
  for(const [r,y,gauge] of [[1.59,.045,.016],[1.82,.04,.018],[1.96,-.071,.026],[1.947,-.21,.031]]) {
    scatter(scene,new T.TorusGeometry(r,gauge,8,124).rotateX(Math.PI/2).translate(0,y,0),burnished,pots);
  }
  const crown=await aperture({lights:[vec(0,.26,0),vec(1.44,.84,1.24)],quality:capture?'stage':'distant',
    glow:.15,threads:true});
  crown.name='Woven crown';
  const controls={},slider=new T.SphereGeometry(.044,32,20);
  const nearby=[], mounts=[], beads=[], threads=[], fingers=[], light=new T.MeshPhysicalMaterial({color:0xeeb869,metalness:.66,roughness:.2,
    emissive:0x937041,emissiveIntensity:.31,clearcoat:.87,clearcoatRoughness:.19});
  const rand=lots(62);
  for(const {x,z,odd,seat,bow,maker} of positions){
    const near=Math.hypot(x,z)<5.2;
    if(near) {
      const braid=put(scene,crown.clone(),[x,.09,z]);
      braid.rotation.x=-Math.PI/2;
      braid.scale.setScalar(.154);
    }
    if(!odd&&rand()<.44) {
      const drawn=rand()*tau, a=seat??drawn;
      const p=[x+Math.cos(a)*1.94,.86+rand()*.79,z+Math.sin(a)*1.94];
      if(z> -5&&x>0){p[0]-=1.19; p[1]-=.33;}
      const nose=[-Math.cos(a),-.61-rand()*.49,-Math.sin(a)], back=[.08,1,.27], size=.75+rand()*.34;
      if(Math.abs(p[0])<4 && z>=-8) {
        p[1]+=.235;
        nearby.push({at:p,nose,back,size});
      } else {
        // Full reach is 1.2 half-spans. Leave room above the stops
        // even when a neighbour leans over the next basin.
        p[1]=Math.max(p[1],1.02+size*1.23);
        roomAtBench(x,z,a,p,nose,size,fingers);
        fingers.push(facing(p,nose,back,size));
      }
    }
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      mounts.push(pose([x+Math.cos(a)*1.9,-.125,z-Math.sin(a)*1.9],[0,a,0],[.134,.154,.103]));
    }
    if(odd==='close') continue;
    for(let i=0;i<3;i++){
      const a=bow+.171*i;
      const at=[x+Math.cos(a)*1.738,0,z+Math.sin(a)*1.738];
      threads.push(pose([at[0],.47,at[2]]));
      const y=.29+.22*rand()+.245*(i%2);
      if(maker&&i===1){
        // The working stops need a round contact surface under the pad.
        const knob=form(scene,slider,light.clone(),[at[0],y,at[2]]);
        knob.name='Trial slider • '+maker;
        const gleam=put(knob,new T.PointLight(0xffc885,0,.61),[.034,.024,.054]);
        gleam.userData.noHaze=true;
        controls[maker]={bead:knob.position,centre:vec(x,.05,z),gleam,amber:knob.material};
      }else beads.push(pose([at[0],y,at[2]]));
    }
  }
  scatter(scene,new T.SphereGeometry(1,14,8),shelf,mounts);
  scatter(scene,new T.CylinderGeometry(.006,.008,.94,6),quartz,threads);
  scatter(scene,new T.SphereGeometry(.044,12,8),light,beads);
  company(scene,'architects',fingers,{strength:.88,energy:.25,left:.52,right:.61,phase:4});
  const swimmers=[];
  for(const [i,pose] of nearby.entries()) {
    swimmers.push(await swimmer(scene,{number:73+5*i,kind:'architects',level:1,...pose,
      strength:1.04,phase:4.2+3.61*i,transmission:.33,scattered:.16,
      posture:{energy:.25,spread:.75,left:.52,right:.61,look:.6}}));
  }
  return {shelf,burnished,quartz,swimmers,controls};
}

function measure(scene,body,mat) {
  const color=[0xc194fb,0xffb163,0x49e9db];
  const beads=[];
  const side=hand(body).z>hand(body,-1).z?1:-1;
  const where=hand(body,side);
  const a=Math.atan2(where.z,where.x)+.089;
  const offset=Math.hypot(where.x,where.z)-.04;
  const h=Math.max(1.32,where.y+.33);
  // Leave room for the upper stop, its crystal and the fingertip.
  const top=Math.max(h,.69*h+.321+.159);
  const foot=(angle,y,r=offset)=>[Math.cos(angle)*r,y,Math.sin(angle)*r];
  for(const side of [-1,1]){
    const theta=a+.164+side*.357, start=foot(theta,0,1.821);
    grow(scene,mat.burnished,[start,foot(theta,.22,1.82),foot(theta,.806*top),foot(theta*.99,top),foot(a+.164,top+.012)],
      t=>.018+.021*(1-t)**3);
    oval(scene,mat.shelf,start,[.087,.09,.082]);
  }
  color.forEach((rgb,i)=>{
    const theta=a+i*.211+.033;
    const height=[where.y+.125,.69*h,.504*h][i], at=foot(theta,height);
    grow(scene,mat.burnished,[foot(theta,.03,1.72),foot(theta,.17),at,foot(theta,top)],.0042).name='Guide wire '+i;
    const index=scene.children.length;
    const seed=new T.MeshBasicMaterial({color:new T.Color(rgb).multiplyScalar(2.8)});
    oval(scene,seed,at,[.044,.047,.044]);
    oval(scene,mat.quartz,at,[.072,.096,.072],48).name='Glass stop '+i;
    hoop(scene,mat.burnished,{radius:.073,at,gauge:.0032,segments:52}).rotation.x=Math.PI/2;
    put(scene,halo(new T.Color(rgb).multiplyScalar(.52),.61),at);
    put(scene,new T.PointLight(rgb,.41,.98),at).userData.size=.042;
    beads.push({seed,rgb,at,parts:scene.children.slice(index)});
  });
  return {beads,side};
}

export async function trials({renderer,capture,fineness,marks}) {
  const set=stage({fog:0x0b092b,density:.068,grade:{exposure:1.13,lampHaze:.063,bloom:.85,clarity:.76}});
  const {scene}=set, views=stations();
  put(scene,new T.PointLight(0xbca5f9,8.72,4),[1.7,2.03,2.06]).userData.noHaze=true;
  put(scene,new T.HemisphereLight(0xad9de2,0x553e7f,.51));
  put(scene,new T.PointLight(0x598cff,16.2,6),[0,.41,0]).userData.size=.41;
  put(scene,new T.PointLight(0x999efa,16.7,5),[1.97,2.86,-.67]).userData.size=.49;
  put(scene,new T.PointLight(0xff934e,27,8),[-2.17,.48,-3.81]).userData.size=.19;
  put(scene,new T.PointLight(0xffca82,13.4,6),[-1.64,2.23,3.02]).userData.noHaze=true;
  scene.userData.sun=beam(scene,{from:[-12,12,-8],to:[0,0,-4],tint:0xb6653d,power:366,wide:.86,shadow:2048});
  cells(scene,{radius:37,lit:.064,bays:36,layers:5});
  const mat=await benches(scene,views,capture);
  const specimens=await worlds(scene,views,capture?2:fineness);
  const body=await swimmer(scene,{number:3,kind:'architects',at:[2.11,1.28,1.033],size:1.13,
    nose:[-1,-.69,-.12],back:[.02,1,.93],strength:1.38,phase:4.2,transmission:.24,scattered:.17,
    build:[1.07,1.04,.92,1],posture:{held:{},energy:.29,spread:.45,left:.82,right:.57,point:.67,look:.71}});
  // The makers of the two universes that fail lean over the far rims of their ponds, with their faces to us.
  // Their numbers give them light eyes (irisOf() in js/pair-face-skin.mjs), which one still sees when the second universe goes out.
  const makers={};
  for(const [name,number,at,nose] of [['strong',52,[-2.78,.74,-5.22],[.14,-.03,1]],['dark',51,[-4.95,.76,-1.44],[.2,-.03,1]]])
    makers[name]=await swimmer(scene,{number,kind:'architects',level:1,at,nose,back:[0,1,.5],size:1.2,strength:1.3,phase:number,
      transmission:.33,scattered:.16,posture:{held:{},energy:.25,spread:.75,left:.52,right:.61,look:.6}});
  const instrument=put(scene,new T.Group());
  instrument.name='Three measures';
  const gauge=measure(instrument,body,mat);
  moteField({parent:scene,centre:[0,1,0],extent:[10,6,12],count:4700,grain:.0026,
    light:(x,y,z)=>{const f=.32/(.074+y*y+.51*x*x+.35*z*z);return [.071+.4*f,.06+.57*f,.11+f];}});
  footlights(scene,[
    // Keep the warm edge light on the next rim, clear of the Architect's chin.
    [[4.292,.62,1.747],[1.89,1.71,1.18],7.36,.92,3.7,[4.29,.04,1.789]],
    [[3.46,.43,-5.34],[2.91,1,-3.54],8.8,.91,5,[3.56,.04,-5.22]],
    // The rear lamp stays on the far rim, past the rising wing.
    [[-4.84,.36,-9.28],[-2.72,1.19,-6.59],7.7,1.11,5,[-4.91,.04,-9.32]]
  ],1,.53);
  waterBounce(scene,[1.33,.58,-2.19],[2.52,.68,-3.46],24.8,4.7);
  waterBounce(scene,[-.09,.82,1.15],[1.82,1.23,1.08],22,4.6,0xa9c6ff);
  waterBounce(scene,[-4.36,.39,-6.38],[-2.7,1.1,-6.58],14.3,4.4,0xa3b7fe);
  for(const [from,to,power,wide] of [
    [[1.22,2.44,-5.86],[2.32,.81,-3.72],48,.53],
    [[2.15,2.15,-1.53],[1.64,1.34,.8],21,.76]
  ]){
    const kicker=beam(scene,{from,to,tint:0xffbb5e,power,wide,edge:.79,far:6});
    kicker.userData.size=.54;
    kicker.userData.noHaze=true;
    kicker.name='Amber from the gallery';
  }
  place(scene,marks);
  return {...still(set,renderer,{eye,aim,lens:{fov:39,aperture:.27,focus:6.57},probe:[.93,.83,.52],reflections:.25}),
    desk:{gauge,body,makers,sliders:mat.controls,swimmers:mat.swimmers,...specimens}};
}
