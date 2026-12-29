// The same cutting patterns, spun profiles and wire paths supply the wall trays,
// the lamps and the hanging swimmer. Tessellate once per unique mould and size.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

// Roll the corners of the turned metal, keeping the flat faces between the lips.
function burnished(points) {
  const arc = [];
  points.forEach((point, i) => {
    const a = points[i-1], b = points[i+1];
    if (!a || !b || !point.x) return arc.push(point);
    const radius = Math.min(.002, a.distanceTo(point)*.25, b.distanceTo(point)*.25);
    if (!radius) return arc.push(point);
    const edge = towards => point.clone().lerp(towards, radius / point.distanceTo(towards));
    arc.push(...new T.QuadraticBezierCurve(edge(a),point,edge(b)).getPoints(3));
  });
  return arc;
}

/** The instrument maker turns profiles around the local Z axis. No other
 * transform is baked into these shapes. Nearby opals use finer rings. */
export function instrumentPart(source, level, recessed) {
  if (level === 2 && !recessed) return source;
  const p = source.parameters;
  const share = (recessed ? [.29,.41,.55,1.05] : [.45,.72,1,1.8])[level];
  const steps = (n, min) => Math.max(min, Math.round(n*share));
  switch (source.type) {
    case 'SphereGeometry':
      return new T.SphereGeometry(p.radius,steps(p.widthSegments,7),steps(p.heightSegments,4));
    case 'LatheGeometry':
      return new T.LatheGeometry(level === 3 ? burnished(p.points) : p.points,steps(p.segments,20)).rotateX(Math.PI/2);
    case 'TorusGeometry':
      return new T.TorusGeometry(p.radius,p.tube,steps(p.radialSegments,4),steps(p.tubularSegments,16));
    case 'TubeGeometry':
      return new T.TubeGeometry(p.path,steps(p.tubularSegments,4),p.radius,steps(p.radialSegments,4));
    case 'ExtrudeGeometry':
      return new T.ExtrudeGeometry(p.shapes, { ...p.options, curveSegments:steps(p.options.curveSegments ?? 12,3),
        bevelSegments:steps(p.options.bevelSegments,1) });
    default: return source;
  }
}

// The transforms and materials remain identical at every quality. Change only the
// geometry index of each instance, with no mesh construction on a dropped frame.
export function instrumentBatches({ best, capture }) {
  const levels = capture ? [3] : Array.from({ length:best+1 }, (_, i) => i);
  const switches = [];
  function join(parent) {
    const sets = new Map();
    parent.updateMatrixWorld(true);
    const local = parent.matrixWorld.clone().invert();
    parent.traverse(part => {
      if (!part.isMesh) return;
      if (!sets.has(part.material)) sets.set(part.material, []);
      sets.get(part.material).push(part);
    });
    parent.clear();
    for (const [material, parts] of sets) {
      const moulds = new Map();
      const forms = parts.map(({ geometry, userData }) => {
        const key = geometry.id + '/' + !!userData.recessed;
        if (!moulds.has(key)) moulds.set(key, levels.map(l => instrumentPart(geometry,l,userData.recessed)));
        return moulds.get(key);
      });
      const shapes = [...new Set([...moulds.values()].flat())];
      const vertices = shapes.reduce((total,g) => total+g.attributes.position.count,0);
      const indices = shapes.reduce((total,g) => total+(g.index?.count ?? 0),0);
      const batch = new T.BatchedMesh(parts.length,vertices,indices,material);
      const ids = new Map(shapes.map(g => [g,batch.addGeometry(g)]));
      const variants = forms.map(row => row.map(g => ids.get(g)));
      parts.forEach((part,i) => {
        const id = batch.addInstance(variants[i].at(-1));
        batch.setMatrixAt(id,new T.Matrix4().multiplyMatrices(local,part.matrixWorld));
      });
      batch.sortObjects = false;
      batch.perObjectFrustumCulled = parts.length > 8;
      parent.add(batch);
      if (levels.length > 1) switches.push(level => {
        variants.forEach((row,i) => batch.setGeometryIdAt(i,row[level]));
        batch.boundingSphere = null;
      });
    }
  }
  let current = best;
  function refine(level) {
    level = Math.min(level,best);
    if (level === current) return;
    for (const change of switches) change(level);
    current = level;
  }
  return { join, refine };
}
