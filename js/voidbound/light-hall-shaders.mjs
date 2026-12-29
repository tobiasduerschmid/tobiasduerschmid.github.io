import { room } from './bridge-room.mjs';
import { filmDetail } from './film-detail.mjs';
import { bulkNoise, latticeNoise } from './orbit-noise.mjs';
import { hallFire } from './light-hall-shell.mjs';
import { floats } from './light-hall-places.mjs';
import { starSize } from './cathedral-shape.mjs';

// How light-hall.mjs draws its points, rays, the few mirrors with a part of their own and the star, and the hall that answers their light.

export const camera = `
uniform vec3 from, toRight, toTop, toAhead;
uniform vec3 look; // the focal length and the middle of the picture, in units
uniform vec2 focus; // how far away it is sharp, and how wide the lens is open
uniform vec4 strong[3]; // how strong each kind is
uniform float pixel;
uniform vec4 window; // for the chair, which stands before the light
uniform float seconds;
uniform vec3 star, moon; // where the star and the moon are
uniform vec3 told; // how far the shell and the worlds have gathered, and how far all has faded at the end
uniform float shut; // how far the plates are in a dim
uniform float inside; // how far one looks into the open shell
uniform vec4 cut; // the plane that cuts the shell open: the way to us, and how far before the star it stands. What is beyond it is gone
float beyond(vec3 p) { return dot(p-star,cut.xyz)-cut.w; }
uniform float half_; // which half of the shell is drawn: -1 the far one, 1 the near one, 0 both
bool elsewhere(vec3 out_,vec3 p) { return half_*dot(out_,from-p) < 0.; }
// At the end all that is not a point goes out first.
float stays() { return 1.-smoothstep(0.,.52,told.z); }
// The shell grows from below.
float standsAt(vec3 p) { return smoothstep(0.,.16,told.x-.38-.46*clamp(.5+.5*(p.y-star.y)/.63,0.,1.)); }
vec3 seen(vec3 p) { p -= from; return vec3(dot(p,toRight),dot(p,toTop),dot(p,toAhead)); }
vec2 onFrame(vec3 e) { return vec2(look.y+look.x*e.x/e.z,look.z-look.x*e.y/e.z); }
float softAt(float z) { return min(60.,focus.y*look.x*abs(1./z-1./focus.x)); }
vec4 put(vec2 m) { return vec4(m.x/800.-1.,1.-m.y/450.,0.,1.); }
float powerOf(float kind) { int k = int(kind+.5); return strong[k/4][k%4]; }
// What looks away from us is on the far side.
float side(vec3 out_,vec3 p) { return dot(out_,out_) < .1 ? 1. : mix(mix(.20,.80,inside),1.,smoothstep(-.12,.22,dot(out_,normalize(from-p)))); }`;
const start = '#version 300 es\nprecision highp float;\n';
// The chair stands before all of it.
const covered = `
uniform sampler2D scene;
float open() { return 1.-texelFetch(scene,ivec2(gl_FragCoord.xy),0).a*hides; }`;

