import { developing, head } from './library-valley-light.mjs';
import { frame, surfaces } from './ship-far-model.mjs';

// How the Stargazer looks from a kilometre away and farther. From far she is only a few hundred pixels long, and her plates, windows and arches are finer than a pixel. So she is drawn several times larger on a sheet of
// her own, as light and not yet as colours, and each pixel of the film takes the mean of all that lies in it. That is why her windows sparkle and do not flicker. Close to her the sheet is as fine as the film, and then
// whatever has lines of its own, her panes and her paint, says for each pixel how much of it lies there.

const kindOf = name => `${surfaces.indexOf(name)}`;
/** How often the pictures of her paint lie side by side on what her corners call the whole picture, and how long that is in metres for the panes of glass, as clip 4 has it. */
const tiles = { plates:35, works:58, bronze:45, glass:820 };
export const hullVertex = `${head}
layout(location=0) in vec4 corner;  // a place, and the number of a surface
layout(location=1) in vec4 side_;
layout(location=2) in vec2 flat_;
layout(location=3) in vec4 marks;   // tone of the plate, wear, dirt, how much of the ground it sees
layout(location=4) in vec4 lamps;   // the light of her own lamps, and how much of the sky it sees
uniform mat4 onSheet;
uniform mat4 fromCrest;
// Most triangles are smaller than a look of the sheet. Read outside of them, these would run beyond anything that is there, even below zero.
centroid out vec3 place;
centroid out vec3 side;
centroid out vec2 at;
centroid out vec4 mark;
centroid out vec4 light;
centroid out vec4 shadowAt;
flat out int kind;
void main() {
  place=vec3(${frame.middle.map(v => v.toFixed(1)).join(',')})+corner.xyz*${(frame.half/32767).toFixed(9)};
  kind=int(corner.w); side=side_.xyz; mark=marks;
  at=flat_*(kind == ${kindOf('plates')} ? ${tiles.plates}. : kind == ${kindOf('works')} ? ${tiles.works}. : kind == ${kindOf('bronze')} ? ${tiles.bronze}. : ${tiles.glass}.);
  light=vec4(12.*lamps.rgb*lamps.rgb*vec3(1.4,1.02,.62),lamps.a);
  shadowAt=fromCrest*vec4(place+side*1.5,1.);
  gl_Position=onSheet*vec4(place,1.);
}`;

export const shadowVertex = `${head}
layout(location=0) in vec4 corner;
uniform mat4 fromCrest;
void main() { gl_Position=fromCrest*vec4(vec3(${frame.middle.map(v => v.toFixed(1)).join(',')})+corner.xyz*${(frame.half/32767).toFixed(9)},1.); }`;
export const shadowFragment = `${head}
void main() {}`;

