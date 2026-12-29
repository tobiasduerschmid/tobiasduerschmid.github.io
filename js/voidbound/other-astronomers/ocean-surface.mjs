import * as T from '../../vendor/three/0.185.1/three.module.min.js';

// Concentrate vertices near the action. Beyond the inner radius, spacing
// grows in proportion to distance, just as the smallest visible wave does.
export function oceanDisc({reach,inner,rings,spokes}) {
  const shape=new T.BufferGeometry(), count=1+rings*spokes;
  const positions=new Float32Array(3*count);
  const Index=count>65535?Uint32Array:Uint16Array;
  const indices=new Index(3*spokes*(2*rings-1));
  const step=Math.log1p(reach/inner)/rings;
  let n=0;
  for(let i=0;i<rings;i++) {
    const r=inner*Math.expm1((i+1)*step), start=1+i*spokes;
    for(let j=0;j<spokes;j++) {
      const angle=2*Math.PI*j/spokes, here=start+j, next=start+(j+1)%spokes;
      positions[3*here]=r*Math.cos(angle);
      positions[3*here+2]=r*Math.sin(angle);
      if(i) {
        indices[n++]=here-spokes;
        indices[n++]=next-spokes;
        indices[n++]=here;
      }
      indices[n++]=i?next-spokes:0;
      indices[n++]=next;
      indices[n++]=here;
    }
  }
  shape.setAttribute('position',new T.BufferAttribute(positions,3));
  shape.setIndex(new T.BufferAttribute(indices,1));
  return shape;
}
