import { bulkNoise, latticeNoise } from './orbit-noise.mjs';

// The ringed planet: dark basalt with ridges and craters, broken along a net
// of glowing cracks, with a coarse ring of rubble and ice. Lengths are in
// radii of the planet.
//
// Its ground is painted once on a map of the globe: once around from left to
// right, the poles below and above. The first map holds the colour of the
// ground and the cracks, the second the slope of the relief to the east and
// north and the warmth of the rock beside a crack.
const steepest = 2.5;

const crustShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 unit;
${latticeNoise}
${bulkNoise}
// The finest shape that the map can hold.
float pixel;
// Bowls of all sizes with a raised lip.
float bowls(vec3 p) {
  vec3 cell=floor(p);
  float height=0.;
  for (int z=-1;z<=1;z++) for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec3 c=cell+vec3(x,y,z);
    vec4 h=lattice(c.xy+c.z*vec2(61.,29.));
    float size=.2+.5*h.w*h.w, r=length(p-c-.2-.6*h.xyz)/size;
    if (r<1.6) height+=size*(r<1. ? .9*(r*r-1.)+.28 : .28*exp(-9.*(r-1.)*(r-1.)-1.8*(r-1.)));
  }
  return height;
}
float land(vec3 m,float pixel) {
  float ridge=1.-abs(lumps(m*2.3+.5*lump(m*3.1),6,2.3*pixel))*2.;
  return .05*ridge+.055*bowls(m*3.4)+.03*bowls(m*8.3+5.)*smoothstep(.3,.1,8.*pixel)+.012*lumps(m*21.,4,21.*pixel);
}
// The net along which the crust has broken: the distance to the nearest
// border between two plates.
float border(vec3 p) {
  vec3 cell=floor(p);
  float first=9., second=9.;
  for (int z=-1;z<=1;z++) for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec3 c=cell+vec3(x,y,z);
    float d=length(p-c-lattice(c.xy+c.z*vec2(47.,83.)).xyz);
    if (d<first) { second=first; first=d; } else second=min(second,d);
  }
  return second-first;
}
// How hot the cracks are, X, and how far their warmth reaches, Y.
vec2 cracks(vec3 m) {
  vec3 bent=m+.05*vec3(lumps(m*6.,4,6.*pixel),lumps(m*6.+9.,4,6.*pixel),lumps(m*6.+21.,4,6.*pixel));
  float wide=.012+.03*smoothstep(-.2,.7,lump(m*4.)), least=1.6*pixel;
  float large=border(bent*2.6);
  float line=min(1.,wide*2.6/(wide*2.6+least))*exp(-large/(wide*2.6*.5+least))
    +.4*min(1.,.05/(.05+4.*pixel))*exp(-border(bent*7.1)/(.05+5.*pixel));
  return vec2(min(1.2,line)/1.2,exp(-large/.16)*smoothstep(.012,.042,wide));
}
void main() {
  vec2 at=gl_FragCoord.xy*unit;
  float around=6.2831853*at.x, height=3.14159265*(at.y-.5);
  vec3 m=vec3(sin(around)*cos(height),sin(height),cos(around)*cos(height));
  vec3 east=vec3(cos(around),0.,-sin(around)), north=cross(m,east);
  pixel=3.14159265*unit.y;
  float h=land(m,pixel), e=max(.004,pixel);
  vec2 crack=cracks(m);
#ifdef RELIEF
  vec2 slope=(vec2(land(m+e*east,pixel),land(m+e*north,pixel))-h)/e;
  color=vec4(.5+.5*clamp(slope/${steepest.toFixed(1)},-1.,1.),crack.y,1.);
#else
  float ash=.5+.5*lumps(m*3.7+3.,5,4.*pixel);
  color=vec4(mix(vec3(.12,.12,.135),vec3(.38,.31,.25),ash)*clamp(.8+7.*h,.25,1.7),crack.x);
#endif
}`;

export function globePlates(gl,compile,compact) {
  const size=compact ? [1024,512] : [1536,768];
  return [['crust',crustShader],['relief',crustShader.replace('out vec4 color;','out vec4 color;\n#define RELIEF')]]
    .map(([name,shader])=>({ name, painter:{ background:compile(gl,shader) }, size, corner:[0,0],
      unit:size.map(texels=>1/texels), repeat:true }));
}

// The planet in the sky. It needs lattice, noise, band, turn and sunlight of
// planet.mjs, the uniform time and the samplers crust and relief. M is a
// place on the globe with the axis along y, seen from the ship along z, and
// STAR the direction of the star there. SHADE is what the ring leaves of it.
export const brokenWorld = `
${bulkNoise}
// The cracks breathe, each part in its own slow rhythm.
float breath(vec3 g) {
  vec3 part=vec3(lump(g*2.1+3.),lump(g*2.1+17.),lump(g*2.9+31.));
  vec3 beat=sin(time*vec3(.98,.73,.55)+7.*part.yzx);
  return clamp(.74+1.05*dot(part,beat),.22,1.3);
}
vec3 brokenGround(vec3 m, vec3 star, float shade) {
  float turned = .014*time+1.1;
  // The seam of the angle stays on the far side.
  vec2 at = vec2(atan(m.x,m.z)-turned,asin(clamp(m.y,-1.,1.)))/vec2(6.2831853,3.14159265)+vec2(0.,.5);
  vec4 rock = texture(crust,at), form = texture(relief,at);
  vec3 east = normalize(vec3(m.z,0.,-m.x)), north = cross(m,east);
  vec2 slope = (2.*form.xy-1.)*${steepest.toFixed(1)};
  vec3 up = normalize(m-slope.x*east-slope.y*north);
  float lit = dot(m,star);
  float exposed = smoothstep(-.04,.62,dot(up,star))*smoothstep(-.09,.08,lit)*shade;
  vec3 day = mix(vec3(1.2,.52,.24),vec3(1.6,1.22,.86),smoothstep(-.05,.42,lit))*exposed;
  // The night is lit by the ocean of the planet below, and a little by the
  // glowing clouds of gas all around.
  float ocean = .5+.5*dot(up,vec3(.1,-.78,.62));
  vec3 night = vec3(.36,.43,.56)*(.3+.7*ocean*ocean);
  vec3 g = m;
  g.xz = turn(turned)*g.xz;
  float region = smoothstep(-.3,.35,lump(g*1.9+4.)+.3*lump(g*5.));
  float alive = region*breath(g), heat = 1.2*rock.a*alive;
  vec3 glow = vec3(.62,.145,.028)*heat+vec3(.5,.3,.1)*heat*heat*heat+vec3(.05,.01,.002)*alive
    +vec3(1.1,.3,.07)*rock.rgb*form.z*alive;
  // Only the light of the star passes the collector.
  return rock.rgb*(1.15*day+night)*sunlight()+glow*(1.-exposed);
}
// Where the ring ends.
const float ringEnd = 2.34;
// How much stands in the way at PLACE in the plane of the ring, with nothing
// smaller than BLUR.
float ringMatter(vec2 place,float blur) {
  // All of it turns as one, or its clumps would be wound up in time.
  place=turn(.013*time)*place;
  float orbit=length(place), along=atan(place.y,place.x);
  // Moonlets have swept the lanes unevenly and drawn the rubble into clumps.
  float lane=smoothstep(1.24,1.32,orbit)*smoothstep(ringEnd,2.2,orbit)*(1.-band(orbit,1.775,1.885,blur));
  float wave=orbit+.03*sin(3.*along)+.012*sin(11.*along+2.);
  // A lane that is as narrow as a pixel would break into dots.
  float broad=mix(.5,noise(vec2(13.*wave,2.7*sin(along)+5.)),smoothstep(.12,.05,blur));
  float narrow=mix(.5,noise(vec2(31.*wave,7.*cos(along)+3.*sin(along)+9.)),smoothstep(.09,.048,blur));
  float drift=broad*.6+narrow*.5;
  float seen=smoothstep(.05,.012,blur);
  vec2 field=place*34.;
  float stones=mix(.5,noise(field)*.6+noise(field*2.3+7.)*.5,seen);
  return lane*max(0.,2.6*(drift-.36))*(.25+1.6*smoothstep(.3,.8,stones));
}
vec3 ringColour(float orbit,float matter) {
  vec3 dust=mix(vec3(.62,.41,.22),vec3(.52,.53,.55),noise(vec2(9.*orbit,4.)));
  return dust*mix(1.35,.75,smoothstep(.2,1.4,matter));
}`;
