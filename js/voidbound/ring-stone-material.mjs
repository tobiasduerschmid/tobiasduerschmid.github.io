import { asteroidShape, folded } from './asteroid.mjs';
import { filmDetail } from './film-detail.mjs';

// The stone atlas and the surface seen on the flights of both the buoy and
// the ship. Each flight supplies the light and keeps its own rim exposure.
const across = 4, down = 3;
export const cell = 384;
/** From this one on they are pieces that broke off not long ago. */
export const freshFrom = 8;
export const kinds = across*down;

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

// Every kind of stone once, on a sheet: the ball folded open to a square. The left half has
// the slope and how open a place lies to the sky, the right one the colour and the radius.
const stoneShader = `${head}
out vec4 color;
${asteroidShape}
${folded}
void main() {
  ivec2 place = ivec2(gl_FragCoord.xy)/${cell};
  float number = float(place.y*${across}+place.x%${across}), rock = 22000.+64.*(number+1.), fresh = step(${freshFrom}.,number);
  vec3 d = openBall((fract(gl_FragCoord.xy/${cell}.)*2.-1.)/inner);
  float pixel = ${(2/cell).toFixed(5)}, e = 1.2*pixel;
  vec3 here = rockSurface(d,rock,fresh,pixel);
  if (place.x < ${across}) {
    vec3 u = normalize(abs(d.y) < .9 ? cross(d,vec3(0.,1.,0.)) : cross(d,vec3(1.,0.,0.))), v = cross(d,u);
    float du = rockSurface(normalize(d+e*u),rock,fresh,pixel).x-here.x, dv = rockSurface(normalize(d+e*v),rock,fresh,pixel).x-here.x;
    vec3 n = normalize(d-1.25*(u*du+v*dv)/(e*here.x));
    color = vec4(n*.5+.5,(1.-.6*here.z)*(.72+.28*clamp(4.*(here.x-.75),-1.,1.)));
    return;
  }
  // Dark old rock, pale dust in its hollows, and frost on the sides that broke off.
  float patchy = rockNoise(d*2.3+rock*.01), fleck = rockNoise(d*23.+rock*.02), fine = rockNoise(d*61.+rock*.03);
  vec3 old = mix(vec3(.24,.20,.17),vec3(.47,.41,.35),patchy)*(.62+.45*fleck+.35*fine);
  vec3 bare = mix(vec3(.50,.47,.44),vec3(.74,.72,.70),fleck)*(.75+.4*fine);
  float bright = here.y*mix(.30,.75,fresh);
  vec3 ground = mix(mix(old,vec3(.60,.52,.43),.7*smoothstep(.25,.9,here.z)*(1.-fresh)),bare,bright);
#ifdef FILM_DETAIL
  // Narrow mineral seams and the frost at their margins turn with the
  // stone. Their light is averaged by the atlas as soon as it recedes.
  float vein = abs(rockNoise(d*9.5+rock*.12)+.18*(fleck-.5)-.52);
  float frost = (1.-smoothstep(.018,.071,vein))*(.22+.70*fine);
  float split = (1.-smoothstep(.008,.040,vein))*(.63-.42*fine);
  ground *= (1.-split)*(1.+.66*(fine-.5));
  ground += vec3(.12,.16,.22)*frost*(.38+.62*here.y);
#endif
  color = vec4(ground,here.x/1.7);
}`;
export const stonePicture = 'ring-stones';
export const stonePlate = (gl, compile) => {
  const size = [2*across*cell, down*cell];
  return { name:stonePicture, painter:{ background:compile(gl, stoneShader) }, size, corner:[0, 0], unit:size.map(v => 1/v), repeat:true };
};

export const atlas = `
uniform sampler2D stones;
${folded}
vec2 onSheet(vec3 d, float kind) {
  return (foldBall(d)*inner*.5+.5+vec2(mod(kind,${across}.),floor(kind/${across}.)))/vec2(${2*across}.,${down}.);
}`;

const inSun = `  float facing = clamp(dot(normalize(mix(n,round,.55)),view),0.,1.), behind = smoothstep(-.1,.9,-dot(view,starWay));
  float rim = pow(1.-max(facing,min(.5,.7*fwidth(facing))),3.)*behind*(.10+.90*smoothstep(-.15,.55,dot(mix(n,round,.4),starWay)));
  vec3 rgb = tone.rgb*tint*(vec3(3.3,2.25,1.30)*lit*light+night)+vec3(1.,.66,.34)*rim*1.35*light*(.35+.65*relief.w);
`;
const inShadow = `  float facing = clamp(dot(normalize(mix(n,round,.88)),view),0.,1.), behind = smoothstep(-.1,.9,-dot(view,starWay));
  float rim = pow(1.-max(facing,min(.5,.7*fwidth(facing))),2.1)*behind*smoothstep(.0,.6,dot(round,starWay));
  vec3 rgb = tone.rgb*tint*(vec3(3.3,2.25,1.30)*lit*light+night)+vec3(1.,.66,.34)*light*(rim*3.4+.30*smoothstep(.12,.5,pixel)); // the smallest are only a glint of dust
`;

