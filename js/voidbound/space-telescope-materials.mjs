import { finishes } from './space-telescope-finishes.mjs';
import { pitch, secondaryMirror } from './space-telescope-mirror.mjs';
import { hull } from './space-telescope-module.mjs';
import { filmDetail } from './film-detail.mjs';
import { telescopeCoatings } from './space-telescope-coatings.mjs';

const kinds=Object.entries(finishes).map(([name,i])=>`const int ${name}=${i};`).join('\n');

// The shoulder of film, a slightly cool balance, and the screen's curve.
const filmCurve = `
vec3 toScreen(vec3 rgb) {
  rgb=(rgb*(2.51*rgb+.01))/(rgb*(2.43*rgb+.59)+.14);
  return pow(clamp(rgb*vec3(.96,1.,1.06),0.,1.),vec3(1./2.2));
}
`;

// Crumpled foil is a field of small flat facets with sharp folds between
// them. Two scales of random tilts are worked out once and repeat after
// one tile. Red and green tilt the surface, blue is its height.
export const reliefShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
vec3 chance(vec2 p) {
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yxz+33.33);
  return fract((v.xxy+v.yzz)*v.zyx);
}
// The slope of a sheet that is folded along the edges of small triangles.
vec3 folded(vec2 p,float tile,float seed) {
  vec2 id=floor(p), f=p-id;
  float turned=step(.5,chance(mod(id,tile)+seed+9.).x);
  if(turned>.5) f.x=1.-f.x;
  vec2 across=vec2(turned>.5 ? -1. : 1.,1.);
  float corner[4];
  for(int i=0;i<4;i++) {
    vec2 o=vec2(i&1,i>>1);
    if(turned>.5) o.x=1.-o.x;
    corner[i]=chance(mod(id+o,tile)+seed).y;
  }
  bool low=f.x+f.y<1.;
  vec2 slope=low ? vec2(corner[1]-corner[0],corner[2]-corner[0]) : vec2(corner[3]-corner[2],corner[3]-corner[1]);
  float edge=min(abs(f.x+f.y-1.)*.7071,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
  return vec3(slope*across,1.-smoothstep(0.,.05,edge));
}
void main() {
  // Bend and turn the grids, so that no fold stays straight for long.
  const float turn=6.2831853;
  vec2 bend=.030*vec2(sin(turn*(2.*uv.y+uv.x)),cos(turn*(uv.y-2.*uv.x)))
    +.013*vec2(sin(turn*(5.*uv.y-3.*uv.x)),cos(turn*(4.*uv.x+3.*uv.y)))
    +.004*vec2(sin(turn*(13.*uv.y+6.*uv.x)),cos(turn*(11.*uv.x-7.*uv.y)));
  const mat2 a=mat2(5.,2.,-2.,5.), b=mat2(9.,-7.,7.,9.), c=mat2(29.,11.,-11.,29.);
  vec3 large=folded(a*(uv+bend),29.,3.);
  vec3 middle=folded(b*(uv-bend),130.,41.);
  vec3 fine=folded(c*(uv+.6*bend),962.,87.);
  vec2 tilt=.46*large.xy*a/5.4+.40*middle.xy*b/11.4+.20*fine.xy*c/31.;
  color=vec4(clamp(.5+.5*tilt,0.,1.),.5*large.z+.35*middle.z+.15*fine.z,1.);
#ifdef FILM_DETAIL
  // One reusable sheet of fine, filtered grain for the other finishes.
  color.a=chance(floor(gl_FragCoord.xy)).x;
#endif
}`;

// The depth pass and the visible pass must agree to the last bit.
const place = `
uniform mat4 projection;
uniform vec2 shift;
invariant gl_Position;
vec4 onFilm(vec3 p) {
  vec4 q=projection*vec4(p,1.);
  return q+vec4(shift*q.w,0.,0.);
}`;
export const surfaceVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 surface;
layout(location=3) in float finish;
out vec3 at;
out vec3 bend;
out vec2 st;
flat out int kind;
${place}
void main() {
  at=position;
  bend=normal;
  st=surface;
  kind=int(finish+.5);
  gl_Position=onFilm(position);
}`;
export const depthVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
${place}
void main() { gl_Position=onFilm(position); }`;
export const depthFragment = `#version 300 es
precision highp float;
out vec4 color;
void main() { color=vec4(0.); }`;

// One exposure: hard sunlight from one point of the Sun's disc, and the
// glow of space and Earth from one direction. Both are held back by a
// shadow map. The sum of many exposures is a photograph with soft
// shadows, dark gaps and clean edges.
// `linear` film adds up light. A device that can only draw into eight bits
// adds up finished pictures instead, or the shadows would show steps.
export const surfaceFragment = linear => `#version 300 es
precision highp float;
precision highp sampler2DShadow;
${linear ? 'const float brightest=14.;\nvec3 onto(vec3 light) { return min(light,vec3(brightest)); }' : filmCurve+'vec3 onto(vec3 light) { return toScreen(light); }'}
in vec3 at;
in vec3 bend;
in vec2 st;
flat in int kind;
out vec4 color;
uniform vec3 eye, sun, sky, earth, fill;
uniform mat4 sunView, skyView;
uniform sampler2DShadow sunMap, skyMap;
uniform sampler2D relief, labels, basalt;
uniform float share;
${filmDetail}
${kinds}
const float pi=3.14159265;
// Corner and flat side of a mirror segment, and the radius of the hull.
const float pitch=${pitch.toFixed(4)}, halfWidth=${(pitch*Math.sqrt(3)/2).toFixed(4)}, hullRadius=${hull.toFixed(4)};
float sq(float x) { return x*x; }
float chance(vec2 p) {
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}

struct Surface { vec3 base; float metal; float rough; vec3 n; float sheen; };

// What a polished part sees: black space, Earth with its lit edge, and
// the rest of the telescope as a few simple bodies.
// A bright round thing far away, brighter on the side of the Sun.
vec3 lit(vec3 d,vec3 middle,float rough) {
  float wide=.05+.9*rough;
  float body=smoothstep(.90-wide,.90+.35*wide,dot(d,middle));
  float day=smoothstep(-.35,.45,dot(d-middle,normalize(sun-middle*dot(sun,middle))));
  return body*mix(vec3(.10,.22,.42),vec3(.62,.80,1.),day)/(1.+1.6*rough);
}
vec3 space(vec3 d,float rough) {
  return vec3(.0025,.003,.0045)+max(lit(d,earth,rough),lit(d,fill,rough));
}
vec3 surroundings(vec3 d,float rough) {
  vec3 light=space(d,rough);
  // The dark frame and the pale backs of the segments.
  if(at.z<-.95 && d.z>.02) {
    vec2 hit=at.xy+d.xy*(-.6-at.z)/d.z;
    float r=length(hit);
    vec3 frame=vec3(.075,.074,.072)*(1.+.5*sin(2.1*hit.x+1.3)*sin(1.9*hit.y));
    light=mix(light,frame,(1.-smoothstep(2.5,3.1+rough,r))*smoothstep(.02,.12+rough,d.z));
  }
  // The foil hull, as the mirror's side sees it.
  float a=dot(d.xy,d.xy), b=dot(at.xy,d.xy), c=dot(at.xy,at.xy)-sq(hullRadius);
  float h=b*b-a*c;
  if(c>.12 && h>0. && b<0.) {
    float t=(-b-sqrt(h))/a, z=at.z+t*d.z;
    vec3 n=vec3((at.xy+t*d.xy)/hullRadius,0.);
    vec3 hull=vec3(.34,.33,.31)*max(0.,dot(n,sun))+vec3(.010,.013,.020);
    // Parts farther out see it small and faint, without the edge of this simple shape.
    light=mix(light,hull,(1.-smoothstep(.5,1.3,c))*smoothstep(-2.7-rough,-2.5,z)*(1.-smoothstep(-1.4,-1.2+rough,z)));
  }
  return light;
}

// Tilt the surface along its own coordinates, which are in metres.
vec3 tilted(vec3 n,vec2 slope) {
  vec3 px=dFdx(at), py=dFdy(at);
  vec2 sx=dFdx(st), sy=dFdy(st);
  vec3 s=px*sy.y-py*sx.y, t=py*sx.x-px*sy.x;
  float side=sign(sx.x*sy.y-sy.x*sx.y);
  s=normalize(s*side-n*dot(n,s*side)+1e-9);
  t=normalize(t*side-n*dot(n,t*side)+1e-9);
  return normalize(n+slope.x*s+slope.y*t);
}
vec3 creased(float scale) {
  vec3 a=texture(relief,st*scale,-.7).xyz;
  vec3 b=texture(relief,mat2(.8,.6,-.6,.8)*st*scale*.43+.31,-.7).xyz;
  return vec3(2.*(a.xy-.5)+1.6*(b.xy-.5),max(a.z,b.z));
}
vec3 foilOf(vec3 n,float scale,float depth) { return tilted(n,depth*creased(scale).xy); }
${telescopeCoatings}

// Rows of cells with cut corners, two bright busbars and hair-fine fingers.
// Each cell is glued at its own slight angle.
Surface solarCells(vec3 n) {
  const vec2 size=vec2(.0822,.0600);
  vec2 q=st/size, id=floor(q), f=(q-id-.5)*size;
  vec2 d=abs(f)-.5*size+vec2(.0016);
  float cut=max(max(d.x,d.y),(d.x+d.y+.010)*.7071);
  float pixel=.6*fwidth(st.x)+.6*fwidth(st.y);
  float glass=1.-smoothstep(-pixel,pixel,cut);
  float bus=1.-smoothstep(.0007,.0007+pixel,abs(abs(f.y)-.0145));
  float weave=chance(id+7.);
  // A string of cells ends at every twelfth row, with a wider gap.
  Surface s;
  vec3 blue=mix(vec3(.010,.030,.125),vec3(.018,.062,.215),weave);
  blue*=.85+.3*chance(floor(st/vec2(.0274,.06))+3.);
  s.base=mix(vec3(.105,.098,.088),blue,glass);
  s.base=mix(s.base,vec3(.40,.41,.43),bus*glass*.8);
  s.metal=.0;
  s.rough=mix(.55,.13,glass);
  s.sheen=.35*glass;
  s.n=tilted(n,glass*.030*(vec2(chance(id),chance(id+31.))-.5));
  return s;
}

Surface surface(vec3 n) {
  float grime=.33+.30*(textureLod(basalt,st*.7+at.xy*.11,3.5).r-.33);
  float speck=.33+.35*(texture(basalt,st*2.3+at.yz*.31).r-.33);
  Surface s=Surface(vec3(.5),1.,.35,n,0.);
  if(kind==carbon) {
    // Twill: the weave turns its shine by a quarter from tow to tow.
    vec2 w=st/.0062;
    float over=step(2.,mod(floor(w.x)+floor(w.y),4.));
    float seen=1.-smoothstep(.2,.7,max(fwidth(w.x),fwidth(w.y)));
    s.base=vec3(.020,.021,.024)*(1.+.7*seen*(over-.5))*(.7+.9*grime);
    s.metal=0.;
    s.rough=.34;
  } else if(kind==aluminium) {
    s.base=vec3(.74,.745,.75)*(.80+.5*grime);
    s.metal=.8;
    s.rough=.26+.35*speck;
    // Thin sheets buckle a little between their screws.
    s.n=tilted(n,.035*creased(.21).xy);
  } else if(kind==titanium) {
    s.base=vec3(.33,.32,.315)*(.75+.7*grime);
    s.metal=.85;
    s.rough=.34+.3*speck;
  } else if(kind==steel) {
    s.base=vec3(.70,.70,.69);
    s.rough=.24+.2*speck;
  } else if(kind==anodized) {
    s.base=vec3(.030,.031,.034)*(.7+1.1*grime);
    s.metal=.35;
    s.rough=.38+.2*speck;
  } else if(kind==blackBox) {
    s.base=vec3(.016)*(.6+grime);
    s.metal=0.;
    s.rough=.45;
  } else if(kind==beryllium) {
    // Milled in arcs: the cutter leaves fine rings on ribs and floors.
    float cutter=sin(900.*length(fract(at.xy*2.9)-.5))*(1.-smoothstep(.002,.006,fwidth(at.x)+fwidth(at.y)));
    s.base=vec3(.52,.52,.52)*(.75+.7*grime);
    s.metal=.66;
    s.rough=.36+.22*speck;
    s.n=tilted(n,vec2(.03*cutter)+.05*(vec2(speck,texture(basalt,st*1.7+.4).r)-.36));
  } else if(kind==gold) {
    s.base=vec3(1.,.66,.22);
    s.rough=.24;
    s.sheen=1.;
  } else if(kind==brass) {
    s.base=vec3(.83,.62,.33)*(.7+.6*speck);
    s.rough=.30;
  } else if(kind==primary || kind==secondary) {
    s.base=vec3(1.,.72,.30);
    s.rough=.04;
  } else if(kind==silverFoil) {
    s.base=vec3(.86,.86,.85);
    s.n=foilOf(n,1.15,1.05);
    s.rough=.17;
    s.sheen=.6;
  } else if(kind==amberFoil) {
    s.base=vec3(1.,.50,.13);
    s.n=foilOf(n,1.4,1.0);
    s.rough=.16;
    s.sheen=.6;
  } else if(kind==goldFoil) {
    s.base=vec3(1.,.67,.24);
    s.n=foilOf(n,.85,.95);
    s.rough=.20;
    s.sheen=.6;
  } else if(kind==blackFoil) {
    s.base=vec3(.035,.034,.037);
    s.metal=.4;
    s.n=foilOf(n,1.1,.7);
    s.rough=.25;
  } else if(kind==tape) {
    s.base=vec3(.74,.75,.76)*(.8+.5*grime);
    s.n=foilOf(n,3.,.16);
    s.rough=.24;
  } else if(kind==whitePaint) {
    s.base=vec3(.70,.70,.685)*(.86+.34*grime);
    s.metal=0.;
    s.rough=.48;
  } else if(kind==cells) {
    s=solarCells(n);
  } else if(kind==label) {
    s.base=pow(texture(labels,st).rgb,vec3(2.2));
    s.metal=0.;
    s.rough=.35;
  } else if(kind==whiteWire || kind==amberWire || kind==blackWire) {
    s.base=kind==whiteWire ? vec3(.62,.62,.60) : kind==amberWire ? vec3(.52,.26,.07) : vec3(.022);
    s.metal=0.;
    s.rough=.34;
  } else if(kind==handrail) {
    s.base=vec3(.80,.50,.07);
    s.metal=0.;
    s.rough=.36;
  } else if(kind==glass) {
    s.base=vec3(.01,.012,.03);
    s.metal=0.;
    s.rough=.05;
  } else if(kind==heatTint) {
    // Straw, purple and blue: the colours that heat leaves on titanium.
    float hot=st.y/.27;
    s.base=mix(vec3(.55,.42,.27),vec3(.35,.26,.36),smoothstep(.1,.45,hot));
    s.base=mix(s.base,vec3(.22,.29,.44),smoothstep(.4,.75,hot));
    s.base=mix(s.base,vec3(.44,.43,.42),smoothstep(.75,1.,hot));
    s.rough=.26;
  } else if(kind==kapton) {
    s.base=vec3(.16,.13,.10);
    s.metal=0.;
    s.rough=.5;
  }
  return s;
}

// The secondary mirror bulges towards us. In it stands the main mirror,
// small and complete, with the light of the sky on its gold.
vec3 inSecondary(vec3 d) {
  float t=-at.z/d.z;
  vec2 p=at.xy+t*d.xy;
  // Around it lies the dark, and at its rim the glow of Earth and hull.
  vec3 rgb=space(d,.1)+vec3(.006,.004,.003)+vec3(.09,.058,.022)*sq(smoothstep(.30,1.,length(at.xy)/${secondaryMirror.radius.toFixed(2)}));
  if(d.z>=0.) return rgb;
  vec3 near=segmentAt(p);
  float shell=max(max(abs(near.x),abs(near.y)),abs(near.z));
  vec2 centre=segmentCentre(near);
  vec2 v=abs(p-centre);
  float edge=max(v.y,v.x*.8660254+v.y*.5)-halfWidth*.965;
  float pixel=max(.004,fwidth(p.x)+fwidth(p.y));
  float hex=(1.-smoothstep(-pixel,pixel,edge))*step(.5,shell)*step(shell,2.5);
  // Every segment has its own slope, so each shows another part of the sky.
  float sweep=dot(p,vec2(-.20,.17))+.10*(chance(near.xy+5.)-.5)+.16*dot(p-centre,vec2(-.5,.7));
  vec3 gold=mix(vec3(.16,.075,.018),vec3(1.5,1.02,.44),smoothstep(-.5,.55,sweep));
  gold+=vec3(.9,.8,.55)*exp(-sq((sweep-.22)*9.));
  vec3 surround=mix(rgb,vec3(.012,.010,.009),step(shell,2.5));
#ifdef FILM_DETAIL
  if(filmDetail()>0.) return coatedMirror(d,centre,edge,pixel,gold,surround,hex);
#endif
  return mix(surround,gold,hex);
}

float visible(sampler2DShadow map,mat4 view,vec3 p) {
  vec3 q=(view*vec4(p,1.)).xyz*.5+.5;
  return texture(map,q);
}
float lobe(float nh,float rough) {
  float a=sq(sq(rough));
  return a/(pi*sq(nh*nh*(a-1.)+1.));
}
float masking(float nl,float nv,float rough) {
  float k=sq(rough+1.)*.125;
  return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k));
}
void main() {
  vec3 v=normalize(eye-at), g=normalize(bend);
#ifdef FILM_DETAIL
  if(filmDetail()>0. && kind==secondary) g=dishNormal();
#endif
  if(dot(g,v)<0.) g=-g;
  Surface s=surface(g);
  float cavity=1.;
#ifdef FILM_DETAIL
  if(filmDetail()>0.) cavity=finishOptics(s);
#endif
  if(dot(s.n,v)<.02) s.n=normalize(s.n+v*(.04-dot(s.n,v)));
  float nv=max(.02,dot(s.n,v));
  vec3 mirrorTint=mix(vec3(.045),s.base,s.metal), paint=s.base*(1.-s.metal)/pi;
  vec3 rgb=vec3(0.);

  // Sunlight.
  float nl=dot(s.n,sun);
  if(nl>0. && dot(g,sun)>-.05) {
    float open=visible(sunMap,sunView,at+.0045*g+.004*sun)*smoothstep(-.05,.03,dot(g,sun));
    vec3 h=normalize(v+sun);
    float nh=max(0.,dot(s.n,h));
    // Curvature inside one pixel widens the highlight and dims it.
    float spread=min(.18,.35*(dot(dFdx(s.n),dFdx(s.n))+dot(dFdy(s.n),dFdy(s.n))));
    float rough=sqrt(min(1.,s.rough*s.rough+spread));
    vec3 fresnel=mirrorTint+(1.-mirrorTint)*pow(1.-max(0.,dot(h,v)),5.);
    vec3 shine=fresnel*min(18.,lobe(nh,rough)*masking(nl,nv,rough));
    // Foil has many finer wrinkles than one can draw. They scatter a veil.
    shine+=s.sheen*fresnel*.8*lobe(nh,.62)*masking(nl,nv,.62);
    rgb+=vec3(1.,.965,.90)*3.5*nl*open*(paint+shine);
  }

  // The rest of the sky, one direction at a time.
  float toSky=visible(skyMap,skyView,at+.016*g+.022*sky);
  float fromEarth=sq(max(0.,dot(sky,earth))), filled=sq(max(0.,dot(sky,fill)));
  // Earth lights what faces it. The fill does the same for the shadows.
  vec3 skylight=vec3(.030,.030,.032)+vec3(.34,.58,1.)*(.8*fromEarth+1.9*filled);
  rgb+=4.*pi*skylight*toSky*max(0.,dot(s.n,sky))*(paint+.18*mirrorTint/pi);

  // Reflections fade where the reflected part of the sky is covered.
  vec3 r=reflect(-v,s.n);
  float open=toSky*6.*sq(max(0.,dot(r,sky)));
  vec3 fresnel=mirrorTint+(max(vec3(1.-s.rough),mirrorTint)-mirrorTint)*pow(1.-nv,5.);
  if(kind==secondary) rgb+=fresnel*inSecondary(r);
  else rgb+=fresnel*surroundings(r,s.rough)*mix(open,1.,.12*(1.-s.rough));
#ifdef FILM_DETAIL
  if(filmDetail()>0. && kind!=secondary) rgb+=glancingLight(s,r,nv,open);
#endif
  // The coated front of the mirror is bright, and its rim shows it.
  if(kind==gold) rgb+=s.base*.75*smoothstep(-.35,.75,s.n.z+.35*r.z);
  // The front of the main mirror sends a little warm light up the struts.
  if(at.z>.35) {
    vec3 down=vec3(0.,0.,.2)-at;
    float reach=1./(1.+.10*dot(down,down));
    rgb+=vec3(1.,.62,.22)*.42*reach*max(0.,dot(s.n,normalize(down)))*(paint*pi+.10);
  }
  // The sunlit side of the hull brightens what stands between it and the
  // mirrors, or the grazing Sun would leave their backs without form.
  if(at.z>-1.2) {
    vec3 side=vec3(normalize(sun.xy)*hullRadius,-1.75)-at;
    rgb+=vec3(1.,.95,.86)*.62/(1.+.55*dot(side,side))*max(0.,dot(s.n,normalize(side)))*(.4+.6*toSky)*(paint*pi+.25*mirrorTint);
  }
  color=vec4(onto(rgb*cavity),1.)*share;
}`;

// From light to a print, with a little halo around the brightest spots.
// `presence` lets a late picture appear slowly.
export const developShader = linear => `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D exposure;
uniform float presence;
${filmCurve}
void main() {
  vec4 light=textureLod(exposure,uv,0.);
  ${linear ? `vec3 halo=vec3(0.);
  for(int level=2;level<7;level++) {
    halo+=max(textureLod(exposure,uv,float(level)).rgb-.55,0.)*exp2(-.5*float(level));
  }
  vec3 rgb=toScreen(light.rgb+.07*halo);` : 'vec3 rgb=light.rgb;'}
  // The flight skips what is empty. A trace of cover keeps the halo.
  color=vec4(rgb,max(light.a,.01*smoothstep(0.,.05,max(rgb.r,rgb.b))))*presence;
}`;