// Some rays and lights run behind the star. Where a place stands before or behind it: beside its middle, in its radii in the picture, and how much farther away than its middle.
const besideStar = `
vec3 besideStar(vec3 e) { vec3 s = seen(star); return vec3((onFrame(e)-onFrame(s))*s.z/(look.x*${(starSize*floats.shell.radius).toFixed(5)}),e.z-s.z); }`;
/** 0 for what the ball of the star hides. */
const notHidden = `
float notHidden(vec3 there) { return there.z <= 0. ? 1. : smoothstep(.985,1.01,length(there.xy)); }`;
export const grainVertex = start+`
layout(location=0) in vec4 a; // place, size
layout(location=1) in vec4 b; // the way it looks, light
layout(location=2) in vec4 c; // kind, colour
${camera}
${besideStar}
${notHidden}
out vec2 at;
flat out vec2 size;
flat out vec3 light;
void main() {
  float own = fract(a.x*917.+a.y*431.), power = powerOf(c.x)*b.w*(.84+.16*sin(seconds*(.7+own)+40.*own))*side(b.xyz,a.xyz);
  vec3 p = a.xyz+(c.x > 4.5 && c.x < 5.5 ? moon : vec3(0.));
  if ((c.x > .5 && c.x < 1.5 || c.x > 9.5) && told.z == 0. && beyond(p) > 0.) power = 0.;
  float grown = 1.;
  if (c.x > 6.5 && c.x < 7.5) {
    // Lights that rise slowly from the steps.
    float low = -.62, high = star.y-.55, t = fract((p.y-low)/(high-low)+seconds*.05); p.y = mix(low,high,t); power *= smoothstep(0.,.15,t)*smoothstep(1.,.7,t);
  } else if (c.x > .5 && c.x < 5.5 || c.x > 9.5) {
    // Every point comes from the steps, on a way of its own.
    float late = fract(own*7.13), g = clamp((c.x < 2.5 || c.x > 9.5 ? told.x : told.y)*1.7-.7*late,0.,1.), turn = 6.283*fract(own*31.7);
    if (g < 1.) {
      vec3 begins = vec3(0.,-.622,6.)+.97*sqrt(fract(own*53.3))*vec3(cos(turn),0.,sin(turn));
      float e = g*g*(3.-2.*g);
      p = mix(begins,p,vec3(e,mix(e,g*g,.4),e))+.16*e*(1.-e)*vec3(sin(turn*3.+4.*g),.6*sin(turn*5.),cos(turn*3.+4.*g));
      power *= smoothstep(.0,.10,g)*(1.+1.6*(1.-g)); grown = 1.+.9*(1.-g);
      if (a.w > .012) power *= g*g*g*g;
    }
  }
  // The worlds are lit by the star like all worlds.
  if (dot(b.xyz,b.xyz) > .5 && c.x > 2.5 && c.x < 5.5) power *= mix(.07,1.45,smoothstep(-.18,.75,dot(b.xyz,normalize(star-p))));
  if (told.z > 0.) {
    // At the end every point lets go. It drifts on its own way, and goes out at its own time.
    float mine = fract(own*13.7), turn = 6.283*fract(own*57.1);
    p += told.z*told.z*(.16+.44*mine)*(normalize(p-star+1e-4)*.7+vec3(cos(turn),.9*mine,sin(turn))*.6);
    power *= (1.+(c.x < 2.5 || c.x > 9.5 ? 2.4 : .3)*smoothstep(0.,.3,told.z))*(1.-smoothstep(.30+.35*mine,.62+.36*mine,told.z));
  }
  vec3 e = seen(p+.0009*sin(seconds*vec3(.9,1.1,.8)+own*vec3(17.,41.,29.)));
  gl_Position = vec4(2.,2.,2.,1.);
  if (c.x > 8.5 && c.x < 9.5) power *= notHidden(besideStar(e));
  if (e.z < .1 || power <= 0. || elsewhere(b.xyz,a.xyz)) return;
  float grain = grown*a.w*look.x/e.z, soft = softAt(e.z), wide = max(grain,.62*pixel);
  light = c.yzw*power*pow(grain/(wide+soft),1.7);
  size = vec2(wide,soft);
  at = (vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(2.*wide+soft+pixel);
  gl_Position = put(onFrame(e)+at);
  gl_Position.z = e.z*.1-1.001;
}`;
export const grainShader = start+`
in vec2 at;
flat in vec2 size;
flat in vec3 light;
out vec4 color;
uniform float pixel, hides;
${covered}
void main() {
  float r = length(at);
  float disc = smoothstep(size.x+size.y+pixel,size.x+size.y-pixel,r)*(.85+.35*smoothstep(.5,1.,r/(size.x+size.y)));
  color = vec4(1.-exp(-light*open()*mix(exp(-1.1*r*r/(size.x*size.x)),disc,smoothstep(.8,2.2,size.y/size.x))),1.);
}`;

/** Around the shell. */
export const laidVertex = start+`
layout(location=0) in vec4 a; // the star, and the radius of the net
${camera}
out vec2 on; // the place in the picture
void main() {
  vec3 e = seen(a.xyz);
  float away = length(e), wide = a.w*look.x/e.z*1.17*away/sqrt(away*away-a.w*a.w)+3.*pixel;
  on = onFrame(e)+wide*(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.);
  gl_Position = put(on);
}`;
/** Lays one half of the shell into the picture from a sheet of its own, which may be coarser. */
export const laidShader = start+`
out vec4 color;
uniform float hides;
uniform sampler2D halfShell;
uniform vec2 size; // of the picture, in pixels
uniform vec2 horizontal; // the part of its width used by the shell
${covered}
${filmDetail}
void main() {
  vec2 uv = gl_FragCoord.xy/size;
  uv.x = uv.x*horizontal.x-horizontal.y;
  vec4 sample_ = texture(halfShell,uv);
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && hides > .5) {
    // A small optical blur keeps the finest lines of the turning net
    // from sparkling. Filter coverage and light together at silhouettes.
    vec2 p = .67/vec2(textureSize(halfShell,0));
    vec4 near = texture(halfShell,uv+p)+texture(halfShell,uv-p)
              + texture(halfShell,uv+vec2(p.x,-p.y))+texture(halfShell,uv+vec2(-p.x,p.y));
    sample_ = .39*sample_+.1525*near;
  }
#endif
  color = sample_*open();
}`;

