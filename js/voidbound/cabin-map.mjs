// Both projections are visible on glass. The chart uses an inclined plane,
// the science channel uses the slope and depth of Minho's receiver.
export const displayVertex = `#version 300 es
precision highp float;
uniform float phase;
out vec2 pixel;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  pixel = phase == 0. ? p * vec2(1600.,900.) : p * vec2(674.,490.) + vec2(0.,213.);
  gl_Position = vec4(pixel / vec2(800.,-450.) + vec2(-1.,1.),0.,1.);
}`;

export const displayFragment = `#version 300 es
precision highp float;
in vec2 pixel;
out vec4 color;
uniform vec2 resolution;
uniform float time;
uniform float phase;
uniform sampler2D alloy;
uniform sampler2D plating;
const float tau = 6.2831853;
const vec3 cyan = vec3(.098,.69,1.);
const vec3 gold = vec3(1.,.486,.126);
const vec2 origin = vec2(610.,343.);
const vec2 target = vec2(1007.,218.);
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float sq(float x) { return x*x; }
float glow(vec2 p, vec2 size) {
  vec2 q = p / size;
  return exp2(-dot(q,q));
}
float line(float d, float width) {
  float pixelWidth = max(fwidth(d),.41);
  return (1. - smoothstep(width - pixelWidth*.5,width + pixelWidth*.5,abs(d)))
    * min(1.,2.*width / pixelWidth);
}
float band(float n, float divisions) {
  float r = fract(n*divisions + .5) - .5;
  return 1. - smoothstep(.02,.023+min(.24, fwidth(n)*divisions),abs(r));
}

// Inverse projection of the plotting table into the camera. Parallel bearing
// lines, tick marks and the illuminated sweep all lie in this one plane.
vec3 grid(vec2 p) {
  vec2 screen = turn(.163) * (p - vec2(805.,310.));
  float depth = max(.22,1. + screen.y / 536.);
  vec2 plane = screen / (vec2(1.,.336)*depth);
  float r = length(plane);
  float a = atan(plane.y,plane.x) / tau;
  float edge = 1. - smoothstep(487.,563.,r);
  float spoke = band(a,24.) * .087 + band(a,8.) * .12;
  float circles = line(mod(r + 48.,96.)-48.,.65) * .41;
  float fine = line(mod(r + 12.,24.)-12.,.34) * .112;
  float clock = band(a,120.) * step(466.,r) * step(r,478.);
  clock += band(a,24.) * step(454.,r) * step(r,478.);
  float arc = line(r-488.,1.6)*(.19+.35*step(.31,fract(a*18. + .026*time)));
  float cursor = fract(.042*time + .123 - a);
  float sweep = exp2(-29.*cursor) * smoothstep(0.,.003,cursor);
  float level = spoke + circles + fine + clock*.52 + arc + .27*sweep;
  return cyan * level * edge * smoothstep(26.,93.,r) * (.48 + .33*depth);
}

// Reconstruct the near hemisphere from a ray through the plate. Triplanar
// scans retain detail at the poles and avoid wrapping through a texture seam.
vec3 globe(vec2 p) {
  vec2 local = (p - origin) / 87.;
  float r = length(local);
  vec3 rim = cyan * (.29*exp2(-abs(r-1.)*13.) + .106*exp2(-sq(r-1.)*9.));
  vec3 n = vec3(local,sqrt(max(0.,1.-dot(local,local))));
  n.xy = turn(.312)*n.xy;
  n.yz = turn(.34)*n.yz;
  n.xz = turn(.34 + .123*time)*n.xz;
  vec3 weights = pow(abs(n),vec3(4.));
  weights /= max(.01,dot(weights,vec3(1.)));
  vec3 u = n*.352 + .5;
  float relief = texture(alloy,u.yz).r*weights.x + texture(alloy,u.xz).r*weights.y +
    texture(alloy,u.xy).r*weights.z;
  float ridges = texture(plating,n.xz*.32 + .18*n.y).r;
  float sea = sin(7.*n.x + sin(11.*n.y) + 2.*n.z) + cos(8.*n.z - 2.*n.y + .7*sin(n.x*17.));
  float islet = smoothstep(.34,.64,sea*.53 + relief*1.31 + .27*ridges);
  float lon = atan(n.x,n.z)/tau;
  float lat = asin(clamp(n.y,-1.,1.))/tau;
  float wire = .38*band(lon,20.) + .34*band(lat,20.);
  float polar = smoothstep(.75,1.,abs(n.y));
  float scan = (.37+.41*sq(cos(1.18*p.y))) * (.46+relief);
  float land = islet*(.17 + ridges*.56) + .27*polar;
  vec3 chart = vec3(.021,.108,.23) + cyan * (.6*wire + land*scan);
  chart += vec3(.18,.68,.79) * sq(r*r)*.31;
  chart += vec3(.48,1.,1.) * line(r-1.,.009);
  return rim + chart * (1.-smoothstep(.996,1.018,r));
}

vec3 mission(vec2 p) {
  vec2 q = p-target;
  float angle = atan(q.y,q.x)/tau;
  float radius = length(q);
  float wave = fract((radius - 38.*time) / 54.);
  float echo = exp2(-sq((wave-.5)*28.)) * smoothstep(35.,108.,radius) * (1.-smoothstep(135.,184.,radius));
  float ticks = band(angle,64.) * step(121.,radius) * step(radius,126.);
  float reticle = line(radius-116.,.84)*smoothstep(.19,.22,fract(4.*angle + .112*time));
  vec3 plotted = gold*(.37*echo+.47*ticks+.8*reticle+.12*glow(q,vec2(109.,71.)));
  // A sounding sweeps the globe along the projected survey track.
  float pass = fract((time+.7)/4.8);
  vec2 scan = p-origin;
  float globeMask = 1.-smoothstep(84.,87.,length(scan));
  float offset = scan.y-.23*scan.x - mix(-104.,104.,pass);
  plotted += globeMask*cyan*(.73*line(offset,1.1)+.24*exp2(-abs(offset)*.11));
  plotted += gold*.16*glow(q,vec2(113.,18.));
  plotted += vec3(.18,.055,.006)*exp2(-sq((radius-116.)*.142));

  float u = clamp((p.x-origin.x)/(target.x-origin.x),0.,1.);
  float y = mix(origin.y,target.y,u) - 82.*sin(u*3.14159265);
  float track = p.y-y;
  float progress = smoothstep(1.4,5.4,time);
  float route = smoothstep(.133,.169,u)*(1.-smoothstep(.84,.89,u));
  float lead = 1.-smoothstep(progress,progress+.017,u);
  float dash = smoothstep(.11,.18,fract(u*32.-.72*time));
  float envelope = exp2(-sq(track*.17));
  plotted += route*mix(cyan,vec3(.91,.91,.64),u)*(.16+.84*lead)*
    (line(track,.87)*(.38+.51*dash)+envelope*.25);
  float flow = fract(.226*time + .5 - 1.25*u);
  plotted += route*lead*vec3(.67,.99,1.) * glow(vec2(flow-.5,track),vec2(.018,3.));
  vec2 ring = turn(.34)*(p-origin);
  float orbit = length(ring*vec2(1.,3.24));
  float arc = line(orbit-131.,1.35) + .53*line(orbit-146.,.65);
  plotted += arc*cyan*(.34+.56*step(0.,ring.y));
  return plotted;
}

vec4 orders() {
  vec3 chart = grid(pixel) + mission(pixel);
  if (distance(pixel,origin) < 163.) chart += globe(pixel);
  float center = glow(pixel-vec2(801.,285.),vec2(502.,218.));
  float glass = .335 + .37*center;
  vec3 refraction = cyan*glow(pixel-vec2(690.,490.),vec2(235.,56.))*.057;
  // The command seat sits between the observer and the curved windshield.
  float halfWidth = 49. + .73*clamp(pixel.y-477.,0.,38.) + .34*max(0.,pixel.y-562.);
  float edge = max(abs(pixel.x-800.) - halfWidth,477.-pixel.y);
  chart *= smoothstep(-.5,3.,edge);
  refraction += cyan*.148*exp2(-abs(edge)*.17)*glow(pixel-vec2(800.,512.),vec2(105.,72.));
  return vec4(chart + refraction + vec3(.002,.022,.048)*glass, glass);
}

vec4 receiver() {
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
  return vec4((1.-exp(-1.18*light))*pane,0.);
}

void main() {
  color = phase == 0. ? orders() : receiver();
}`;
