// Each shoal has its own return interval. The cold one stops at even stems,
// the honey one at multiples of three. Both reach the sixth corolla together.
import * as T from '/three/three.module.js';
import { put, skin, scatter, vec } from './film-forms.mjs';
import { lots } from './draft-kit.mjs';
import { ease, mix, world } from './film-garden-camera.mjs';

// The paired pectoral membranes in shoals.py have their own growth UVs.
// Cup each membrane over the rays and taper its trailing corner. Record
// the foil in this school's local tissue buffer so the flank keeps its scales.
function fins(geo){
  const {uv}=geo.attributes;
  const position=geo.attributes.position.clone(), tissue=geo.attributes.tissue.clone();
  const selected=new Uint8Array(position.count);
  for(let i=0;i<position.count;i++){
    if(Math.abs(tissue.getZ(i)-.58)>.003)continue;
    const t=uv.getX(i),v=uv.getY(i),z=position.getZ(i);
    if(Math.abs(Math.abs(z)-(.056+.112*t))>.0001)continue;
    const arc=Math.sin(Math.PI*v);
    const reach=t*(1.-.315*v*v+.041*arc);
    const ripple=.0042*Math.sin(11*Math.PI*v)*reach**3;
    position.setXYZ(i,.19-.214*reach+.033*v-.012*arc*t,
      .028-.058*reach-.086*v*reach+.023*Math.sin(Math.PI*t)+ripple,
      Math.sign(z)*(.056+.114*reach+.015*arc*t));
    tissue.setX(i,1);
    selected[i]=1;
  }
  geo.setAttribute('position',position);
  geo.setAttribute('tissue',tissue);
  // Recompute only the fin normals. Keep the authored body normals intact.
  const normal=geo.attributes.normal;
  geo.deleteAttribute('normal');
  geo.computeVertexNormals();
  const bent=geo.attributes.normal;
  for(let i=0;i<position.count;i++){
    if(!selected[i])bent.setXYZ(i,normal.getX(i),normal.getY(i),normal.getZ(i));
  }
}

function sweep(shape){
  // Oscillating curvature grows from zero at the gill. The morph targets deform
  // the fins and the corresponding normals in both the image and shadow passes.
  const geo=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(shape.attributes))geo.setAttribute(name,attr);
  geo.setIndex(shape.index);
  fins(geo);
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

