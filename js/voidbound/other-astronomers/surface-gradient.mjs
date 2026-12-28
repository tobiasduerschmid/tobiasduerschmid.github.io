// At a silhouette an edge-on triangle can have no projected area.
// Its unperturbed normal is still defined when its height gradient isn't.
export const surfaceGradient=/* glsl */`
  vec3 fromGradient(vec3 n, float determinant_, vec3 slope) {
    vec3 direction=abs(determinant_)*n-sign(determinant_)*slope;
    float norm=dot(direction,direction);
    return norm>1e-24 ? direction*inversesqrt(norm) : n;
  }
`;
