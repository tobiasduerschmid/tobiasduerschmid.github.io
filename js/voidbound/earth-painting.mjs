/**
 * What the sunrise over Europe has beyond NASA's maps, after the first painting of the shot: a storm over the
 * open Atlantic, banks of cloud where the satellite's picture ends, tall fair-weather clouds in front, and water
 * that shines turquoise in the shallow gulfs. earth-layers.mjs draws it into the layers of a view with `painted`,
 * once for each visit, so it costs nothing while the film runs.
 *
 * All places are degrees, east and north. `pattern` is the film's picture of clouds.
 */
export const paintedShallows = `
// How shallow the sea is, from 0 to 1: the Gulf of Sidra, the coast of Tunisia, the mouth of the Nile and the northern Adriatic.
float gulf(vec2 at, vec2 middle, float narrow, float steep) {
  vec2 d = (at-middle)*vec2(narrow,1.);
  return exp2(-steep*dot(d,d));
}
float shallows(vec2 at) {
  return .80*gulf(at,vec2(19.2,31.),.62,.55)+.75*gulf(at,vec2(11.3,34.),.9,1.1)
    +.70*gulf(at,vec2(30.8,31.9),.55,1.6)+.50*gulf(at,vec2(13.2,44.6),.9,1.6);
}`;

export const paintedWeather = `
uniform sampler2D pattern;
float random(vec2 p) {
  vec3 q = fract(p.xyx*vec3(.1031,.103,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float wisps(vec2 p) { return texture(pattern,p).r; }

// The storm: X is how much of it covers the spot, Y how its arms rise and fall.
vec2 cyclone(vec2 at) {
  vec2 d = (at-vec2(-23.94,44.28))*vec2(.70,1.);
  float r = length(d)/5.4;
  if (r > 2.) return vec2(0.);
  // The arms run in with the wind and tear up into single clouds outside.
  float turn = atan(d.y,d.x)+2.3*log(r+.10);
  vec2 arm = vec2(cos(turn),sin(turn));
  float tufts = .6*wisps(d*.115+.3)+.5*wisps(d.yx*.31+.1);
  float bands = .6*wisps(arm*.23+.21*r+.31)+.45*wisps(arm*.61+.47*r+.12);
  float arms = .5+.5*sin(2.*turn+1.7*bands+.6);
  float body = smoothstep(.30,.95,.62*arms*smoothstep(1.9,.5,r)+.80*smoothstep(.95,.18,r)
    +.55*tufts*smoothstep(1.9,.9,r)+.35*bands-.12);
  float eye = smoothstep(.030,.085,r);
  float relief = ((arms-.5)*.55+(bands-.42)*1.5+(tufts-.45)*.6)*(.35+.65*smoothstep(0.,.3,r));
  return vec2(min(1.,body*eye*(.72+.5*bands)),relief);
}

// Fronts and small clouds beyond the edges of the satellite's picture.
float openSky(vec2 at) {
  float outside = max(smoothstep(-14.,-24.,at.x),smoothstep(38.,47.,at.x));
  if (outside == 0.) return 0.;
  vec2 p = rotate(.35)*at;
  vec2 swirl = vec2(texture(pattern,p*.011,3.).r,texture(pattern,p.yx*.011+.4,3.).r)-.35;
  float front = smoothstep(.29,.50,texture(pattern,p*vec2(.010,.022)+.9*swirl+.17,2.).r);
  return .7*outside*front*smoothstep(.20,.70,texture(pattern,p*vec2(.026,.044)+1.2*swirl,1.).r);
}

// Heaps of round tops, the way fair-weather clouds are built. Each size sits on the one below.
float heap(vec2 p) {
  vec2 tile = floor(p), inside = p-tile;
  float top = 0.;
  for (int j=-1; j<=1; j++) for (int i=-1; i<=1; i++) {
    vec2 cell = vec2(i,j), id = tile+cell;
    vec2 d = inside-cell-vec2(random(id),random(id+37.));
    float r = .52+.42*random(id+71.);
    top = max(top,sqrt(max(0.,r*r-dot(d,d))));
  }
  return top;
}
float billow(vec2 p) { return .62*heap(p)+.30*heap(p*2.3+5.1)+.12*heap(p*5.1+9.7)+.04*heap(p*11.3+3.3)+.02; }
// How far inside a bank a spot lies: off Morocco, over the Libyan desert and out on the ocean.
float inBank(vec2 at) {
  // Their borders wander, so that no bank is an oval.
  at += (vec2(texture(pattern,at*.021+.3,3.).r,texture(pattern,at.yx*.021+.7,3.).r)-.35)*vec2(7.8,4.16);
  vec2 a = (at-vec2(-22.,25.5))/vec2(12.,4.6), b = (at-vec2(26.,20.))/vec2(8.5,2.9), c = (at-vec2(-31.,37.))/vec2(8.,2.6);
  return max(1.-dot(a,a),max(1.-dot(b,b),.72-dot(c,c)));
}
/** How high the tall clouds stand here, from 0 to 1. */
float height(vec2 at) {
  float inside = inBank(at);
  if (inside < -.75) return 0.;
  // Great heaps carry smaller ones. Between them the sky opens.
  float great = heap(at*vec2(.19,.24)+2.3);
  return clamp(1.25*(billow(at*vec2(.46,.58))-.46)+.85*(great-.42)+.55*min(inside,.6)-.29,0.,1.);
}
// The tall clouds as one sees them aslant: X how high the top in view stands, Y how much of the low Sun it gets.
vec2 tallClouds(vec2 at) {
  if (inBank(at) < -1.4) return vec2(0.);
  const vec2 back = vec2(.080,.667), sunward = vec2(.88,.47);
  const float steps = 12.;
  for (float i=steps; i>=0.; i--) {
    // A tower hides what lies behind its foot.
    vec2 foot = at-back*i/steps;
    float top = height(foot);
    if (top <= .92*i/steps) continue;
    float close = height(foot+.16*sunward), middle = height(foot+.42*sunward), far = height(foot+sunward);
    float light = clamp(.42+1.7*(top-close)+1.9*(top-middle),0.,1.)*(1.-.5*smoothstep(.02,.40,far-top));
    return vec2(top,light);
  }
  return vec2(0.);
}

/** The weather layer of a painted view, from the THICKNESS of the clouds in the satellite's picture. */
vec4 weatherAt(vec2 at, float thickness) {
  vec2 storm = cyclone(at);
  float bank = max(thickness,openSky(at));
  // Towers and folds, finer than the satellite's picture has them.
  float folds = .62*wisps(at*vec2(.2056,.2056))+.38*wisps(rotate(.9)*at*.5056);
  bank = clamp(bank+.40*smoothstep(.05,.45,bank)*(folds-.36),0.,1.);
  bank = max(bank,.53*storm.x*clamp(1.+.45*storm.y,.4,1.5));
  return vec4(bank,tallClouds(at),storm.x);
}`;