export const hullFragment = `${head}
centroid in vec3 place;
centroid in vec3 side;
centroid in vec2 at;
centroid in vec4 mark;
centroid in vec4 light;
centroid in vec4 shadowAt;
flat in int kind;
out vec4 color;
uniform highp sampler2DShadow shade;
uniform sampler2D platesSkin; // how light the paint is, one half in the mean, and how its seams and hatches tilt the surface
uniform sampler2D worksSkin;
uniform vec3 eye;       // all ways and places are in her own frame
uniform vec3 crestWay;  // the way to the burning crest
uniform vec3 crest;     // its light
uniform vec3 behindWay; // the way to that part of it which stands right behind her and only catches her outline
uniform vec3 behind;
uniform vec3 platesWay; // the way to the plates around the star
uniform vec3 plates;    // their light, during a count
uniform vec3 sky;       // the light of the stars, from above
uniform vec3 below;     // the light that comes up from the valley
uniform float awake;    // how much of her has light, 1 is all. It fails from the stern to the bow.
float chance(vec2 p) { vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
const float pi=3.14159265;
const vec3 hangarLow=vec3(527.,-15.,15.), hangarHigh=vec3(667.,37.,93.);
vec3 colour,own,n,toEye;
float rough,metal;
// Light from one side, on a surface that is partly dull and partly mirrors.
vec3 from(vec3 way,vec3 much) {
  vec3 h=normalize(way+toEye);
  float in_=max(0.,dot(n,way)), out_=max(.05,dot(n,toEye)), nh=max(0.,dot(n,h)), a=rough*rough, a2=a*a, d=nh*nh*(a2-1.)+1., miss=pow(1.-max(0.,dot(toEye,h)),5.);
  float seen=.5/(in_*sqrt(out_*out_*(1.-a2)+a2)+out_*sqrt(in_*in_*(1.-a2)+a2)+1e-4);
  vec3 f=own+(1.-own)*miss;
  return much*in_*(colour*(1.-metal)/pi+f*seen*min(a2/(pi*d*d),12.));
}
// Rows of windows. A room has three panes, some are dark, and here and there a whole stretch of a deck sleeps. From near by one looks into the room behind them: it has a lamp under its ceiling, a back wall and shelves.
vec3 windows() {
  const float wide=4.8, high=2.3, deep=4.2; float size=fwidth(at.x), far_=smoothstep(.8,2.2,size), side_=step(0.,side.z)*19.;
  float room=floor(at.x/wide), deck=mix(side_,floor(place.y*.31),far_), lot=chance(vec2(room,deck)), kind_=chance(vec2(room+31.,deck)), stretch=chance(vec2(floor(place.x/46.),floor(place.y*.31)+7.));
  vec3 warm=mix(vec3(1.,.46,.15),vec3(1.,.72,.42),kind_), all_=warm*step(.42,lot)*(.25+1.9*lot*lot*lot)*mix(.05,1.,smoothstep(.40,.66,stretch))*2.6; if (far_ > .99) return all_;
  vec3 n_=normalize(side), eye_=normalize(place-eye), along=normalize(cross(vec3(0.,1.,0.),n_)); if (dot(dFdx(place),along)*dFdx(at.x) < 0.) along=-along;
  // The look goes on to the first wall of the room.
  vec3 way=vec3(dot(eye_,along),eye_.y,max(.05,-dot(eye_,n_))), from_=vec3(mod(at.x,wide),clamp(at.y,0.,1.)*high,0.), walls=vec3(wide,high+.35,deep), t=abs(mix(vec3(0.),walls,step(0.,way))-from_)/max(abs(way),vec3(1e-5)); float ends=min(t.z,min(t.x,t.y));
  vec3 hit=from_+way*ends, lamp=vec3(wide*.5,high+.2,2.); float away=length(hit-lamp), shelf=chance(floor(vec2(hit.x*1.4,hit.y*1.6))+room);
  float lit=(.20+1.5/(1.+away*away*.7))*(ends == t.z ? .45+.8*shelf : 1.)*(ends == t.y ? (way.y > 0. ? 1.+3.*smoothstep(1.3,1.,abs(hit.x-wide*.5)) : .45) : 1.);
  // The frames between the panes, and as much of them as one pixel sees.
  float edge=abs(fract(at.x/1.6)-.5)*1.6, pane=clamp((.70-edge)/max(size,.03)+.5,0.,1.);
  return mix(warm*lit*mix(pane,.86,smoothstep(.30,.75,size))*(lot < .30 ? .03 : .55+1.1*chance(vec2(deck,room+7.)))*mix(.12,1.,smoothstep(.30,.50,stretch))*1.5,all_,far_);
}
// The paint tilts her surface where it has a seam or a hatch. TILT lies on the picture and has to be turned to where the picture lies on her.
vec3 onSurface(vec3 n_,vec2 tilt) {
  vec3 px=dFdx(place), py=dFdy(place), a=cross(py,n_), b=cross(n_,px); vec2 u=dFdx(at), v=dFdy(at); vec3 t=a*u.x+b*v.x, w=a*u.y+b*v.y; float k=inversesqrt(max(1e-12,max(dot(t,t),dot(w,w))));
  return normalize(n_+k*(t*tilt.x+w*tilt.y));
}
// Her sheet keeps light pressed together, so that half a window in a pixel is not as bright as a whole one. Otherwise windows would flicker while she moves. The film's pixel pulls it apart again.
vec4 pressed(vec3 much) { much=max(much,vec3(0.)); return vec4(much/(1.+much),1.); }
void main() {
  float lit=smoothstep(-.03,.03,awake-1.02+place.x/1655.+.05*chance(vec2(floor(place.x/60.),4.))+.02);
  if (kind == ${kindOf('glass')}) { color=pressed(windows()*lit+vec3(.002)); return; }
  if (kind == ${kindOf('lamp')}) { color=pressed(mix(vec3(1.,.42,.12),vec3(1.,.70,.40),mark.r)*(.25+1.5*mark.r)*5.*lit); return; }
  n=normalize(side); toEye=normalize(eye-place);
  if (dot(n,toEye) < 0.) n=-n;
  vec3 paint=kind == ${kindOf('works')} ? texture(worksSkin,at).rgb : texture(platesSkin,at).rgb; bool painted=kind <= ${kindOf('bronze')};
  float worn=smoothstep(.55,1.,mark.g), dirt=mark.b*.5;
  if (kind == ${kindOf('plates')}) {
    // Light plates are painted, dark ones are bare gunmetal.
    float gun=smoothstep(.36,.24,mark.r);
    colour=mix(vec3(.437,.417,.380)*.78*(.30+1.30*mark.r),vec3(.10,.115,.138),gun); rough=.55-.14*gun; metal=.5*gun;
  } else if (kind == ${kindOf('works')}) { colour=vec3(.118,.117,.119)*1.1*(.30+1.30*mark.r); rough=.60; metal=.35; }
  else if (kind == ${kindOf('bronze')}) { colour=vec3(.52,.30,.17)*(.30+1.30*mark.r); rough=.40; metal=.55; }
  else { colour=vec3(.16,.15,.14); rough=.45; metal=0.; }
  colour=mix(colour*(1.-.62*dirt),kind == ${kindOf('bronze')} ? vec3(.86,.56,.25) : vec3(.36,.35,.34),worn*.6); metal=max(metal,worn*.6);
  // Seams, stains, vents and hatches. From far away their mean is all that is left.
  if (painted) { float tone=2.*paint.r; colour*=mix(1.,tone*tone,.9); rough=clamp(rough+.25*(1.-tone),.25,.9); n=onSurface(n,(paint.gb*2.-1.)*1.3); }
  own=mix(vec3(.045),colour,metal);
  vec3 s=shadowAt.xyz*.5+.5; s.z-=.0012;
  // Even the deepest corner of her gets a little.
  vec2 one=1.1/vec2(textureSize(shade,0)); float open=.25*(texture(shade,s+vec3(one.x,.4*one.y,0.))+texture(shade,s+vec3(-.4*one.x,one.y,0.))+texture(shade,s-vec3(one.x,.4*one.y,0.))+texture(shade,s-vec3(-.4*one.x,one.y,0.))), up=.5+.5*n.y, skyward=.14+.86*light.a, downward=(.14+.86*mark.a)*pow(1.-up,1.7);
  vec3 seen=from(crestWay,crest*open)+from(behindWay,behind*light.a)+from(platesWay,plates*light.a);
  // From above come the stars, from below what the valley throws back.
  vec3 dull=colour*(1.-metal), r=reflect(-toEye,n);
  seen+=dull*(sky*skyward*up+below*downward)+(own+.25*(1.-rough)*pow(1.-max(0.,dot(n,toEye)),4.))*mix(below*mark.a,sky*light.a,smoothstep(-.3,.3,r.y));
  // Her hangar stands open and is lit for the pods. From so far away it is the brightest door of a dark house.
  vec3 within=step(hangarLow,place)*step(place,hangarHigh); float hangar=within.x*within.y*within.z;
  seen+=(dull+own*.6)*((kind == ${kindOf('deck')} ? vec3(1.9,1.25,.68) : light.rgb)*(1.+.5*hangar)+vec3(.62,.32,.13)*hangar*(1.1-.6*up))*lit;
  color=pressed(seen);
}`;