export const faceVertex = start+`
layout(location=0) in vec4 a; // corners; light
layout(location=1) in vec4 b; // how far it leans
layout(location=2) in vec4 c; // how brightly it shines because light is on it
layout(location=3) in vec4 d; // colour, and 1 for one that is never cut
layout(location=4) in vec4 o; // the way it looks
${camera}
out vec3 corner;
flat out vec3 gold;
flat out vec4 state; // how much of it is there, how strongly the star lights the side that we see, how far it leans, how strongly it throws
flat out float deep; // how deep in the shell it hangs: 0 in front, 1 at the back
void main() {
  vec3 middle = .5*(a.xyz+b.xyz), tip = c.xyz;
  gl_Position = vec4(2.,2.,2.,1.);
  if (elsewhere(o.xyz,middle)) return;
  corner = vec3(gl_VertexID == 0,gl_VertexID == 1,gl_VertexID == 2);
  // The side that the star does not reach shows the night.
  vec3 heart = (a.xyz+b.xyz+tip)/3., n = normalize(cross(b.xyz-a.xyz,tip-a.xyz)), toStar = normalize(star-heart);
  float lit = dot(n,toStar)*dot(n,from-heart) > 0. ? abs(dot(n,toStar)) : 0.;
  // As it gets its place, a plate shines once.
  float shines = 1.+1.1*(1.-smoothstep(0.,.35,told.x-.52-.46*clamp(.5+.5*(middle.y-star.y)/.63,0.,1.)));
  gold = mix(d.rgb,vec3(1.,.60,.19),.7*inside)*(powerOf(0.)+1.5*c.w*(1.-b.w))*shines*(.75+.5*a.w);
  state = vec4(standsAt(middle)*stays(),lit,b.w,c.w);
  deep = clamp(.5+.5*dot(middle-star,-cut.xyz)/.63,0.,1.);
  vec3 e = seen(mat3(a.xyz,b.xyz,tip)*corner);
  gl_Position = put(onFrame(e));
  gl_Position.z = e.z*.1-1.;
}`;
export const faceShader = start+`
in vec3 corner;
flat in vec3 gold;
flat in vec4 state;
flat in float deep;
out vec4 color;
uniform float hides, inside, pixel, swells;
${covered}
${filmDetail}
void main() {
  vec3 step_ = fwidth(corner), sides = corner/step_;
  // Farther plates are softer and dimmer.
  float near = min(sides.x,sides.y), rim = exp(-mix(.40,.20,deep)*near*near), hinge = exp(-.40*sides.z*sides.z);
  // The beams that divide it into triangles, eight along each side, as long as one can tell them apart.
  vec3 beside = abs(fract(corner*8.+.5)-.5)/(8.*step_);
  float net = exp(-.8*pow(min(beside.x,min(beside.y,beside.z)),2.))*smoothstep(.42,.16,8.*max(step_.x,max(step_.y,step_.z)));
  // Towards its tip a plate is nearer to the star.
  // Its light gathers along the edges. At the hinge little light gets in between the two of a pair, and the tip reaches towards the star.
  float gathers = exp(-min(near,sides.z)*pixel/7.);
  float reach = smoothstep(.02,.95,corner.z), foil = mix(.42+.62*corner.z*corner.z+.62*gathers,.11+1.45*reach*reach+.14*gathers,inside);
  // What gets little light is a deeper gold.
  vec3 hue = mix(vec3(1.),mix(vec3(1.,.76,.50),vec3(1.,1.10,1.35),smoothstep(.1,.9,foil)),inside);
  vec3 inner = gold*hue*(.34+1.5*state.y)*foil*(1.-.30*net)*mix(mix(1.25,1.45,inside),mix(.72,.50,inside),deep)*(1.+.5*swells), night = vec3(.0065,.0105,.022)+gold*(.012+.080*net+.10*gathers);
  // As a plate turns out of the star's light, the light on it gets less and less. It does not go out at once.
  float day = smoothstep(0.,.16,state.y);
  vec3 c = mix(night,inner,day)+gold*(mix(.80,1.35,day)*rim+.40*hinge)*mix(1.15,.60,deep);
  // One that leans is a mirror full of cold light, with a gleam across it.
  float lies = corner.x-corner.y;
  vec3 mirror = vec3(.72,.87,1.)*((.60+1.0*state.w)*(.55+.7*smoothstep(-.7,.9,lies+.5*corner.z)+.35*exp(-pow((lies-.25)/.16,2.)))+.9*rim);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // A thin silvered lip and a dark groove just behind it. Both travel
    // with the actual plate, as does the white reflection of the window.
    float edge = min(near,sides.z);
    float seam = 1.-smoothstep(.08,.27,max(step_.x,max(step_.y,step_.z)));
    float bevel = seam*exp(-.9*(edge-1.7)*(edge-1.7));
    float band = lies+.26*corner.z-.32;
    c *= 1.-.49*bevel;
    mirror *= mix(vec3(.60,.77,.94),vec3(1.42,1.31,1.16),exp(-17.*band*band))*(1.-.55*bevel);
    mirror += vec3(.8,.94,1.)*(rim+.6*hinge)*(.62+.25*state.w);
  }
#endif
  float there = state.x*open();
  color = vec4((1.-exp(-mix(c,mirror,state.z)))*there,there);
}`;

