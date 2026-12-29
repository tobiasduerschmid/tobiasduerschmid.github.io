import { tensionCurve } from './jump-drive.mjs';
import { filmDetail } from './film-detail.mjs';

// The passage the drive opens: a tunnel of torn, glowing gas around the
// course of the ship. The sky, the hull and the passing stars read the same
// count, strain and speed, so they build up together and give way together.
export const passageCourse = `
// The pilot's count, from 0 at the ignition to 12 at the collapse.
float beat(float t) { return 12.*(t-ignition)/(collapseAt-ignition); }
${tensionCurve}
// The stretch of wall the ship meets first. Chosen so that the bright clouds
// arrive late in the count.
const float firstStretch = 2000.;
// Way flown along the walls, in the units of the hull. It has no kink at the
// entry or at "twelve", because the eye follows the walls through both.
float flown(float t) {
  float b = beat(t), x = clamp(b,0.,12.), over = max(0.,b-12.);
  return firstStretch + 2000.*x + 500.*pow(x/12.,4.) + 2400.*(1.-exp(-1.7*x)) + 1667.*(1.-exp(-1.3*over));
}
// The walls close in on the ship under strain.
float wallRadius(float t) { return mix(1500.,960.,tension(t)); }
// How much of the light around the ship comes from the passage.
float passageLight(float t) {
  return smoothstep(ignition+.02,ignition+.22,t)*(1.-smoothstep(collapseAt,emergedAt,t));
}
float ringNoise(vec2 p, float period) {
  vec2 c = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  uvec2 a = uvec2(ivec2(int(mod(c.x,period)),int(c.y)+4096));
  uvec2 b = uvec2(ivec2(int(mod(c.x+1.,period)),int(c.y)+4096));
  uvec4 h = uvec4(a.x,b.x,a.x,b.x)*1597334677u + uvec4(a.y,a.y,a.y+1u,a.y+1u)*3812015801u;
  h ^= h >> 15; h *= 2246822519u; h ^= h >> 14;
  vec4 n = vec4(h)*(1./4294967296.);
  vec2 row = mix(n.xz,n.yw,f.x);
  return mix(row.x,row.y,f.y);
}
// Bright and dark stretches of the wall at an angle around the course, in
// turns, and a place along it. The hull mirrors the same stretches.
float wallGlow(float turn, float place) {
  float broad = ringNoise(vec2(turn*3.,place/4200.),3.);
  float fine = ringNoise(vec2(turn*7.+3.,place/1700.+7.),7.);
  return smoothstep(.25,.85,.62*broad+.38*fine);
}
`;

