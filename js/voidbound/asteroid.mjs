import { filmDetail } from './film-detail.mjs';

// A small asteroid, and the pieces it breaks into. The same function gives the
// outline of the mesh and, pixel by pixel, the relief on it: a lump of rock
// with broken sides, old craters, pits and grain. All of it follows from one
// number, so that a rock looks the same at every visit.

// Directions spread over the ball, each with a number of its own. Every rock
// takes its broken sides and its craters from another place in this list.
const marks = Array.from({ length:32 }, (_, i) => {
  const chance = n => { const v = Math.sin(i*127.1+n*311.7)*43758.5453; return v-Math.floor(v); };
  const z = 1-2*(i+chance(1))/32, a = 2.39996*i+1.3*chance(2), r = Math.sqrt(1-z*z);
  return [r*Math.cos(a), r*Math.sin(a), z, chance(3)];
}).sort((a,b) => a[3]-b[3]);
const mixed = marks.map((mark,i) => [...mark.slice(0,3), marks[(7*i+3)%32][3]]);

export const asteroidShape = `
const vec4 marks[32] = vec4[](${mixed.map(m => `vec4(${m.map(v => v.toFixed(4)).join(',')})`).join(',')});
float rockChance(uint n) {
  n ^= n >> 16; n *= 0x7feb352du; n ^= n >> 15; n *= 0x846ca68bu; n ^= n >> 16;
  return float(n)*(1./4294967296.);
}
vec4 rockMark(float id, int i) { return marks[(int(id)/64*5+i)&31]; }
vec3 rockWay(float id, int i) { return rockMark(id,i).xyz; }
float rockNoise(vec3 p) {
  vec3 c = floor(p), f = p-c;
  f = f*f*(3.-2.*f);
  uvec3 q = uvec3(ivec3(c)+4096);
  uvec4 h = q.x*1597334677u+q.y*3812015801u+uvec4(0u,1597334677u,3812015801u,1114383182u);
  uvec4 lower = h+q.z*2798796415u, upper = lower+2798796415u;
  lower ^= lower >> 15; lower *= 2246822519u; lower ^= lower >> 13;
  upper ^= upper >> 15; upper *= 2246822519u; upper ^= upper >> 13;
  vec4 n = mix(vec4(lower),vec4(upper),f.z)*(1./4294967296.);
  vec2 row = mix(n.xz,n.yw,f.x);
  return mix(row.x,row.y,f.y);
}
// The distance of the surface from the middle in the direction D, then how far
// it is a broken side and how deep it lies in a hollow. FRESH is 1 for a
// piece that has just broken off. A pixel covers PIXEL of the unit sphere.
// Relief that it cannot show is left out.
vec3 rockSurface(vec3 d, float id, float fresh, float pixel) {
  vec3 shift = vec3(id*.013,id*.029,id*.007);
  vec3 squash = vec3(1.,.74+.2*rockWay(id,40).x*.5,.80+.2*rockWay(id,41).y*.5);
  float r = 1./length(d/squash);
  float lumps = rockNoise(d*1.55+shift)-.5;
  r *= 1.+.52*lumps+.24*(rockNoise(d*3.4+shift.yzx)-.5);
  // Sides that broke off long ago. Their edges have worn round.
  float broken = 0., worn = mix(.055,.012,fresh);
  int sides = fresh > .5 ? 7 : 4;
  // The same unevenness runs along all edges and rims.
  float uneven = rockNoise(d*5.+shift)-.5;
  for (int i=0;i<sides;i++) {
    vec3 way = rockWay(id,i);
    float facing = dot(d,way);
    if (facing < .2) continue;
    float cut = (mix(.70,.45,fresh)+.11*rockWay(id,i+20).x+.05*uneven)/facing;
    if (r < cut-worn) continue;
    float deeper = clamp(.5+.5*(r-cut)/worn,0.,1.);
    r = mix(r,cut,deeper)-worn*deeper*(1.-deeper)*.5;
    broken = max(broken,deeper);
  }
  // Craters: a bowl with a low, broken rim. A fresh piece has none.
  float hollow = 0.;
  if (fresh < .5) for (int i=0;i<9;i++) {
    vec4 mark = rockMark(id,i+10);
    float wide = .13+.42*mark.w*mark.w;
    float away = length(d-mark.xyz)/wide;
    if (away > 1.7 || wide < 1.5*pixel) continue;
    away += .22*uneven;
    float bowl = 1.-smoothstep(.0,1.,away);
    float rim = exp2(-26.*(away-1.)*(away-1.));
    r += wide*(.12*rim-.34*bowl);
    hollow = max(hollow,bowl);
  }
  // Finer and finer: knobs, pits, grain.
  float size = .09, wave = 7.;
  for (int i=0;i<4;i++) {
    float shown = 1.-smoothstep(.22,.55,pixel*wave);
    if (shown <= 0.) break;
    float n = rockNoise(d*wave+shift.yxz*float(i+1));
    // Pits cut in from above, the grain on a broken side is sharper.
    float pits = i == 1 ? -.75*smoothstep(.62,.85,n) : 0.;
    r += shown*size*mix(1.,1.5,broken*fresh)*(n-.5+pits);
    size *= .47; wave *= 2.15;
  }
  return vec3(r,broken,hollow);
}
`;

