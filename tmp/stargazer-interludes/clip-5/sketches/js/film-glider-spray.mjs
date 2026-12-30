// The foil sheds its heaviest drops as it opens. A bead starts at an
// actual vertex of the moving outer web, even if only one wing is clear.
import * as T from '/three/three.module.js';
import {swell} from '/js/voidbound/film-swell.mjs';
import {facing,lots} from './draft-kit.mjs';
import {wakeHeight} from './film-glider-wake.mjs';
import {contacts,flightPath} from './film-glide-path.mjs';

function wingEdge(root,side){
  const {position,uv}=root.getObjectByName('Wing '+side).geometry.attributes;
  const points=[];
  for(let i=0;i<position.count;i++){
    if(uv.getY(i)>.997)points.push(new T.Vector3().fromBufferAttribute(position,i));
  }
  return points;
}

// Evaluate the pectoral deformation at the release mark only. The opposite
// fin is lower in a bank, so a symmetric pair of streams would float.
function release(point,at){
  const {position,nose,up,length,phase,fold,flex}=flightPath(at);
  const p=point.clone(), side=Math.sign(p.x);
  const span=Math.max(0,Math.abs(p.x)-.072);
  const sweep=T.MathUtils.clamp(1.328*fold+.042*Math.sin(.48*phase-3*span),0,1.46);
  const bias=Math.sin(.487*phase+side*.93-2.7*span-4.32*p.z);
  p.x-=side*(1-Math.cos(sweep))*span;
  p.z+=.744*Math.sin(sweep)*span;
  p.y+=span*(.087*bias-.322*fold-.088*span*span);
  const lever=T.MathUtils.smoothstep(p.z,-.238,.545);
  const whip=phase-6.9*p.z-.35*lever;
  p.x+=flex*(.102*lever*lever*Math.sin(whip)+.0064*Math.sin(phase-2.42*p.z));
  return p.applyMatrix4(facing(position,nose,up,length));
}

// The mesh contains its initial height, but horizontal displacement is
// measured from the bake. Invert the latter before sampling a world point.
// Two corrections bring the wet contact to within a fraction of a drop.
function surfaceHeight(meta){
  const shifted=swell(meta), full=swell({...meta,baked:false});
  return (x,z,t)=>{
    let a=x,b=z;
    for(let i=0;i<2;i++){
      const offset=shifted.offsetAt(a,b,0,t);
      a=x-offset[0]; b=z-offset[2];
    }
    return full.offsetAt(a,b,0,t)[1]+wakeHeight(x,z,t);
  };
}

