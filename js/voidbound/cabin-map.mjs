// The science channel on glass, with the slope and depth of Minho's receiver.
export const displayVertex = `#version 300 es
precision highp float;
out vec2 pixel;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  pixel = p * vec2(674.,490.) + vec2(0.,213.);
  gl_Position = vec4(pixel / vec2(800.,-450.) + vec2(-1.,1.),0.,1.);
}`;

export const displayFragment = `#version 300 es
precision highp float;
in vec2 pixel;
out vec4 color;
uniform float time;
float sq(float x) { return x*x; }
float glow(vec2 p, vec2 size) {
  vec2 q = p / size;
  return exp2(-dot(q,q));
}
void main() {
  // Wavefronts advance into the screen at the same rate as the reflected
  // sweep on the desk. The leading section occludes each older trace.
  vec2 p = pixel;
  float scan = fract(time/2.7);
  float cx = 555.*scan;
  float u = p.x;
  float y = p.y-493.-.028*u;
  float pane = 1.-smoothstep(371.,441.,u);
  pane *= 1.-smoothstep(62.,83.,abs(y));
  float drive = sin(3.14159*scan);
  vec3 light = vec3(0.);
  for (int i=0;i<5;++i) {
    float z = float(i);
    float x = (u - 12.*z) / (1.-.041*z);
    float weight = exp2(-sq((x-cx)*.014)) * smoothstep(.0,.12,scan) * (1.-smoothstep(.86,1.,scan));
    float wave = sin(x*.092-6.*time)*sin(.319*x - 12.*time) + .31*cos(.071*x-2.9*time);
    float trace = y + 5.4*z - 32.*weight*wave/(1.+.15*z);
    float s = max(.75,fwidth(trace));
    float line = exp2(-sq(trace/(.56*s+.61))) / sqrt(s);
    float halo = exp2(-sq(trace*.144));
    light += vec3(.14,.95,.95)*(.19+.81*weight)*(.72*line+.101*halo)*exp2(-.87*z);
  }
  float bar = floor(u/5.)*5.;
  float signal = .25 + .75*abs(sin(.139*bar - 3.*time) * cos(.061*bar + .76*time));
  float height = 1.+signal*(13.+39.*drive*exp2(-sq((bar-cx)*.011)));
  float meter = (1.-smoothstep(height-1.,height,abs(y))) * step(.61,fract(u*.2));
  light += vec3(.01,.63,.72) * meter*.218;
  light += vec3(.015,.56,.68) * drive * glow(vec2(u-cx,y),vec2(46.,39.))*.43;
  light += vec3(.18,.91,.98) * drive * glow(vec2(u-cx,y),vec2(1.43,34.))*.84;
  color = vec4((1.-exp(-1.18*light))*pane,0.);
}`;