export const stoneFragment = (ringLight, { backlit = false } = {}) => `${head}
${backlit ? 'centroid ' : ''}in vec3 stone;
${backlit ? 'centroid ' : ''}in vec3 point;
flat in float kind;
flat in vec3 tint;
flat in mat3 turned;
uniform vec3 from;
uniform float time;
uniform sampler2D crustBlocks;
out vec4 color;
${atlas}
${ringLight}
${filmDetail}
#ifdef FILM_DETAIL
// Trace a short line towards the star against the radius on the opposite
// half of the atlas. A crater lip can hide part of the broad stellar disc.
float stoneShadow(vec3 foot, float pixel, float lod) {
  vec3 ray = starWay*turned;
  float visible = 1., reach = max(.021,1.8*pixel);
  int count = filmDetail() > 1. ? 5 : 3;
  for (int i=0;i<count;i++) {
    vec3 probe = foot+ray*reach;
    float radius = 1.7*textureLod(stones,onSheet(normalize(probe),kind)+vec2(.5,0.),lod).a;
    float clears = length(probe)-radius;
    visible = min(visible,smoothstep(-.22*reach-.005,.09*reach,clears));
    reach *= 1.85;
  }
  return visible;
}
#endif
void main() {
  float light = starAt(point)*passing(point);
  vec3 d = normalize(stone), view = normalize(from-point);
  vec3 dx = dFdx(stone), dy = dFdy(stone);
  float pixel = clamp(.6*length(fwidth(d)),.0005,.5);
  vec2 at = onSheet(d,kind);
  float coarser = log2(max(1.,pixel*${(cell/2).toFixed(1)}));
  vec4 relief = textureLod(stones,at,coarser), tone = textureLod(stones,at+vec2(.5,0.),coarser);
  vec3 n = relief.xyz*2.-1.;
  // Grain that the sheet is too coarse for, on the side of a cube that it lies on.
  if (pixel < .012) {
    vec3 side = abs(d);
    vec2 st = side.x > side.y && side.x > side.z ? stone.yz : side.y > side.z ? stone.zx : stone.xy;
    vec2 sx = side.x > side.y && side.x > side.z ? dx.yz : side.y > side.z ? dx.zx : dx.xy, sy = side.x > side.y && side.x > side.z ? dy.yz : side.y > side.z ? dy.zx : dy.xy;
    float grain = textureGrad(crustBlocks,st*.7,sx*.7,sy*.7).w, more = textureGrad(crustBlocks,st*2.3,sx*2.3,sy*2.3).w;
    float shown = smoothstep(.012,.004,pixel);
    tone.rgb *= mix(1.,.45+.65*grain+.45*more,shown);
    n += shown*.55*vec3(grain-.5,more-.5,.5*(grain-more));
  }
  n = normalize(turned*n);
  vec3 round = turned*d;
  float day = mix(dot(n,starWay),dot(round,starWay),.2);
  float lit = smoothstep(-.12,.42,day)*(.25+.75*max(0.,day))*smoothstep(-.30,.12,dot(round,starWay));
  float open = relief.w*relief.w, inRing = smoothstep(.12,.02,abs(point.y));
  // The ring throws the light back at it, and the lava far below glows.
  float away = length(point), lower = max(0.,dot(n,-point/away));
  vec3 night = open*(vec3(.30,.185,.095)*inRing*(.55-.45*n.y*sign(point.y+.0001))*light+vec3(.010,.014,.026)*(.6+.4*n.y)
    +vec3(1.5,.27,.040)*(.06+.94*lower)*exp(-3.6*(away-1.)));
#ifdef FILM_DETAIL
  float resolved = 1.-smoothstep(.016,.097,pixel);
  if (filmDetail() > 0. && resolved > 0.) {
    if (lit*light > 0.) lit *= mix(1.,stoneShadow(d*tone.a*1.7,pixel,coarser),.76*resolved);
    // The bright lanes below light the underside and the lava warms the
    // inward face. Exposed ledges catch a colder return from the sky.
    float under = smoothstep(-.38,.88,-n.y*sign(point.y+.0001));
    float inward = smoothstep(.12,.84,lower);
    vec3 reflected = vec3(.34,.235,.114)*inRing*light*under;
    reflected += vec3(.21,.031,.006)*inward*exp(-1.75*(away-1.));
    reflected += vec3(.024,.037,.064)*(.46+.54*n.y);
    night += reflected*resolved*open;
  }
#endif
  // Dust and frost on its edge catch the light from behind.
${backlit ? inShadow : inSun}
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && resolved > 0.) {
    float polished = pow(max(0.,dot(reflect(-starWay,n),view)),13.);
    float flank = smoothstep(-.28,.49,day)*pow(1.-facing,2.5)*behind;
    vec3 frost = vec3(.49,.40,.28)*flank+vec3(.65,.59,.50)*polished*lit;
    rgb += frost*light*resolved*open;
    // A bright edge can cross the whole field of a near rock in a frame.
    // Roll the brightest highlights off smoothly before the film exposure.
    float bright = dot(rgb,vec3(.30,.61,.09));
    float excess = max(0.,bright-.18);
    rgb *= 1.-resolved*excess*excess/max(.0001,bright*(.82+excess));
  }
#endif
  color = vec4(1.-exp(-1.32*rgb),${backlit ? '0.' : '1.'});
}`;
