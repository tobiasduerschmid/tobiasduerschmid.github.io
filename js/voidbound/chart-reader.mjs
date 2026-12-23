// A chart keeps the square root of a colour, which leaves enough steps for the
// darkest blue. Its first row is the upper one.
export const chartTexel = `
uniform sampler2D chart;
vec3 chartTexel(ivec2 at) {
  vec3 c=texelFetch(chart,ivec2(at.x,textureSize(chart,0).y-1-at.y),0).rgb;
  return c*c;
}`;

// Reads a chart smoothly through its texels, CELL units apart, the first at
// -START. LAST is the last texel of the part that belongs to this picture.
export const chartReader = ({ cell, start=0, last='textureSize(chart,0)-1' }) => `
${chartTexel}
vec4 cubic(float t) {
  return .5*vec4(t*(t*(2.-t)-1.),t*t*(3.*t-5.)+2.,t*(t*(4.-3.*t)+1.),t*t*(t-1.));
}
vec3 charted(vec2 q) {
  vec2 p=(q+vec2(${start}.,0.))/${cell}.;
  ivec2 i=ivec2(floor(p)), last=${last};
  vec4 u=cubic(fract(p.x)), v=cubic(fract(p.y));
  vec3 sum=vec3(0.);
  for (int y=0;y<4;y++) for (int x=0;x<4;x++)
    sum+=u[x]*v[y]*chartTexel(clamp(i+ivec2(x,y)-1,ivec2(0),last));
  return max(sum,0.);
}`;

// What the chart of the night misses, in two parts of one picture with a texel
// every 2 units. The upper 175 rows tell how much lighter or darker the
// painting is, from 430 down; 128 of 255 is nothing. The lower 70 rows hold
// the brightness of the far country, from 480 down, as one surface.
export const detailReader = `
uniform sampler2D mist;
float stored(ivec2 at,int first,int rows) {
  at=clamp(at,ivec2(0),ivec2(textureSize(mist,0).x-1,rows-1));
  return texelFetch(mist,ivec2(at.x,textureSize(mist,0).y-1-first-at.y),0).g;
}
// A soft spline. Texels must not show in the mist.
void spline(vec2 p,out ivec2 i,out vec4 u,out vec4 v) {
  vec2 f=fract(p), g=1.-f;
  i=ivec2(floor(p))-1;
  u=vec4(g.x*g.x*g.x,3.*f.x*f.x*f.x-6.*f.x*f.x+4.,3.*g.x*g.x*g.x-6.*g.x*g.x+4.,f.x*f.x*f.x)/6.;
  v=vec4(g.y*g.y*g.y,3.*f.y*f.y*f.y-6.*f.y*f.y+4.,3.*g.y*g.y*g.y-6.*g.y*g.y+4.,f.y*f.y*f.y)/6.;
}
float drawn(vec2 q) {
  if (q.y<430. || q.y>778. || q.x<1. || q.x>1671.) return 0.;
  ivec2 i; vec4 u, v;
  spline((q-vec2(0.,430.))/2.-.5,i,u,v);
  float sum=0.;
  for (int y=0;y<4;y++) for (int x=0;x<4;x++) {
    float s=2.*stored(i+ivec2(x,y),0,175)-1.;
    sum+=u[x]*v[y]*(abs(s)<.012 ? 0. : .25*s*abs(s));
  }
  return sum;
}
float farLight(vec2 q) {
  ivec2 i; vec4 u, v;
  spline((q-vec2(0.,480.))/2.-.5,i,u,v);
  float sum=0.;
  for (int y=0;y<4;y++) for (int x=0;x<4;x++) sum+=u[x]*v[y]*stored(i+ivec2(x,y),175,70);
  return .6*sum*sum;
}`;

export function bindDetail(gl,{program},textures) {
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D,textures.get('mist'));
  gl.uniform1i(gl.getUniformLocation(program,'mist'),2);
}