export const rayVertex = start+`
layout(location=0) in vec4 a; // one end, strength
layout(location=1) in vec4 b; // the other end, and how far the whole ray is to be seen
layout(location=2) in vec4 c; // colour, and how far along the ray it begins
layout(location=3) in vec4 d; // how far along it ends, where a dash of light runs, and how strong that is
${camera}
${besideStar}
out vec3 there; // before or behind the star
out vec2 at; // how far along the ray, and beside it in units of the picture
flat out vec4 light;
flat out vec3 runs; // how far it is seen, and the dash
void main() {
  vec3 e = seen(a.xyz), f = seen(b.xyz);
  vec2 m = onFrame(e), n = onFrame(f), way = normalize(n-m+1e-5);
  bool last = (gl_VertexID>>1) == 1;
  float across = (float(gl_VertexID&1)*2.-1.)*9.;
  at = vec2(last ? d.x : c.w,across);
  light = vec4(c.rgb,a.w); runs = vec3(b.w,d.yz);
  there = besideStar(last ? f : e); gl_Position = put((last ? n : m)+vec2(-way.y,way.x)*across);
}`;
// A crisp line with a soft glow, equally wide everywhere, so that one can follow it.
export const rayShader = start+`
in vec3 there;
in vec2 at;
flat in vec4 light;
flat in vec3 runs;
out vec4 color;
uniform float hides, pixel;
${covered}
${notHidden}
${filmDetail}
void main() {
  // The dash is a comet: a bright, broader head, and a tail that fades behind it.
  float ahead = at.x-runs.y, head = runs.z*exp(-ahead*ahead/.00022), tail = ahead < 0. ? runs.z*exp(ahead/.09) : 0.;
#ifdef FILM_DETAIL
  // Fade the tail into the head to avoid a hard cross-section in each
  // travelling highlight. Its centre and length are unchanged.
  if (filmDetail() > 0.) tail = runs.z*exp(min(0.,ahead)/.09)*(1.-smoothstep(-.008,.008,ahead));
#endif
  float wide = max(1.05,.8*pixel)*(1.+.9*max(head,.75*tail)), r = abs(at.y)/wide, body = exp(-1.1*r*r)+.10*exp(-.42*r)*smoothstep(9.,5.,abs(at.y));
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // Concentrate the same light into a fine core and a softer halo.
    // Keep the combined energy steady as the rays sweep across the room.
    float narrow = 1.-smoothstep(.42,1.10,pixel/wide);
    float haze = exp(-.074*r*r)*(1.-smoothstep(5.,9.,abs(at.y)));
    body = mix(body,.78*exp(-1.32*r*r)+.36*exp(-5.4*r*r)+(.086-.022*head)*haze,narrow);
  }
#endif
  color = vec4(1.-exp(-(light.rgb*(1.5*light.a+4.*tail)+mix(light.rgb,vec3(1.),.6)*6.*head)*body*smoothstep(0.,.02,runs.x-at.x)*notHidden(there)*open()),1.);
}`;

export const moonVertex = start+`
layout(location=0) in vec4 a; // its size, first
${camera}
out vec2 q;
flat out vec3 toLight; // from its middle to the star, as we see it
flat out vec2 there; // how far it has gathered, and its size in the picture
void main() {
  vec3 e = seen(moon), way = star-moon;
  there = vec2(smoothstep(.55,1.,told.y)*stays(),a.x*look.x/e.z);
  toLight = normalize(vec3(dot(way,toRight),dot(way,toTop),-dot(way,toAhead)));
  q = (vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.2;
  gl_Position = put(onFrame(e)+q*there.y);
}`;
// A small world of dust and craters. It has a side in the night, and it shines when light meets it.
export const moonShader = start+`
precision highp int;
in vec2 q;
flat in vec3 toLight;
flat in vec2 there;
out vec4 color;
uniform float hides, pixel, met; // how brightly it shines because light has just met it
${covered}
${latticeNoise}
${bulkNoise}
void main() {
  float r = length(q);
  vec3 n = vec3(q.x,-q.y,sqrt(max(0.,1.-r*r)));
  float day = smoothstep(-.08,.75,dot(n,toLight)), dust = .72+.5*lumps(n*2.6+4.,3,.1);
  vec3 c = vec3(.86,.93,1.)*dust*(.035+1.9*day+1.6*met*(.35+.65*day));
  float body = smoothstep(1.+pixel/there.y,1.-pixel/there.y,r)*there.x*open();
  color = vec4((1.-exp(-1.4*c))*body,body);
}`;