// Needs riftCenter, passageCourse and the samplers plate (the gas) and net.
export const passageWalls = `
${filmDetail}
const vec2 filmCenter = vec2(836.,470.5);
const float focalLength = 1470.;
// The camera flies beside and below the course of the ship. The near side of
// the passage therefore streams past faster than the far side.
const vec2 besideCourse = vec2(455.,45.);
vec3 courseAxis() { return normalize(vec3((riftCenter-filmCenter)*vec2(1.,-1.),focalLength)); }

// A place on the wall, and how much of it one pixel covers.
struct WallPoint { float turn; float depth; float footDepth; float footTurn; };
WallPoint wallAt(vec2 ray, float radius) {
  vec3 course = courseAxis();
  vec3 look = vec3((riftCenter+ray-filmCenter)*vec2(1.,-1.),focalLength)/focalLength;
  vec3 u = vec3(course.z,0.,-course.x)/length(course.xz), v = cross(course,u);
  vec2 aside = vec2(dot(look,u),dot(look,v));
  float a = max(1e-7,dot(aside,aside)), b = dot(besideCourse,aside);
  float reach = (-b+sqrt(max(0.,b*b+a*(radius*radius-dot(besideCourse,besideCourse)))))/a;
  vec2 hit = besideCourse+reach*aside;
  float depth = reach*dot(look,course);
  float pixel = 1672./(resolution.x*max(5.,length(ray)));
  float width = reach*sqrt(a)/(6.2831853*radius);
  return WallPoint(atan(hit.y,hit.x)/6.2831853,depth,depth*6.2831853*width*pixel,width*pixel);
}

// The light rises a little with every second of the count, and faster under
// strain.
const float countGain = .05, strainGain = .35;

#ifdef FILM_DETAIL
// At speed, a point on the wall travels a long way along the course during
// one exposure. Integrate along that axis without also smearing the very
// narrow folds running across it. All samples share the original shutter.
vec3 gasAlong(vec2 at, vec2 foot, float shutterSpan, float winding) {
  // The turns crowd into the vanishing point much faster than the walls
  // recede there. Keep that contribution to the pixel width at every tap.
  // Two samples suffice live. For a recording integrate a third segment
  // in the middle, reducing the footprint of each tap proportionally.
  bool capture = filmDetail() > 1.;
  vec2 step_ = vec2(shutterSpan*(capture ? 1./3. : .25),0.);
  vec2 dx = vec2(foot.x-2.*step_.x,winding), dy = vec2(0.,foot.y);
  vec3 sides = textureGrad(plate,at-step_,dx,dy).rgb+textureGrad(plate,at+step_,dx,dy).rgb;
  return capture ? (sides+textureGrad(plate,at,dx,dy).rgb)/3. : sides*.5;
}

// Turbulent gas lies at each of the three actual intersections with the
// passage. Its hot crests face the far opening. The dark side of a crest
// absorbs some of the next layer, giving the folds depth as we pass them.
vec3 billows(vec3 light, float turn, float place, vec2 footprint, float cold,
             float strain, float calm, inout float cover) {
  // These noise fields join at the seam around the course. Longitudinal
  // detail is limited by the shutter as well as the projected pixel.
  float fine = 1.-smoothstep(.20,.82,max(footprint.x/460.,footprint.y*110.));
  if (fine <= 0.) return light;
  float curl = ringNoise(vec2(turn*12.,place/1920.),12.)-.5;
  vec2 plume = vec2(turn*38.+2.5*curl,place/960.-1.1*curl);
  float broad = ringNoise(plume,38.)-.5;
  float folded = ringNoise(vec2(92.*turn+4.*broad+2.*curl,place/550.+broad),92.);
  float bank = smoothstep(.30,.72,folded);
  float edge = 1.-smoothstep(.015,.20,abs(folded-.60));
  float amount = fine*(.86-.24*strain+.10*(1.-calm));
  float glint = 0.;
  float resolved = 1.-smoothstep(.19,.72,max(footprint.x/310.,footprint.y*310.));
  if (resolved > 0.) {
    float fibre = ringNoise(vec2(283.*turn+8.*broad+3.*folded,place/370.+curl),283.);
    float strand = 1.-smoothstep(.012,.14,abs(fibre-.57));
    glint = resolved*((strand-.19)*(.38+edge)+.68*(fibre-.5));
  }
  vec3 crest = mix(vec3(1.1,.60,1.14),vec3(.58,.97,1.28),cold);
  float intensity = dot(light,vec3(.3,.55,.15));
  // At the brightest moments fast changes in a fine crest would flicker.
  amount *= 1.-.64*smoothstep(.10,.50,intensity);
  vec3 lobe = light*(.41*(bank-.5)+.54*broad)
            + crest*(.039+intensity)*(.42*(edge-.27)+.42*glint);
  cover += amount*.34*cover*(1.-cover)*(bank-.5);
  return max(vec3(0.),light+amount*lobe);
}
#endif

// Three shells of gas, near to far. The nearest is thin and torn. The way
// flown between two frames smears the paint along the course.
vec3 passage(vec2 ray, float squeeze, float t) {
  float strain = tension(t), way = flown(t), count = beat(t);
  float blur = way-flown(t-shutter);
  float ahead = exp2(-length(ray)/370.);
  // At first the gas is smooth and even. It tears as the strain rises.
  float calm = 1.-smoothstep(2.,8.,count);
  float even = mix(1.,2.6,calm);
  WallPoint middle = wallAt(ray,wallRadius(t));
  float glow = wallGlow(fract(middle.turn+1.),middle.depth+way);
  glow = mix(glow,.45,max(.45*calm,smoothstep(.02,.3,middle.footDepth/1700.)));
  float power = (.93+.32*glow)*(1.06+1.4*ahead)*(1.+countGain*clamp(count,0.,12.))*(1.+strainGain*strain);
  float shaded = smoothstep(.10,.55,ahead);
  vec3 light = vec3(0.);
  float open = 1.;
  for (int i=0; i<3; i++) {
    float k = float(i);
    float shiver = strain*strain*(.012*sin(4.*count+2.4*k));
    WallPoint w = wallAt(ray,wallRadius(t)*(.68+.34*k+.14*k*k)*(1.+shiver));
    float around = i == 0 ? 1. : 2.;
    float along = 25000.+3000.*k;
    float place = w.depth+way;
    // The gas winds slowly around the course and buckles under strain.
    float turn = w.turn+.37*k+.000022*w.depth;
    float buckle = strain*.005*sin(6.2831853*(turn*2.+place/8000.)+4.*count);
    vec2 at = vec2(place/along+.31*k,turn*around+buckle);
    // The bend at the bubble crowds more of the wall into a pixel. It does not
    // lengthen the exposure, or the edge would cut sharp clouds from blurred.
    vec2 foot = vec2((w.footDepth*squeeze+blur)/along,w.footTurn*squeeze*around)*even;
    vec3 gas;
#ifdef FILM_DETAIL
    if (filmDetail() > 0.) gas = gasAlong(at,foot,blur*even/along,.000022*w.footDepth*squeeze*around);
    else
#endif
    gas = textureGrad(plate,at,vec2(foot.x,0.),vec2(0.,foot.y)).rgb;
    float luma = dot(gas,vec3(.3,.55,.15));
    // Deepen the shadows between the torn edges.
    gas *= mix(smoothstep(0.,.33,luma),.85,.7*calm);
    luma = dot(gas,vec3(.3,.55,.15));
    // Light from ahead arrives blue and crowded, light from behind keeps
    // the deep colours of the gas.
    vec3 cold = luma*vec3(.40,.84,1.62)+luma*luma*vec3(1.,1.1,.9)+vec3(.010,.024,.055);
    vec3 warm = gas*vec3(1.05,1.,1.28)+vec3(.016,.010,.034);
    vec3 shell = mix(warm,cold,shaded)*power;
    float cover = i == 2 ? 1. : smoothstep(.03,.30,luma)*(i == 0 ? .66 : .8);
#ifdef FILM_DETAIL
    // The distant layer is largely hidden by the two closer ones. Leave
    // its finest structure to the offscreen camera.
    if (filmDetail() > 0. && (i < 2 || filmDetail() > 1.)) {
      vec2 footprint = vec2(w.footDepth*squeeze+blur,(w.footTurn+.000022*w.footDepth)*squeeze);
      shell = billows(shell,turn+buckle/around,place,footprint,shaded,strain,calm,cover);
    }
#endif
    if (i == 1) {
      // Two copies of the net slide against each other, so its meshes open
      // and close like light on the floor of a pool.
      vec2 mesh = vec2(place/15000.,turn*3.);
      vec2 dx = vec2((w.footDepth+blur)/15000.,0.), dy = vec2(0.,w.footTurn*3.);
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        dx = vec2((w.footDepth*squeeze+blur)/15000.,.000022*w.footDepth*squeeze*3.);
        dy *= squeeze;
      }
#endif
      float threads = textureGrad(net,mesh+vec2(0.,.05*count),dx,dy).r
                    * textureGrad(net,mesh+vec2(.37-.04*count,.43),dx,dy).r;
      threads *= .12+.7*strain;
      shell += mix(vec3(.50,.30,.95),vec3(.55,.82,1.25),shaded)*threads*(.25+1.8*luma+.5*glow)*(.4+1.2*ahead);
      cover = max(cover,min(1.,threads));
    }
    light += open*cover*shell;
    open *= 1.-cover*.8;
    if (open < .05) break;
  }
  return light;
}
`;