// The bitten edge remains at the jaw while the silk folds into the mouth.
function swallow(lip,mouth,age,sign){
  const {silk,index}=lip;
  silk.visible=age>=0&&age<.52;
  if(!silk.visible)return;
  const gather=ease(.012,.34,age),fold=ease(.04,.52,age);
  // Draw the petal tips together along the flower's own folded shape key.
  const weights=silk.morphTargetInfluences;
  weights[0]+=(1-weights[0])*gather;
  weights[1]*=1-gather;
  silk.rotateZ(-sign*.82*gather);
  silk.scale.x*=(1-fold)*(1-.33*gather);
  silk.scale.y*=1-fold;
  silk.scale.z*=(1-fold)*(1-.57*gather);
  silk.getVertexPosition(index,silk.position).multiply(silk.scale).applyQuaternion(silk.quaternion);
  silk.position.negate().add(mouth);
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
  const jaw=vec(),contact=vec();
  return function pass({time,sites,crowded=false}){
    for(let i=0;i<swimmers.length;i++){
      const fish=swimmers[i], site=sites[Math.floor(i/3)];
      if(!site){fish.visible=false;continue;}
      const {x,y,z,at,comes,leaves}=site;
      const j=i%3, follower=j>0;
      const enter=ease(comes-1.83,comes+.19,time-.11*j);
      const feeding=!follower&&site.lips;
      const depart=feeding?Math.max(leaves,at+.285):leaves;
      const away=ease(depart,depart+1.77,time-.085*j);
      fish.visible=enter>0 && away<1;
      if(!fish.visible)continue;
      const age=time-at;
      const approach=ease(-.64,-.105,age-.055*j);
      const peck=approach*(1-ease(.11,.61,age-.055*j));
      const hold=approach*(1-ease(.23,.79,age));
      const phase=period+i*2.3999;
      const lift=.15*Math.sin(phase+time*1.36);
      const wait=period===2 ? .51 : .89;
      const size=follower?.211+.049*Math.sin(i):.427+.025*Math.cos(i);
      const dx=sign*(-6.4*(1.-enter)+6.4*away-.17*j-.154-.07*peck)+.083*Math.sin(phase+time*2.);
      const dy=wait+lift+.115*j+away*.61+(1.-enter)*.21;
      const dz=(follower ? -.19*j : .024)+sign*.048+.17*Math.cos(phase+time*1.73)*(1.-peck);
      fish.position.set(...world([x+dx,y+mix(dy,.167+.084*j,peck),z+dz]));
      // Only the lead fish takes a petal. Its two companions clear the
      // tail on different planes, keeping both schools legible in profile.
      if(follower&&peck){
        const rise=j===1?.261:(sign>0?.087:.236);
        const room=crowded?.38:1;
        fish.position.x-=sign*peck*(j===1?.186:.308)*room;
        fish.position.y+=peck*(room*rise+.035*Math.sin(phase));
        fish.position.z-=peck*(.078+.047*j);
      }
      fish.scale.set(size,size*(sign>0 ? 1.18 : 1),size);
      const bank=.09*Math.cos(phase+time*3.17)+.22*away;
      const liftHead=feeding?.29*ease(.01,.35,age)*(1-ease(.36,.86,age)):0;
      const dive=-.58*peck+liftHead+.27*away+.063*Math.sin(phase+time*2.71);
      fish.rotation.set(bank, (sign>0?0:Math.PI)+.203*Math.sin(phase+time*1.27),dive,'YZX');
      if(hold&&feeding){
        // The mouth is the first axial station in shoals.py. The two
        // leaders take opposite sides while their trailing fins settle.
        jaw.set(.459,0,-.0004).multiply(fish.scale).applyQuaternion(fish.quaternion);
        const lip=site.lips[period];
        const tug=ease(0,.36,age);
        contact.copy(lip.point);
        contact.x-=sign*.114*tug;
        contact.y+=.138*tug;
        contact.z+=sign*.054*tug;
        fish.position.lerp(contact.sub(jaw),hold);
        swallow(lip,contact.copy(fish.position).add(jaw),age,sign);
      }
      const tail=phase+time*(14.2+.86*Math.sin(phase))+.48*Math.sin(3.3*time+phase);
      const kick=feeding?.26*ease(0,.17,age)*(1-ease(.17,.45,age)):0;
      const stroke=.67+.23*(1-enter+away)-.32*peck+kick;
      fish.morphTargetInfluences[0]=stroke*Math.cos(tail);
      fish.morphTargetInfluences[1]=stroke*Math.sin(tail);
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
      const choices=Object.values(site.lips);
      const lip=choices[i%choices.length];
      pieces.push({site,lip,a,drift:random()-.43,rise:random()*.35,spin:random()*11,delay:random()*.13});
    }
  }
  const display=scatter(parent,strip,silk,pieces.map(()=>new T.Matrix4()));
  display.name='Garden | Loosened petals';
  display.frustumCulled=false;
  return time=>{
    let slot=0;
    for(const {site,lip,a,drift,rise,spin,delay} of pieces){
      const t=time-site.at-delay;
      if(t<0||t>1.64)continue;
      const spread=.126*(1.-Math.exp(-3*t));
      const size=(1.-ease(.58,1.56,t))*ease(0,.074,t)*(.22+.58*rise);
      const edge=lip.point;
      const drag=1-Math.exp(-3*t);
      item.position.set(edge.x+spread*Math.sin(a)+.093*drift*drag+.072*t,
        edge.y+rise*.25*drag-.125*(t-drag/3),
        edge.z+spread*Math.cos(a)+.033*t);
      item.rotation.set(a+spin*t,3.*a+6.*t,spin-t*5.);
      item.scale.setScalar(size);
      item.updateMatrix();
      display.setMatrixAt(slot++,item.matrix);
    }
    display.count=slot;
    display.instanceMatrix.needsUpdate=true;
  };
}
