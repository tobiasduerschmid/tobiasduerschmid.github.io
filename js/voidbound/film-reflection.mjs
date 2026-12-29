/** Reflect a world-space camera across y = 0. Widen the field to leave room
 *  for rays bent by the waves. The reflected camera owns its matrices.
 */
export function reflectCamera(camera, mirror, overscan = 1) {
  mirror.matrixAutoUpdate = mirror.matrixWorldAutoUpdate = false;
  mirror.matrixWorld.copy(camera.matrixWorld);
  // Reflect world y, then reverse local up to preserve handedness.
  const m = mirror.matrixWorld.elements;
  m[1] *= -1;
  m[4] *= -1;
  m[6] *= -1;
  m[9] *= -1;
  m[13] *= -1;
  mirror.position.setFromMatrixPosition(mirror.matrixWorld);
  mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  mirror.projectionMatrix.elements[0] /= overscan;
  mirror.projectionMatrix.elements[5] /= overscan;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
}

/** The mirror uses the same upright image convention as reflectCamera. */
export const waterReflection = /* glsl */`
  vec2 mirrorUV(vec3 ray, vec2 focal) {
    vec3 sight=mat3(viewMatrix)*vec3(ray.x,-ray.y,ray.z);
    return .5+.5*vec2(sight.x,-sight.y)/max(.05,-sight.z)*focal;
  }
  float mirrorLod(sampler2D image,vec2 uv,float loss) {
    float span=max(length(dFdx(uv)),length(dFdy(uv)))*float(textureSize(image,0).x);
    return max(.53+loss*1.85,clamp(log2(max(1.,.36*span)),0.,3.95));
  }
  float waterFresnel(float incidence,float front,float exponent) {
    return front+(1.-front)*pow(1.-clamp(incidence,0.,1.),exponent);
  }
`;