// How wide the star is in the picture. It grows as it gathers.
const starWide = `float wideStar() { return a.w*look.x/seen(a.xyz).z*(.04+.96*smoothstep(.18,.96,told.x)); }
float shining() { return stays()*smoothstep(.15,.45,told.x); }`;
export const sunVertex = start+`
layout(location=0) in vec4 a;
${camera}
${starWide}
out vec2 q;
flat out float shines, big; // its strength, and its radius in the picture
void main() {
  big = wideStar(); shines = shining();
  q = (vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.03;
  gl_Position = put(onFrame(seen(a.xyz))+q*big);
}`;
// The ball of the star, with the face of the real one.
export const sunShader = start+camera+hallFire+`
in vec2 q;
flat in float shines, big;
out vec4 color;
uniform float hides, strength;
${covered}
void main() {
  float r = length(q), level = sqrt(max(0.,1.-r*r)), fine = pixel/big;
  vec3 c = 1.-exp(-1.15*starFace(normalize(q.x*toRight-q.y*toTop-level*toAhead),level,fine)*strength*.40); c = mix(c,c*c*(3.-2.*c),.35);
  float body = smoothstep(1.+fine,1.-fine,r)*shines*open();
  color = vec4(c*body,body);
}`;
export const starVertex = start+`
layout(location=0) in vec4 a;
${camera}
${starWide}
out vec2 q;
flat out float shines;
void main() {
  shines = shining()*(half_ == 0. ? inside : 1.-inside);
  q = (vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*2.4;
  gl_Position = put(onFrame(seen(a.xyz))+q*wideStar());
}`;
// Its corona has no edge. As long as the shell is closed it stands behind the near plates. In the open one it lies over all of them, as a glare.
export const starShader = start+`
precision highp int;
in vec2 q;
flat in float shines;
out vec4 color;
uniform float hides, seconds, strength, swells;
${covered}
${filmDetail}
${latticeNoise}
${bulkNoise}
void main() {
  float r = length(q), off_ = max(0.,r-1.);
  vec2 way = q*vec2(1.,-1.)/max(r,.01);
  float streams = lump(vec3(way*2.3,.05*seconds))+.6*lump(vec3(way*5.5,.08*seconds+7.));
  vec3 corona = vec3(1.,.44,.10)*(.62*exp(-off_*15.)+.38*exp(-off_*4.6)*(1.+.35*streams)+.10*exp(-off_*1.4)*(1.+.8*streams*smoothstep(0.,.4,off_))+swells*.50*exp(-off_*4.5))*smoothstep(1.13,.35,off_)*smoothstep(.93,1.01,r);
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && r > .93 && r < 1.8) {
    // A short fringe of magnetically swept gas is visible through the
    // image. Keep the long, straight demonstration rays distinct above it.
    float drift = lump(vec3(way*8.+2.*off_,seconds*.057));
    vec2 flow = way+vec2(-way.y,way.x)*off_*(.45*drift+.12*streams);
    float gas = lump(vec3(flow*32.,seconds*.16-4.*off_));
    float fibres = lump(vec3(flow*95.,seconds*.19-8.*off_+16.));
    float ridge = smoothstep(.24,.86,gas+.42*fibres+.28*streams);
    float wind = smoothstep(.93,1.01,r)*(1.-smoothstep(.45,.8,off_));
    corona *= 1.+wind*exp(-4.*off_)*(.24*gas+.18*fibres-.18);
    corona += vec3(1.,.64,.25)*wind*ridge*exp(-8.5*off_)*.26;
  }
#endif
  color = vec4((1.-exp(-corona*strength))*shines*open(),0.);
}`;

export const beamVertex = start+`
layout(location=0) in vec4 a; // its foot in the deck, half its width there
layout(location=1) in vec4 b; // where it would meet the shell, strength
${camera}
out vec2 at; // how far up, and beside it from -1 to 1
flat out float light;
void main() {
  vec2 m = onFrame(seen(a.xyz)), n = onFrame(seen(b.xyz)), way = normalize(n-m+1e-5);
  bool last = (gl_VertexID>>1) == 1;
  at = vec2(last ? 1. : 0.,float(gl_VertexID&1)*2.-1.);
  light = b.w*smoothstep(0.,.25,told.x)*stays()*(.85+.15*sin(seconds*1.3+a.x*40.));
  gl_Position = put((last ? n : m)+vec2(-way.y,way.x)*at.y*a.w*(last ? 9. : 1.));
}`;
// Light on its way from the deck into the model. One sees it only where it is still close together.
export const beamShader = start+`
in vec2 at;
flat in float light;
out vec4 color;
uniform float hides;
${covered}
${filmDetail}
void main() {
  float beam = exp(-3.*at.y*at.y)*(1.-at.y*at.y);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    float halo = exp(-1.7*at.y*at.y)*(1.-at.y*at.y);
    beam += .48*halo+.25*exp(-17.*at.y*at.y-5.*at.x);
  }
#endif
  color = vec4(1.-exp(-vec3(1.,.62,.24)*.13*light*open()*beam*pow(1.-at.x,1.6)*smoothstep(0.,.06,at.x)),1.);
}`;

