// Both the receiver and the distant relay grow along wires. Build all the
// strands and lenses in one indexed mesh, with a finish per strand.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const turn = 2*Math.PI;

export function metalwork() {
  const positions=[], finish=[], index=[];
  function put(skin,x,y,z){
    positions.push(x,y,z);
    finish.push(skin);
  }
  function join(a,b,sides){
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides;
      index.push(a+j,a+k,b+j, b+j,a+k,b+k);
    }
  }
  // Carry the previous cross-section around each bend without twisting.
  // A closed strand shares its start and end normals.
  function strand(skin,radius,count,sides,point,closed=false){
    const first=finish.length;
    const path=Array.from({length:count+Number(!closed)},(_,i)=>new T.Vector3(...point(i/count)));
    const axis=new T.Vector3(), u=new T.Vector3(), v=new T.Vector3(), p=new T.Vector3();
    for(let i=0;i<path.length;i++){
      const before=path[i-1]??(closed?path.at(-1):path[0]);
      const after=path[i+1]??(closed?path[0]:path[i]);
      axis.subVectors(after,before).normalize();
      if(!i) v.set(0,Math.abs(axis.y)<.9?1:0,Math.abs(axis.y)<.9?0:1);
      u.crossVectors(v,axis).normalize();
      v.crossVectors(axis,u);
      const r=typeof radius==='function'?radius(i/count):radius;
      const start=finish.length;
      for(let j=0;j<sides;j++){
        const a=turn*j/sides;
        p.copy(path[i]).addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a));
        put(skin,p.x,p.y,p.z);
      }
      if(i) join(start-sides,start,sides);
    }
    if(closed) join(finish.length-sides,first,sides);
  }
  function hoop(skin,[x,y,z],radius,gauge,count=32,sides=6){
    strand(skin,gauge,count,sides,t=>[x+radius*Math.cos(turn*t),y+radius*Math.sin(turn*t),z],true);
  }
  function lens(skin,[x,y,z],[rx,ry,rz],sides=12,rows=6,angle=0){
    const c=Math.cos(angle), s=Math.sin(angle), base=finish.length;
    put(skin,x,y,z-rz);
    for(let i=1;i<rows;i++){
      const a=(i/rows-.5)*Math.PI, r=Math.cos(a), start=finish.length;
      for(let j=0;j<sides;j++){
        const u=rx*r*Math.cos(turn*j/sides), v=ry*r*Math.sin(turn*j/sides);
        put(skin,x+c*u-s*v,y+s*u+c*v,z+rz*Math.sin(a));
      }
      if(i>1) join(start-sides,start,sides);
    }
    const top=finish.length;
    put(skin,x,y,z+rz);
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides;
      index.push(base,base+1+k,base+1+j,top,top-sides+j,top-sides+k);
    }
  }
  function geometry(){
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    shape.setAttribute('skin',new T.Float32BufferAttribute(finish,1));
    shape.setIndex(index);
    shape.computeVertexNormals();
    return shape;
  }
  return {positions,finish,index,strand,hoop,lens,geometry};
}
