// The sky and the sea around the ship when the picture is about her: a faint band of the Milky Way behind the
// remnant, stars of many sizes and colours, and below her a night sea with weather, storms and an aurora that
// has a near and a far curtain. It takes the sky of planet.mjs and changes it where RICH is 1.
const skies = `
uniform float rich;
vec3 skyRay; // the way of this pixel, in the sky

// Points on the six faces of a cube around us: no pole, and hardly any stretching.
vec3 starsAround(vec3 ray, float cells, float share, float wide, float pixel) {
  vec3 a = abs(ray);
  float face = a.x > a.y && a.x > a.z ? 0. : a.y > a.z ? 1. : 2., way = face == 0. ? ray.x : face == 1. ? ray.y : ray.z;
  vec2 q = (face == 0. ? ray.yz : face == 1. ? ray.zx : ray.xy)/abs(way), tile = q*cells;
  vec4 seed = lattice(floor(tile)+vec2(face*211.+(way < 0. ? 977. : 0.),cells));
  if (seed.z > share) return vec3(0.);
  float size = max(wide,.62*pixel*cells), d = length((fract(tile)-.08-.84*seed.xy))/size, kind = fract(seed.z/share*7.31), strong = pow(seed.w,9.);
  // Most are white. Some are blue and hot, some old and orange.
  vec3 tint = kind < .22 ? vec3(.55,.72,1.) : kind < .72 ? vec3(.92,.95,1.) : kind < .90 ? vec3(1.,.86,.62) : vec3(1.,.62,.36);
  return tint*(.11+1.7*strong)*min(1.,pow(wide/size,2.)*1.6)*(exp(-d*d)+strong*.05*exp(-.8*d));
}
vec3 heavensRich(vec2 point) {
  vec3 ray = skyRay;
  float pixel = frame.x/(resolution.x*focal);
  // The remnant as before, in all its width.
  vec2 p = point+vec2(9.,-3.)*sin(time*.063);
  float turned = atan(ray.x,ray.z), rise = asin(clamp(ray.y,-1.,1.));
  vec2 st = (degrees(vec2(turned,rise))+vec2(60.,16.))/vec2(132.,56.);
  float inside = smoothstep(.55,.05,max(max(-st.x,st.x-1.),max(-st.y,st.y-1.)));
  vec3 veil = remnant(p);
  float milky = dot(veil,vec3(.3,.5,.2));
  vec3 sky = vec3(.0008,.0018,.0055)+.72*veil*smoothstep(.02,.62,veil+.35*milky);
  // The Milky Way: old yellow light in clouds, with dark lanes of dust, on the far side of the sky.
  const vec3 pole = vec3(.390,.823,-.413);
  float height = dot(ray,pole);
  vec3 q = ray*3.1;
  float lumpy = turbulence(q.xy*1.3+q.z*vec2(1.7,-.9)+3.), fine = turbulence(q.yz*4.1+q.x*vec2(2.3,3.1)+17.);
  float bend = height+.05*(lumpy-.5), band_ = exp(-bend*bend/.021), core = exp(-bend*bend/.0042);
  float dust = smoothstep(.40,.72,turbulence(vec2(bend*9.,dot(ray,vec3(-.72,.0,.69))*3.2)+4.*vec2(fine,lumpy)))*core;
  float glow = band_*(.30+1.25*lumpy*fine*1.9)*(1.-.78*dust)*(1.-.65*inside);
  sky += glow*mix(vec3(.017,.024,.044),vec3(.056,.047,.041),core*lumpy);
  // Space is dark: most stars are hardly seen, a few are bright.
  sky += starsAround(ray,46.,.15,.040,pixel)*.60+starsAround(ray,17.,.075,.027,pixel)*2.1;
  sky += starsAround(ray,113.,.10*glow,.070,pixel)*.34+starsAround(ray.yzx,151.,.09*glow,.080,pixel)*.26;
  return sky;
}`;

