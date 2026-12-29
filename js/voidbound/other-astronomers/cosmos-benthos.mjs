// The benthos of a single little world, modelled at unit scale. Its
// colonies share each form. Only the last row of a lip turns inwards.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { tau } from './set.mjs';
import { sequence } from './sea.mjs';

export function ribbon() {
  const shape = new T.PlaneGeometry(1,1,opticsSize(3,8),opticsSize(9,23));
  const { position, uv } = shape.attributes;
  for (let i=0; i<position.count; i++) {
    const u = 2*uv.getX(i)-1, v = uv.getY(i);
    const width = Math.sin(Math.PI*(v*.91+.084))**.69;
    const edge = 1+.072*Math.sin(v*21+u*3.2);
    const fold = .042*u*u+.014*Math.cos(4.3*u)+.041*u*Math.sin(8*v);
    position.setXYZ(i,.066*u*width*edge,v,.29*v*v-.093*Math.sin(5.7*v)*v+width*fold);
  }
  shape.computeVertexNormals();
  return shape;
}

export function flint() {
  const shape = new T.IcosahedronGeometry(1,opticsSize(0,2));
  const { position, normal } = shape.attributes;
  const p = new T.Vector3(), smooth = new T.Vector3();
  for (let i=0; i<position.count; i++) {
    p.fromBufferAttribute(position,i);
    p.multiplyScalar(1+.15*Math.sin(5.67*p.y+3.8*p.z)*Math.cos(4.6*p.x-1.3*p.y));
    position.setXYZ(i,p.x,Math.min(.82,p.y),p.z);
  }
  shape.computeVertexNormals();
  for (let i=0; i<position.count; i++) {
    p.fromBufferAttribute(normal,i).lerp(smooth.fromBufferAttribute(position,i).normalize(),.39).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
  }
  return shape;
}

// Adjacent rows share a continuous normal, including the last edge of
// the circle. The second texture coordinate measures growth from the foot.
function rows(sides) {
  const vertices=[], coord=[], faces=[];
  function row(v,point,first=false) {
    const at=vertices.length/3;
    for (let i=0; i<sides; i++) {
      const a=at+i, b=at+(i+1)%sides;
      vertices.push(...point(tau*i/sides));
      coord.push(i/sides,v);
      if (!first) faces.push(a-sides,a,b,a-sides,b,b-sides);
    }
  }
  function mesh() {
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    shape.setAttribute('uv',new T.Float32BufferAttribute(coord,2));
    shape.setIndex(faces);
    shape.computeVertexNormals();
    return shape;
  }
  return { row, mesh };
}

/** Plates grow in ruffled skirts, the raised, fluted lips catching a rim
 * of sunlight. A short stalk under each shelf grows back into the stone. */
export function shelf() {
  const shell=rows(opticsSize(16,48));
  const profile=[[-.7,.083,0],[.02,.13,.08],[.19,.37,.26],[.28,.68,.49],[.39,.96,.77],[.447,1,.85],
    [.48,.959,.91],[.39,.78,.94],[.365,.49,.96],[.40,.18,.98],[.47,.004,1]];
  profile.forEach(([height,width,growth],index) => shell.row(growth,angle=>{
    const skirt=.13*Math.sin(5*angle+.7)+.073*Math.sin(9*angle+height)+.064*Math.sin(2*angle);
    const r=width*(1+skirt*.71);
    const fold=width*(.094*Math.sin(5*angle)+.055*Math.cos(8*angle))+.023*Math.sin(16*angle)*r;
    return [r*Math.cos(angle),height+fold,r*Math.sin(angle)];
  },!index));
  return shell.mesh();
}

/** Glass trumpet with an opening of its own and a luminous throat. */
export function trumpet() {
  const shell=rows(opticsSize(9,24));
  const profile=[[-.23,.108],[.04,.13],[.36,.089],[.56,.115],[.71,.161],[.91,.194],[.98,.212],
    [1.009,.173],[.96,.139],[.77,.077],[.73,.002]];
  profile.forEach(([y,r],k)=>shell.row(k/(profile.length-1),a=>{
    const growth=Math.max(0,y-.45), rim=Math.sin(6*a+growth);
    const radius=r*(1+.19*rim*growth);
    return [radius*Math.cos(a)+.11*y*y,y+.095*growth*growth*rim,radius*Math.sin(a)];
  },!k));
  return shell.mesh();
}

/** A small sea fan. Arms taper in two generations from a common trunk.
 * Sweep a tube around each changing tangent so the tips catch light even
 * when seen edge-on. */
export function fan() {
  const stem=rows(opticsSize(4,7)), random=sequence(1887);
  const up=new T.Vector3(0,1,0), tilt=new T.Quaternion(), side=new T.Vector3();
  function limb(start,end,width,level) {
    const dir=end.clone().sub(start), bend=dir.clone().set(-dir.y,dir.x,0).multiplyScalar((random()-.5)*.45);
    bend.z=dir.length()*(random()-.5)*.35;
    const at=t=>start.clone().addScaledVector(dir,t).addScaledVector(bend,4*t*(1-t));
    const steps=opticsSize(4,8)-level;
    for (let i=0; i<=steps; i++) {
      const t=i/steps, centre=at(t);
      tilt.setFromUnitVectors(up,dir.clone().addScaledVector(bend,4-8*t).normalize());
      const r=width*(i===steps?.062:(1-.62*t)+.18*Math.sin(t*Math.PI*5)**2);
      stem.row(t,a=>side.set(r*Math.cos(a),0,r*Math.sin(a)).applyQuaternion(tilt).add(centre).toArray(),!i);
    }
    if (level===2) return;
    const branches=level?5:12;
    for (let i=0; i<branches; i++) {
      const t=.14+.75*(i+.32*random())/branches, from=at(t), hand=i%2?1:-1;
      const along=level?.20:.25, out=level?.15:.34;
      const reach=(.75+.44*random())*(1-t*t*.73), tip=from.clone().addScaledVector(dir,along*reach);
      tip.x+=hand*out*reach;
      tip.y+=(level?.125:.18)*reach;
      tip.z+=(random()-.5)*.18*reach;
      limb(from,tip,width*.53,level+1);
    }
  }
  limb(new T.Vector3(0,-.064,0),new T.Vector3(.04,1,.064),.032,0);
  return stem.mesh();
}
