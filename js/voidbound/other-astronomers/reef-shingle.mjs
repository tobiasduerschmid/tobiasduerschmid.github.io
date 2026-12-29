// Small rubble and fluted shell fragments in the current. Distribute by
// exposed area of the displaced bed, independently of the tessellation
// density. All centres, tilts and worn edges are fixed across the cut.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';

function pebble(seed) {
  const geometry = new T.IcosahedronGeometry(1,1);
  const p = geometry.attributes.position, v = new T.Vector3();
  const colours = [];
  for (let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i);
    // Evaluate the wear field in the undeformed coordinates so copies on
    // either side of a facet move together and keep their common edge.
    const seam = Math.sin(7*v.x+5*v.z+seed)*Math.cos(v.y*4-seed);
    const chip = Math.max(0, v.x*.73+v.z*.58+v.y*.38-.61);
    const band = Math.cos(9*v.y+v.x*2+seam+seed);
    v.multiplyScalar((1+.115*seam+.037*band)*(1-.67*chip));
    p.setXYZ(i,v.x,Math.min(v.y,.78+.07*v.z),v.z);
    const value = (.7+.18*v.y+.12*band)*(1+.08*seam);
    colours.push(value,value*.96,value*.92);
  }
  const rounded = geometry.attributes.normal.clone();
  geometry.computeVertexNormals();
  const n = geometry.attributes.normal;
  for (let i=0;i<p.count;i++) {
    v.fromBufferAttribute(n,i).lerp(new T.Vector3().fromBufferAttribute(rounded,i),.46).normalize();
    n.setXYZ(i,v.x,v.y,v.z);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  return geometry;
}

function shell() {
  const xyz = [], colour = [], faces = [], around=24;
  for (let j=0;j<=5;j++) for (let i=0;i<=around;i++) {
    const theta = (i/around-.5)*2.21;
    const rib = Math.cos(25*theta);
    const t=j/5, r=.09+t*(.94+.050*rib-.18*Math.sin(theta)**4);
    const n = xyz.length/3;
    xyz.push(r*Math.sin(theta),t*(1-t)*2+.115*r*rib,r*Math.cos(theta)-.5);
    const pearl=.74+.15*t+.11*rib;
    colour.push(pearl,pearl*.94,pearl*.84);
    if (i && j) faces.push(n-around-2,n-1,n,n-around-2,n,n-around-1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colour,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

export function shingle(scene, sand) {
  const random = sequence(42172), p = sand.attributes.position, elements = sand.index.array;
  const groups = [pebble(.13),pebble(2.5),pebble(6.8),shell()].map((mesh,i) => ({
    mesh, poses:[], tones:[], shell:i===3,
  }));
  const bed = new T.Vector3(0,1,0), place = new T.Vector3(), rotation = new T.Quaternion();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
  const pose = new T.Object3D();
  for (let i=0;i<elements.length;i+=3) {
    a.fromBufferAttribute(p,elements[i]);
    // The camera passes the eastern arch and turns north along the lit street.
    if (a.x < -30 || a.x > 32 || a.z < -9 || a.z > 77) continue;
    b.fromBufferAttribute(p,elements[i+1]).sub(a);
    c.fromBufferAttribute(p,elements[i+2]).sub(a);
    n.crossVectors(b,c);
    const area = n.y*.5;
    if (area<=0) continue;
    const wake = Math.sin(a.x*.84+a.z*1.7+2.2*Math.sin(a.z*.35));
    const ripple = Math.cos(.61*a.x-.71*a.z+1.5*Math.cos(a.x*1.3));
    const density = .21+3.9*Math.max(0,.37+.66*wake+.51*ripple)**2;
    const count = Math.floor(random()+area*density);
    if (!count || n.normalize().y<.68) continue;
    for (let j=0;j<count;j++) {
      const u = Math.sqrt(random()), v = u*random();
      place.copy(a).addScaledVector(b,u-v).addScaledVector(c,v);
      const group = groups[Math.floor(random()*4)];
      const r = .016+random()**2*(group.shell ? .072 : .135);
      const h = r*(.23+.36*random());
      pose.position.copy(place).addScaledVector(n,group.shell ? -.028*h : -.15*h);
      pose.scale.set(r,h,r*(.45+.46*random()));
      pose.quaternion.setFromUnitVectors(bed,n).multiply(rotation.setFromAxisAngle(bed,random()*6.2831853));
      pose.updateMatrix();
      const shade = group.shell ? new T.Color(.49,.41,.28)
        : random()<.36 ? new T.Color(.30,.21,.12) : new T.Color(.074,.087,.102);
      group.tones.push(shade.multiplyScalar(.62+.7*random()));
      group.poses.push(pose.matrix.clone());
    }
  }
  for (const {mesh,poses,tones,shell} of groups) {
    mesh.userData.master = true;
    const material = new T.MeshStandardMaterial({ vertexColors:true, roughness:shell ? .4 : .83,
      side:shell ? T.DoubleSide : T.FrontSide });
    const stones = new T.InstancedMesh(mesh,material,poses.length);
    stones.name = shell ? 'Cast shells' : 'Worn basalt fragments';
    poses.forEach((matrix,i) => { stones.setMatrixAt(i,matrix); stones.setColorAt(i,tones[i]); });
    stones.userData.throwsShadow = true;
    scene.add(stones);
  }
}
