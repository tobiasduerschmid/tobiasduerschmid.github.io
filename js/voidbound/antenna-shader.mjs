import { kinds } from './antenna-mesh.mjs';
import { axis, hole, right, up } from './antenna-shape.mjs';
import { covers } from './antenna-painting.mjs';

// How the torn antenna is lit: low gold from the star behind the camera's shoulder, a dark sky, a
// little green from the planet below, and for two seconds the white spot of an inspection lamp.
// All of it is worked out in linear light.

const vec = v => `vec3(${v.map(x => x.toFixed(5)).join(',')})`;
const is = (...names) => names.map(name => `kind == ${kinds[name]}`).join(' || ');

// Where the shadow map is asked, on a spiral over a disc.
const taps = Array.from({ length:12 }, (_, i) => { const r = Math.sqrt((i+.5)/12), a = i*2.39996; return [r*Math.cos(a), r*Math.sin(a)]; });

export const antennaVertex = `#version 300 es
precision highp float;
invariant gl_Position;
layout(location=0) in vec3 position;
layout(location=1) in vec3 facing;
layout(location=2) in vec4 detail; // two coordinates along the surface, the way to the tear, the open sky
layout(location=3) in float finish;
uniform mat3 turn;
uniform vec3 shift;
uniform float size;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform vec3 sun;
uniform bool depthOnly;
uniform vec4 shaded; // the middle and the reach of the shadows
uniform float time;
uniform float texel; // of the shadow map
out vec3 place;
out vec3 normal;
out vec4 along;
out vec3 shadowPosition;
flat out int kind;
void main() {
  kind = int(finish+.5);
  along = detail;
  vec3 spot = position;
  // Loose wires tremble a little with the ship, the more the farther out.
  if (kind >= ${kinds.red} && kind <= ${kinds.yellow} || kind == ${kinds.rubber} || kind == ${kinds.copper}) {
    float loose = detail.z*detail.z, own = dot(floor(position*.35),vec3(1.7,2.3,3.1));
    spot += .045*loose*vec3(sin(1.9*time+own),sin(2.3*time+own*1.7),sin(1.6*time+own*2.3));
  }
  place = turn*spot*size+shift;
  // A frame that mirrors turns the inside of a surface out.
  normal = determinant(turn)*(turn*facing);
  vec3 across = normalize(cross(sun,vec3(0.,1.,0.))), over = cross(across,sun), off = place-shaded.xyz;
  // A surface that the light only grazes would lie in its own shadow.
  if (!depthOnly) off += normal*texel*2.6*sign(dot(normal,sun)+1e-5);
  shadowPosition = vec3(dot(across,off),dot(over,off),-dot(sun,off))/shaded.w;
  vec3 eye = (place-from)*look;
  gl_Position = depthOnly ? vec4(shadowPosition,1.) : vec4(eye.xy*focal/vec2(800.,450.),eye.z-6.,eye.z);
}`;

export const antennaFragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 place;
in vec3 normal;
in vec4 along;
in vec3 shadowPosition;
flat in int kind;
out vec4 color;
uniform vec3 from;
uniform vec3 sun;
uniform float starlight;
uniform vec3 lampAt;
uniform vec3 lampWay;
uniform float lampPower;
uniform float shadowReach;
uniform sampler2D painting;
uniform sampler2D grain;
uniform highp sampler2DShadow shadowMap;

const vec3 starColour = vec3(1.55,.84,.34), skyColour = vec3(.026,.033,.052), planetColour = vec3(.012,.050,.036);
const vec3 bowlAxis = ${vec(axis)}, bowlRight = ${vec(right)}, bowlUp = ${vec(up)};
const float tau = 6.2831853;

float chance(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }

// The grain at a place, for a pixel that is so WIDE in its picture. This works within a branch too.
vec3 grains(vec2 at, float wide) { return textureLod(grain,at,log2(max(1.,256.*wide))).rgb; }

