// Each shoal has its own return interval. The cold one stops at even stems,
// the honey one at multiples of three. Both reach the sixth corolla together.
import * as T from '/three/three.module.js';
import { put, skin, scatter, vec } from './film-forms.mjs';
import { lots } from './draft-kit.mjs';
import { ease, mix, world } from './film-garden-camera.mjs';

function sweep(shape){
  // Oscillating curvature grows from zero at the gill. The morph targets deform
  // the fins and the corresponding normals in both the image and shadow passes.
  const geo=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(shape.attributes))geo.setAttribute(name,attr);
  geo.setIndex(shape.index);
  const p=geo.attributes.position, n=geo.attributes.normal;
  const point=vec(),normal=vec();
  geo.morphAttributes.position=[];
  geo.morphAttributes.normal=[];
  for(const phase of [0,Math.PI/2]){
    const pos=p.clone(), facing=new T.BufferAttribute(new Float32Array(n.count*3),3);
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i);
      normal.fromBufferAttribute(n,i);
      const u=Math.max(0,.31-point.x), phi=phase+4.2*u;
      const slope=-.233*(2*u*Math.sin(phi)+4.2*u*u*Math.cos(phi));
      point.z+=.233*u*u*Math.sin(phi);
      normal.x-=normal.z*slope;
      normal.normalize();
      pos.setXYZ(i,point.x,point.y,point.z);
      facing.setXYZ(i,normal.x,normal.y,normal.z);
    }
    geo.morphAttributes.position.push(pos);
    geo.morphAttributes.normal.push(facing);
  }
  return geo;
}

export function shoal(root,name,period){
  const sample=root.getObjectByName('Garden | '+name);
  sample.visible=false;
  const group=put(root,new T.Group()), shape=sweep(sample.geometry);
  group.name='Garden | Shoal of '+period;
  const count=period===2?5:3, swimmers=[];
  for(let i=0;i<count*3;i++){
    const fish=put(group,new T.Mesh(shape,sample.material));
    fish.name='Garden | '+name+' '+i;
    fish.castShadow=fish.receiveShadow=true;
    swimmers.push(fish);
  }
  const sign=period===2 ? 1 : -1;
  return function pass({time,sites}){
    for(let i=0;i<swimmers.length;i++){
      const fish=swimmers[i], site=sites[Math.floor(i/3)];
      if(!site){fish.visible=false;continue;}
      const {x,y,z,at,comes,leaves}=site;
      const j=i%3, follower=j>0;
      const enter=ease(comes-1.83,comes+.19,time-.11*j);
      const away=ease(leaves,leaves+1.77,time-.085*j);
      fish.visible=enter>0 && away<1;
      if(!fish.visible)continue;
      const peck=ease(at-.64,at-.08,time-.055*j)*(1-ease(at+.11,at+.61,time-.055*j));
      const phase=period+i*2.3999;
      const lift=.15*Math.sin(phase+time*1.36);
      const wait=period===2 ? .51 : .89;
      const size=follower?.211+.049*Math.sin(i):.427+.025*Math.cos(i);
      const dx=sign*(-6.4*(1.-enter)+6.4*away-.17*j-.154-.07*peck)+.083*Math.sin(phase+time*2.);
      const dy=wait+lift+.115*j+away*.61+(1.-enter)*.21;
      const dz=(follower ? -.19*j : .024)+sign*.048+.17*Math.cos(phase+time*1.73)*(1.-peck);
      fish.position.set(...world([x+dx,y+mix(dy,.167+.084*j,peck),z+dz]));
      fish.scale.set(size,size*(sign>0 ? 1.18 : 1),size);
      const bank=.09*Math.cos(phase+time*3.17)+.22*away;
      const dive=-.58*peck+.27*away+.063*Math.sin(phase+time*2.71);
      fish.rotation.set(bank, (sign>0?0:Math.PI)+.203*Math.sin(phase+time*1.27),dive,'YZX');
      const tail=phase+time*14.2;
      fish.morphTargetInfluences[0]=.72*Math.cos(tail);
      fish.morphTargetInfluences[1]=.72*Math.sin(tail);
    }
  };
}

/** Torn petals turn edge-on, catch the light, then drift back into the shoal. */
export function scraps(parent,stems){
  const strip=skin(7,5,(t,u)=>[
    .066*(u-.5)*(.14+Math.sin(Math.PI*t)**.62),.116*(t-.5),
    .016*(u-.5)**2+.023*t*t+.004*Math.cos(7.*t+u*4.)]);
  const silk=new T.MeshStandardMaterial({color:0xfff8d9,roughness:.41,side:T.DoubleSide});
  const random=lots(512),item=new T.Object3D(),pieces=[];
  for(const site of stems){
    for(let i=0;i<18;i++){
      const a=6.283*random();
      pieces.push({site,a,drift:random()-.43,rise:random()*.35,spin:random()*11,delay:random()*.13});
    }
  }
  const display=scatter(parent,strip,silk,pieces.map(()=>new T.Matrix4()));
  display.name='Garden | Loosened petals';
  display.frustumCulled=false;
  return time=>{
    let slot=0;
    for(const {site,a,drift,rise,spin,delay} of pieces){
      const t=time-site.at+.13-delay;
      if(t<0||t>1.64)continue;
      const spread=.041+.246*(1.-Math.exp(-4*t));
      const size=(1.-ease(.5,1.56,t))*ease(0,.095,t)*(.43+.56*rise);
      item.position.set(...world([
        site.x+spread*Math.sin(a)+t*drift,
        site.y+.084+rise*t-.26*t*t,
        site.z+spread*Math.cos(a)+.173*t]));
      item.rotation.set(a+spin*t,3.*a+6.*t,spin-t*5.);
      item.scale.setScalar(size);
      item.updateMatrix();
      display.setMatrixAt(slot++,item.matrix);
    }
    display.count=slot;
    display.instanceMatrix.needsUpdate=true;
  };
}
