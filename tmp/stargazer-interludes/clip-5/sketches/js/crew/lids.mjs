// Sample the real lid margins after the skin, gaze and blink controls
// have been combined. The orbital frame turns with the head. The iris
// can rotate under the upper lid without carrying the tear film along.
import * as T from '/three/three.module.js';

export const lidSegments=10;

export function lidProfile(ring,center){
  const half=ring.length/2;
  const origin=new T.Vector3(...center);
  const inverse=new T.Matrix4();
  const relative=new T.Matrix3();
  function samples(){
    return Array.from({length:lidSegments+1},()=>new T.Vector3());
  }
  const upperEdge=samples(),lowerEdge=samples(),eyeToHead=new T.Matrix3();
  const fields={upperEdge,lowerEdge,eyeToHead};
  function read(points,j,out){
    out.fromBufferAttribute(points,ring[j%ring.length]).applyMatrix4(inverse)
      .sub(origin).multiplyScalar(1000);
  }
  return {fields,follow(points,eyeFrame,headFrame){
    inverse.copy(headFrame).invert();
    relative.setFromMatrix4(inverse);
    eyeToHead.setFromMatrix4(eyeFrame).premultiply(relative);
    for(let i=0;i<=lidSegments;i++){
      const index=Math.round(half*i/lidSegments);
      read(points,index,lowerEdge[i]);
      read(points,ring.length-index,upperEdge[i]);
    }
  }};
}