// The light that a disc of the shadow map lets through.
float lit(vec3 at) {
  if (max(abs(at.x-.5),abs(at.y-.5)) > .49) return 1.;
  // Written out one by one: a loop would cost the card much more than its taps.
  return (${taps.map(([x, y]) => `texture(shadowMap,at+vec3(${x.toFixed(4)}*shadowReach,${y.toFixed(4)}*shadowReach,-.0011))`).join('\n    +')})/${taps.length}.;
}

// What polished metal sees: the dark sky, the lit hull and the planet below, and the star.
vec3 around(vec3 ray, float rough) {
  float down = smoothstep(.10+rough*.5,-.35-rough*.5,ray.y);
  vec3 seen = mix(skyColour*(1.2+.8*ray.y),vec3(.030,.046,.040),down);
  // The hull forward of here lies in the light of the star.
  float hull = (ray.y+.34)/(.10+.35*rough);
  seen += starColour*starlight*.15*exp2(-hull*hull)*smoothstep(-.2,.7,dot(ray.xz,sun.xz));
  float limb = (ray.y+.13)/(.035+.28*rough);
  seen += vec3(.05,.13,.17)*exp2(-limb*limb)*(1.-.6*rough);
  return seen;
}

// The share of a groove HALF as wide as given that lies in this pixel, at the distance D from its middle.
float groove(float d, float wide, float pixel) {
  return clamp((wide-d)/pixel+.5,0.,1.)*min(1.,2.*wide/pixel);
}

struct Surface { vec3 body; float metal; float rough; vec3 slope; float shut; };

// The slope of a round head at the way P from its middle, and how much of the pixel it covers.
vec2 rivet(vec2 p, float r, float pixel, inout float cover) {
  float d = length(p), fine = 1.-smoothstep(.35*r,1.3*r,pixel);
  cover = fine*(1.-smoothstep(r-.7*pixel,r+.7*pixel,d));
  return p/r*1.15*cover;
}

