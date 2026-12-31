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

// Keep the original ease into the flower. Beyond its midpoint the
// fish coasts at the tangent speed until it has cleared even the wide
// shot. At the midpoint the slope is 6.4 × 1.875.
function travel(u){
  return u<.5 ? 6.4*ease(0,1,u) : 3.2+12*(u-.5);
}

// The schools pass at different heights above the flowers. In the
// longer row they cross in depth as they spill out around the flowers.
function lanes(period,crowded){
  const cold=period===2;
  return crowded ? {crowded,height:cold ? 1.045 : 1.3,rise:.094,step:cold ? .132 : .047,spacing:.45}
    : {crowded,height:cold ? .984 : 1.17,rise:.067,step:.047,spacing:.32};
}

// On the shorter row some fish wait at empty buds. The longer row is
// a relay. Approach behind the bed, take the petal, then peel forward
// so the next group can reach the next stalk without overtaking.
function crossingDepth(age,j){
  const inWater=1-ease(-1.22,-.18,age-.04*j);
  return -1.35*inWater+1.5*ease(.25,1.04,age-.07*j);
}

// Advance on the flower's clock. Leave the lead fish on the petal
// long enough to pull it free, with the two followers just behind.
function approach(site,time,slot){
  const {at,comes,leaves}=site;
  const feeding=slot===0&&!!site.lips;
  const depart=feeding?Math.max(leaves,at+.285):leaves;
  const incoming=(comes+.19+.11*slot-time)/2.02;
  const outgoing=(time-depart-.085*slot)/1.77;
  const along=travel(outgoing)-travel(incoming);
  if(Math.abs(along)>=11)return null;
  const age=time-at, dip=age-.055*slot, down=ease(-.64,-.105,dip);
  return {time,site,age,feeding,along,
    entering:ease(0,1,incoming),away:ease(0,1,outgoing),
    peck:down*(1-ease(.11,.61,dip)),hold:down*(1-ease(.23,.79,age))};
}

// The outer blue fish lift away from the next group swimming in.
// The last gold follower peels down beside the surviving copper bloom.
function outwardArc({slot,sign},age,last){
  if(slot!==2)return 0;
  if(sign>0)return .09*ease(.41,.79,age);
  return last ? -.223*ease(.31,.62,age) : 0;
}

function passStalk(member,stroke,lane,last){
  const {fish,phase,slot,sign,site}=member;
  const {site:{x,y,z},time,age,along,entering,away,peck,feeding}=stroke;
  // At the first closed bud the outer fish hangs back. The two
  // followers can then be seen on either side of the leader's tail.
  const trail=site===0&&slot===2&&!stroke.site.lips ? .237 : 0;
  const dx=sign*(along-.17*slot-.154-.07*peck-trail)+.083*Math.sin(phase+time*2);
  const lift=lane.rise*Math.sin(phase+time*1.36);
  // The blue leader arcs over the returning gold fish before diving.
  const over=lane.crowded&&feeding&&sign>0
    ? .12*ease(-.94,-.53,age)*(1-ease(-.42,-.16,age)) : 0;
  const peel=lane.crowded ? outwardArc(member,age,last) : 0;
  const height=lane.height+lift+over+lane.step*slot-.06*away+.014*entering+peel;
  const cross=lane.crowded ? crossingDepth(age,slot) : -(.65*sign+.18*slot)*entering;
  const dz=(slot ? -lane.spacing*slot : .024)+sign*.125+.072*Math.cos(phase+time*1.73)*(1-peck);
  fish.position.set(...world([x+dx,mix(height,y+.167+.084*slot,peck),z+dz+cross]));

  // Fan the two followers around the leader's tail on different planes.
  if(!slot||!peck)return;
  const rise=slot===1 ? .261:(sign>0 ? .087:.236);
  const room=lane.crowded ? .38:1;
  fish.position.x-=sign*peck*(slot===1 ? .186:.308)*room;
  fish.position.y+=peck*(room*rise+.035*Math.sin(phase));
  fish.position.z-=peck*(.078+.047*slot);
}

function finStroke({fish,phase,sign},{time,age,entering,away,peck,feeding},crowded){
  const bank=.09*Math.cos(phase+time*3.17)+.22*away;
  const lift=feeding ? .29*ease(.01,.35,age)*(1-ease(.36,.86,age)):0;
  const dive=-.58*peck+lift-.053*away+.063*Math.sin(phase+time*2.71);
  // Fan the tails apart while the two mouths meet opposite petals.
  const turn=crowded&&feeding ? .47*peck : 0;
  fish.rotation.set(bank,(sign>0?0:Math.PI)+turn+.203*Math.sin(phase+time*1.27),dive,'YZX');
  const tail=phase+time*(14.2+.86*Math.sin(phase))+.48*Math.sin(3.3*time+phase);
  const kick=feeding ? .26*ease(0,.17,age)*(1-ease(.17,.45,age)):0;
  const stroke=.67+.23*(entering+away)-.32*peck+kick;
  fish.morphTargetInfluences[0]=stroke*Math.cos(tail);
  fish.morphTargetInfluences[1]=stroke*Math.sin(tail);
}

// The mouth is the first axial station in shoals.py. Use the same
// attachment for the bite, the petal breaking off and the swallow.
function bite({fish,jaw,contact,sign,period},{site,age,hold}){
  jaw.set(.459,0,-.0004).multiply(fish.scale).applyQuaternion(fish.quaternion);
  const lip=site.lips[period],tug=ease(0,.36,age);
  contact.copy(lip.point);
  contact.x-=sign*.114*tug;
  contact.y+=.138*tug;
  contact.z+=sign*.054*tug;
  fish.position.lerp(contact.sub(jaw),hold);
  swallow(lip,contact.copy(fish.position).add(jaw),age,sign);
}

export function shoal(root,name,period){
  const sample=root.getObjectByName('Garden | '+name);
  sample.visible=false;
  const group=put(root,new T.Group()), shape=sweep(sample.geometry);
  group.name='Garden | Shoal of '+period;
  const count=period===2?5:3, swimmers=[];
  const sign=period===2 ? 1 : -1;
  for(let i=0;i<count*3;i++){
    const fish=put(group,new T.Mesh(shape,sample.material));
    fish.name='Garden | '+name+' '+i;
    fish.castShadow=fish.receiveShadow=true;
    const slot=i%3;
    const size=slot ? .211+.049*Math.sin(i):.427+.025*Math.cos(i);
    fish.scale.set(size,size*(sign>0 ? 1.18 : 1),size);
    swimmers.push({fish,period,slot,sign,site:Math.floor(i/3),phase:period+i*2.3999,
      jaw:vec(),contact:vec()});
  }
  return function pass({time,sites,crowded=false}){
    const lane=lanes(period,crowded);
    for(const member of swimmers){
      const site=sites[member.site];
      const stroke=site&&approach(site,time,member.slot);
      member.fish.visible=!!stroke;
      if(!stroke)continue;
      passStalk(member,stroke,lane,member.site===sites.length-1);
      finStroke(member,stroke,crowded);
      if(stroke.feeding&&stroke.hold)bite(member,stroke);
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
