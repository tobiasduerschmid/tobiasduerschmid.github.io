import { evenSlopes } from './even-slopes.mjs';
import { hemFarSide } from './far-side.mjs';
import { hairLayers } from './hair-layers.mjs';
import { outerSkin } from './skeleton.mjs';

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

// A painting may show somebody a little differently than their portrait does.
// A shape moves the skull there: every control [x, y, z, dx, dy, dz] in
// millimetres pulls with bells of different width, on both sides of the face
// alike. Each of the `bells` has a reach and a width.
function reshaped(points,{bells,controls}) {
  const curves=bells.map(([reach,width])=>[reach*reach,-.5/(width*width)]);
  const moved=new Float32Array(points.length);
  for (let i=0;i<points.length;i+=3) {
    const x=points[i], y=points[i+1], z=points[i+2];
    let dx=0, dy=0, dz=0;
    for (const [X,Y,Z,u,v,w] of controls) {
      const beside=(y-Y)**2+(z-Z)**2, here=beside+(x-X)**2, there=beside+(x+X)**2;
      let same=0, mirrored=0;
      for (const [height,fall] of curves) {
        same+=height*Math.exp(fall*here);
        mirrored+=height*Math.exp(fall*there);
      }
      dx+=(same-mirrored)*u;
      dy+=(same+mirrored)*v;
      dz+=(same+mirrored)*w;
    }
    moved[i]=x+dx; moved[i+1]=y+dy; moved[i+2]=z+dz;
  }
  return moved;
}

export function bindHead(data,view,fit,margins,sculpt) {
  if (!Object.hasOwn(data.cameras,view)) throw new RangeError('Missing camera '+view);
  const lens=data.cameras[view], {person}=lens, own=data.shapes?.[view];
  if (!data.models[person] || !data.triangles.length) throw new TypeError('Missing head geometry');
  // The film, the bridge and the board show the same heads. Whoever asks second
  // takes over what was worked out for the first.
  const ready=new Map();
  function geometry(compact=false) {
    if (!ready.has(compact)) ready.set(compact,workOut(compact));
    return ready.get(compact);
  }
  function workOut(compact) {
    if (!casts.has(data)) casts.set(data,{indices:unpack(data.triangles),heads:new Map()});
    const {indices,heads}=casts.get(data);
    const identity=sculpt??(own ? view : person);
    if (!heads.has(identity)) {
      let points=unpack(data.models[person],true);
      if (own) points=reshaped(points,own);
      if (sculpt) for (let i=0;i<points.length;i+=3) sculpt(points,i);
      heads.set(identity,points);
    }
    const positions=heads.get(identity);
    const head={person,positions,indices,margins,origin:lens.origin,axes:lens.axes,camera:project(positions,lens)};
    head.layers=[];
    if (fit) {
      // Everything that the painting shows of a head lies in one relief.
      const {triangles}=outerSkin(head);
      const depthAt=evenSlopes(head,triangles);
      hemFarSide(head,triangles);
      head.layers=hairLayers(depthAt,fit,compact);
    }
    return head;
  }
  return {person,view,geometry,origin:lens.origin,sight:sight(lens)};
}

/**
 * Where a camera sees a point of the skull. `eye` is the middle of its picture
 * and its distance. A camera without one looks from far away.
 */
export function sight({origin,axes,eye}) {
  return ([x,y,z])=>{
    const [X,Y,Z]=origin.map((start,i)=>start+x*axes[i]+y*axes[3+i]+z*axes[6+i]);
    if (!eye) return [X,Y,Z];
    const nearer=1/(1-Z/eye[2]);
    return [eye[0]+(X-eye[0])*nearer,eye[1]+(Y-eye[1])*nearer,Z];
  };
}

// The heads were matched to the paintings point by point. What is left of the
// differences, a unit or two in the picture, goes to the nearest guides. It
// must stay that small: a part that is painted in one place and lies in depth
// under another shears as soon as the head turns.
export function project(positions,{origin,axes,eye,guides,radius}) {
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
    const X=origin[0]+x*axes[0]+y*axes[3]+z*axes[6];
    const Y=origin[1]+x*axes[1]+y*axes[4]+z*axes[7];
    const Z=origin[2]+x*axes[2]+y*axes[5]+z*axes[8];
    const nearer=eye ? 1/(1-Z/eye[2]) : 1;
    camera[i]=(eye ? eye[0]+(X-eye[0])*nearer : X)+u;
    camera[i+1]=(eye ? eye[1]+(Y-eye[1])*nearer : Y)+v;
    camera[i+2]=Z;
  }
  return camera;
}