// The inside of the bowl: white enamel on metal, twelve years old, and the painting on top of it.
Surface paintedSkin(vec2 p, float tear, float pixel) {
  float r = length(p), a = atan(p.y,p.x);
  vec4 paint = texture(painting,p/${covers.toFixed(1)}+.5);
  vec3 cloudy = grains(p*.061,.061*pixel).rgb, fine = grains(p*.37+.3,.37*pixel).rgb;
  // Sixteen panels, each in two or three pieces, that meet in narrow joints.
  float part = tau/16., sector = floor(a/part), off = (fract(a/part)-.5)*part, joint = r*sin(.5*part-abs(off));
  float outer = step(8.9,r), hoop = min(abs(r-8.9),abs(r-12.55)), gap = min(joint,hoop);
  float own = chance(vec2(sector,outer));
  Surface s;
  s.body = vec3(.56,.545,.51)*(.84+.24*own)*(.74+.46*cloudy.r);
  // Dust gathers along the joints and in streaks.
  s.body *= mix(vec3(1.),vec3(.66,.60,.52),.75*exp2(-gap*3.5)*(.35+cloudy.g)+.35*smoothstep(.55,.85,cloudy.b));
  s.metal = 0.;
  s.rough = .40+.10*own+.16*(cloudy.g-.5);
  s.shut = 1.;
  // The panels are not quite flat, so that each gleams in its own way.
  s.slope = vec3((vec2(own,chance(vec2(sector,outer+7.)))-.5)*.05+(cloudy.rg-.5)*.05,0.);
  s.body = mix(s.body,pow(paint.rgb/max(.004,paint.a),vec3(2.2))*(.90+.2*fine.r),paint.a);
  s.rough = mix(s.rough,.52,paint.a);
  if (tear < 4.6) {
    // Old enamel lets go in flakes, first where the metal was bent.
    float strain = exp2(-max(0.,tear-.10)*2.1), flake = grains(p*.21+.7,.21*pixel).b*.6+fine.g*.4;
    float soft = .012+.35*pixel, bare = smoothstep(-soft,soft,strain*.62-flake+.10);
    vec3 metal = vec3(.60,.60,.60)*(.72+.45*fine.b);
    // Heat has run through the edge: straw, then purple and blue.
    float heat = tear+.55*(cloudy.r-.5)+.25*(fine.r-.5);
    vec3 tint = mix(vec3(.26,.32,.55),vec3(.44,.25,.42),smoothstep(.10,.34,heat));
    tint = mix(tint,vec3(.80,.54,.26),smoothstep(.30,.55,heat));
    metal *= mix(tint*1.35,vec3(1.),smoothstep(.55,1.0,heat));
    s.body = mix(s.body,metal,bare);
    s.metal = bare;
    s.rough = mix(s.rough,.30+.25*fine.g,bare);
    // Soot in streaks away from the blow.
    vec2 away = p-vec2(${hole.map(v => v.toFixed(2)).join(',')});
    float ray = atan(away.y,away.x), streak = grains(vec2(ray*1.9,.13+.012*tear),.4*pixel).r*.65+grains(vec2(ray*5.3,.57+.02*tear),1.1*pixel).g*.45;
    // A piece from the middle of the blow has no such direction.
    streak = mix(cloudy.r*.6+fine.g*.4,streak,smoothstep(2.8,4.4,length(away)));
    float soot = clamp(exp2(-tear*(.55+2.3*(1.-streak)))*1.25*smoothstep(.30,.72,streak+.25*exp2(-tear*2.)),0.,.86)*smoothstep(4.6,3.4,tear);
    s.body *= mix(vec3(1.),vec3(.075,.062,.055),soot);
    s.rough = mix(s.rough,.8,soot);
  }
  // The joints, and a row of rivets on either side of each.
  float seam = groove(gap,.022,pixel);
  s.body *= 1.-.82*seam;
  s.shut *= 1.-.6*seam;
  vec2 out2 = p/max(r,.01), round = vec2(-out2.y,out2.x);
  float step1 = .42, side = sign(off);
  vec2 head = vec2(mod(r,step1)-.5*step1,joint-.15);
  float cover, second;
  vec2 bump = rivet(head,.052,pixel,cover);
  s.slope.xy += bump.x*out2-bump.y*side*round;
  float turns = floor(tau*8.9/step1), arc = (fract(a/tau*turns)-.5)*tau*r/turns;
  bump = rivet(vec2(arc,abs(r-8.9)-.15),.052,pixel,second);
  s.slope.xy += bump.x*round+bump.y*sign(r-8.9)*out2;
  cover = max(cover,second);
  s.body = mix(s.body,s.body*1.08,cover);
  // Pinholes of twelve years in space.
  vec2 cell = p*1.7, home = floor(cell), at = fract(cell)-.5-.6*(vec2(chance(home),chance(home+9.))-.5);
  float pit = chance(home+3.) > .55 ? .012+.045*chance(home+5.)*chance(home+6.) : 0., d = length(at)/1.7;
  float shown = pit > 0. ? 1.-smoothstep(pit,pit+max(pixel,.01),d) : 0.;
  s.body *= 1.-.75*shown*min(1.,pit*2./pixel);
  s.body = mix(s.body,vec3(.62),.5*(1.-smoothstep(0.,pixel+.008,abs(d-pit*1.25)))*step(.001,pit)*min(1.,pit/pixel));
  // The paint has a thickness: its edges catch the light.
  float texel = max(${(covers/3072).toFixed(5)},pixel);
  if (paint.a > .01 && paint.a < .99) {
    float level = log2(max(1.,pixel/${(covers/3072).toFixed(5)}));
    vec2 rise = vec2(textureLod(painting,(p+vec2(texel,0.))/${covers.toFixed(1)}+.5,level).a,textureLod(painting,(p+vec2(0.,texel))/${covers.toFixed(1)}+.5,level).a)-paint.a;
    s.slope.xy -= rise*.35*(1.-smoothstep(.01,.05,pixel));
  }
  s.slope.xy += (fine.rg-.5)*.10*(1.-smoothstep(.02,.10,pixel));
  return s;
}

