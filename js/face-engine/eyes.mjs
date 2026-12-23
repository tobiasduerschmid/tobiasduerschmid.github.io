import { materialShader } from './material.mjs';
import { globeRadius } from './pose-units.mjs';

// The portrait supplies each person's iris, the reflected cabin and the
// light on the whites. The three occupy different surfaces. Track them
// separately so a glance never picks up the lashes or a second pupil.
export const cornea = `
${materialShader}
vec3 eyeSurface(vec3 original, vec4 iris, vec2 highlight, vec2 shift,
                vec2 counter, float v, float aperture, float blink) {
  vec2 p = (st-iris.xy)/iris.zw;
  vec2 aim = shift/iris.zw;
  // Back-project the camera ray onto the globe and undo the two
  // rotations about its centre. The iris foreshortens on a side look.
  const float radius = ${globeRadius.toFixed(4)};
  float z = sqrt(max(0., radius*radius-dot(p,p)));
  // Undo yaw before pitch. At a diagonal fixation the horizontal
  // circle of rotation has shrunk by the cosine of the pitch.
  // The head's own turn comes off as an angle, so the eye keeps its
  // target however far off centre it already looks.
  float pitch = clamp(sin(asin(clamp(aim.y/radius,-.78,.78))-counter.y),-.78,.78);
  float cp = sqrt(1.-pitch*pitch);
  float yaw = clamp(sin(asin(clamp(aim.x/(radius*cp),-.78,.78))-counter.x),-.78,.78);
  float cy = sqrt(1.-yaw*yaw);
  // Reflections and lid shade follow where the iris really ends up.
  vec2 travel = radius*vec2(yaw*cp,pitch);
  vec2 q = vec2(p.x*cy-z*yaw, p.y*cp-(z*cy+p.x*yaw)*pitch);
  float r = length(q);
  vec2 pixel = fwidth(st)/iris.zw;
  float edge = .126+.44*max(pixel.x,pixel.y);

  // Uncover the sclera under the old iris. Keep the two corners,
  // tear duct, capillaries and the asymmetry of the lighting. Sample
  // the exposed side of this globe along the same latitude.
#ifdef RECEIVER
  float side = 1.;
  bool sideLit = false;
  float eyeCentre = 0.;
  float key = phase<.5 ? .46 : .79;
#else
  float side = -1.;
  float key = optics.x;
  bool sideLit = optics.y>0.;
  float eyeCentre = ridge.x;
#endif
  // Recover the colour of the light from the strip of sclera alongside
  // each iris. The occlusion from the eyelids belongs to the socket,
  // whereas the fine variations on the globe travel with the eye.
  vec3 reference = atlas(iris.xy+iris.zw*vec2(side*1.28,.22));
  float latitude = clamp(q.y*.86+.145,-.31,.44);
  float across = 1.12+.39*clamp(r-1.,0.,1.);

  // When lit through a side window. Use the wider strip next to
  // the near iris when the eye turns across the face of the camera.
  if (sideLit) {
    latitude = clamp(.155+.77*q.y,-.19,.46);
    across = 1.17+mix(.86,.44,step(eyeCentre,iris.x))*clamp(abs(q.x)-.94,.0,1.24);
  }
  vec3 donor = atlas(iris.xy+iris.zw*vec2(side*across,latitude));
  vec3 base = vec3(.62,.553,.518)*key;
  vec3 white = base + clamp(reference-base,vec3(-.13),vec3(.12))*.52;
  white += clamp(donor-reference,vec3(-.17),vec3(.17))*.43;
  float corner = 1.-smoothstep(.12,.98,aperture);
  float shade = smoothstep(-.08,.58,v)*(1.-.27*smoothstep(.69,.99,v));
  float depth = 1.-.22*smoothstep(.95,1.89,r);
  float diffuse = clamp((z+.36*side*p.x)/radius,.34,1.04);
  white *= (.31+.69*shade)*depth*(.55+.45*diffuse);
  white *= mix(vec3(1.),vec3(.61,.40,.34),corner);
  // Blend through the natural wet margin at the nasal and temporal
  // corners. Keep the photographic reflection out of the moving iris.
  // The old limbus and catchlight occupy the entire original iris.
  // Bring the plate back only on uncovered sclera, beyond that rim.
  float edgeLight = smoothstep(1.09,1.53,length(p));
  white = mix(white,original,edgeLight);
  float reflected = exp2(-36.*(v-.57)*(v-.57)-3.*(q.x-1.18*side)*(q.x-1.18*side));
  white += vec3(.024,.039,.057)*reflected*(1.-edgeLight);
  white *= 1.-.085*exp2(-20.*(r-1.)*(r-1.));

  if (sideLit) {
    float socket = smoothstep(.15,1.,aperture);
    vec3 lit = min(reference*.29+donor*.71,vec3(.73,.675,.65));
    vec3 tone = mix(vec3(.53,.33,.31), vec3(.99,.94,.91),socket);
    vec3 rebound = lit*tone*(.46+.54*smoothstep(-.06,.55,v));
    white = mix(white,rebound,(iris.x<eyeCentre ? .53 : .20)*(1.-edgeLight));
  }
  // Use the photographed iris all the way to its dark rim. Only the
  // band between the two lids was visible in the source. Continue the
  // pigment into a newly revealed sector with the same radial fibres.
  vec2 sampleAt = vec2(q.x,clamp(q.y,-.43,.51));
  sampleAt *= min(1.,.91/max(length(sampleAt),.01));
  vec3 irisLight = atlas(iris.xy+iris.zw*sampleAt);
  vec3 grain = atlas(iris.xy+iris.zw*vec2(.71*q.x,.27+.12*q.y));
  vec3 pigment = min(irisLight,grain+vec3(.026,.015,.013));
  pigment = min(pigment,vec3(.253,.15,.102));
  // A dark, feathered limbus, a translucent brown lower arc and
  // the recessed pupil. Pigment is in shadow under the upper lid.
  float ring = smoothstep(.77,1.02,r);
  float scatter = smoothstep(-.39,.54,q.y)*shade;
  pigment += vec3(.096,.051,.032)*scatter;
#ifndef RECEIVER
  // A broad reflector below the lens lights the lower iris. Keep the
  // pupil dark and let the existing eyelid shadow occlude the reflection.
  pigment += optics.z*vec3(.097,.056,.028)*scatter*smoothstep(.32,.63,r);
#endif
  if (hasDetail) {
    vec2 fibre=vec2(.75,.742)+.242*clamp(q,vec2(-.96),vec2(.96));
    float grain=reliefMap(fibre,300.*max(pixel.x,pixel.y));
    pigment+=grain*vec3(.56,.36,.18)*smoothstep(.28,.55,r)*shade;
  }
  pigment *= (1.-.56*ring)*(.61+.39*shade);
  pigment = mix(.31*pigment+vec3(.014,.008,.007),pigment,smoothstep(.31,.49,r));
  vec3 eye = mix(pigment,white,smoothstep(1.01-edge,1.02+edge,r));

  // Recover the actual window reflection, whose image moves less
  // than the iris. The tear film keeps fine glints over the limbus.
  vec2 reflection = p-.78*travel;
  vec3 glass = atlas(iris.xy+reflection*iris.zw);
  float window = (1.-smoothstep(.71,1.03,length(reflection)))*smoothstep(-.66,-.36,reflection.y)
    *(1.-smoothstep(.06,.32,reflection.y));
  // Keep only specular light here. Adding the brown pigment again
  // would leave a second, golden iris around the moving pupil.
  vec3 brown = vec3(1.,.64,.45)*min(glass.r,.11)*(1.-smoothstep(.10,.42,glass.g));
  vec3 sheen = max(vec3(0.),glass-brown-.012)*window;
  vec2 lamp = (highlight-iris.xy)/iris.zw;
  // Let the secondary cabin reflection sit behind the main catchlight.
  float core = exp2(-22.*dot(reflection-lamp,reflection-lamp));
  sheen *= 1.-.33*smoothstep(.26,.7,sheen.g)*(1.-core);
  // Convolve the brightest part over one pixel. Unresolved glints on
  // a phone should fade smoothly rather than pop on alternate frames.
  // In the foreshortened eye the projected iris is narrower, but
  // the reflected window should still occupy the same solid angle.
  vec2 width = vec2(.0039,.0055)*clamp(vec2(128.)/(iris.zw*iris.zw),1.,1.56);
  vec2 footprint = width+.20*pixel*pixel;
  vec2 spot = (reflection-lamp)*inversesqrt(footprint);
  float energy = sqrt((width.x*width.y)/(footprint.x*footprint.y));
  vec3 pin = vec3(.95,1.,1.06)*(.6+.52*key)*exp2(-dot(spot,spot))*energy;
  float visible = smoothstep(.01,.18,v)*(1.-smoothstep(.82,.99,v));
  visible *= 1.-smoothstep(.55,.92,blink);
  // A downcast eye comes under the shade of the following lid.
  visible *= 1.-smoothstep(.26,.66,travel.y)*(.37+.44*(1.-smoothstep(.03,.53,v)));
  vec2 sky = (reflection-vec2(.14,-.22))*vec2(1.58,4.25);
  vec3 fill = vec3(.043,.054,.075)*exp2(-dot(sky,sky))*key;

  if (sideLit) {
    pin *= vec3(.95,.88,.79);
    sheen *= .56+.4*core;
    fill *= .61;
  }
#ifndef RECEIVER
  fill += optics.z*vec3(.046,.049,.053)*exp2(-.53*dot(sky,sky));
#endif
  eye += (max(pin,sheen)+.14*min(pin,sheen)+fill)*visible;
  // A wet line runs along the edge of the lower lid, fixed to the
  // canthus. It fades as the lids come together.
  float water = 19.*(v-.91);
  eye += vec3(.17,.145,.126)*exp2(-water*water-2.1*(p.x-.71)*(p.x-.71))*(1.-blink);
  float mask = smoothstep(.055,.48,aperture);
  float border = mask*smoothstep(.0,.075,v)*(1.-smoothstep(.92,1.,v));
  float oldIris = (1.-smoothstep(.96,1.14,length(p)))*mask;
  float lidShadow = .68+.32*smoothstep(.0,.16,min(v,1.-v));
  return mix(original,eye*lidShadow*(1.-.57*blink),max(oldIris,border));
}
`;
