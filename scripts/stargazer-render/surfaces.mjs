import * as T from '../../js/vendor/three/0.185.1/three.module.min.js';

// Re-evaluate analytic curves instead of linearly splitting flat triangles.
// Some props have their transform baked into the points. Verify that the
// whole surface follows one affine transform before applying it to a finer
// primitive. Leave posed limbs, instanced particle buffers and hand-edited
// topology with the scene that owns their animation.
function primitive({type,parameters:p},scale) {
  switch (type) {
    case 'SphereGeometry': return new T.SphereGeometry(p.radius,p.widthSegments*scale,p.heightSegments*scale,p.phiStart,p.phiLength,p.thetaStart,p.thetaLength);
    case 'CylinderGeometry': return new T.CylinderGeometry(p.radiusTop,p.radiusBottom,p.height,p.radialSegments*scale,p.heightSegments,p.openEnded,p.thetaStart,p.thetaLength);
    case 'LatheGeometry': return new T.LatheGeometry(p.points,p.segments*scale,p.phiStart,p.phiLength);
    case 'TorusGeometry': return new T.TorusGeometry(p.radius,p.tube,p.radialSegments*scale,p.tubularSegments*scale,p.arc);
    case 'TubeGeometry': return new T.TubeGeometry(p.path,p.tubularSegments*scale,p.radius,p.radialSegments*scale,p.closed);
    case 'CircleGeometry': return new T.CircleGeometry(p.radius,p.segments*scale,p.thetaStart,p.thetaLength);
    case 'RingGeometry': return new T.RingGeometry(p.innerRadius,p.outerRadius,p.thetaSegments*scale,p.phiSegments,p.thetaStart,p.thetaLength);
    case 'IcosahedronGeometry': return new T.IcosahedronGeometry(p.radius,(p.detail+1)*scale-1);
  }
}

function transform(source,destination) {
  const a = source.attributes.position, b = destination.attributes.position;
  if (a.count !== b.count) return;
  const one = new T.Vector3(), zero = new T.Vector3().fromBufferAttribute(a,0);
  // Choose an origin, the farthest point, then the point farthest from
  // that line. The last point is farthest from the plane of the first three.
  function farthest(distance) {
    let best = 0, score = 0;
    for (let i=1; i<a.count; i++) {
      const next = distance(one.fromBufferAttribute(a,i).sub(zero));
      if (next>score) { best = i; score = next; }
    }
    return best;
  }
  const x = farthest(v => v.lengthSq());
  const along = new T.Vector3().fromBufferAttribute(a,x).sub(zero);
  const y = farthest(v => v.cross(along).lengthSq());
  const up = new T.Vector3().fromBufferAttribute(a,y).sub(zero).cross(along).normalize();
  const z = farthest(v => Math.abs(v.dot(up)));
  if (!x || !y) return;
  function basis(attr) {
    const origin = new T.Vector3().fromBufferAttribute(attr,0);
    const offset = index => new T.Vector3().fromBufferAttribute(attr,index).sub(origin);
    const u = offset(x), v = offset(y);
    const w = z ? offset(z) : new T.Vector3().crossVectors(u,v).normalize();
    return new T.Matrix4().makeBasis(u,v,w).setPosition(origin);
  }
  const matrix = basis(b).multiply(basis(a).invert());
  if (!Number.isFinite(matrix.determinant()) || Math.abs(matrix.determinant()) < 1e-14) return;
  const actual = new T.Vector3(), tolerance = Math.max(1e-7,along.length()*matrix.getMaxScaleOnAxis()*1e-5);
  for (let i=0; i<a.count; i++) {
    one.fromBufferAttribute(a,i).applyMatrix4(matrix);
    if (one.distanceToSquared(actual.fromBufferAttribute(b,i)) > tolerance*tolerance) return;
  }
  return matrix;
}

function refined(shape) {
  if (!shape.parameters || shape.drawRange.count !== Infinity || shape.drawRange.start ||
      shape.attributes.position?.count > 30000 || Object.keys(shape.morphAttributes).length ||
      Object.keys(shape.attributes).some(k => !['position','normal','uv'].includes(k))) return;
  const original = primitive(shape,1);
  if (!original) return;
  const matrix = transform(original,shape);
  original.dispose();
  if (!matrix) return;
  const surface = primitive(shape,2).applyMatrix4(matrix);
  surface.name = shape.name;
  return surface;
}

// A rest-pose BVH bake supplies visibility of the open hemisphere. Occlude
// indirect lighting only. Rigged objects carry this term with the surface.
function ambient(material) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key+'-baked-access';
  material.defaultAttributeValues = { ...material.defaultAttributeValues, skyAccess:[1] };
  material.onBeforeCompile = function (shader,renderer) {
    compile.call(this,shader,renderer);
    const ao = '#include <aomap_fragment>';
    if (!shader.fragmentShader.includes(ao)) return;
    shader.vertexShader = 'attribute float skyAccess; varying float visibility_;\n'+
      shader.vertexShader.replace('void main() {','void main() {\n visibility_=skyAccess;');
    shader.fragmentShader = 'varying float visibility_;\n'+shader.fragmentShader.replace(ao,`${ao}
      float localLight=mix(1.,clamp(visibility_,0.,1.),.45);
      reflectedLight.indirectDiffuse*=localLight;
      reflectedLight.indirectSpecular*=mix(1.,localLight,.65);`);
  };
  material.needsUpdate = true;
}

/** Every set and its reflection scenes use one shared geometry per prop. */
export function prepareSurfaces() {
  const refinedForms = new WeakMap(), materials = new WeakSet(), lights = new WeakSet();
  const counts = { curves:0, baked:0, shadows:0 };
  function shadow(light,limit) {
    if (!light.castShadow || !light.shadow || lights.has(light)) return;
    lights.add(light);
    const { shadow } = light;
    const previous = shadow.mapSize.x;
    const max = light.isPointLight ? 2048 : 4096;
    const size = Math.min(limit,Math.max(previous,Math.min(max,2*previous)));
    if (size === previous) return;
    counts.shadows++;
    shadow.mapSize.set(size,size);
    shadow.radius *= size/previous;
    shadow.map?.dispose();
    shadow.map = null;
    shadow.needsUpdate = true;
  }
  function prepare(scene,renderer) {
    scene.traverse(object => {
      if (object.isLight) shadow(object,renderer.capabilities.maxTextureSize);
      if (!object.isMesh || object.isBatchedMesh || object.isSkinnedMesh) return;
      const shape = object.geometry;
      if (shape.hasAttribute('skyAccess')) {
        for (const material of [object.material].flat()) {
          if (!material?.isMeshStandardMaterial || materials.has(material)) continue;
          materials.add(material);
          ambient(material);
          counts.baked++;
        }
      }
      if (shape.userData.master || shape.isInstancedBufferGeometry) return;
      if (!refinedForms.has(shape)) {
        const finer = refined(shape);
        refinedForms.set(shape,finer ?? shape);
        if (finer) {
          counts.curves++;
          refinedForms.set(finer,finer);
        }
      }
      object.geometry = refinedForms.get(shape);
    });
  }
  return { shadow, prepare, counts };
}