// Aluminium honeycomb between the sheets. Its walls are thin, and its cells go deep and dark.
Surface honeycomb(vec2 p, vec3 way, float pixel) {
  const float across = .185;
  const vec2 grid = vec2(1.,1.7320508);
  Surface s;
  // Look down into the cells: the floor shifts against the edge of the walls.
  vec2 q = p/across, a = mod(q,grid)-.5*grid, b = mod(q-.5*grid,grid)-.5*grid, near = dot(a,a) < dot(b,b) ? a : b;
  vec2 id = q-near;
  float d = .5-max(abs(near.x),dot(abs(near),vec2(.5,.8660254))), width = pixel/across;
  float wall = clamp((.055-d)/width+.5,0.,1.)*min(1.,.11/width+.35);
  vec2 lean = way.xy/max(.35,way.z);
  vec2 deep = near-lean*1.1;
  float below = .5-max(abs(deep.x),dot(abs(deep),vec2(.5,.8660254)));
  // Where the ray meets a side of the cell, and how far down.
  float hit = clamp(d/max(.05,d-below),0.,1.), side = below < 0. ? 1. : 0.;
  float dim = mix(.03,exp2(-3.2*hit),side);
  float crush = texture(grain,p*.23+.4).r, one = chance(floor(id*2.+.5));
  float detail = 1.-smoothstep(.35,1.1,width);
  float light = mix(.34,mix(dim*.8,1.,wall),detail);
  s.body = mix(vec3(.60,.58,.52),vec3(.62,.52,.36),smoothstep(.45,.75,crush))*light*(.72+.5*one);
  s.metal = .75;
  s.rough = .42;
  s.shut = mix(.55,mix(.12+.6*dim,1.,wall),detail);
  s.slope = vec3((vec2(one,chance(id+4.))-.5)*.5+(texture(grain,p*.5).rg-.5)*.7,0.)*wall;
  return s;
}

Surface plainMetal(vec3 body, float metal, float rough, vec2 st, float marks) {
  vec3 fine = texture(grain,st*vec2(.35,.09)).rgb, broad = texture(grain,st*.05+.2).rgb;
  Surface s;
  s.body = body*(.80+.28*broad.r+.14*(fine.r-.5));
  s.metal = metal;
  s.rough = clamp(rough+.22*(broad.g-.45)+.10*(fine.b-.5),.12,.9);
  s.slope = vec3((fine.rg-.5)*marks,0.);
  s.shut = 1.;
  return s;
}

