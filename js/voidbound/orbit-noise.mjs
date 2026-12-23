export const latticeNoise = `
// Hash the four corners of a cell together. The same lattice is sampled on the
// moving sphere so that the fine grain travels with the atmosphere.
vec4 lattice(vec2 cell) {
  uvec2 p = uvec2(ivec2(cell));
  uvec4 h = p.x * 1597334677u + p.y * 3812015801u
    + uvec4(0u, 1597334677u, 3812015801u, 1114383182u);
  h ^= h >> 16;
  h *= 2246822519u;
  h ^= h >> 13;
  return vec4(h) * (1. / 4294967296.);
}`;

// Noise in space for a globe, so that it has no seam and no pinched pole. It
// needs the lattice.
export const bulkNoise = `
float lump(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec4 a=lattice(i.xy+i.z*vec2(37.,113.)), b=lattice(i.xy+(i.z+1.)*vec2(37.,113.));
  vec4 v=mix(a,b,f.z);
  vec2 row=mix(v.xz,v.yw,f.x);
  return mix(row.x,row.y,f.y)*2.-1.;
}
// About -1 to 1. What is finer than a pixel fades.
float lumps(vec3 p,int octaves,float pixel) {
  float sum=0., weight=.55;
  for (int i=0;i<octaves;i++) {
    sum+=weight*lump(p)*smoothstep(1.,.35,pixel);
    p=mat3(0.,1.6,1.2,-1.6,.72,-.96,-1.2,-.96,1.28)*p+11.7;
    pixel*=2.;
    weight*=.54;
  }
  return sum;
}`;
