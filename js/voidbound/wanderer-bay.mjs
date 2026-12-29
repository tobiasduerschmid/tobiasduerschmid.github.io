import { doorFrame, mouth, shuttleDoor } from './wanderer-fit.mjs';
import { drawingPoint, keelPoint } from './other-astronomers/flight/wanderer-frame.mjs';
import { amber, brass, carbon, iron, steel, weathered, ceramic, shaded, mix } from './other-astronomers/flight/wanderer-mesh.mjs';

// At flight distance the bay is sealed. Keep the bevels, roller and
// warning lights in the same place as the open doorway in Blender.
export function closedHangar({ quad, casting }, compact) {
  const { along:[aft,fore], high:[low,high], face } = shuttleDoor;
  const centre = (aft+fore)/2, mid = (low+high)/2;
  function rim(step,depth) {
    const w = fore-centre+step, h = high-mid+step;
    const x = w-4.15-.32*step, y = h-3.35-.26*step;
    return [[-x,-h],[x,-h],[w,-y],[w,y],[x,h],[-x,h],[-w,y],[-w,-y]]
      .map(([u,v]) => drawingPoint([centre+u,mid+v,face+depth]));
  }
  let previous = compact ? rim(7,-22) : rim(0,0);
  const bevels = [[4.8,-1.8,iron],[1.83,.52,steel],[1.5,.53,brass],[0,0,carbon]];
  for (const [step,depth,finish] of compact ? bevels : []) {
    const edge = rim(step,depth);
    for (let i=0; i<8; i++) {
      const j = (i+1)%8;
      quad(finish,previous[i],previous[j],edge[j],edge[i]);
    }
    previous = edge;
  }
  for (const [a,b,c,d] of [[0,1,4,5],[1,2,3,4],[5,6,7,0]]) {
    quad(iron,previous[a],previous[b],previous[c],previous[d]);
  }
  // Opposing segmented pressure doors recess into the side rails.
  const halfWidth = fore-centre, halfHeight = high-mid;
  const reach = v => halfWidth-.55-1.24*Math.max(0,Math.abs(v)-halfHeight+3.35);
  for (const side of [-1,1]) {
    const point = (u,v,d) => drawingPoint([centre+side*u,mid+v,face+d]);
    const block = (kind,x,y,w,h,d,t) => casting(kind,
      (u,v,z) => point(x+w*u,y+h*v,d+z),t,.08);
    for (const row of [-1,0,1]) {
      const base = row*halfHeight*.64, half = halfHeight*.29;
      const lo = base-half, hi = base+half, width = halfWidth-(row ? 4.32 : .65);
      if (compact) {
        quad(weathered,point(.39,lo,.18),point(width,lo,.18),point(width,hi,.18),point(.39,hi,.18));
        continue;
      }
      // Armoured leaves run into the matching carriages in the Blender frame.
      casting(shaded(ceramic,row ? .34 : .23),(u,v,h) => {
        const height = mix(lo,hi,v);
        return point(mix(.29,reach(height),u),height,h);
      },.26,.03,steel);
      block(iron,.42,base-1.04,1.83,2.08,.26,.16);
      block(brass,.65,base-.44,1.04,.88,.42,.09);
      for (const sense of [-1,1]) {
        const top = base+sense*1.31;
        block(steel,2.43,top-.11,reach(top)-3.62,.22,.26,.12);
      }
      block(iron,width-3.22,base-.59,2.87,1.18,.26,.09);
      block(row ? steel : amber,width-2.81,base-.136,2.01,.272,.35,.04);
    }
    if (!compact) continue;
    for (const v of [-halfHeight-.97,halfHeight+.97]) for (const u of [3.15,9.45]) {
      quad(amber,point(u-1,v-.2,.58),point(u+1,v-.2,.58),point(u+1,v+.2,.58),point(u-1,v+.2,.58));
    }
  }
}

// Cut through the starboard plating under the trim of the open hangar.
// Work in metres so that the planes stay parallel despite the perspective
// of the construction drawing. The drawing's vertical axis points down.
const [aft,fore] = doorFrame.along, [bottom,top] = doorFrame.high;
const limits = [
  p => p[0]-aft,
  p => fore+doorFrame.rake*(shuttleDoor.face-p[2])-p[0],
  p => mouth.along[1]-p[0],
  p => p[1]+top,
  // Follow the descending receiving deck all the way into the chamber.
  p => -bottom-p[1]+doorFrame.descent*(shuttleDoor.face-p[2]),
  p => p[2],
];
const left = drawingPoint([aft,0,0])[0], right = drawingPoint([mouth.along[1],0,0])[0];

function split(polygon, distance) {
  const inside = [], outside = [];
  let a = polygon.at(-1);
  for (const b of polygon) {
    const from = distance(a), to = distance(b);
    if (from*to < 0) {
      const t = from/(from-to);
      const intersection = a.map((value,i) => value + (b[i]-value)*t);
      inside.push(intersection);
      outside.push(intersection);
    }
    if (to <= 0) outside.push(b);
    if (to >= 0) inside.push(b);
    a = b;
  }
  return { inside, outside };
}

// Keep the outside pieces as each plane clips the remaining polygon,
// interpolating the original finish and texture coordinates at the cuts.
function trim(triangle, pieces) {
  let remainder = [0,6,12].map(i => [
    ...keelPoint(triangle.subarray(i,i+3)), triangle[i+3], triangle[i+4], triangle[i+5],
  ]);
  if (limits.some(distance => remainder.every(p => distance(p) <= 0))) return false;
  for (const plane of limits) {
    const { inside, outside } = split(remainder,plane);
    const rim = outside.map(([x,y,z,...uv]) => [...drawingPoint([x,-y,z]),...uv]);
    for (let j=2; j<rim.length; j++) pieces.push(...rim[0],...rim[j-1],...rim[j]);
    if (inside.length < 3) break;
    remainder = inside;
  }
  return true;
}

export function openHangar({ points, resting, opaque }) {
  const pieces = [], spans = [];
  let first = 0, removed = 0;
  for (let i=0; i<resting*6; i+=18) {
    if (Math.max(points[i],points[i+6],points[i+12]) < left ||
        Math.min(points[i],points[i+6],points[i+12]) > right ||
        Math.max(points[i+2],points[i+8],points[i+14]) <= 0) continue;
    if (!trim(points.subarray(i,i+18),pieces)) continue;
    if (first<i) spans.push(points.subarray(first,i));
    first = i+18;
    removed += 18;
  }
  const change = pieces.length-removed;
  const result = new Float32Array(points.length+change);
  result.set(pieces);
  let offset = pieces.length;
  for (const span of spans) {
    result.set(span,offset);
    offset += span.length;
  }
  // This last span includes every moving arm and all additive effects.
  result.set(points.subarray(first),offset);
  return { points:result, resting:resting+change/6, opaque:opaque+change/6 };
}
