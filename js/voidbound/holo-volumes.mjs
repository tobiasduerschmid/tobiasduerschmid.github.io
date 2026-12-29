import { starSize } from './cathedral-shape.mjs';
import { bodies, frames } from './holo-model.mjs';

// The tracks and the points in the broken world's ring are drawn after
// the planet. Let them pass through the same shadow and behind the same
// disc. A trace of the far side remains visible through the projection.
export const ringShadow = `
#ifdef FILM_DETAIL
float ringLight(vec3 at) {
  vec3 centre = frames[4][3].xyz;
  vec3 p = (at-centre)/${bodies[2].size.toFixed(4)};
  vec3 toEye = normalize(eye-at), toStar = normalize(-at);
  float hidden = length(p+toEye*max(0.,-dot(p,toEye)));
  float eclipse = length(p+toStar*max(0.,-dot(p,toStar)));
  return (.08+.92*smoothstep(.94,1.03,hidden))*(.32+.68*smoothstep(.82,1.22,eclipse));
}
#endif
`;

// The globes and the scanner wave already have an exact ray for each
// pixel. Work along that ray, in units of the radius of each body.
export const hologramVolumes = `
#ifdef FILM_DETAIL
uniform mat4 frames[${frames}];

// Length through a luminous shell, relative to its longest chord.
float column(float impact, float r, float width) {
  float inner = r*r-impact*impact, span = width*(2.*r+width);
  return (sqrt(max(0.,inner+span))-sqrt(max(0.,inner)))/sqrt(max(1.e-8,span));
}

// The same advancing wave. Most of its light is in the thin front,
// with a much fainter blue wake on the near and far sides.
vec3 pulseFront(float b, float r, float px) {
  float band = min(.44*r,.004+1.1*px);
  float thin = column(b,r-.5*band,band);
  float soft = column(b,r,.026+.7*px);
  float lip = exp(-abs(r-b)/(.0016+px));
  vec3 beam = vec3(.13,.67,1.)*(.21*thin+.105*soft);
  beam += vec3(.55,.98,1.)*(.33*lip+.14*thin*thin);
  return beam*wave.y*2.1/(1.+1.1*r);
}

// The photosphere, hot material between its cells, and a translucent
// corona. The core and the map of the shell have separate rotations.
vec4 stellarBody(vec3 nearRay, vec3 way, float b, float pixel, float strength) {
  const float radius = ${starSize.toFixed(5)};
  float face = 1.-smoothstep(radius-pixel,radius+pixel,b);
  float depth = sqrt(max(0.,radius*radius-b*b));
  float rim = column(b,radius,.027);
  vec3 sun = vec3(1.,.33,.036)*(.23*exp(-max(b-radius,0.)/.13)+rim*.51);
  if (b < radius+pixel) {
    vec3 n = (nearRay-depth*way)/radius, q = turned(n,.1*seconds);
    vec3 wind = vec3(clouds(q*2.6+3.),clouds(q*2.6+19.),clouds(q*2.6+41.))-.5;
    vec3 eddy = q*4.2+2.6*wind+vec3(0.,.06*seconds,0.);
    float field = clouds(eddy)-.5;
    float folds = 1.-2.*abs(field);
    float heat = .9*clouds(q*2.2+1.5*wind+11.)+.55*folds*folds*folds;
    float cell = cloud(eddy*5.6)+.31*cloud(eddy*12.3)-.65;
    float rope = exp2(-50.*abs(field+.071*cell));
    vec3 fire = mix(vec3(.21,.012,.002),vec3(.89,.24,.021),smoothstep(.33,.69,heat+.31*cell));
    fire += vec3(.91,.63,.16)*(smoothstep(.6,.95,heat)+.87*rope);
    fire *= (.65+.42*depth/radius)*(.86+.17*engraved(n.y*22.,.5));
    sun = mix(sun,fire,face);
  }
  // Faint radial filaments in the space between the core and the moving girders.
  if (b > radius-.02 && b < 1.08) {
    vec3 dir = turned(nearRay/b,.1*seconds);
    float field = cloud(dir*36.+b*.83)+.55*cloud(dir*81.+b*3.);
    float plume = smoothstep(.56,1.26,field)*exp2(-9.*max(0.,b-radius));
    sun += vec3(1.,.48,.088)*(.022+.59*plume)*smoothstep(radius-.02,radius+.04,b)
        *(1.-smoothstep(.92,1.07,b));
  }
  sun += vec3(1.,.51,.09)*(.073*column(b,1.,.022)+.074*exp2(-14.*abs(b-1.)));
  strength *= starlight()*(.06+.94*pow(1.-shut,2.2));
  return vec4(sun*strength,.65*face);
}

// Two separate heights, the ocean and the cloud tops. The green light
// is scattered more strongly along the long path through the air.
vec3 greenWorld(vec3 n, vec3 above, vec3 way, float day, float pixel) {
  vec3 q = turned(above,.156*seconds);
  vec3 s = q*vec3(2.2,4.6,2.2);
  vec3 flow = s+1.7*clouds(s*.7+4.)-vec3(.03*seconds,0.,0.);
  float cover = clouds(flow)+.05*sin(9.*q.y);
  vec3 drift = q*vec3(15.,34.,15.)+vec3(2.1,1.6,.7)*clouds(flow*1.9);
  float billow = cloud(drift)-.5;
  float lace = (cloud(drift*2.6+1.7*billow)-.5)*(1.-smoothstep(.015,.045,pixel));
  float cumulus = smoothstep(.41,.75,cover+.28*billow+.14*lace);
  float cloudEdge = smoothstep(.51,.86,cover+.29*billow+.28*lace);
  float rows = engraved(q.y*44.,.18+.78*cumulus);
  vec3 water = turned(n,.156*seconds);
  float current = clouds(water*vec3(5.,11.,5.)+2.8);
  vec3 sea = mix(vec3(.001,.016,.038),vec3(.006,.29,.132),smoothstep(.3,.7,current));
  float sparkle = pow(max(0.,dot(reflect(way,n),normalize(-ball.xyz))),14.);
  vec3 colour = sea*(.47+.68*day)*(1.-.43*cover)+vec3(.38,.83,.62)*sparkle*.48;
  colour += vec3(.11,.72,.38)*(.034+.08*rows);
  colour += (vec3(.13,.83,.49)*cumulus*(.42+.55*rows)+vec3(.58,1.,.81)*cloudEdge*.66)*(.33+.84*day);
  return colour;
}

// An oblique shadow of the actual ring on the broken world, including
// the gap between the two groups of tracks.
float trackShade(vec3 n) {
  vec3 axis = frames[4][1].xyz, sun = normalize(-ball.xyz);
  float slope = dot(sun,axis);
  if (abs(slope) < .012) return 1.;
  float through = -dot(n,axis)/slope;
  float r = length(n+through*sun);
  float band = smoothstep(1.29,1.42,r)*(1.-smoothstep(2.20,2.31,r));
  band *= smoothstep(.02,.08,abs(1.92-r));
  return 1.-.68*band*smoothstep(.0,.2,through);
}

vec3 brokenWorld(vec3 n, float day, float pixel) {
  vec3 q = turned(n,.24*seconds);
  float crust = clouds(q*3.1+2.)-.5, field = clouds(q*6.3+9.)-.5;
  float rubble = clouds(q*21.+field*2.)-.5;
  float split = min(abs(crust+.037*rubble),1.42*abs(field+.039*rubble));
  float molten = exp2(-split/(.009+.38*pixel));
  float rock = smoothstep(.12,.50,.24+crust+.49*rubble);
  float ash = .36+.67*rock+.24*engraved(q.y*30.,.4);
  vec3 stone = vec3(.26,.039,.016)*ash*(.21+.93*day)*trackShade(n);
  vec3 lava = vec3(.49,.060,.006)*exp2(-22.*split)+vec3(1.51,.63,.11)*molten;
  return stone+lava*(.78+.85*rubble);
}

vec4 projectedBody(vec3 nearRay, vec3 way, float b, float pixel, float strength, float edge) {
  strength *= 1.-smoothstep(1.24,1.65,b);
  if (which == 0) return stellarBody(nearRay,way,b,pixel,strength);
  bool green = which == 1;
  float depth = sqrt(max(0.,1.-b*b));
  vec3 n = nearRay-depth*way;
  float lit = dot(n,normalize(-ball.xyz)), day = smoothstep(-.87,.56,lit);
  vec3 tint = green ? vec3(.07,.91,.45) : vec3(1.,.241,.032);
  vec3 edgeLight = green ? vec3(.47,1.,.78) : vec3(1.15,.74,.28);
  float air = column(b,1.,.032);
  float skin = exp2(-23.*abs(b-1.))+.34*exp2(-8.*abs(b-1.));
  vec3 sum = (tint*(.41*air+.26*skin)+edgeLight*.44*skin*skin)*(.40+.67*day);
  if (b < 1.+pixel) {
    float top = 1.024;
    vec3 above = (nearRay-sqrt(max(0.,top*top-b*b))*way)/top;
    vec3 surface = green ? greenWorld(n,above,way,day,pixel) : brokenWorld(n,day,pixel);
    sum += surface*edge;
  }
  return vec4(sum*strength*litBy(),.84*edge);
}
#endif
`;