Surface surface(vec3 way, float pixel) {
  vec2 st = along.xy;
  float tear = along.z;
  if (${is('painted')} && gl_FrontFacing) return paintedSkin(st,tear,pixel);
  if (${is('comb')}) return honeycomb(st,way,pixel);
  if (${is('primer')} && gl_FrontFacing) {
    // The back sheet, green with primer where the honeycomb was glued to it.
    Surface s = plainMetal(vec3(.30,.33,.13),0.,.55,st*3.,.12);
    vec2 q = st/.185, grid = vec2(1.,1.7320508), a = mod(q,grid)-.5*grid, b = mod(q-.5*grid,grid)-.5*grid, near = dot(a,a) < dot(b,b) ? a : b;
    float d = .5-max(abs(near.x),dot(abs(near),vec2(.5,.8660254))), width = pixel/.185, glue = clamp((.07-d)/width+.5,0.,1.)*(1.-smoothstep(.3,1.,width));
    vec3 cloudy = texture(grain,st*.3).rgb;
    float bare = smoothstep(.44,.48,cloudy.b*.6+.55*exp2(-tear*2.4)+.35*(texture(grain,st*1.3).r-.4)), heat = tear+.6*(cloudy.r-.5);
    vec3 metal = vec3(.42)*mix(mix(vec3(.30,.36,.66),vec3(.62,.36,.50),smoothstep(.05,.3,heat)),mix(vec3(1.,.70,.36),vec3(1.),smoothstep(.45,1.1,heat)),smoothstep(.2,.5,heat));
    s.body = mix(s.body*(1.-.35*glue),metal*(.7+.5*cloudy.g),bare);
    s.metal = bare;
    s.rough = mix(.55,.42+.2*cloudy.g,bare);
    s.body *= 1.-.7*smoothstep(.55,.8,cloudy.r)*exp2(-tear*.7);
    s.slope.xy += (cloudy.rg-.5)*.35;
    return s;
  }
  if (${is('primer')}) return plainMetal(vec3(.42,.42,.40),0.,.5,st*3.,.10);
  if (${is('painted')}) {
    Surface s = plainMetal(vec3(.55,.52,.47),1.,.34,st*4.,.3);
    s.body *= mix(vec3(.55,.42,.62),vec3(1.),smoothstep(.1,.6,tear+.3*(texture(grain,st*.3).r-.5)));
    return s;
  }
  if (${is('torn')}) return plainMetal(vec3(.80,.78,.74),1.,.26,st*5.,.35);
  if (${is('machined')}) return plainMetal(vec3(.60,.60,.60),.62,.36,st*vec2(1.,6.),.07);
  if (${is('bolt')}) return plainMetal(vec3(.40,.39,.38),1.,.30,st*9.,.12);
  if (${is('enamel')}) {
    // The struts: white enamel, with its scars, and burnt where they broke.
    Surface s = plainMetal(vec3(.60,.585,.55),0.,.36,vec2(st.x*3.,st.y),.03);
    vec3 cloudy = texture(grain,vec2(st.x*.8,st.y*.22)).rgb;
    float flaked = texture(grain,vec2(st.x*3.1,st.y*.9)+.3).g, worn = smoothstep(.63,.655,cloudy.b*.72+.6*exp2(-tear*2.6)*step(tear,2.5)+.22*(flaked-.35));
    s.body *= mix(vec3(1.),vec3(.58,.50,.42),smoothstep(.42,.75,cloudy.r)*.7+.4*smoothstep(.5,.7,flaked)*cloudy.g);
    s.body = mix(s.body,vec3(.50,.49,.47),worn);
    s.metal = worn;
    s.body *= mix(vec3(1.),vec3(.42,.34,.36),exp2(-tear*3.2)*smoothstep(.2,.7,cloudy.g+.3));
    return s;
  }
  if (${is('rubber')}) return plainMetal(vec3(.030,.030,.033),0.,.46,st*vec2(2.,2.),.10);
  if (${is('copper')}) return plainMetal(vec3(.90,.44,.22),1.,.26,st*3.,.1);
  if (${is('foil')}) {
    // Crinkled foil: every facet catches another part of the sky.
    vec2 q = st*vec2(1.7,2.6);
    vec3 a = texture(grain,q*.11).rgb, b = texture(grain,q*.31+.4).rgb;
    return Surface(vec3(.93,.60,.20),1.,.20,vec3((a.rg-.5)*1.3+(b.rg-.5)*.9,0.),.9);
  }
  vec3 jacket = ${is('red')} ? vec3(.42,.028,.018) : ${is('white')} ? vec3(.58,.56,.50) : ${is('blue')} ? vec3(.025,.075,.26) : ${is('yellow')} ? vec3(.62,.34,.03) : vec3(.012);
  return plainMetal(jacket,0.,${is('dark')} ? .7 : .38,st*vec2(2.,2.),.05);
}

struct Finish { vec3 diffuse; vec3 f0; float alpha; float ndv; };

// What a light from one WAY adds, on the whole and in the gloss.
vec3 shine(Finish s, vec3 n, vec3 plain, vec3 view, vec3 way, vec3 power) {
  // The shape of the metal decides where the light ends, not its scratches.
  float ndl = min(max(0.,dot(n,way)),max(0.,dot(plain,way)*4.));
  vec3 h = normalize(way+view);
  float a2 = s.alpha*s.alpha, k = .5*s.alpha, ndh = clamp(dot(n,h),0.,1.), d = ndh*ndh*(a2-1.)+1.;
  float gloss = a2/(3.14159*d*d)*.25/((ndl*(1.-k)+k)*(s.ndv*(1.-k)+k));
  vec3 fresnel = s.f0+(1.-s.f0)*pow(1.-clamp(dot(view,h),0.,1.),5.);
  return power*ndl*(s.diffuse*(1.-fresnel)+fresnel*min(gloss,6.)*.9);
}