// A cube with GRID squares along an edge, blown up to a ball.
export const ballMesh = `
vec3 onBall(int vertex, int grid) {
  int square = vertex/6, side = square/(grid*grid), cell = square%(grid*grid);
  ivec2 corner[] = ivec2[6](ivec2(0),ivec2(1,0),ivec2(1),ivec2(0),ivec2(1),ivec2(0,1));
  vec2 q = vec2(ivec2(cell%grid,cell/grid)+corner[vertex%6])/float(grid)*2.-1.;
  q = tan(q*.78539816);
  float way = side%2 == 0 ? 1. : -1.;
  vec3 p = side < 2 ? vec3(way,q) : side < 4 ? vec3(q.x,way,q.y) : vec3(q,way);
  return normalize(p);
}`;

// Needs asteroidShape, hullStrike, jumpCamera and randomAt.
export const asteroidVertex = `
uniform ivec2 mesh;
out vec3 stone;
out vec3 point;
flat out float rock;
flat out float fresh;
flat out float heat;
flat out float place;
flat out mat3 toEye;

${ballMesh}

void main() {
  int number = gl_InstanceID+mesh.y;
  float id = 22000.+64.*float(number), seconds = sinceHit(time);
  bool approach = number < drifting, collision = number == 0;
  float birth = .015*randomAt(id);
  // The draw pass keeps the incoming rock through the exact contact
  // frame. Fragments each have their own release time after contact.
  if (!approach && seconds <= birth) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  // The one that hits is compact, with a ring of old craters.
  rock = collision ? 22320. : id;
  fresh = approach ? 0. : 1.;
  place = float(number-1);
  float weight = pow(randomAt(id+8.),2.);
  float size = collision ? rockRadius : approach ? 5.5+14.*weight : 4.5+13.*weight;
  // It turns about one axis for ever, a large one slowly.
  vec3 axis = rockWay(id,80);
  float turning = collision ? 1.3 : approach ? .3+1.1*randomAt(id+13.) : .8+3.2*randomAt(id+13.)/(.5+weight);
  float angle = 6.2831853*randomAt(id+12.)+seconds*turning;
  vec3 at = approach ? incomingAt(id,time,collision)
    : reboundAt(rockCentre,id,seconds-birth,(70.+230.*randomAt(id+10.))*(1.-.55*weight));
  vec3 middle = freeEye(vec3(0.),time);
  mat3 keel = mat3(freeEye(vec3(1.,0.,0.),time)-middle,freeEye(vec3(0.,1.,0.),time)-middle,freeEye(vec3(0.,0.,1.),time)-middle);
  toEye = keel*mat3(turnedBy(vec3(1.,0.,0.),axis*angle),turnedBy(vec3(0.,1.,0.),axis*angle),turnedBy(vec3(0.,0.,1.),axis*angle));
  vec3 d = onBall(gl_VertexID,mesh.x);
  stone = d*rockSurface(d,rock,fresh,1.6/float(mesh.x)).x;
  point = freeEye(at,time)+toEye*stone*size;
  heat = approach ? 0. : .22*exp(-5.6*(seconds-birth));
  gl_Position = jumpClip(point);
}`;

