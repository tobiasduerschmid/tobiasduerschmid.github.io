import { hairLayers } from './hair-layers.mjs';

// A cast shares one indexed topology. Only decode a character's geometry
// when it is actually used. The wire format is little-endian, 0.01 mm.
const casts = new WeakMap();
function unpack(encoded, signed=false) {
  const bytes=atob(encoded);
  const values=signed ? new Float32Array(bytes.length/2) : new Uint16Array(bytes.length/2);
  for (let i=0;i<values.length;i++) {
    const n=bytes.charCodeAt(2*i) | bytes.charCodeAt(2*i+1)<<8;
    values[i]=signed ? (n<<16>>16)*.01 : n;
  }
  return values;
}

export function bindHead(data,view,fit,margins,sculpt) {
  if (!Object.hasOwn(data.cameras,view)) throw new RangeError('Missing camera '+view);
  const lens=data.cameras[view], {person}=lens;
  if (!data.models[person] || !data.triangles.length) throw new TypeError('Missing head geometry');
  // The hair takes its depth from the finished skin, so a camera that
  // moves projected points (`shape`) has to do it before the hair is built.
  function geometry(compact=false,shape) {
    if (!casts.has(data)) casts.set(data,{indices:unpack(data.triangles),heads:new Map()});
    const {indices,heads}=casts.get(data);
    const identity=sculpt??person;
    if (!heads.has(identity)) {
      const points=unpack(data.models[person],true);
      if (sculpt) for (let i=0;i<points.length;i+=3) sculpt(points,i);
      heads.set(identity,points);
    }
    const positions=heads.get(identity);
    const head={person,positions,indices,margins,origin:lens.origin,axes:lens.axes,camera:project(positions,lens)};
    shape?.(head.camera);
    head.layers=fit ? hairLayers(head,fit,compact) : [];
    return head;
  }
  return {person,view,geometry,origin:lens.origin};
}

// Register to each lens once. Only XY are corrected, so a second view
// (including one painted mid-speech) never changes the neutral anatomy.
export function project(positions,{origin,axes,guides,radius}) {
  const camera = new Float32Array(positions.length);
  for (let i=0;i<positions.length;i+=3) {
    const x=positions[i], y=positions[i+1], z=positions[i+2];
    let u=0, v=0;
    for (let j=0;j<guides.length;j++) {
      const g=guides[j];
      const r2=(x-g[0])**2+(y-g[1])**2+(z-g[2])**2;
      const weight=radius/Math.sqrt(radius*radius+r2);
      u+=g[3]*weight;
      v+=g[4]*weight;
    }
    // Open the capture projection across both walls of the nose.
    // The camera is pitched as well as yawed. Correcting X alone
    // folds the texture across the far nostril on a nod. Keep the
    // original depth and let the correction die out into the cheeks.
    const projection=Math.exp(-((y-11)**2/870+x*x/760));
    const relief=1.2*projection*Math.max(0,z-55);
    u-=axes[6]*relief;
    v-=axes[7]*relief;
    camera[i]=origin[0]+x*axes[0]+y*axes[3]+z*axes[6]+u;
    camera[i+1]=origin[1]+x*axes[1]+y*axes[4]+z*axes[7]+v;
    camera[i+2]=origin[2]+x*axes[2]+y*axes[5]+z*axes[8];
  }
  return camera;
}
