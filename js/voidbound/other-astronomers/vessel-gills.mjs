// Five overlapping shell covers below the cabin sill, from the stations in
// tools/models/vessel_shell.py. Only the recorder needs the rolled underside.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { nacre } from './materials.mjs';

function exposedFittings(shape) {
  // The five pale covers occupy a band of their own on one cast rib.
  // The bronze pipes, signal lamps and folded collar keep their baked occlusion.
  const { position, tint } = shape.attributes, indices = shape.index.array, keep = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], y = position.getY(a);
    if (y > 8.10 && y < 10.08 && tint.getY(a) > .7 && tint.getZ(a) > .55) continue;
    keep.push(a, indices[i+1], indices[i+2]);
  }
  return shape.clone().setIndex(keep);
}

function vanes(wall) {
  function radius(y) {
    const i = wall.findIndex(([elevation]) => elevation >= y);
    const [a,r] = wall[i-1], [b,s] = wall[i];
    return r + (s-r)*(y-a)/(b-a);
  }
  // From the lower rolled lip, across its illuminated face, back around
  // the hinge and down the underside. The two ends tuck into the rib.
  const section = new T.CatmullRomCurve3([
    [.176,-.201], [.217,-.18], [.229,-.142], [.211,-.084],
    [.117,.033], [.019,.128], [-.046,.199], [-.078,.216],
    [-.110,.184], [-.062,.106], [.069,-.045], [.123,-.168],
  ].map(([x,y]) => new T.Vector3(x,y,0)), true);
  const across = 72, around = 56, profile = section.getSpacedPoints(around);
  const points = [], colours = [], index = [];
  for (let plate = 0; plate < 5; plate++) {
    const station = 8.43+.361*plate, span = (.125-.012*plate)*Math.PI/6;
    const start = points.length/3, tip = start+1+(across-1)*around;
    function point(j,i) {
      if (j === 0) return start;
      if (j === across) return tip;
      return start+1+(j-1)*around+i%around;
    }
    for (let j = 0; j <= across; j++) {
      const phi = Math.PI*(j/across-.5), u = Math.sin(phi), azimuth = u*span;
      const width = j === 0 || j === across ? 0 : Math.cos(phi)**.43;
      for (let i = 0; i < around; i++) {
        if (!width && i) break;
        const { x,y:h } = profile[i];
        const y = station + width*h - .142*u*u;
        const ridge = .018*Math.exp(-54*u*u)+.004*Math.cos(u*39)*Math.exp(-15*h*h);
        const r = radius(y)+.205+width*(x+.017+ridge)-.064*u*u;
        points.push(r*Math.cos(azimuth),y,r*Math.sin(azimuth));
        const open = width ? .36+.64*T.MathUtils.smoothstep(.16-h,0,.20) : .72;
        colours.push(open*(.68+.15*u*u),open*.85,open);
      }
    }
    // Collapse the two end sections to shared tips for a watertight fan.
    for (let j = 0; j < across; j++) for (let i = 0; i < around; i++) {
      const b=point(j,i+1), c=point(j+1,i);
      if (j > 0) index.push(point(j,i),b,c);
      if (j+1 < across) index.push(b,point(j+1,i+1),c);
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
  shape.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

export function cabinGills(shape, wall) {
  const material = nacre({ vertexColors:true, scale:.53, metalness:.17,
    roughness:.78, glow:.012, side:T.DoubleSide });
  return { trim:exposedFittings(shape), plates:vanes(wall), material };
}
