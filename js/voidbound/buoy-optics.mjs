import { inkRows, inkSize } from './buoy-finish.mjs';
import { lidHinge, noteAt, noteSize } from './buoy-parts.mjs';

const [top, height, width] = inkRows.note;

// The aperture stays at the back of the barrel. Images in successive lens
// elements slide over it as the camera travels from one instrument to the other.
export const buoyOptics = `
#ifdef FILM_DETAIL
uniform mat3 lidDirection;

float windowPane(vec2 at, vec2 extent, float blur) {
  vec2 edge = abs(at)-extent;
  return 1.-smoothstep(-blur,blur,max(edge.x,edge.y));
}

// Project the reflected ray onto the mouth of the hangar in buoy-parts.
// The lamp housings, row of overhead work lights and two banks of side
// lights resolve separately only on glass. Metal sees their combined glow.
vec3 portalReflection(vec3 ray, float blur) {
  if (decked == 0. || ray.z >= -.08) return vec3(0.);
  float travel = (place.z+76.)/-ray.z;
  vec2 hit = place.xy+ray.xy*travel-vec2(8.,0.);
  vec2 beyond = vec2(abs(hit.x),hit.y);
  float row = windowPane(vec2(mod(hit.x+13.5,27.)-13.5,hit.y-190.),vec2(7.,2.),blur);
  float post = windowPane(vec2(beyond.x-140.,mod(hit.y-4.5,23.)-11.5),vec2(2.,5.5),blur);
  float edge = windowPane(hit-vec2(0.,105.),vec2(150.,97.),blur);
  float side = windowPane(beyond-vec2(140.,102.),vec2(5.,91.),6.+blur);
  vec3 panels = vec3(1.,.51,.21)*(post*edge+.28*side);
  panels += mix(vec3(.66,.87,1.),vec3(1.,.68,.42),step(.5,fract((hit.x+13.5)/54.)))
      *row*edge*1.6;
  // Spill on the lintel. Deep inside are two long banks of service lights.
  panels += vec3(.45,.58,.80)*windowPane(hit-vec2(0.,191.),vec2(146.,7.),12.+blur);
  vec2 far = hit+ray.xy*(128./-ray.z);
  float skylight = windowPane(far-vec2(-104.,175.),vec2(50.,12.),blur)
    +.6*windowPane(far-vec2(-104.,142.),vec2(50.,6.),blur);
  float bars = windowPane(vec2(mod(far.x+8.,24.)-12.,0.),vec2(10.,50.),blur);
  panels += vec3(.87,.95,1.2)*edge*(.35+.65*bars)*skylight;
  panels += vec3(.23,.45,.68)*windowPane(far-vec2(175.,96.),vec2(10.,62.),blur+6.)*edge;
  return panels*decked*smoothstep(.12,.56,-ray.z)*smoothstep(0.,30.,travel);
}

// The enamel lid is only a few centimetres from the lower edge of each
// objective. Trace one reflection to its actual hinge and moving plane,
// down to the seal and Mara's marker under the glass.
vec3 underLens(vec3 ray, vec3 room, float pixel) {
  if (decked <= 0.) return room;
  vec3 here = (basis*(local-vec3(${lidHinge.join(',')})))*lidDirection;
  vec3 way = ray*lidDirection;
  if (way.z > -.04 || here.z <= 1.1) return room;
  float d = (1.1-here.z)/way.z;
  vec2 hit = here.xy+d*way.xy;
  float blur = .36+pixel*d;
  float covers = windowPane(hit-vec2(0.,22.),vec2(36.,21.5),blur);
  vec2 seal = abs(hit-vec2(0.,21.8))-vec2(28.25,14.3);
  float groove = abs(length(max(seal,vec2(0.)))-3.);
  vec2 note = (hit-vec2(${noteAt.join(',')}))/vec2(${noteSize[0]},${-noteSize[1]})+.5;
  vec2 uv = vec2(note.x*${width/inkSize[0]},1.-(${top + height}.-note.y*${height}.)/${inkSize[1]}.);
  float ink = textureLod(letters,uv,5.).r*windowPane(note-.5,vec2(.5),.025);
  float clean = (1.-.75*ink)*smoothstep(.01,blur+.58,groove);
  vec3 enamel = vec3(.15,.15,.19)*clean+vec3(.025,.031,.047);
  return mix(room,enamel,covers*decked);
}

// Seven overlapping leaves. The small step where two meet catches light
// from one side. A set of blackened concentric baffles surrounds them.
vec3 aperture(vec2 at, float pixel, vec3 coat) {
  float r = length(at), period = 6.2831853/7.;
  float turn = atan(at.y,at.x)+.35;
  float corner = r*cos(mod(turn,period)-.5*period);
  float iris = smoothstep(.331-pixel,.331+pixel,corner);
  float split = turn+acos(clamp(.331/max(.332,r),0.,1.))-.5*period;
  float across = fract(split/period);
  float seam = min(across,1.-across)*r;
  float edge = 1.-smoothstep(.002,.008+pixel,seam);
  float lip = 1.-smoothstep(.001,.007+pixel,abs(corner-.334));
  float key = .5+.5*cos(floor(split/period)*period+1.1);
  vec3 blade = (vec3(.035,.053,.075)+coat*.044)*(.42+1.8*key)*(.42+.62*across);
  blade = mix(blade,vec3(.012,.015,.026),edge);
  blade += coat*(.18*lip+.08*edge*step(.5,across));
  vec3 inside = mix(vec3(.002,.005,.011),blade,iris);
  float groove = .5+.5*cos((r-.57)*154.);
  float crest = groove*groove*groove*(1.-smoothstep(.008,.033,pixel));
  float light = .5+.5*cos(2.*turn-.34);
  vec3 surround = vec3(.005,.007,.012)+coat*(.018+.135*crest)*light;
  return mix(inside,surround,smoothstep(.57,.59,r));
}

vec3 objective(vec2 off, vec3 view, bool heat) {
  float radius = length(off), pixel = max(.001,length(fwidth(off)));
  vec3 side = transpose(basis)*view;
  vec2 slope = side.xy/max(.25,-side.z);
  vec3 outer = normalize(vec3(off*.62,-1.));
  vec3 ray = basis*reflect(-side,outer);
  float face = clamp(dot(side,outer),0.,1.);
  vec3 toLamp = normalize(lamp-place);
  float bulb = exp2(1700.*min(0.,dot(ray,toLamp)-1.))*decked;
  vec3 room = around(ray,.018)*.42+portalReflection(ray,1.1+pixel*175.);
  room = underLens(ray,room,pixel);
  vec2 deep = off-.42*slope;
  vec3 result;
  if (heat) {
    // Germanium returns a single image with no visible iris behind it.
    // The response to Sophia's words still comes from under the coating.
    float incidence = clamp(.58+.45*off.y+.25*off.x-.4*(1.-face),0.,1.);
    vec3 bronze = mix(vec3(.46,.12,.055),vec3(1.,.68,.32),incidence);
    float flash = exp2(-5.*dot(deep,deep));
    float horizon = smoothstep(-.72,.03,ray.y);
    vec3 copper = bronze*(.12+.17*incidence+.10*(1.-horizon)+.075*flash);
    vec3 cold = vec3(.014,.044,.15)*(.42+1.65*incidence)+vec3(.03,.16,.56)*(.16+.56*flash);
    copper += vec3(.99,.27,.045)*awake.y*(.16+.54*flash);
    vec3 tint = mix(bronze,vec3(.20,.51,1.),awake.z);
    result = mix(copper,cold,awake.z)+room*(tint*.68+.13);
    result += bulb*mix(vec3(1.5,.85,.42),vec3(.5,1.,1.6),awake.z);
    // Warm grazing light from the black retaining ring.
    result += tint*(.30+.36*off.x)*pow(radius,9.);
  } else {
    // Short wavelengths reflect from the centre, green from the oblique edge.
    vec3 coat = mix(vec3(.38,.20,.98),vec3(.045,.95,.76),smoothstep(.12,.84,radius+.27*off.y));
    result = aperture(off-.60*slope,pixel,coat)*(.62+.38*decked);
    result += (coat*.55+.1)*room+bulb*vec3(1.45,1.38,1.19);
    // A positive and a negative element. Their edges show through the
    // front glass as coloured crescents, with smaller, inverted glints.
    for (int i=0;i<2;i++) {
      float depth = i == 0 ? .19 : .38;
      vec2 at = off-depth*slope;
      vec3 facet = normalize(vec3(at*(i == 0 ? -.92 : 1.24),-1.));
      vec3 inner = basis*reflect(-side,facet);
      float size = i == 0 ? .78 : .615;
      float rim = abs(length(at)-size);
      float inside = 1.-smoothstep(size-pixel,size+pixel,length(at));
      vec3 tint = i == 0 ? vec3(.16,.80,.62) : vec3(.68,.28,.92);
      float arc = .24+.76*pow(max(0.,dot(at,vec2(.6,-.8))/size),2.);
      float ghost = exp2(740.*min(0.,dot(inner,toLamp)-1.))*decked;
      result += tint*arc*(.52*exp2(-rim/(.007+pixel))+.16*exp2(-rim/.08));
      result += inside*tint*(.25*portalReflection(inner,3.+pixel*300.)+.58*ghost);
    }
    result += coat*(.014+.08*pow(radius,4.)+awake.x*(.10+.42*exp2(-7.*dot(deep,deep))));
  }
  vec4 dust = texture(grain,off*.7+.23);
  result += (vec3(.35,.48,.56)+.3*room)*(.038*dust.b+.42*smoothstep(.8,.97,dust.a));
  result += vec3(.23,.29,.36)*pow(1.-face,3.);
  return result*(.985+.03*dust.g)*(1.-smoothstep(.925,1.015,radius));
}
#endif
`;
