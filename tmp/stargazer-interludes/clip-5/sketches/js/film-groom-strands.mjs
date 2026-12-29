// Tapered, opaque geometry in the rest frame. A lock keeps its cross section
// through a camera move and shares the scene depth buffer with the face and ears.
import * as T from '/three/three.module.js';

const fine=new Set(['Flyaways','Halo','Brows','Fringe','Tendrils','Face tendrils','Stubble']);
const facial=new Set(['Beard','Under lip','Brows','Stubble','Jaw','Chin','Sideburns','Moustache']);

function ink(live,name){
  if(facial.has(name))return live?2.15:1.61;
  if(name==='Fringe')return live?1.15:.87;
  if(name==='Halo')return live?3.61:2.74;
  if(name==='Silk')return live?2.75:1.56;
  if(name==='Fine hair')return live?1.62:1.24;
  if(name==='Hairline')return live?2.69:1.85;
  if(name==='Face tendrils')return live?2.21:1.65;
  if(fine.has(name))return live?2.5:1.56;
  if(name==='Temple fade')return live?3.4:2.58;
  if(name==='Coils'||name==='Fade')return live?5.4:3.75;
  return live?4.6:2.32;
}

function strandState(i){
  // A strand keeps its own pigment and glints across all its vertices.
  const noise=j=>((Math.imul(j^0x738c9b21,0x5851f42d)>>>4)%3457)/3457;
  return {colour:.4+1.22*noise(i),width:.74+.53*noise(i+901),
          tilt:1.78*noise(i+398)-.89,gloss:noise(i+2513),angle:noise(i+9577)};
}

function connections(n,m,sides){
  const segments=sides===3?3:1;
  const Index=n*m*sides<65536?Uint16Array:Uint32Array;
  const indices=new Index(n*(m-1)*6*segments);
  let offset=0;
  for(let k=0;k<n;k++){
    for(let j=1;j<m;j++){
      const start=(k*m+j-1)*sides;
      for(let edge=0;edge<segments;edge++){
        const a=start+edge, b=start+(edge+1)%sides;
        indices[offset++]=a;
        indices[offset++]=a+sides;
        indices[offset++]=b;
        indices[offset++]=b;
        indices[offset++]=a+sides;
        indices[offset++]=b+sides;
      }
    }
  }
  return new T.BufferAttribute(indices,1);
}

// A small number of polished outer fibres catch the rim. The body of the
// sweep, the brow and the beard absorb more light as the hair gets shorter.
const shine = {
  'Fringe':.46, 'Fine hair':.5, 'Hairline':.53, 'Behind ears':.42,
  'Sweep':.4, 'Parting':1, 'Silk':1.33, 'Twist':.43,
  'Flyaways':1.71, 'Halo':1.95, 'Face tendrils':.68,'Tendrils':.89,
  'Fade':.38,'Temple fade':.38, 'Coils':.74, 'Underlayer':.6
};

export function strands(meta,lock,buffer,material){
  const n=Math.max(1,Math.round(lock.n*lock.share)),m=lock.m;
  const sides=fine.has(lock.name)?3:2;
  const xyz=new Uint16Array(buffer,lock.xyz,n*m*3);
  const grey=lock.grey!==undefined?new Uint8Array(buffer,lock.grey,n*m):null;
  const thickness=ink(meta.live,lock.name);
  const vertexCount=n*m*sides;
  const positions=new Float32Array(vertexCount*3);
  const normals=new Int16Array(vertexCount*3);
  const flow=new Int16Array(vertexCount*3);
  const dye=new Uint16Array(vertexCount*3);
  const response=facial.has(lock.name)?.074:shine[lock.name]??1;
  const lustre=new Uint8Array(vertexCount*4);
  const [x0,y0,z0]=meta.origin,step=meta.step;
  const center=new T.Vector3(x0+.25,z0+.274,-y0-.25);
  const base=new T.Color(...meta.keyColor);
  const pewter=new T.Color(.119,.112,.112);
  const pigment=new T.Color();
  const point=new T.Vector3(),last=new T.Vector3(),next=new T.Vector3();
  const tangent=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3();
  const before=new T.Vector3(),q=new T.Vector3(),vertex=new T.Vector3(),N=new T.Vector3();
  const scale=32767;
  function read(p,k){
    return p.set(x0+step*xyz[k],z0+step*xyz[k+2],-y0-step*xyz[k+1]);
  }
  function write(axis,array,at){
    array[at]=axis.x*scale;
    array[at+1]=axis.y*scale;
    array[at+2]=axis.z*scale;
  }

  for(let i=0;i<n;i++){
    const style=strandState(i);
    before.set(0,0,0);
    for(let j=0;j<m;j++){
      const sample=i*m+j,k=sample*3;
      read(point,k);
      read(last,j?k-3:k);
      read(next,j===m-1?k:k+3);
      tangent.subVectors(next,last);
      if(tangent.lengthSq()<1e-14)tangent.set(0,1,0);
      tangent.normalize();
      normal.subVectors(point,center);
      side.crossVectors(normal,tangent);
      if(side.lengthSq()<1e-12)side.set(1,0,0);
      side.normalize();
      if(before.dot(side)<0)side.negate();
      before.copy(side);
      side.applyAxisAngle(tangent,style.tilt);
      normal.crossVectors(tangent,side).normalize();
      const radius=thickness*style.width*lock.radius[j];
      const value=style.colour*(.72+.28*Math.min(1,j*4/m));
      pigment.copy(base).lerp(pewter,grey?grey[sample]/255:0).multiplyScalar(value);

      for(let a=0;a<sides;a++){
        const at=(sample*sides+a)*3;
        if(sides===2){
          q.copy(side).multiplyScalar(a?1:-1);
          N.copy(normal).addScaledVector(q,.6).normalize();
        }else{
          const angle=2*Math.PI*a/3;
          q.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(normal,-Math.sin(angle));
          N.copy(q);
        }
        vertex.copy(point).addScaledVector(q,radius).toArray(positions,at);
        write(N,normals,at);
        write(tangent,flow,at);
        dye[at]=pigment.r*65535;
        dye[at+1]=pigment.g*65535;
        dye[at+2]=pigment.b*65535;
        const offset=(sample*sides+a)*4;
        lustre[offset]=style.gloss*255;
        lustre[offset+1]=style.angle*255;
        lustre[offset+2]=response*127;
        lustre[offset+3]=255*j/(m-1);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true));
  geometry.setAttribute('fibre',new T.BufferAttribute(flow,3,true));
  geometry.setAttribute('dye',new T.BufferAttribute(dye,3,true));
  geometry.setAttribute('lustre',new T.BufferAttribute(lustre,4,true));
  geometry.setIndex(connections(n,m,sides));
  const obj=new T.Mesh(geometry,material);
  obj.name=lock.name;
  return obj;
}