// What a rock shows at a place D of its ball: which way the ground faces there,
// how open it lies to the sky, its colour, and whether a side broke off.
export const asteroidGround = `
void rockGround(vec3 d, float rock, float fresh, float pixel, out vec4 relief, out vec4 tone) {
  float e = max(.004,.7*pixel);
  vec3 u = normalize(abs(d.y) < .9 ? cross(d,vec3(0.,1.,0.)) : cross(d,vec3(1.,0.,0.))), v = cross(d,u);
  vec3 here = rockSurface(d,rock,fresh,pixel);
  float du = rockSurface(normalize(d+e*u),rock,fresh,pixel).x-here.x;
  float dv = rockSurface(normalize(d+e*v),rock,fresh,pixel).x-here.x;
  relief = vec4(normalize(d-(u*du+v*dv)/(e*here.x)),(1.-.55*here.z)*(.75+.25*clamp(4.*(here.x-.75),-1.,1.)));
  // Dark old rock, pale dust that has settled in the hollows, and bright
  // breaks where a side came off lately.
  float patchy = rockNoise(d*2.3+rock*.01), fleck = rockNoise(d*19.+rock*.02);
  vec3 old = mix(vec3(.30,.255,.22),vec3(.45,.40,.35),patchy)*(.72+.56*fleck);
  vec3 dust = vec3(.60,.53,.45);
  vec3 bare = mix(vec3(.62,.60,.57),vec3(.83,.80,.75),fleck);
  float settled = smoothstep(.25,.9,here.z)*(1.-fresh)*.75;
  float bright = here.y*mix(.42*step(.45,rockChance(uint(rock)+5u)),1.,fresh)+.35*fresh*(1.-here.y);
  vec3 ground = mix(mix(old,dust,settled),bare,bright);
  tone = vec4(ground,here.y);
}
`;

// A drifting rock is worked out once, on a sheet: the ball folded open to a
// square, the relief in the left half and the colours in the right. MARGIN
// goes round every square, for the coarser copies of the sheet.
export const sheet = { across:6, cell:192, margin:4 };
/** Finds a place of the ball on the sheet. */
export const folded = `
const float across = ${sheet.across}.;
vec2 foldBall(vec3 d) {
  vec2 q = d.xy/(abs(d.x)+abs(d.y)+abs(d.z));
  vec2 way = vec2(q.x < 0. ? -1. : 1.,q.y < 0. ? -1. : 1.);
  return d.z < 0. ? (1.-abs(q.yx))*way : q;
}
vec3 openBall(vec2 q) {
  // Past an edge the ball goes on at the mirrored place of the same edge.
  if (abs(q.x) > 1.) q = vec2(sign(q.x)*2.-q.x,-q.y);
  if (abs(q.y) > 1.) q = vec2(-q.x,sign(q.y)*2.-q.y);
  float z = 1.-abs(q.x)-abs(q.y);
  vec2 way = vec2(q.x < 0. ? -1. : 1.,q.y < 0. ? -1. : 1.);
  return normalize(vec3(z < 0. ? (1.-abs(q.yx))*way : q,z));
}
const float inner = ${(1-2*sheet.margin/sheet.cell).toFixed(5)};
`;
/** Draws one square of the sheet. */
export const sheetFragment = `
in vec2 uv;
uniform vec2 rock;
uniform float part;
out vec4 color;
${folded}
${asteroidGround}
void main() {
  vec4 relief, tone;
  rockGround(openBall((uv*2.-1.)/inner),rock.x,rock.y,${(2.5/sheet.cell).toFixed(5)},relief,tone);
  color = part < .5 ? vec4(relief.xyz*.5+.5,relief.w) : tone;
}`;

