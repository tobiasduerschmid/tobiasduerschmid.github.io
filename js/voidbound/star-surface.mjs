// The face of the star, for the view from close by and the one from afar. A shader that includes
// this declares the uniform time.
//
//   vec3 starSurface(vec2 st, float level, float foot, float deep)
//
// ST is the place on the star, on any flat map of it in radii, LEVEL its height towards us, 1 in the middle of the disc and 0 at
// its edge, and FOOT the width of a pixel there in radii: what is finer than that is left out.
// From afar the dark and bright regions have to be DEEPER than 1 to be seen in the glare.
export const starSurface = `
vec2 gasChances(vec2 p) {
  uvec2 q = uvec2(ivec2(p));
  uint h = q.x*1597334677u+q.y*3812015801u;
  h ^= h>>16; h *= 2246822519u; h ^= h>>13;
  uint k = h*3266489917u;
  return vec2(h,k)*(1./4294967296.);
}
float gasNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(gasChances(i).x,gasChances(i+vec2(1.,0.)).x,f.x),mix(gasChances(i+vec2(0.,1.)).x,gasChances(i+1.).x,f.x),f.y);
}
// Bubbles of gas that rise, spread and sink again: the distance to the border, and how old this one is.
vec2 bubbles(vec2 p, float speed) {
  vec2 i = floor(p), f = fract(p);
  float first = 9., second = 9., age = 0.;
  for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
    vec2 g = vec2(x,y), r = gasChances(i+g);
    vec2 d = g+.5+.38*sin(6.2831853*r+speed*time*(.6+.8*r.yx))-f;
    float away = dot(d,d);
    if (away < first) { second = first; first = away; age = r.x; } else second = min(second,away);
  }
  return vec2(sqrt(second)-sqrt(first),age);
}
vec3 starSurface(vec2 st, float level, float foot, float deep) {
  // Broad currents, the net of the large bubbles and the fine grain of the small ones.
  vec2 warp = vec2(gasNoise(st*34.+.04*time),gasNoise(st*34.+40.-.03*time))-.5, fineWarp = vec2(gasNoise(st*310.+.2*time),gasNoise(st*310.+70.))-.5;
  float broad = .5*gasNoise(st*7.+3.*warp)+.3*gasNoise(st*19.+2.*warp+.05*time)+.2*gasNoise(st*48.-.07*time);
  float net = mix(exp(-7.*bubbles(st*30.+1.5*warp,.07).x),.2,smoothstep(.2,.7,30.*foot)), grain = .62, blurred = smoothstep(.2,.8,230.*foot);
  if (blurred < 1.) {
    vec2 small = bubbles(st*230.+3.*warp+.55*fineWarp,.35);
    grain = mix(smoothstep(-.05,.55,small.x)*(.7+.6*small.y),.62,blurred);
  }
  float dark = smoothstep(.72,.86,gasNoise(st*5.3+17.+.5*warp)+.10*(broad-.5));
  float heat = .22+.55*broad+.50*grain+.10*net+(deep-1.)*(.55*(broad-.5)-.12*(net-.2))-.22*deep*dark;
  // Towards the edge one looks through cooler gas.
  heat = clamp(heat,.05,1.3)*mix(.42,1.,pow(level,.6));
  return mix(mix(vec3(.70,.10,.012),vec3(1.7,.58,.10),smoothstep(.05,.48,heat)),vec3(3.0,1.95,.90),smoothstep(.40,1.05,heat))*(.36+.66*heat);
}`;