/** Her large lamps sit along her keel in banks. Whoever looks into one sees a small hard spot and the shine that it makes in the lens. There is no air, so nothing shows between it and us. */
export const banks = 4, lampsInABank = 4;
export const lampVertex = `${head}
uniform mat4 onFilm;
uniform vec4 bright; // of each bank
uniform float pixel; // the size of a pixel of a film 1920 wide
out float much;
void main() {
  int bank=gl_VertexID/${lampsInABank}, one=gl_VertexID%${lampsInABank};
  float x=290.+360.*float(bank)+46.*(float(one)-${((lampsInABank-1)/2).toFixed(1)}), keel=-84.+.115*max(0.,x-270.);
  gl_Position=onFilm*vec4(x,keel-6.,0.,1.);
  // They come on one after the other, from the stern to the bow, and age has made them unequal.
  much=clamp(bright[bank]*(1.+.25*float(${lampsInABank}))-.25*float(one),0.,1.)*(.8+.35*fract(sin(float(gl_VertexID)*7.7)*91.7));
  gl_PointSize=much > 0. ? pixel*96. : 0.;
}`;
export const lampFragment = `${head}
in float much;
out vec4 color;
void main() {
  float r=length(gl_PointCoord*2.-1.)*48.;
  float light=2.6*exp2(-r*r/1.5)+.30*exp2(-r/1.9)+.035*exp2(-r/8.);
  color=vec4(vec3(.90,.96,1.)*(1.-exp(-much*light*smoothstep(48.,30.,r)*1.6)),1.);
}`;

/** Lays her sheet on the film. A pixel of the film is SCALE looks of the sheet wide, and takes in a little of its neighbours, too: that keeps fine lines quiet while she moves. */
export const layVertex = `${head}
uniform vec4 onFilm; // the corners of her part of the film, from -1 to 1
void main() { gl_Position=vec4(mix(onFilm.xy,onFilm.zw,vec2(gl_VertexID%2,gl_VertexID/2)),0.,1.); }`;
export const layFragment = `${head}
uniform sampler2D light;
uniform vec2 begins;  // the pixel of the film at which her sheet begins
uniform float scale;
uniform vec2 drawn;   // so much of the sheet is hers, the rest is from another picture
out vec4 color;
${developing}
vec4 looked(vec2 at) { return texture(light,min(at,drawn-.5)/vec2(textureSize(light,0))); }
vec4 row(vec2 at,float off) { return .25*looked(at-vec2(off,0.))+.5*looked(at)+.25*looked(at+vec2(off,0.)); }
void main() {
  vec2 middle=(gl_FragCoord.xy-begins)*scale; float off=.45*scale;
  vec4 c=.25*row(middle-vec2(0.,off),off)+.5*row(middle,off)+.25*row(middle+vec2(0.,off),off);
  if (c.a < .004) { color=vec4(0.); return; }
  vec3 pressed=min(c.rgb/c.a,vec3(.97));
  color=vec4(developed(pressed/(1.-pressed))*min(c.a,1.),min(c.a,1.));
}`;