// Water is thrown outwards from either side of the chine. At launch the
// narrow lower tail leaves a low wake. On landing the chest displaces a
// wider sheet, led by the lower fin. Each detached bead inherits its local
// sheet velocity, so the first jets and the fine spray share a trajectory.
function throwFromBody(at,random,launch){
  const origin=[],speed=[],born=[],uv=[],indices=[];
  const strips=68,rows=10;
  for(const [,,contact] of contacts){
    const exit=contact<0;
    const [vx,,vz]=flightPath(contact).nose;
    const norm=Math.hypot(vx,vz),ux=vx/norm,uz=vz/norm;
    for(const side of [-1,1]){
      const shift=random()*6.28, lead=side*(exit?.018:.033);
      const start=origin.length/3;
      function jet(u){
        const time=contact+lead+(u-.44)*(exit?.405:.451);
        const {position:[x,,z]}=flightPath(time);
        const crest=Math.sqrt(Math.max(0,Math.sin(Math.PI*u)));
        const rib=Math.sin(29.4*u+shift)+.47*Math.sin(69.7*u-.6*shift)+.26*Math.sin(157.8*u+.19*shift);
        const wake=exit?-.305+.16*(.5-u):.14+.263*(.5-u);
        const span=side*(.054+.044*crest+.012*rib);
        const a=x+ux*wake-uz*span,b=z+uz*wake+ux*span;
        const p=new T.Vector3(a,at(a,b,time),b);
        const ahead=(exit?.13:.37)+.157*Math.sin(6.25*u+shift);
        const kick=side*(.24+.297*crest+.084*rib)*(exit?.84:1);
        const up=(exit?.616:.827)*(.91-.067*side+.176*rib)*crest;
        return {p,v:new T.Vector3(ahead*ux-kick*uz,up,ahead*uz+kick*ux),time};
      }
      for(let i=0;i<=strips;i++){
        const u=i/strips, {p,v,time}=jet(u);
        for(let j=0;j<=rows;j++){
          const k=start+i*(rows+1)+j;
          origin.push(p.x,p.y,p.z);speed.push(v.x,v.y,v.z);
          born.push(time,shift); uv.push(u,j/rows);
          if(i&&j)indices.push(k-rows-2,k-1,k,k-rows-2,k,k-rows-1);
        }
      }
      const count=exit?726:1094;
      for(let i=0;i<count;i++){
        const {p,v,time}=jet(random());
        const mist=random()**2;
        const spread=.058+.686*mist;
        v.x+=spread*(random()-.42);
        v.z+=spread*(random()-.5)+side*mist*.33;
        v.y=v.y*(.38+.92*random())+.024+.388*mist;
        const radius=(.00091+.00434*random()**2.56)*(.98-.51*mist);
        launch(p,v,time,.53+3.17*random()**3,radius);
      }
    }
  }
  // The hollow closes behind the returning tail. A lower, later jet
  // breaks up in the centre, followed by fine short-range rebound spray.
  const [cx,cz,hit]=contacts[1];
  for(let i=0;i<682;i++){
    const a=random()*Math.PI*2;
    const t=hit+.066+.432*random()**1.8;
    const rush=Math.exp(-4.8*(t-hit-.066));
    const radius=.037+.199*random();
    const x=cx+.31*(t-hit)+Math.cos(a)*radius;
    const z=cz+Math.sin(a)*radius*.63;
    const p=new T.Vector3(x,at(x,z,t),z);
    const v=new T.Vector3(.17+.46*Math.cos(a),.11+.83*random()*rush,.38*Math.sin(a));
    launch(p,v,t,.48+2.79*random()**2.7,.0012+.0023*random()**1.84);
  }
  const mesh=new T.BufferGeometry();
  for(const [name,data,width] of [['position',origin,3],['velocity',speed,3],['releaseMark',born,2],['uv',uv,2]]){
    mesh.setAttribute(name,new T.Float32BufferAttribute(data,width));
  }
  mesh.setIndex(indices);
  return mesh;
}

// Solve for the return to this swell once. The time scale is shared
// with the native glider take and its slowed passage through the air.
export function droplets(root,meta){
  const random=lots(942);
  const gravity=meta.gravity*.52*.52;
  const at=surfaceHeight(meta);
  const place=[],velocity=[],clock=[],luminosity=[];
  function launch(p,v,born,gain,size){
    const clearance=t=>p.y+v.y*t-.5*gravity*t*t-at(p.x+v.x*t,p.z+v.z*t,born+t);
    let a=.01,b=.095;
    if(clearance(a)<0)return;
    while(b<3&&clearance(b)>0){a=b;b+=.085;}
    for(let step=0;step<10;step++){
      const t=(a+b)/2;
      if(clearance(t)>0)a=t;
      else b=t;
    }
    if(a<.07)return;
    place.push(p.x,p.y,p.z);
    velocity.push(v.x,v.y,v.z);
    clock.push(born,size,a);
    luminosity.push(gain);
  }
  for(const side of [-1,1]){
    const lip=wingEdge(root,side);
    for(let i=0;i<171;i++){
      const point=lip[Math.floor(random()*lip.length)];
      const born=contacts[0][2]+.245+1.43*random()**2;
      const p=release(point,born);
      const v=release(point,born+.005).sub(release(point,born-.005)).multiplyScalar(100);
      v.x*=.71+.246*random();
      v.z+=side*(.04+.246*random());
      v.y=v.y*.71-.068-random()*.139;
      launch(p,v,born,.58+3.26*random()**3,.0014+.0043*random()**2.37);
    }
  }
  const sheets=throwFromBody(at,random,launch);
  const geometry=new T.BufferGeometry();
  for(const [key,a,n] of [['position',place,3],['velocity',velocity,3],['emergence',clock,3],['lumens',luminosity,1]]){
    geometry.setAttribute(key,new T.Float32BufferAttribute(a,n));
  }
  return {geometry,gravity,sheets};
}