const seas = `
float ridgeOf(float x, float t) { return 81.+22.*sin(x*.59+.47)+44.*noise(vec2(x,t*.06)); }
// The sea and its weather, on the ball itself, so it is as good below us as on the horizon. G is a place on it in
// hundredths of its radius, TOWARDS how steeply we look at it, 1 straight down.
vec3 seaBelow(vec2 g, vec2 p, float depth, vec2 sun, float towards) {
  g -= windDrift(time);
  vec2 dx = dFdx(g), dy = dFdy(g);
  float grain = sqrt(length(dx)*length(dy));
  // Bent in wide curves only: a finer bend would tear the photograph to shreds.
  vec2 bend = 5.*vec2(noise(g*.061+3.7),noise(g*.061+41.3))+1.6*vec2(noise(g*.17+7.),noise(g*.17+23.))-3.3;
  vec2 at = g+bend;
  // Two views of the photograph take turns, and finer ones break up their edges.
  float side = smoothstep(.36,.60,noise(g*.043+71.));
  vec2 one = turn(.35)*at*vec2(.047,.038)+.13, two = turn(-.62)*at*vec2(-.060,.049)+1.77;
  float front = mix(texture(clouds,one).r,texture(clouds,two).r,side);
  float body = mix(textureLod(clouds,one,5.).r,textureLod(clouds,two,5.).r,side);
  float small = texture(clouds,turn(1.1)*at*.171+.41).r, curls = texture(clouds,turn(-.4)*at*.52+.23).r;
  float lift = .045, ahead = mix(texture(clouds,turn(.35)*(at+vec2(0.,.9))*vec2(.047,.038)+.13,1.).r,texture(clouds,turn(-.62)*(at+vec2(0.,.9))*vec2(-.060,.049)+1.77,1.).r,side);
  float few = smoothstep(.28,.66,noise(g*.071+13.)), thick = front*smoothstep(.10,.34,body)*(.75+.75*curls)+.50*few*small*(1.-front)+.22*(curls-.25)*smoothstep(.04,.35,front+.3*small);
  // A storm here and there, wound up over the warm water.
  float shine = 0.;
  vec2 home_ = floor(g/38.);
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
    vec2 cell = home_+vec2(i,j);
    vec4 kind = lattice(cell+vec2(311.,97.));
    if (kind.z > .62) continue;
    float wide = 8.+7.*kind.w;
    vec2 d = (g-(cell+.2+.6*kind.xy)*38.)/wide;
    float r = length(d);
    if (r > 1.25) continue;
    float here = texture(cyclone,turn(.5-.02*time+.5*exp(-3.*r)+6.28*kind.w)*d*.46+.5).r, whole = smoothstep(1.2,.75,r);
    thick = mix(thick*(1.-.75*smoothstep(1.25,.8,r)),1.25*here+.16*(curls-.3)*here,whole);
    ahead = mix(ahead,texture(cyclone,turn(.5-.02*time+.5*exp(-3.*r)+6.28*kind.w)*(d+vec2(0.,.05))*.46+.5,1.).r,whole);
    // Lightning deep inside, slow and soft: whole towers of cloud light up from within.
    for (int k=0;k<3;k++) {
      float n = float(k)+7.*kind.x, beat = .5+.5*sin(time*(.83+.31*n)+n*5.1);
      vec2 where = .62*vec2(cos(n*2.4+floor(time*.21+n)),sin(n*2.4+floor(time*.21+n)));
      vec2 off = d-where;
      shine += whole*pow(beat,14.)*exp(-dot(off,off)*38.);
    }
  }
  float cover = 1.-exp(-2.3*max(0.,thick-.03)*smoothstep(-.05,.42,thick));
  cover = mix(cover,cover*.72+.06,smoothstep(.12,.9,grain));
  float relief = clamp(.34+.42*thick+2.1*(front-ahead)+.75*(curls-.28)*smoothstep(1.2,.2,grain)+.5*(small-.3)*smoothstep(1.6,.4,grain),.08,1.30);

  float daylight = .05+.95*smoothstep(326.,1060.,p.x);
  float glint = abs(p.x-sun.x+.11*depth), reflection = halo(glint/(27.+.28*depth))*exp(-.0057*depth);
  vec3 sunbeam = mix(vec3(1.3,.72,.34),vec3(1.8,1.08,.52),reflection)*sunlight();
  // Currents of deep and open water, and threads of bloom in their eddies.
  float mass = turbulence(at*.09+23.), thread = 1.-abs(2.*turbulence(at*vec2(.23,.36)+4.*bend+11.)-1.);
  vec3 sea = ocean(clamp(.75*smoothstep(.30,.72,mass)+.5*smoothstep(.62,.98,thread)*smoothstep(.42,.7,mass),0.,1.),daylight)*mix(.62,1.,daylight);
  // Waves far below: too fine to be seen one by one, but where the wind roughens them the sea shimmers.
  float slicks = turbulence(at*vec2(.8,2.3)+vec2(.02,.05)*time), fresnel = pow(1.-clamp(towards,0.,1.),3.);
  sea += vec3(.080,.160,.250)*(1.-daylight)*fresnel*smoothstep(.34,.78,slicks)*(1.-.6*smoothstep(1.,3.,grain));
  sea += sunbeam*daylight*reflection*(.42*exp(-.012*depth)+.55*smoothstep(.3,.8,slicks));
  // The clouds stand over the sea and darken it beside them.
  float below = mix(texture(clouds,turn(.35)*(at+vec2(0.,.55))*vec2(.047,.038)+.13,1.5).r,texture(clouds,turn(-.62)*(at+vec2(0.,.55))*vec2(-.060,.049)+1.77,1.5).r,side);
  sea *= 1.-.5*smoothstep(.15,.7,below)*(.4+.6*daylight);

  float x = p.x*.012+.21*time, away = depth-ridgeOf(x,time), light_ = halo(away/64.)*(1.-smoothstep(200.,920.,p.x));
  vec3 night = vec3(.040,.066,.098)*(.45+.75*relief)+vec3(.010,.215,.150)*light_*(.35+.9*relief);
  vec3 day = mix(vec3(1.42,.66,.30),vec3(1.22,1.00,.82),1.-exp2(-5.*daylight))*daylight*(.70*relief*relief+.22*reflection)*sunlight()+vec3(.085,.17,.235)*daylight;
  vec3 surface = mix(sea,night+day,cover);
  surface += vec3(.42,.55,.95)*shine*(.25+.9*cover)*(1.-.8*daylight)*(.6+.6*relief);
  // The aurora: a near curtain and a far one behind it, and their light on the water.
  surface += vec3(.004,.110,.075)*light_*(1.-cover)*(.5+smoothstep(.3,.8,slicks));
  surface += curtains(p,depth,false)*(1.-.35*cover);
  surface += .42*curtains(vec2(p.x*1.9+1700.,p.y),depth*2.1+16.,false)*vec3(.7,.92,1.25)*smoothstep(0.,14.,depth);
  surface += sunbeam*reflection*daylight*.62*exp(-.013*depth);
  float haze = exp2(-.042*depth)+.17*exp2(-.009*depth);
  return mix(surface,vec3(.067,.284,.636)*(.15+.85*daylight)*sunlight(),haze*.9);
}
`;

const change = (text, from, to) => { if (!text.includes(from)) throw new Error('The sky has changed: '+from.slice(0, 40)); return text.replace(from, () => to); };
/** SKY is the text of orbitAround or orbitFarther. */
export const enriched = sky => [
  ['// Whoever looks into a bright star sees', skies+'\n// Whoever looks into a bright star sees'],
  ['// The shell of plates around the star, from the pictures', seas+'\n// The shell of plates around the star, from the pictures'],
  ['  vec2 p = frameAt(ray);\n', '  vec2 p = frameAt(ray);\n  skyRay = ray;\n'],
  ['rgb = planet(p,orbit*ground,depth,sun,false);', 'if (rich > .5) rgb = seaBelow(orbit*ground,p,depth,sun,max(0.,-dot(ray,normal)));\n    else rgb = planet(p,orbit*ground,depth,sun,false);'],
  ['rgb = heavens(p,false)*dazzled(off);', 'if (rich > .5) rgb = heavensRich(p);\n    else rgb = heavens(p,false);\n    rgb *= dazzled(off);'],
].reduce((text, [from, to]) => change(text, from, to), sky);
