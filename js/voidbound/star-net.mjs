import { starSize } from './shell-grid.mjs';

// The shell around the star as one round net of mirrors, all of one size and each larger than Earth: the core for everybody who draws it. COMPLETE, see `netShape` and `netLook`.
//
// The ball is an icosahedron whose twenty faces are divided 55 times each way. Of its triangles every second one holds a flat mirror that never moves. In the others hangs a plate on one
// side of its mesh. It leans inwards by LEAN, `net.open` at rest and `net.shut` in a dim, and `leanAt` tells the angle between. Nothing of it is geometry: a ray goes from mesh to mesh
// and asks each for its plate, and where a mesh is smaller than a few pixels it gets the exact mean of that, counted once by the same code (`createNetMeans`).
//
// How to use it: a fragment shader for the whole frame puts in `netShape`, then its own `vec3 night(vec3 ray, float blur)`, the light of the sky from a direction, BLUR in mip levels,
// then `netLook`. After that `vec3 netBall(vec3 eye, float over, vec3 ray, vec3 behind, vec4 sun, out float covers)` gives what a ray sees, ready for the screen: EYE is the place of the
// eye counted from the top of the ball (`top`, so EYE = place-top, in radii of the ball, the star in its middle has `starSize`), OVER = dot(place,place)-1, BEHIND what lies behind the ball, already
// developed, and SUN the picture of the star for this ray: its developed light, and 1 in alpha where it covers. COVERS says how much of the pixel the ball fills.
// Uniforms: `means` (createNetMeans(...).give), `lean`, `pixelAt` (the width of a pixel at distance 1), `bend` (1; see net-flight.mjs), `burns` (light along the girders, .3 from afar), `bloom` (light that
// spills out of the openings, 1), `keen` (0; 1 shows the far side through the openings plate by plate, for very long lenses), `calm` (0; for an eye inside, how much the far plates sink into the dusk behind those near us). net-flight.mjs is a painter that does all this.
//
// The frame: the star in the middle, radius 1, and the axes of `standing`.