void main() {
  vec3 gap = from-place, view = normalize(gap), n = normalize(gl_FrontFacing ? -normal : normal);
  // Two directions along the surface, from the way that its coordinates run over the screen.
  vec3 px = dFdx(place), py = dFdy(place);
  vec2 sx = dFdx(along.xy), sy = dFdy(along.xy);
  vec3 crossX = cross(n,px), crossY = cross(py,n);
  vec3 s1 = crossY*sx.x+crossX*sy.x, t1 = crossY*sx.y+crossX*sy.y;
  float far = inversesqrt(max(1e-12,max(dot(s1,s1),dot(t1,t1))));
  s1 *= far; t1 *= far;
  // The width of a pixel in the coordinates of the surface.
  float pixel = max(1e-4,.5*(length(sx)+length(sy)));
  Surface s = surface(vec3(dot(view,normalize(s1+1e-6)),dot(view,normalize(t1+1e-6)),max(.02,dot(view,n))),pixel);
  vec3 plain = n;
  n = normalize(n+s.slope.x*s1+s.slope.y*t1);
  if (dot(n,view) < .02) n = normalize(n+view*(.02-dot(n,view)));
  // Where the surface bends within a pixel its gloss is that much wider. Otherwise single
  // pixels would light up and go out while the camera moves.
  vec3 bentX = dFdx(n), bentY = dFdy(n);
  float rough = clamp(sqrt(s.rough*s.rough+min(.25,.6*(dot(bentX,bentX)+dot(bentY,bentY)))),.10,1.);

  float open = along.w*s.shut;
  // Within the bowl one side sees the lit other side, and little of the planet.
  bool inside = ${is('painted','comb','primer')};
  // The ship forward of here throws the soft edge of her own shadow over the foot of the fork.
  float risen = shadowPosition.y+.16*shadowPosition.x;
  float visible = dot(plain,sun) < 0. ? 0. : lit(.5+.5*shadowPosition)*mix(.05,1.,smoothstep(-.88,-.55,risen)), ndv = clamp(dot(n,view),.02,1.);
  vec3 star = starColour*starlight;
  float up2 = .5+.5*n.y;
  vec3 fill = mix(planetColour*1.15,skyColour,smoothstep(.12,.72,up2))*open;
  fill += star*(inside ? .036 : .020)*open*(.6+.6*max(0.,dot(n,-reflect(sun,bowlAxis))));

  vec3 base = s.body, f0 = mix(vec3(.04),base,s.metal), diffuse = base*(1.-s.metal);
  vec3 rgb = diffuse*fill;
  float alpha = rough*rough;
  vec3 ray = reflect(-view,n), glance = f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-ndv,5.);
  vec3 mirrored = around(ray,rough);
  // In the bowl a metal edge mostly mirrors the bowl.
  if (inside) mirrored += star*.05;
  rgb += glance*mirrored*open;

  Finish finish = Finish(diffuse,f0,alpha,ndv);
  if (visible > 0.) rgb += shine(finish,n,plain,view,sun,star*visible);
  if (lampPower > 0.) {
    vec3 way = normalize(lampAt-place);
    float cone = dot(-way,lampWay), spot = smoothstep(.9905,.9975,cone);
    // The reflector of the lamp leaves a brighter heart and a faint ring.
    spot = spot*(.80+.35*smoothstep(.9975,.9996,cone))+.05*smoothstep(.975,.9915,cone);
    if (spot > .001) rgb += shine(finish,n,plain,view,way,vec3(1.02,1.03,1.05)*lampPower*spot*open);
  }
  // Film rolls off slowly towards white and keeps the colour of what is bright.
  float bright = max(rgb.r,max(rgb.g,rgb.b)), kept = bright < .42 ? bright : .42+.50*(1.-exp(-(bright-.42)/.62));
  rgb *= kept/max(bright,1e-4);
  rgb = mix(rgb,vec3(kept),.22*smoothstep(.7,.95,kept));
  color = vec4(pow(max(rgb,0.),vec3(1./2.2))+(chance(gl_FragCoord.xy)-.5)/255.,1.);
}`;
