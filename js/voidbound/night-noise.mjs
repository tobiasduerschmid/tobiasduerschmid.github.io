// Integer hashes give every graphics card the same picture. A sine of a
// large number does not.
export const noiseShader = `
vec2 chance(ivec2 cell) {
  uvec2 v=uvec2(cell)*1664525u+1013904223u;
  v.x+=v.y*1664525u; v.y+=v.x*1664525u;
  v^=v>>16u;
  v.x+=v.y*1664525u; v.y+=v.x*1664525u;
  v^=v>>16u;
  return vec2(v>>8u)/16777216.;
}
float slope(ivec2 cell,vec2 d) {
  float a=6.2831853*chance(cell).x;
  return dot(vec2(cos(a),sin(a)),d);
}
// About -1 to 1, 0 on average.
float ripple(vec2 p) {
  ivec2 i=ivec2(floor(p));
  vec2 f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.);
  return 1.45*mix(mix(slope(i,f),slope(i+ivec2(1,0),f-vec2(1.,0.)),u.x),
    mix(slope(i+ivec2(0,1),f-vec2(0.,1.)),slope(i+ivec2(1),f-1.),u.x),u.y);
}
float cloudy(vec2 p,int octaves) {
  float sum=0., weight=.5;
  for (int i=0;i<octaves;i++) {
    sum+=weight*ripple(p);
    p=mat2(1.6,1.2,-1.2,1.6)*p+17.3;
    weight*=.53;
  }
  return sum;
}
// Breaks the steps between two of the 256 levels into fine grain.
float dither(vec2 pixel) {
  vec2 h=chance(ivec2(pixel)+4096);
  return (h.x+h.y-1.)/255.;
}`;

// Only for a fragment shader: some compilers fail on it anywhere else.
export const softSampling = `
// A small picture without a trace of its pixels.
vec4 softly(sampler2D image,vec2 at) {
  vec2 size=vec2(textureSize(image,0)), q=at*size-.5, i=floor(q), f=q-i, f2=f*f, f3=f2*f;
  vec2 low=(5.-3.*f-3.*f2+2.*f3)/6., high=1.-low;
  vec2 from=(i-.5+(4.-6.*f2+3.*f3)/6./low)/size, to=(i+1.5+f3/6./high)/size;
  return low.y*(low.x*texture(image,from)+high.x*texture(image,vec2(to.x,from.y)))
    +high.y*(low.x*texture(image,vec2(from.x,to.y))+high.x*texture(image,to));
}`;