/** DIVIDED: how often a side of a face is divided. OPEN and SHUT: how far the plates lean inwards. */
export const net = { divided:55, open:.90, shut:.004 };
/** How far the plates lean while they are SHUT so far, 0 to 1. */
export const leanAt = shut => net.open+(net.shut-net.open)*shut;
/** How a part of the net lies in the ball: right, up and ahead. One face has its middle at UP, and a line of the net runs AHEAD there. */
export const standing = [[0.304035943, 0.044704609, -0.951611078], [-0.761629122, 0.611442757, -0.214613221], [0.572261501, 0.790024843, 0.219948908]];
// Two faces that meet should differ in which of their triangles hold the mirrors that never move, or two of those lie side by side along their border. Around each corner of the ball five
// faces meet, so at least six of the thirty borders cannot have that. This choice puts them where clip 2 looks least. One bit for each face.
const kinds = 367441;
// How many directions and turns of the plates the means are counted for.
const layers = [96, 48, 16];
const f = v => v.toFixed(6), v3 = a => `vec3(${a.map(f).join(',')})`;
const numbersOf = `const float opens = ${f(net.open)}, shuts = ${f(net.shut)};`;
const follow = `// The ways across the three families of lines.
vec2 across_(int k) { return k == 0 ? vec2(0.,1.) : k == 1 ? vec2(-.8660254,-.5) : vec2(.8660254,-.5); }
// The mesh whose plate is drawn apart, if there is one.
vec2 missing = vec2(-9.);
struct Found { float left; float ups; float downs; float best; float t; vec3 m; vec2 id; float s; float beside; float wide; float up; float x; float x2; float best2; float t2; vec3 m2; vec2 id2; float s2; };
vec3 chances(vec2 p) { vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
/** On which of its sides a mesh has its plate: the three take turns, so that no way over the net is unlike another. */
int hinge(vec2 id) { ivec2 c = ivec2(floor(id+.5)); return (c.x-c.y+3000)%3; }
/** Follows a ray from mesh to mesh, from START to END, over at most MOST of them. STILL says which triangles hold the mirrors that never move, 1 for those that point like their face. ONES is what the three numbers of a place add up to. LEAN is how far the plates are open. */
Found follow(vec3 q, vec3 vq, float z, vec3 d, float bends, float start, float end, float ones, float still, float lean, float foot, float grows, int most) {
  Found r; r.left = 1.; r.ups = 0.; r.downs = 0.; r.best = 0.; r.t = 0.; r.m = vec3(0.,0.,1.); r.id = vec2(0.); r.s = 0.; r.beside = 1.; r.wide = 1.; r.up = 1.; r.best2 = 0.; r.t2 = 0.; r.m2 = r.m; r.id2 = r.id; r.s2 = 0.; r.x = 0.; r.x2 = 0.;
  vec2 leans = vec2(sin(lean),cos(lean));
  float t = start, open_ = smoothstep(.02,.25,lean), gap = mix(.0003,.0018,open_); vec3 way = sign(vq), at = q+vq*(t+1e-4), cell = floor(at), safe = mix(vq,vec3(1e-6),lessThan(abs(vq),vec3(1e-6)));
  for (int i=0; i<most; i++) {
    vec3 leaves = (cell+step(0.,way)-q)/safe; float next = min(leaves.x,min(leaves.y,leaves.z));
    float up = cell.x+cell.y+cell.z > ones-1.5 ? 1. : -1.; vec2 id = cell.xy+vec2(up*.25,0.); float sn = up == still ? .003 : leans.x, cs = up == still ? 1. : leans.y; int k = hinge(id);
    float g0 = up > 0. ? q[k]-cell[k] : 1.-q[k]+cell[k], dg = up*vq[k], zt = z+d.z*t+.5*bends*t*t, vz = d.z+bends*t;
    // The plane of its plate: as far in as it is away from its hinge, times the slope.
    float falls = dg*sn+vz*cs, hit = t-((g0+dg*t)*sn+zt*cs)/(abs(falls) < 1e-6 ? 1e-6 : falls), broad = foot+max(0.,hit)*grows, slack = most > 12 ? 1.5*broad : 0.;
    if (hit > max(start-1e-4,t-slack) && hit < min(end+(most > 12 ? .02 : 0.),next)+slack && id != missing) {
      vec3 p = q+vq*hit, b = up > 0. ? p-cell : 1.-p+cell; int j = k == 2 ? 0 : k+1, l = j == 2 ? 0 : j+1;
      float s = b[k]/cs, side = b[j]-b[l], e = .5*(1.-s-abs(side))-gap;
      vec2 n2 = up*across_(k); vec3 slope = vec3(cs*n2,-sn), m = vec3(sn*n2,cs); vec2 lat = up*(across_(j)-across_(l))*.57735; vec3 dd = normalize(vec3(d.xy,vz));
      float dm = dot(dd,m); dm = abs(dm) < 1e-4 ? 1e-4 : dm; vec3 ge = -.5*slope-.8660254*sign(side)*vec3(lat,0.);
      float w1 = max(1e-6,broad*length(ge-m*dot(ge,dd)/dm)), w2 = max(1e-6,broad*length(slope-m*dot(slope,dd)/dm));
      float cover = clamp(.5+e/w1,0.,1.)*clamp(.5+(s-gap)/w2,0.,1.); cover = max(cover,.99*smoothstep(.09,.01,lean)); float got = mix(min(r.left,cover),r.left*cover,open_);
      if (up > 0.) r.ups += got; else r.downs += got;
      if (got > r.best) { r.best2 = r.best; r.t2 = r.t; r.m2 = r.m; r.id2 = r.id; r.s2 = r.s; r.x2 = r.x; r.x = side; r.best = got; r.t = hit; r.m = m; r.id = id; r.s = s; r.beside = e; r.wide = w1; r.up = up; }
      else if (got > r.best2) { r.best2 = got; r.t2 = hit; r.m2 = m; r.id2 = id; r.s2 = s; r.x2 = side; }
      r.left -= got; if (r.left < .008) break;
    }
    t = next; if (t > end) break;
    if (leaves.x <= next) cell.x += way.x; else if (leaves.y <= next) cell.y += way.y; else cell.z += way.z;
  }
  return r;
}`;
const meansFragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv; out vec4 color; uniform float layer;
${numbersOf}
${follow}
void main() {
  bool fromIn = layer > ${f(layers[2]-.5)}; float l = fromIn ? layer-${f(layers[2])} : layer, lean = mix(opens,shuts,l/${f(layers[2]-1)});
  float az = (uv.x-.5)*3.14159265, el = min(uv.y*1.570796,1.545); vec3 v = vec3(sin(el)*cos(az),sin(el)*sin(az),cos(el)*(fromIn ? 1. : -1.));
  float deep = sin(lean)+1e-3; vec2 sum = vec2(0.), blocked = vec2(0.); vec3 vq = vec3(dot(v.xy,across_(0)),dot(v.xy,across_(1)),dot(v.xy,across_(2)));
  for (int i=0; i<20; i++) for (int j=0; j<20; j++) {
    vec2 o = vec2((float(i)+.5+.05*float(j))/20.*1.1547,(float(j)+.5)/20.*2.); vec3 q = vec3(dot(o,across_(0)),dot(o,across_(1)),dot(o,across_(2)));
    Found r = follow(q,vq,fromIn ? -deep : 0.,v,0.,0.,deep/abs(v.z)+.001,0.,1.,lean,1e-4,0.,40);
    sum += vec2(r.ups,r.downs);
    if (r.best > 0.) {
      vec3 d = reflect(v,r.m); float z = (fromIn ? -deep : 0.)+v.z*r.t; vec3 q2 = q+vq*r.t, vq2 = vec3(dot(d.xy,across_(0)),dot(d.xy,across_(1)),dot(d.xy,across_(2)));
      Found g = follow(q2,vq2,z,d,0.,4e-3,d.z > 0. ? -z/d.z : (-deep-z)/d.z,0.,1.,lean,1e-4,0.,12);
      if (r.up > 0.) blocked.x += 1.-g.left; else blocked.y += 1.-g.left;
    }
  }
  color = vec4(sum/400.,blocked/max(sum,vec2(.5)));
}`;

// The twenty faces, turned so that one of them has its middle under us, with a line of the net along the way ahead.
function facesOf(axes) {
  const p = (1+Math.sqrt(5))/2, dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], unit = v => v.map(x => x/Math.hypot(...v));
  const corners = [1, -1].flatMap(s => [1, -1].flatMap(t => [[0, s, t*p], [s, t*p, 0], [t*p, 0, s]])).map(unit), near = (a, b) => Math.abs(dot(corners[a], corners[b])-1/Math.sqrt(5)) < 1e-3, found = [];
  for (let a=0; a<12; a++) for (let b=a+1; b<12; b++) for (let c=b+1; c<12; c++) if (near(a, b) && near(b, c) && near(a, c)) found.push(dot(cross(corners[a], corners[b]), corners[c]) > 0 ? [a, b, c] : [a, c, b]);
  // The first face gives the frame: its middle up, its first side across the way ahead.
  const [a, b, c] = found[0].map(i => corners[i]), up = unit([0, 1, 2].map(i => a[i]+b[i]+c[i])), ahead = unit(c.map((v, i) => v-b[i])), right = cross(up, ahead), own = [right, up, ahead];
  const turn = v => { const l = own.map(o => dot(o, v)); return [0, 1, 2].map(i => l[0]*axes[0][i]+l[1]*axes[1][i]+l[2]*axes[2][i]); }, t = corners.map(turn);
  return found.map(([i, j, k], face) => { const [x, y, z] = [t[i], t[j], t[k]]; return { kind:kinds>>face&1 ? 1 : -1, middle:unit([0, 1, 2].map(n => x[n]+y[n]+z[n])), sides:[unit(cross(y, z)), unit(cross(z, x)), unit(cross(x, y))] }; });
}


/** The twenty faces: KIND, 1 if the mirrors that never move are the triangles that point like the face, else -1; the way to its MIDDLE; and its three SIDES, each as the normal of the plane through it and the star. */
export const faces = facesOf(standing);
/** The shape: where a place lies in the net (`placeOn`), and what a ray meets there (`follow`). */
export const netShape = `
precision highp sampler3D;
${numbersOf}
const float starSize = ${starSize.toFixed(5)}, divided = ${f(net.divided)};
const vec3 top = ${v3(standing[1])};
uniform float lean;
uniform float pixelAt;
/** How strongly the ball is curved, 1 for as it is. Less than 1 is the same net on a larger ball, laid out from TOP as one rolls up a map: every way from there keeps its length. All lengths are in radii of that ball. */
uniform float bend;
${follow}
// The one mesh whose plate somebody draws himself: its face, and its number there as in \`follow\`. A face of -1 is none.
uniform vec3 apart;
/** A place of the net: Q, its axes W with the outside last, how Q GROWS along each way, and the SIZE of a mesh. */
struct Place { vec3 q; mat3 w; mat3 grows; float size; float still; };
/** V is a place on the ball or just under it, counted from TOP, so that it stays exact very close to it. */
Place placeOn(vec3 v) {
  Place o; float up_ = dot(v,top); vec3 flat_ = v-top*up_, u = normalize(top+v), on = u; float s_ = length(flat_), a_ = atan(s_,1.+up_), a2 = a_; vec3 e = flat_/max(s_,1e-12);
  if (bend < .9999) { a2 = min(a_/bend,3.); on = cos(a2)*top+sin(a2)*e; }
  // The nearest face. Written out, for a card copies a list of constants anew for every single point.
  float most = -2., near_, face = 0.; vec3 a, b, c;
${faces.map(({ kind, middle, sides }, i) => `  near_ = dot(${v3(middle)},on); if (near_ > most) { most = near_; face = ${i}.; a = ${v3(sides[0])}; b = ${v3(sides[1])}; c = ${v3(sides[2])}; o.still = ${kind.toFixed(1)}; }`).join('\n')}
  vec3 s = vec3(dot(a,on),dot(b,on),dot(c,on)), h = asin(s), k = 1./sqrt(1.-s*s); float all_ = h.x+h.y+h.z; vec3 l = h/all_;
  vec3 da = (a-on*s.x)*k.x, db = (b-on*s.y)*k.y, dc = (c-on*s.z)*k.z, sum = da+db+dc; float g = divided/all_;
  o.grows = mat3(g*(da-l.x*sum),g*(db-l.y*sum),g*(dc-l.z*sum)); o.q = l*divided; missing = face == apart.x ? apart.yz : vec2(-9.);
  if (bend < .9999 && s_ > 1e-9) {
    vec3 t2 = cos(a2)*e-sin(a2)*top, t1 = cos(a_)*e-sin(a_)*top, side = cross(top,e); float wide = sin(a2)/max(1e-9,sin(a_));
    for (int i=0; i<3; i++) o.grows[i] = t1*dot(o.grows[i],t2)/bend+side*dot(o.grows[i],side)*wide;
  }
  o.size = 3./(length(o.grows[0])+length(o.grows[1])+length(o.grows[2]));
  vec3 y = normalize(o.grows[0]-u*dot(o.grows[0],u)); o.w = mat3(cross(y,u),y,u);
  return o;
}`;

/** What the net shows. */
export const netLook = `
uniform sampler3D means;
uniform float burns;
uniform float bloom;
uniform float keen;
uniform float calm;
const vec3 starlight = vec3(15.,7.4,2.35);
vec3 developed(vec3 rgb) { return 1.-exp(-1.32*rgb); }
/** Gold in strong light gets paler on film, evenly from deep gold to nearly white. Left to itself, colour by colour, it would turn to lemon and green on its way. */
vec3 goldOf(float h) { return h*mix(vec3(1.,.505,.095),vec3(1.,.83,.54),smoothstep(.5,4.2,h)); }
vec3 candle(vec3 l) { return mix(l,goldOf(max(l.r,1.12*l.g)),.9*smoothstep(1.3,2.6,l.r/max(l.b,1e-4))); }
vec3 undeveloped(vec3 seen) { return -log(1.-clamp(seen,0.,.985))/1.32; }
// How low over the net we are, 1 on it and 0 from afar: there one looks through the openings into the glow right under them.
float low, far_;
// How much of the outer net is a mean only because it runs past quickly.
float passes_ = 0., weave_ = 1.;
vec4 meanFor(vec3 d, int k, float still) {
  vec2 n = across_(k)*still; float y = dot(d.xy,n), x = d.x*n.y-d.y*n.x, el = acos(clamp(abs(d.z),0.,1.))/1.570796, az = atan(y,abs(x))/3.14159265+.5, l = clamp((lean-opens)/(shuts-opens),0.,1.)*${f(layers[2]-1)}+.5+(d.z > 0. ? ${f(layers[2])} : 0.);
  return texture(means,vec3(az,el,l/${f(2*layers[2])}));
}
vec3 starFace(float off) { return mix(vec3(2.3,1.08,.36),vec3(3.6,2.45,1.05),smoothstep(0.,.6,sqrt(max(0.,1.-off*off)))); }
vec3 glareOf(float off) { return vec3(1.,.42,.10)*(.95*exp(-(off-1.)*26.)+.30*exp(-(off-1.)*6.)+.10*exp(-(off-1.)*2.2)); }
/** The golden inside of the far half, beside the star at so many of its radii. The light of the star goes to and fro between all these mirrors, so the whole inside is flooded with it, most of all beside the star. */
vec3 inwards(float off, float down) {
  float k = max(0.,off-1.); vec3 far = vec3(.56,.285,.062)+vec3(1.3,.72,.19)*exp(-k*3.4)+vec3(.90,.47,.11)*exp(-k*1.2);
  return mix(far,mix(vec3(.80,.40,.088),vec3(2.5,1.50,.46),smoothstep(0.,.75,down)),low);
}
// Where one sees only the mean of hanging plates they need no single stars: that saves most of the time.
bool dull = false;
vec3 nightIn(vec3 ray, float blur) { return dull ? vec3(.011,.017,.052) : night(ray,blur); }
/** What a mirror at P shows in the direction RAY, if no plate beside it stands in the way. */
vec3 around(vec3 p, vec3 ray, float blur) {
  float along = dot(p,ray), c = dot(p,p)-along*along;
  if (along >= -.02) return nightIn(ray,blur);
  float off = sqrt(c)/starSize; if (off < 1.) return starFace(off);
  float slant = sqrt(max(0.,1.-c)), covers = mix(1.,mix(.98,.80,slant),clamp(lean/opens,0.,1.))*smoothstep(.02,.16,-along);
  return mix(nightIn(ray,blur+1.),inwards(off,-along),covers)+glareOf(off);
}
#ifndef MORE_IN_MIRROR
#define MORE_IN_MIRROR(seen,v,ray)
#endif
/** One plate as the RAY sees it at P, or at V from the top. M is its outer side, OTHER that of the plate that can stand in it, S how far down from the hinge, BLOCKED how much of it that one fills. */
vec3 plate(vec3 p, vec3 v, vec3 ray, vec3 m, vec3 other, float s, float blocked, vec2 own, float blur) {
  // No two lie quite alike: some minutes of arc.
  bool inside = dot(ray,m) > 0.; vec3 n = inside ? -m : m, aside = normalize(cross(n,vec3(.31,.52,.79))); n = normalize(n+.0022*(own.x*aside+own.y*cross(n,aside)));
  vec3 r = reflect(ray,n), seen = around(p,r,blur);
  if (!inside && blocked < .9) { MORE_IN_MIRROR(seen,v,r) }
  if (blocked > .004) { vec3 o = dot(r,other) > 0. ? -other : other; seen = mix(seen,around(p,reflect(r,o),blur+.5)*(dot(r,other) > 0. ? vec3(.90,.70,.42) : vec3(.74,.80,.9)),blocked); }
  float c = abs(dot(ray,n)), grazing = pow(1.-c,4.);
  if (!inside) return seen*mix(vec3(.76,.82,.92),vec3(.97),grazing)+vec3(.0012,.0020,.0052);
  if (low > 0.) {
    // Close over the net a hanging plate is so large that one sees the star itself in it, with a soft edge, for the foil is not quite flat.
    float to_ = dot(r,-normalize(p)); seen = mix(seen,vec3(.62,.31,.070)*(.55+.75*max(0.,to_))+vec3(2.6,1.62,.56)*smoothstep(.74,.95,to_),.86*low);
  }
  // Gold gives back the red of the star better than its blue, and its foil scatters a little of the light: a broad sheen around the image of the star.
  vec3 gold = seen*mix(vec3(.98,.74,.42),vec3(.98,.90,.74),grazing), toStar = -normalize(p); float faces = max(0.,dot(n,toStar)), h = max(0.,dot(r,toStar)), sheen = pow(h,5.)*.55+pow(h,26.)*1.3;
  gold = gold*mix(.45,.75,far_)+(mix(vec3(1.20,.69,.145),vec3(1.12,.60,.125),max(low,far_))*(.35+.65*faces)+vec3(2.1,1.38,.50)*sheen*mix(.70,1.,far_))*(1.+.34*own.x);
  // Where it is brightest it gets paler, like everything that shines so much.
  float high = max(gold.r,gold.g); return mix(gold,high*vec3(1.,.70,.36),smoothstep(1.2,3.6,high));
}
float lineOf(float d, float half_, float wide) { float broad = max(half_,.6*wide); return half_/broad*smoothstep(broad+.5*wide,broad-.5*wide,abs(d)); }
/** One layer of the girders: x their light, y how much they cover. */
vec2 bars(vec3 q, vec3 wide, float deep) {
  vec3 off = q-floor(q+.5), along = vec3(q.y-q.z,q.z-q.x,q.x-q.y)*.5; const float thick = .017; vec2 all = vec2(0.,1.);
  for (int i=0; i<3; i++) {
    float v = off[i]/thick, w = wide[i]/thick, solid_ = mix(lineOf(off[i],thick,wide[i]),2.*thick,smoothstep(.16,.40,wide[i])), k = along[i]*20., tri = abs(fract(k)*2.-1.)*2.-1.;
    float detail = smoothstep(.55,.15,w), chord = smoothstep(.72-w,.72+w,abs(v)), brace = smoothstep(.17+w,.17-w,abs(v-tri*.8)), metal = clamp(chord+brace,0.,1.);
    all.x = mix(all.x,mix(.42,.30+.35*deep+.8*chord*smoothstep(.0,.5,v)*(1.-deep),detail),solid_); all.y *= 1.-solid_*mix(.8,metal,detail);
  }
  float hub = length(vec2(off.x,(off.y-off.z)*.57735)), near_ = abs(off.x)+abs(off.y)+abs(off.z), w = max(wide.x,wide.y), disc = near_ < .5 ? smoothstep(.040+w,.040-w,hub)*smoothstep(.05,.015,w) : 0.;
  return vec2(mix(all.x,.12+.5*smoothstep(.006+w,.001,abs(hub-.030)),disc),1.-all.y*(1.-disc));
}
/** The girders where a ray goes through the ball, with a second layer under the first. They are seen from their dark side, with the fire of the star along them. */
vec4 girders(vec3 q, vec3 d, float pixel, float lit) {
  vec3 wide = vec3(0.); vec2 s = d.xy/max(.02,abs(d.z)); for (int k=0; k<3; k++) wide[k] = pixel*sqrt(1.+pow(dot(s,across_(k)),2.));
  vec3 vq = vec3(dot(s,across_(0)),dot(s,across_(1)),dot(s,across_(2)));
  vec2 a = bars(q,wide,0.), b = bars(q+vq*.028,wide,1.);
  vec3 hue = mix(vec3(.030,.018,.0085),vec3(.105,.064,.026),lit); vec3 low = mix(vec3(.040,.022,.009),vec3(.20,.125,.048),lit);
  // From very near one sees that they are dark steel: the night lies on them, and only their edges catch the fire from below.
  float steel = smoothstep(.0045,.0012,pixel)*(1.-lit*.8), shine = 0.; if (steel > 0.) { vec3 off = abs(q-floor(q+.5))/.017; float v = min(off.x,min(off.y,off.z)); shine = smoothstep(.10,.0,abs(v-.97))+.35*smoothstep(.06,.0,abs(v-.70)); }
  vec3 rgb = starlight*mix(low*b.x*b.y,hue*a.x,a.y)/max(.001,a.y+b.y-a.y*b.y); float all = a.y+b.y*(1.-a.y);
  rgb = mix(rgb,vec3(.010,.016,.036)*(a.y > .5 ? 1.5 : .6)+starlight*vec3(.050,.034,.015)*shine*a.y+starlight*vec3(.010,.0055,.002)*(1.-a.y),steel);
  return vec4(rgb,all);
}
/** A hanging plate is thin foil, stretched from its hinge to its tip: that reaches towards the star and is brighter, a soft sheen runs over it, and one hardly sees along which lines its panels are joined. X lies across it. */
float foil(float s, float x, float wide) {
  vec3 b = vec3(s,.5*(1.-s+x),.5*(1.-s-x))*5., off = abs(b-floor(b+.5))/5.; float seam = lineOf(min(off.x,min(off.y,off.z)),.0016,wide), band = (s-.60+.30*x)/.34;
  return mix(.66,1.22,smoothstep(0.,1.,s))*(1.+.30*exp(-band*band))*(1.-.13*seam);
}
/** What one sees in the plate that a ray meets after T. */
vec3 met(Place o, vec3 v0, vec3 ray, vec3 d, vec3 vq, float z0, float bends, float pixel, float t, vec3 mL, vec2 id, float s, float x) {
  vec3 v = v0+ray*t*o.size, own = chances(id+77.)-.5, r = reflect(normalize(vec3(d.xy,d.z+bends*t)),mL); float z = z0+d.z*t+.5*bends*t*t, deep = -sin(lean);
  vec3 rq = vec3(dot(r.xy,across_(0)),dot(r.xy,across_(1)),dot(r.xy,across_(2)));
  // In small plates nobody would find another one: there half of what they show is their neighbours.
  Found g; float small_ = smoothstep(.055,.085,pixel); if (small_ >= 1.) { g.best = 1.; g.left = 1.-.38*smoothstep(.02,.40,lean); g.m = normalize(vec3(-mL.xy,mL.z+.2)); } else g = follow(o.q+vq*t,rq,z,r,0.,4e-3,min(20.,r.z > 0. ? max(0.,-z/r.z) : (deep-z)/min(-1e-4,r.z)),divided,o.still,lean,pixel+t*pixelAt,pixelAt,8);
  vec3 m = normalize(o.w*mL+t*o.size*(ray-dot(ray,o.w[2])*o.w[2])*mL.z), other = o.w*(g.best > 0. ? g.m : vec3(0.,0.,1.));
  dull = low < .5 && far_ < .5 && pixel > .03; vec3 seen = plate(top+v,v,ray,m,other,s,1.-g.left,own.xy,0.); dull = false; bool hangs = (fract(id.x+.5) > .5 ? 1. : -1.) != o.still;
  return hangs && seen.r > 1.2*seen.b ? seen*foil(s,x,(pixel+t*pixelAt)/max(.1,abs(dot(ray,m)))) : seen;
}
// Near the rim of the ball the plates that hang inwards stand in each other's way more than the mean of one of them tells. Measured against pictures nine times as fine.
float rimmed(float z) { return mix(.55,1.,smoothstep(.10,.60,abs(z))); }
// Whoever moves over the net can ask for its mean where it would flicker.
#ifndef MEAN_HERE
#define MEAN_HERE(v,t,slant) 0.
#endif
#ifndef GIRDER_LIGHT
#define GIRDER_LIGHT 1.
#endif
#ifndef GIRDERS_HERE
#define GIRDERS_HERE(t) 1.
#endif
/** The net along the RAY from EYE between T0 and T1. ENTERS: from outside. EVEN: 1 for the mean of it, however near it is. */
vec4 through(vec3 eye, vec3 ray, float t0, float t1, bool enters, float even_) {
  vec3 v0 = eye+ray*t0; float z = (2.*dot(top,v0)+dot(v0,v0))/(1.+length(top+v0)); Place o = placeOn(v0); vec3 d = ray*o.w;
  float z0 = z/o.size, bends = dot(d.xy,d.xy)*o.size, pixel = t0*pixelAt/o.size, end = (t1-t0)/o.size, reaches_ = end; vec3 vq_ = vec3(dot(o.grows[0],ray),dot(o.grows[1],ray),dot(o.grows[2],ray))*o.size; float runs_ = smoothstep(.06,.45,lean)*MEAN_HERE((enters ? v0 : eye+ray*t1),(enters ? t0 : t1),abs(d.z)), mean_ = max(max(even_,runs_),smoothstep(.26,.66,.85*pixel/max(.08,abs(d.z))));

  float open_ = clamp(lean/opens,0.,1.);
  vec3 vq = vec3(dot(o.grows[0],ray),dot(o.grows[1],ray),dot(o.grows[2],ray))*o.size, rgb = vec3(0.); float left = 1.; vec4 bar = vec4(0.);
  if (!enters) bar = girders(o.q+vq*end,d,pixel,1.); else if (z0 > -1e-2) { bar = girders(o.q,d,pixel,burns); bar.rgb *= GIRDER_LIGHT; bar.a *= GIRDERS_HERE(t0); }
  bar.a *= 1.-.55*runs_;
  // Of the single plates one then still sees a faint weave, darker and lighter by turns.
  vec3 end_ = floor(enters ? o.q : o.q+vq_*end); float weaves = 1.+.038*runs_*(end_.x+end_.y+end_.z > divided-1.5 == o.still > 0. ? -1. : 1.);
  if (enters) { passes_ = runs_; weave_ = weaves; }
  if (mean_ < 1.) {
    // A ray that runs along the net crosses many meshes. Piece by piece it is looked up anew where it is, for the net bends with the ball.
    float from_ = 0., long_ = t1-t0, step_ = max(long_/8.,1.3*o.size); Place p = o; vec3 v = v0, dp = d, vp = vq; float zp = z0, bp = bends;
    for (int i=0; i<8; i++) {
      float foot = (t0+from_)*pixelAt/p.size; Found g = follow(p.q,vp,zp,dp,bp,0.,min(step_,long_-from_)/p.size,divided,p.still,lean,foot,pixelAt,34);
      if (g.best > 0.) {
        vec3 seen = met(p,v,ray,dp,vp,zp,bp,foot,g.t,g.m,g.id,g.s,g.x);
        if (g.best2 > (foot > .05 ? .22 : .06)) seen = mix(seen,met(p,v,ray,dp,vp,zp,bp,foot,g.t2,g.m2,g.id2,g.s2,g.x2),g.best2/(g.best+g.best2));
        // Between the golden mirrors runs a fine dark joint. From outside their hem catches the fire of the star, and light from the openings spills over the still mirrors beside them.
        if (!enters) seen *= 1.-.75*lineOf(max(0.,g.beside-.004),.007,g.wide); else seen += starlight*open_*(vec3(.110,.080,.036)*(1.+7.*exp(-open_*9.))*lineOf(max(0.,g.beside-.002),.0040,g.wide)*(.45+.55*burns)+(g.up == p.still ? vec3(.030,.0195,.0062)*exp(-g.beside*17.) : vec3(0.)));
        rgb += left*(1.-g.left)*seen; left *= g.left;
      }
      from_ += step_; if (left < .01 || from_ >= long_) break;
      v = eye+ray*(t0+from_); p = placeOn(v); dp = ray*p.w; zp = (2.*dot(top,v)+dot(v,v))/(1.+length(top+v))/p.size; bp = dot(dp.xy,dp.xy)*p.size; vp = vec3(dot(p.grows[0],ray),dot(p.grows[1],ray),dot(p.grows[2],ray))*p.size;
    }
  }
  if (mean_ > 0.) {
    // Nearly shut the hanging plates lie like the flat ones.
    vec3 sum = vec3(0.), u = vec3(0.,0.,cos(lean)); float all_ = 0., hang = smoothstep(.02,.22,lean); vec2 flat_ = vec2(0.); dull = true;
    for (int k=0; k<3; k++) {
      vec4 m = meanFor(d,k,o.still)*vec4(1./3.,1./3.,1.,1.); vec3 e = sin(lean)*vec3(across_(k)*o.still,0.); all_ += m.x+m.y; flat_ += m.x*vec2(1.,m.z)+m.y*(1.-hang)*vec2(1.,m.w);
      if (m.y*hang > .001) sum += m.y*hang*plate(top+v0,v0,ray,o.w*(u-e),o.w[2],.45,m.w,vec2(0.),1.)*(enters ? rimmed(d.z) : 1.);
    }
    dull = false;
    if (flat_.x > .001) sum += flat_.x*plate(top+v0,v0,ray,o.w[2],o.w*(u-sin(lean)*vec3(across_(0)*o.still,0.)),.45,hang*flat_.y/flat_.x,vec2(0.),1.);
    // From inside, at a flat look, the many edges and girders close the smallest openings further.
    rgb = mix(rgb,sum/max(.01,all_)*mix(all_,1.,enters ? 0. : .45),mean_); left = mix(left,(1.-min(1.,all_))*(enters ? hang : .55),mean_);
  }
  vec3 dev = left < .999 ? developed(rgb/(1.-left))*(1.-left) : vec3(0.), b = developed(bar.rgb);
  if (!enters) dev *= weaves;
  if (enters) return vec4(b*bar.a+dev*(1.-bar.a),1.-left*(1.-bar.a));
  return vec4(dev+left*b*bar.a,1.-left*(1.-bar.a));
}
/** See the head of this file. */
vec3 netBall(vec3 eye, float over, vec3 ray, vec3 behind, vec4 sun, out float covers) {
  bool outside = over > 0.; float b = dot(top,ray)+dot(eye,ray), hOut = b*b-over, deep = bend*(.0203*sin(lean)+.0002), under = over+deep*(2.-deep), hIn = b*b-under, c = max(0.,1.-hOut), off = sqrt(c)/starSize;
  low = outside ? exp(-over/bend*7.) : 0.; far_ = outside ? 1.-low : 0.; covers = outside ? 0. : 1.; vec3 rgb = behind; vec4 front = vec4(0.); float limb = 1.;
  if (outside && b < 0.) limb = clamp(.5+hOut/(2.*pixelAt*max(1e-6,-b)),0.,1.);
  if (hOut > 0. || !outside) {
    float o = sqrt(max(0.,hOut)), leaves = -b+o, enters = outside ? over/leaves : 0.;
    if (leaves > 0.) {
      covers = limb;
      if (hIn > 0. && -b+sqrt(hIn) > 0.) {
        float i = sqrt(hIn), far = -b+i;
        if (under > 0. && b < 0.) front = through(eye,ray,enters,under/far,true,0.);
        // What lies behind the mirrors nobody has to look up.
        if (passes_ > .97) rgb = developed(inwards(off,-b)*mix(1.,.20,keen));
        else if (sun.a < 1. && front.a < .996) {
          vec4 back = through(eye,ray,max(0.,far),leaves,false,outside ? 1.-smoothstep(.0,.6,keen) : 0.);
          if (outside) {
            // Through a very long lens the picture is exposed for the face of the star, so the far side lies in deep dusk.
            if (back.a > 0.) back.rgb = developed(undeveloped(back.rgb/back.a)*mix(vec3(1.),vec3(.20,.17,.17),keen))*back.a;
            back.rgb = developed(candle(undeveloped(back.rgb/max(.01,back.a))))*back.a;
            back = mix(back,vec4(developed(inwards(off,-b)*mix(1.,.20,keen)),1.),.75*(1.-smoothstep(.2,1.,keen)));
          }
          if (!outside && calm > 0. && back.a > 0.) { float sinks = 1.-calm*smoothstep(.02,.55,far); back.rgb = developed(undeveloped(back.rgb/back.a)*sinks*mix(vec3(1.),vec3(1.05,.92,.85),calm))*back.a; }
          rgb = outside || back.a < .001 ? back.rgb+rgb*(1.-back.a) : developed(candle(undeveloped(back.rgb/back.a)*back.a)+undeveloped(rgb)*(1.-back.a));
        }
      } else { front = through(eye,ray,enters,leaves,outside,0.); rgb = mix(rgb,developed(inwards(off,-b)),low); }
    }
  }
  rgb = sun.rgb+rgb*(1.-sun.a);
  if (!outside) return front.a < .001 ? rgb : developed(candle(undeveloped(front.rgb/front.a)*front.a)+undeveloped(rgb)*(1.-front.a));
  // The open fire of the star is far brighter than all else, so from outside the openings before it glow. They get darker only by getting narrower. And light adds up before the film turns it into a picture.
  if (front.a > 0.) { float level = sqrt(max(0.,1.-off*off)); vec3 fire = undeveloped(rgb)*mix(.25*GIRDER_LIGHT,1.,smoothstep(.006,.05,clamp(lean/opens,0.,1.)))*mix(mix(vec3(2.4,2.9,3.6),vec3(5.,6.6,11.),smoothstep(0.,.8,level))*step(off,1.)+1.2*step(1.,off),mix(vec3(2.,2.2,2.6),vec3(1.25,1.4,1.9),level)*step(off,1.)+step(1.,off),low), over_ = undeveloped(front.rgb/front.a)*front.a; vec3 lit_ = developed(candle(over_+fire*(1.-front.a))); vec3 seen_ = undeveloped(min(vec3(1.),front.rgb+developed(candle(fire))*(1.-front.a)*1.9))*1.22+.62*exp(-off*off*1.1)*clamp(lean/opens,0.,1.); lit_ = mix(lit_,developed(mix(seen_,goldOf(max(seen_.r,seen_.g)),smoothstep(.10,.55,seen_.r)))*weave_,passes_*.92); rgb = mix(behind,lit_,limb); }
  // The light that so much fire throws into the lens and into the thin gas around the ball. It goes with the openings.
  if (b < 0.) {
    float beside = max(0.,sqrt(c)-1.); vec3 spills = vec3(.46,.285,.090)*exp(-off*off*1.4)+vec3(.20,.092,.017)*exp(-off*1.0-beside*9.)+(vec3(.80,.44,.115)*exp(-beside*17.)+vec3(.20,.105,.030)*exp(-beside*5.))*smoothstep(.90,1.03,sqrt(c));
    rgb = 1.-(1.-rgb)*exp(-clamp(lean/opens,0.,1.)*bloom*(1.-low)*smoothstep(0.,.30,-b)*spills);
  }
  return rgb;
}`;

/** Counts the means. `make` does it in small steps, `give` hands them to a pass. */
export function createNetMeans(gl, compile) {
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name), [wide, high, deep] = layers;
  let image;
  function *make() {
    const pass = compile(gl, meansFragment), frame = gl.createFramebuffer();
    if (!pass) throw new Error('Means of the net unavailable');
    image = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, image);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, wide, high, 2*deep);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, name, value);
    yield;
    for (let i=0; i<2*deep; i++) {
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, image, 0, i);
      gl.viewport(0, 0, wide, high);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(pass.program);
      gl.uniform1f(place(pass, 'layer'), i);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(...view);
      yield;
    }
    gl.deleteFramebuffer(frame);
    gl.deleteProgram(pass.program);
  }
  return {
    make,
    give(pass, unit) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_3D, image);
      gl.uniform1i(place(pass, 'means'), unit);
      gl.activeTexture(gl.TEXTURE0);
    },
    release() { gl.deleteTexture(image); image = undefined; },
  };
}
