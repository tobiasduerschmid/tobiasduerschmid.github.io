// A current curving around the planted row bends the existing sand ridges.
// Distances are local metres. Two shorter scallops and a deeper one share
// a shoulder under six in each of the two views.
import * as T from '/three/three.module.js';
const {smoothstep,lerp}=T.MathUtils;

function scallop(x,six,span){
  const u=Math.sin(Math.PI*(x-six)/span);
  return Math.sqrt(.03+u*u)-.72;
}

function trace(x,z){
  const near=scallop(x,.91,.74);
  const middle=scallop(x,-.456,.816);
  const far=scallop(x,-.32,1.07);
  const short=lerp(near,middle,smoothstep(z,2.42,2.91));
  return lerp(short,far,smoothstep(z,3.25,3.95));
}

function margin(x,z){
  return (1-smoothstep(Math.abs(x),2.75,4.1))*(1-smoothstep(z,4.65,6));
}

// The furthest shoots and shells end at 2.1 m. Leave the planted sand
// at its measured height, with only the shade extending back to the stems.
function bend(x,z){
  return -.101*margin(x,z)*smoothstep(z,2.1,2.36)*trace(x,z);
}

// Apply the slope of the same bend to the artist's normals. Sampling
// local derivatives avoids re-tessellating the sand or averaging the
// adjoining faces where Blender changes the density of the grid.
function tilt(normal,i,point,x,z){
  const d=.006;
  const dx=(bend(x+d,z)-bend(x-d,z))/(2*d);
  const dz=(bend(x,z+d)-bend(x,z-d))/(2*d);
  point.fromBufferAttribute(normal,i);
  point.x-=dx*point.y;
  point.z-=dz*point.y;
  point.normalize();
  normal.setXYZ(i,point.x,point.y,point.z);
}

// Isolate this bank from the other visits to the same garden.
export function sculptForebank(sand){
  const before=sand.geometry;
  const shape=new T.BufferGeometry().setIndex(before.index);
  shape.name=before.name;
  shape.userData={...before.userData};
  const normalAt=new T.Vector3();
  for(const [name,attr] of Object.entries(before.attributes)){
    const privateBuffer=name==='position'||name==='normal'||name==='color';
    shape.setAttribute(name,privateBuffer?attr.clone({}):attr);
  }
  const {position,normal,color}=shape.attributes;
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i),x=position.getX(i);
    if(z<=.42||z>=6||Math.abs(x)>=4.1)continue;
    const rise=z>2.1?bend(x,z):0;
    if(z>2.1){
      position.setY(i,position.getY(i)+rise);
      tilt(normal,i,normalAt,x,z);
    }
    const penumbra=margin(x,z)*smoothstep(z,.42,1.84);
    const pigment=1-.418*penumbra+1.76*rise;
    color.setXYZ(i,color.getX(i)*pigment,color.getY(i)*pigment,color.getZ(i)*pigment);
  }
  sand.geometry=shape;
}