// DRAWN is a constant of the program: the rock that hits is worked out pixel by
// pixel, the others are read from the sheet.
export const asteroidFragment = `
${filmDetail}
in vec3 stone;
in vec3 point;
flat in float rock;
flat in float fresh;
flat in float heat;
flat in float place;
flat in mat3 toEye;
uniform sampler2D light;
out vec4 color;
${folded}
${asteroidGround}

void main() {
  // The rocks drift in normal space. The passage hides them until its edge
  // has drawn past.
  vec2 seen = point.xy/point.z*vec2(1.,-1.)*1470.+vec2(836.,470.5);
  if (length((seen-riftCenter)/vec2(1.,.82)) < warpRadius(time)) discard;
  vec3 d = normalize(stone);
  // At the edge of the ball a pixel covers far more of it than in the middle.
  float pixel = clamp(.6*length(fwidth(d)),.002,.5);
  vec4 relief, tone;
  if (drawn) rockGround(d,rock,fresh,pixel,relief,tone);
  else {
    vec2 at = (foldBall(d)*inner*.5+.5+vec2(mod(place,across),floor(place/across)))/across*vec2(.5,1.);
    float coarser = log2(max(1.,pixel*${(sheet.cell/2).toFixed(1)}));
    relief = textureLod(light,at,coarser);
    relief.xyz = relief.xyz*2.-1.;
    tone = textureLod(light,at+vec2(.5,0.),coarser);
  }
  vec3 n = normalize(toEye*relief.xyz);
  vec3 round = toEye*d;
  vec3 star = normalize(vec3((riftCenter-vec2(836.,470.5))*vec2(1.,-1.),1470.));
  // The star stands almost behind them, so in truth only a hair of light would
  // show. Let it stand a little nearer on its own side, for a crescent that
  // tells where the light comes from.
  vec3 along = normalize(point), aside = star-dot(star,along)*along;
  float off = length(aside);
  star = normalize(sqrt(1.-.66*.66)*along+max(.66,off)*aside/max(off,.001));
  // The grain is lit a little past the edge of night, as on real rough ground.
  float smoothDay = dot(round,star), day = mix(dot(n,star),smoothDay,.3);
  float lit = smoothstep(-.28,.42,day)*(.26+.74*max(0.,day))*smoothstep(-.42,.16,smoothDay);
#ifdef FILM_DETAIL
  if (drawn && filmDetail() > 0.) {
    // On the approaching rock the old crater rims cast shadows across the
    // powder in the hollows. Trace only towards the star, in the coordinates
    // of this tumbling rock, against the same surface that made its outline.
    float visible = 1.-smoothstep(.020,.070,pixel);
    if (visible > 0. && lit > .001) {
      vec3 sun = transpose(toEye)*star;
      float clear_ = 1.;
      for (int i=0; i<3; ++i) {
        float reach = .08*exp2(float(i));
        vec3 p = stone+reach*sun;
        float far = length(p);
        float height = rockSurface(p/far,rock,fresh,max(pixel,.014)).x;
        clear_ = min(clear_,smoothstep(-.22,.035,(far-height)/reach));
      }
      lit *= mix(1.,.24+.76*clear_,visible);
    }
    float veins = rockNoise(d*12.+vec3(18.,6.,34.))-.5;
    float crystals = rockNoise(d*38.+veins*2.);
    float pits = 1.-smoothstep(.021,.14,abs(veins+.04*(crystals-.5)));
    float fine = 1.-smoothstep(.007,.025,pixel);
    tone.rgb *= 1.+visible*(.34*veins+.13-.32*pits)+fine*.54*(crystals-.5);
    // A little cold reflected light along a fresh fracture picks it out
    // against the dark, without another flash as the rock meets the ship.
    tone.rgb += vec3(.045,.067,.105)*visible*tone.a*(1.-pits);
  }
#endif
  // By night it has the glow of the nebula from above on the left, and what
  // the hull beside it throws back. Hollows see less of both.
  float open = relief.w;
  float sky = max(0.,.18+.82*dot(n,normalize(vec3(-.45,.62,-.64))));
  float hull = max(0.,dot(n,normalize(vec3(-.88,-.08,-.46))));
  vec3 night = open*(vec3(.20,.27,.40)*sky*sky+vec3(.20,.115,.060)*hull+vec3(.036,.042,.056)+vec3(.13,.095,.065)*max(0.,.3+.7*dot(n,star)));
  color = vec4(tone.rgb*(vec3(3.3,2.6,1.85)*lit+2.2*night)+heat*tone.w*vec3(1.,.32,.062),1.);
}`;