// The hull in the light of the jump, and of the foreign star after it.
// Needs jumpTravel, passageCourse and the Illumination structure of the ship.
export const passageLighting = `
Illumination passageIllumination(float t, float bow) {
  float inside = passageLight(t), strain = tension(t);
  float arrived = step(collapseAt,t);
  // Cold starlight before the jump, the warm foreign star after it.
  Illumination star = Illumination(
    mix(vec3(1.35,1.85,2.65),vec3(3.7,2.45,1.35),arrived)*(1.+.38*bow),
    mix(vec3(.42,.59,.92),vec3(.36,.34,.46),arrived),
    mix(vec3(.17,.25,.44),vec3(.42,.28,.24),arrived));
  return Illumination(
    mix(star.key,vec3(1.1,1.6,2.4)*(1.+.3*bow+.3*strain),inside),
    mix(star.sky,vec3(.20,.21,.50)*(1.+.2*strain),inside),
    mix(star.ground,vec3(.42,.15,.30)*(1.+.4*strain),inside));
}
// What is left of the starlight on her plates while she waits far from any
// sun. The opening gives the light back as its own reaches her: first the bow
// and what faces it, then along the hull. AT is a place in the film picture,
// FACING the cosine between a plate and the opening.
const float waitingLight = .82;
float starlightLeft(float t, vec2 at, float facing) {
  float front = 1.2*warpRadius(t)+300.*fieldLight(t)-length(at-apertureCenter(t))+170.*facing;
  float reached = t < contact ? 0. : smoothstep(0.,330.,front);
  return t >= collapseAt ? 1. : mix(waitingLight,1.,reached);
}
// Before the jump the ship flies in the dark. Starlight draws her edges until
// the light of the passage takes over.
vec3 starlitEdge(float t, float edge, float polish) {
  return step(t,collapseAt)*(1.-passageLight(t))*vec3(.31,.43,.63)*(.55*edge+.35*polish);
}
// The bright stretches of the wall slide along the plating from the bow to
// the stern. Edges and polished steel catch them first.
vec3 passageReflection(float t, float station, float around, float edge, float polish) {
  float inside = passageLight(t);
  if (inside <= 0.) return vec3(0.);
  float strain = tension(t), place = station+flown(t);
  float stretch = wallGlow(around,place*2.);
  float hoop = pow(.5+.5*cos(place*6.2831853/2400.),6.);
  float light = max(.85*stretch,hoop*(.5+.5*strain));
  return inside*vec3(.52,.80,1.35)*(1.+.6*strain)*(light*(.03+.62*edge+.5*polish)+.05*edge);
}
`;