// ---- The hall ----

// The painting stands in depth, so that one can walk around in it: for every ray the place in the painting that
// it meets. In alpha is what stands before the light: the chair.
/** SAMPLES of every pixel: 4, or 1 for weak computers. */
export const hallShader = samples => room+`
${filmDetail}
uniform sampler2D deck, night, dayOutside, areas, ground, mirror;
uniform vec3 from, toRight, toTop, toAhead, look;
uniform vec3 star, moon, shellOn; // the star, the moon that lights up, and where the shell is in the picture
uniform vec4 mirrorAt; // the lines on which the reflection begins, on the deck, its two steps and the floor
uniform float seconds, power, white, pixel, shadeOf;
uniform float day; // how much of the day still comes through the glass, before it is dimmed for the sculpture
float lumaOf(vec3 c) { return dot(c,vec3(.3,.59,.11)); }
vec2 folded(vec2 p) { p = abs(p); return plate-abs(plate-p); }
vec3 paintAt(vec2 p,float level) { return textureLod(deck,toUV(folded(p)),level).rgb; }
// The bridge as it is in this night, see tools/bake-hall.mjs.
vec3 nightAt(vec2 p,float level) { vec3 c = textureLod(night,toUV(folded(p)),max(0.,level-.39)).rgb; return -log(1.-min(c*c,.98))/1.45; }
vec2 onto(vec3 q) { return eye+vec2(q.x,-q.y)*lens/q.z; }
// The round deck and its steps: how high each lies, and how wide it is.
const vec4 levels = -steps/lens;
const vec3 widths = vec3(1.,1.12,1.245);
vec4 shade(vec2 m) {
  vec3 ray = toAhead+((m.x-look.y)*toRight-(m.y-look.z)*toTop)/look.x;
  // The chair is a flat thing at its place.
  float reach = (seatAt-from.z)/ray.z;
  vec2 pc = onto(from+ray*reach);
  float chair = smoothstep(.22,.78,textureLod(areas,toUV(pc),1.1).b)*step(abs(pc.x-836.),160.);
  // Where the ray meets the window and the consoles. The wall is so even that a few steps get there.
  float t = (wall(eye.x)-from.z)/ray.z; vec3 q;
  ${'t = (wall(onto(from+ray*t).x)-from.z)/ray.z; '.repeat(7)}
  // The floor, the deck and the fronts of its steps stand before them.
  float flat_ = 0., foot = 0.; bool front = false;
  vec2 o2 = from.xz-vec2(0.,6.);
  ${[0, 1, 2, 3].map(i => `{
    float h = (levels[${i}]-from.y)/ray.y;
    if (h > 0. && h < t) {
      vec2 on = o2+ray.xz*h;
      if (${i < 3 ? `dot(on,on) < widths[${i}]*widths[${i}]` : 'textureLod(ground,toUV(folded(onto(from+ray*h))),0.).r > .5'}) { t = h; flat_ = 1.; front = false; foot = mirrorAt[${i}]; }
    }
  }${i < 3 ? `{
    float a = dot(ray.xz,ray.xz), b = dot(o2,ray.xz), c = dot(o2,o2)-widths[${i}]*widths[${i}], d = b*b-a*c;
    if (d > 0.) { float h = (-b-sqrt(d))/a, y = from.y+ray.y*h; if (h > 0. && h < t && y < levels[${i}] && y > levels[${i+1}]) { t = h; flat_ = 0.; front = true; } }
  }` : ''}`).join('\n  ')}
  q = from+ray*t; vec2 p = onto(q);
  // Behind the chair the painting has nothing: there what stands beside it goes on.
  vec2 s = p, over = p;
  float passes = 0.; // in the middle the two sides, which are alike, pass into each other
  if (abs(p.x-836.) < 156. && p.y > 490. && p.y < 792. && flat_ < .5) {
    s.x = 2.*(p.x < 836. ? 680. : 992.)-p.x; over.x = 2.*(p.x < 836. ? 992. : 680.)-p.x;
    passes = .5*smoothstep(34.,0.,abs(p.x-836.));
  }
  // The deck is round: what the chair covers looks like the same ring farther round.
  float ring_ = length(q.xz-vec2(0.,6.));
  float around = atan(q.z-6.,abs(q.x))*.42;
  vec3 other = vec3(max(ring_,.50)*cos(around),q.y,6.+max(ring_,.50)*sin(around));
  float glass = front ? 0. : textureLod(areas,toUV(folded(s)),1.).g*step(p.y,640.)*(1.-flat_);
  float lod = max(0.,log2(3344./1672.*pixel*(t/look.x)*lens/q.z)-.2);
  vec3 paint = paintAt(s,lod), dark = nightAt(s,lod);
  if (passes > 0.) { paint = mix(paint,paintAt(over,lod),passes); dark = mix(dark,nightAt(over,lod),passes); }
  if (flat_ > .5 && ring_ < 1.) { float covered_ = smoothstep(.01,.22,textureLod(areas,toUV(p),4.5).b);
    if (covered_ > 0.) {
      // Under its middle the left and the right side pass into each other.
      vec2 left = onto(other*vec3(-1.,1.,1.)), right = onto(other); float side = smoothstep(-.22,.22,q.x);
      paint = mix(paint,mix(paintAt(left,lod),paintAt(right,lod),side),covered_); dark = mix(dark,mix(nightAt(left,lod),nightAt(right,lod),side),covered_);
    }
  }
  // On the round deck the star of the painting gives way to the one of the model.
  if (flat_ > .5 && ring_ < 1.) dark *= .30+.70*day;
  dark *= 1.+.8*day;
  // The set with its lamps out: a warm lamp has hardly any blue and a cyan screen hardly any red.
  paint *= paint;
  float steel = min(paint.r,paint.b); steel = pow(steel/(1.+2.*steel),.62);
  // A big soft lamp stands in the middle of the hall.
  vec3 to = star-q; float away = length(to), fall = power*2.5/(.80+.62*away*away);
  vec3 n = flat_ > .5 ? vec3(0.,1.,0.) : front ? normalize(vec3(q.x,.0,q.z-6.)) : normalize(vec3(-q.x*.9,p.y < 170. ? -1.1 : .22,-1.));
  float faces = clamp(.18+.95*dot(n,to/away),.05,1.);
  vec2 way = normalize(onto(star)-s+1e-3), step_ = way*2.;
  vec3 a_ = paintAt(s+step_,lod+.5), b_ = paintAt(s-step_,lod+.5);
  float edge = max(0.,min(a_.r,a_.b)-min(b_.r,b_.b))*(1.-flat_);
  vec3 golden = vec3(1.,.56,.17);
  vec3 c = dark+golden*fall*faces*(.014+.86*steel+1.7*edge+flat_*(.035+.55*steel))*vec3(.92,1.,.92);
  vec3 g = moon-q; c += vec3(.55,.75,1.)*white*(.02+.8*steel+1.2*edge)*.11/(.12+dot(g,g));
  // The floor is polished steel, not a mirror: the light in it is soft and drawn out towards us. The joints break it, and every tile lies a little differently.
  if (flat_ > .5) {
    float down = m.y-foot+44., // As steel is rough, the light begins well behind the place under the model.
       tile = cloud(vec2(p.x*.021+3.,p.y*.085))-.5, grain = cloud(vec2(p.x*.30,p.y*.05)+9.)-.5, joint = clamp(steel/(.02+textureLod(deck,toUV(folded(s)),lod+3.5).g),0.,1.);
    vec2 at_ = vec2(m.x+(5.+.06*down)*tile+2.*grain,foot-60.-down*7.), blur = vec2(4.+.06*down,40.+1.1*down);
    vec3 sum = vec3(0.);
    ${[[-2.2, .07], [-1.4, .13], [-.7, .19], [0, .22], [.7, .19], [1.4, .13], [2.2, .07]].map(([k, w], i) => `{ vec2 b = (at_+blur*vec2(${[.8, -.9, .4, 0, -.5, .9, -.7][i].toFixed(1)},${k.toFixed(1)}))/vec2(1600.,900.); sum += ${w}*smoothstep(-.02,.06,b.y)*textureLod(mirror,vec2(b.x,1.-b.y),4.2).rgb; }`).join('\n    ')}
    c += sum*(.25+1.0*joint)*(1.+.5*grain)*1.15*smoothstep(-6.,22.,down)*exp(-max(down,0.)/190.);
#ifdef FILM_DETAIL
    if (filmDetail() > 0.) {
      // The deck was turned on a lathe. A fine circular grain interrupts
      // the reflection. Its frequency falls away at a grazing angle.
      float foot_ = pixel*t/(look.x*max(.015,-ray.y));
      float grooves = (1.-smoothstep(.012,.030,foot_))*cos(122.*ring_+.45*tile);
      float brush = cloud(p*vec2(.11,1.05)+42.)-.5;
      c *= 1.+joint*power*(.065*grooves+.15*brush);
      // A softer pool of warm light where the nine projector beams rise.
      vec2 base = q.xz-vec2(star.x,max(star.z,5.6));
      float pool = exp(-36.*dot(base,base));
      c += golden*power*pool*(.036+.34*joint);
    }
#endif
  }
  // Space outside is far away, dark, and out of focus. It does not move when one walks.
  if (glass > .01) {
    vec2 o = eye+vec2(ray.x,-ray.y)*lens/ray.z;
    float x = o.x/1672., edge_ = 552.-470.*x+118.*x*x, below = smoothstep(-34.,16.,o.y-edge_);
    float band = cloud(vec2(o.x*.0045+o.y*.004,(o.y-edge_)*.016)+20.)*cloud(vec2(o.x*.012,(o.y-edge_)*.045)+5.);
    vec3 sky = vec3(.004,.030,.030)+vec3(.040,.085,.080)*band*band*1.7;
    float veil = cloud(o*vec2(.0042,.0074)+3.);
    vec3 deep = vec3(.0070,.0140,.042)+vec3(.012,.018,.068)*veil*veil+vec3(.040,.007,.010)*smoothstep(.30,.85,.5*cloud(o*vec2(.0031,.0046)+11.)+.32*cloud(o*vec2(.0083,.0100)+5.)+.18*cloud(o*.021))*smoothstep(1000.,100.,o.x+.5*o.y);
    sky = mix(deep,sky+vec3(.002,.005,.010),below)+vec3(.02,.07,.16)*exp(-pow((o.y-edge_-6.)/20.,2.))*.6;
    if (day > 0.) {
      // The day over the green world, as it stood in the window until just now.
      vec3 bright = textureLod(dayOutside,toUV(folded(o)),max(0.,log2(2304./1672.*pixel*lens/look.x)-.3)).rgb;
      bright = -log(1.-min(bright,.97))/1.45;
      sky = mix(sky,bright,day);
    }
    c = mix(c,sky,glass);
  }
  // Behind the shell the hall is seen through its light.
  c *= 1.-.55*shadeOf*smoothstep(1.02,.85,length(m-shellOn.xy)/shellOn.z);
  // The chair: leather and steel in the dark, and light that grazes its edges towards the star.
  vec2 side_ = normalize(onto(star-from*0.)-pc);
  float inside = 0.;
  ${[1, 2, 3, 4, 5, 6].map(i => `inside += textureLod(areas,toUV(pc+side_*${(1.5*i).toFixed(1)}),1.).b;`).join(' ')}
  float rim = pow(clamp(1.-inside/6.,0.,1.),1.5), shape = min(1.,6.*lumaOf(nightAt(pc,lod)));
  // Its back faces us, away from the star. Only its edges and what is raised on its side towards the light catch some.
  float grazes = smoothstep(-90.,130.,dot(pc-vec2(836.,620.),normalize(onto(star)-vec2(836.,620.))));
  // Leather and steel, as in night-watch.mjs: the light of the hall finds its seams and frames, warm from the model over it and from the deck behind it, and a trace of cold from the window. It outlines the chair finely.
  vec3 made = textureLod(deck,toUV(pc),max(0.,lod-.5)).rgb; made *= made; float relief = min(made.r,.45), leather = .3+18.*min(.05,made.g);
  float line_ = smoothstep(.97,.45,textureLod(areas,toUV(pc),1.2).b)*smoothstep(745.,640.,pc.y);
  vec3 seat = nightAt(pc,lod)*.8+golden*power*(rim*(.14+.85*shape)*1.15+.030*grazes*shape)
    +(.0062*leather+.22*relief)*(golden*power*(2.2+2.2*grazes)+vec3(.50,.72,.90)*.9)+golden*power*line_*(.10+.42*grazes);
  c = mix(c,seat,chair);
  // Very faintly the air shows the light.
  float off_ = length(m-shellOn.xy)/shellOn.z;
  c += golden*power*(.030/(1.+pow(off_*1.05,3.)))*(1.-.9*chair);
  // The corners below stay calm: there people speak.
  vec2 k = (m-vec2(800.,900.))/vec2(800.,430.);
  c *= mix(1.,.40,smoothstep(.55,1.05,abs(k.x))*smoothstep(-1.1,-.25,k.y));
  return vec4(1.-exp(-1.45*c),chair);
}
void main() {
  vec2 m = vec2(uv.x*1600.,(1.-uv.y)*900.);
  color = ${samples === 1 ? 'shade(m)' : `.25*(${[[-1, -3], [3, -1], [-3, 1], [1, 3]].map(([x, y]) => `shade(m+pixel*vec2(${x/8},${y/8}))`).join('+')})`};
  color.rgb += dither();
}`;

/** The hall as it was drawn, before the light is laid over it. */
export const copyShader = start+`
in vec2 uv;
out vec4 color;
uniform sampler2D scene;
void main() { color = vec4(texture(scene,uv).rgb,1.); }`;
