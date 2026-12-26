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
// The gas at a place, as how hot it is there. It boils: hot gas wells up in the middle of each cell,
// spreads, cools and sinks in the dark lanes between them, and then another one wells up. There are
// large and small cells, and over all of them run surges that are brighter.
float boiling(vec2 at, float foot) {
  vec2 fray = vec2(gasNoise(at*41.+.3*time),gasNoise(at*41.+40.-.3*time))-.5;
  vec2 large = bubbles(at*15.+.6*fray,.55), small = bubbles(at*49.+.6*fray+3.,.9);
  float wells = .35+.65*(.5+.5*sin(6.2831853*(large.y+.17*time))), flickers = .4+.6*(.5+.5*sin(6.2831853*(small.y+.31*time)));
  float cells = .56*smoothstep(.0,.40,large.x)*wells*1.25+.44*mix(smoothstep(.0,.40,small.x)*flickers*1.2,.52,smoothstep(.25,.8,49.*foot));
  // Turned and bent, or the squares of the noise would show as straight edges.
  vec2 winds = 1.1*(vec2(gasNoise(at*7.7+vec2(.2*time,9.)),gasNoise(at*7.7+vec2(23.,-.2*time)))-.5);
  float surge = .5*gasNoise(mat2(.80,.60,-.60,.80)*at*5.+vec2(.34*time,-.21*time)+winds)+.5*gasNoise(mat2(.37,.93,-.93,.37)*at*10.3-vec2(.30*time,.42*time)+1.4*winds.yx);
  return .52*cells+.62*smoothstep(.22,.80,surge);
}
// What the gas at a place carries along: how it is frayed, its fine threads, the rough outline of the spots and the bright veins.
struct Carried { vec2 fray; float threads, rough, veins; };
Carried carried(vec2 at) {
  vec2 fray = vec2(gasNoise(at*41.+.21*time),gasNoise(at*41.+40.-.19*time))-.5;
  return Carried(fray,gasNoise(at*170.+5.*fray)*.6+.4*gasNoise(at*390.),gasNoise(at*37.+5.)-.5,pow(1.-abs(2.*gasNoise(at*23.+2.6*fray-.12*time)-1.),5.));
}
vec3 starSurface(vec2 st, float level, float foot, float deep) {
  // The gas streams along wide currents that wind around each other. What they carry would be drawn out
  // more and more, so it is followed twice for some seconds, half a turn apart, and each time only
  // seen while it is still in shape. When one of them starts anew it is not seen at all, or the whole face of the star would jump.
  vec2 bend = vec2(gasNoise(st*3.1+vec2(.05*time,7.)),gasNoise(st*3.1+vec2(31.,-.045*time)))-.5;
  vec2 current = .62*vec2(gasNoise(st*2.2+1.4*bend+vec2(.03*time,3.)),gasNoise(st*2.2+1.4*bend+vec2(19.,.04*time)))-.31;
  current += .22*vec2(-bend.y,bend.x);
  float turn_ = time/4., early = fract(turn_), late = fract(turn_+.5), share = abs(2.*early-1.);
  vec2 stream = .5*current, at = st-current*(early-.5), again = st-current*(late-.5)+3.7;
  Carried one = carried(at), other = carried(again);
  vec2 fray = mix(one.fray,other.fray,share), fineWarp = vec2(gasNoise(st*310.+.5*time),gasNoise(st*310.+70.))-.5;
  float boils = mix(boiling(at,foot),boiling(again,foot),share);
  float grain = .62, blurred = smoothstep(.2,.8,230.*foot);
  if (blurred < 1.) {
    vec2 small = bubbles(st*230.+3.*fray+.55*fineWarp,.9);
    grain = mix(smoothstep(-.05,.55,small.x)*(.7+.6*small.y),.62,blurred);
  }
  // Spots where the magnetic field holds the heat back: a black heart, and around it threads that
  // run towards it. They come in groups. Beside them the field lights bright veins.
  float field = .80*gasNoise(st*8.3+17.+1.4*stream+.012*time)+.34*gasNoise(st*2.7+61.)+.12*mix(one.rough,other.rough,share), threads = mix(one.threads,other.threads,share);
  // From far away the glare of the whole star drowns most of it.
  float glare = smoothstep(.0024,.0060,foot), shade = smoothstep(.855,.905,field+.05*fray.y+.03*(threads-.5))*(1.-.45*glare), heart = smoothstep(.905,.94,field+.03*fray.y);
  float veins = smoothstep(.62,.78,field)*(1.-shade)*mix(one.veins,other.veins,share);
  float heat = .07+.09*glare+.98*boils+.30*(grain-.5)+.55*veins+(deep-1.)*.5*(boils-.5);
  heat *= 1.-shade*(.36+.34*threads)-.28*heart*(1.-.5*glare);
  // Towards the edge one looks through cooler gas.
  heat = clamp(heat,.03,1.35)*mix(.45,1.,pow(level,.55));
  // From deep red in the lanes and spots by way of orange and gold to nearly white.
  vec3 glow = mix(vec3(.17,.022,.005),vec3(1.05,.25,.024),smoothstep(.02,.34,heat));
  glow = mix(glow,vec3(1.80,.74,.115),smoothstep(.26,.62,heat));
  return mix(glow,vec3(2.8,1.80,.74),smoothstep(.60,1.08,heat))*(1.+.42*glare);
}`;
