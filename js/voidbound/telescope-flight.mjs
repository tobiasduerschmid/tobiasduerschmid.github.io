import { starCues } from './reaction-cues.mjs';
import { blocked } from './scene-sun.mjs';
import { dockEarth } from './light-places.mjs';
import { boardView, paperGone } from './desk-camera.mjs';
import { earthly, remnantBehind, stars } from './telescope-photo.mjs';
import { filmDetail } from './film-detail.mjs';
import { earthViews, skyRadius } from './earth-views.mjs';

const at = (word,offset=0) => (starCues[word]+offset).toFixed(3);

// Whatever depends on the time alone is worked out once per picture and
// not for each of its pixels.
export const flightState = `
flat out vec3 depths;
flat out float grown;
flat out float inside;
flat out float passing;
flat out float earthScale;
flat out float starlight;
// Nobody can see from here what covers the star. Only its light falls while
// she says how large the thing is, returns on "opens", falls on "closes"
// and is back on "that star".
float transmitted() {
  float covered=smoothstep(${at('enormously')},${at('large',.05)},story)-smoothstep(${at('opens',-.04)},${at('closes',-.10)},story)
    +smoothstep(${at('closes')},${at('front',-.05)},story)-smoothstep(${at('of')},${at('star',.40)},story);
  return 1.-${blocked.toFixed(2)}*covered;
}

float skyScale(float parallax,float drift) {
  float lens=trackLength/(.9+ease(track(story)-.9,.8))*printScale/deskLens;
  float far=log(lens);
  return exp(far-(1.-parallax)*ease(far+.05,.2)+drift*ease(story-${at('large')},.5));
}
void fly(vec4 view) {
  grown=printScale/view.z;
  inside=smoothstep(${paperGone},1.6,grown);
  // On the desk the photograph is one flat print. Its parts leave that
  // common scale from rest once the flight takes over, so nothing jumps.
  float beyond=max(0.,log(grown/${paperGone}));
  passing=smoothstep(0.,1.02,beyond);
  // Earth leaves the frame more slowly than the instrument.
  earthScale=grown*exp(-.28*beyond*beyond/(beyond+.35));
  depths=vec3(skyScale(.72,.10),skyScale(.48,.07),skyScale(.26,.045));
  starlight=transmitted();
}
`;

// That star shines over the paper and over everything the flight passes.
// The photograph still lies under Sophia's lamp until the camera is in it.
export const thatStar = `
flat in vec3 depths;
flat in float grown;
flat in float inside;
flat in float passing;
flat in float earthScale;
flat in float starlight;
// Match the four diffraction spikes in the sky photograph (star_light in
// voidbound-veil). Both axes turn with the print and dim with the star.
float starRays(vec2 u,float width) {
  vec2 along=abs(mat2(.993,-.12,.12,.993)*u);
  vec2 across=along.yx/width;
  vec2 rays=exp(-across*across-along/150.)/(1.+pow(along/15.,vec2(1.3)));
  return rays.x+rays.y;
}
vec3 withStar(vec3 rgb,vec2 v) {
  float pitch=gate.x*fwidth(uv.x);
  float size=mix(.45,1.7,smoothstep(.5,2.8,grown));
  vec2 u=v/size;
  float r=dot(u,u);
  if(r>250000.) return rgb;
  float width=max(1.25,.7*pitch/size);
  float glare=.8*exp(-r/54.)+.52*exp(-sqrt(r)/150.)/(1.+r/170.);
  // Share the same scattered light between the two perpendicular axes.
  glare+=2.4*starRays(u,width);
  // Half the light is less than half the glare, or a phone shows no change.
  vec3 flux=vec3(.66,.86,1.)*starlight*(5.*exp(-r/7.)+glare*starlight);
  return rgb+(1.-min(rgb,1.))*(1.-exp(-flux));
}
vec3 onPaper(vec3 shot,vec2 st) {
  float sheen=.13*exp(-abs(st.x+.72*st.y-1.27)*6.);
  return shot*.91+vec3(.07,.045,.03)+sheen;
}
float lampAt(vec2 p) {
  vec2 falloff=(p-vec2(1283.,366.))/vec2(734.,568.);
  return exp(-dot(falloff,falloff));
}
vec3 warmth(float lamp) { return vec3(.81,.65,.48)+vec3(.45,.37,.31)*lamp; }
`;

export const flightVertex = `#version 300 es
precision highp float;
uniform float story;
out vec2 uv;
flat out vec4 view;
${boardView}
${flightState}
void main() {
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  view=cameraAt(story);
  fly(view);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

// Inside the photograph everything keeps its distance: the instrument is
// near, Earth farther, and the stars recede in layers behind "that star".
export const flightShot = `
flat in vec4 view;
uniform sampler2D spaceTelescope;
uniform sampler2D deepSky;
${filmDetail}
#ifdef FILM_DETAIL
uniform sampler2D telescopePrint;
#endif
${boardView}
${stars}
${earthly}
${thatStar}
${remnantBehind}
const vec2 dockEarth=vec2(${dockEarth.join(',')})-gate*.5;
const float discRadius=${(1480*skyRadius(earthViews.photograph)).toFixed(1)};
vec3 starfield(vec2 v,float pitch) {
  float near=depths.x, middle=depths.y;
  vec2 back=v/depths.z;
  vec2 st=(back-deepFrame.xy)/deepFrame.zw;
  return texture(deepSky,vec2(st.x,1.-st.y)).rgb
    +1.3*field(v/near+vec2(713.,391.),61.,3.,pitch/near)
    +.9*field(v/middle+vec2(137.,911.),34.,17.,pitch/middle);
}

// Close by, one texel covers several pixels. Straight interpolation would show
// its slanted edges as stairs, so follow a curve through the neighbours
// (Catmull-Rom, sixteen texels in nine looks).
vec4 enlarged(vec2 st) {
  vec2 size=vec2(textureSize(spaceTelescope,0));
  vec2 at=st*size, middle=floor(at-.5)+.5, f=at-middle;
  vec2 before=f*(-.5+f*(1.-.5*f)), after=f*f*(-.5+.5*f);
  vec2 here=1.+f*f*(-2.5+1.5*f), next=f*(.5+f*(2.-1.5*f));
  vec2 weight[3]=vec2[3](before,here+next,after);
  vec2 place[3]=vec2[3]((middle-1.)/size,(middle+next/(here+next))/size,(middle+2.)/size);
  vec4 sum=vec4(0.);
  for(int y=0;y<3;y++) for(int x=0;x<3;x++) {
    sum+=weight[x].x*weight[y].y*textureLod(spaceTelescope,vec2(place[x].x,place[y].y),0.);
  }
  return clamp(sum,0.,1.);
}
// It stays in focus until it has left the picture.
vec4 instrument(vec2 q,float pitch) {
  // The flight runs parallel to the telescope's own line of sight. The
  // instrument grows away from the star and leaves below and to the right.
  vec2 st=onNegative(inPrint(q));
  if(any(greaterThan(abs(st-.5),vec2(.52)))) return vec4(0.);
  float across=float(textureSize(spaceTelescope,0).x);
  // Empty in the coarse copy means empty all around.
  if(textureLod(spaceTelescope,st,log2(across)-5.).a<=0.) return vec4(0.);
  float level=log2(telescopeZoom*across*pitch/(gate.x*grown));
  vec4 shown=textureLod(spaceTelescope,st,level);
  return level<0. ? mix(shown,enlarged(st),min(1.,-4.*level)) : shown;
}

void main() {
  vec2 p=view.xy+rotate(view.w)*(pixel()-gate*.5)*view.z;
  vec2 q=rotate(-roll)*(p-target);
  float pitch=gate.x*fwidth(uv.x);
  vec2 v=(q-starQ)/view.z;
  vec2 distant=v/depths.z;
#ifdef FILM_DETAIL
  // Let the farthest layer take up its own motion from the exact size
  // printed on the desk, with no jump in the filaments behind the star.
  if(filmDetail()>0.) distant=mix(v*printedScale/grown,distant,smoothstep(0.,.12,inside));
#endif
  vec3 shot=inside*starfield(v,pitch)+mix(printedRemnant,1.,inside)*remnant(distant);
  float kept=1.-smoothstep(3.,4.5,grown);
  if(kept>0.) {
    vec2 far=v*printScale/earthScale-imageSize.x*vec2(.09,-.03)*passing;
    // Only Earth stays when the paper has gone.
    kept*=mix(1.,1.-smoothstep(1.26*discRadius,1.59*discRadius,length((far+starQ)/printScale-dockEarth)),inside);
    if(kept>0.) {
      vec3 earth=kept*behind(far,log2(float(textureSize(telescopeSky,0).x)*pitch/(gate.x*earthScale)));
#ifdef FILM_DETAIL
      if(filmDetail()>0.) shot*=mix(beyondEarth(earth),1.,inside);
#endif
      shot+=earth;
    }
  }
  if(grown<6.5) {
    vec4 craft=instrument(q,pitch);
    // Passing out of the light it also leaves the star the brightest thing.
    float gold=clamp(3.*(craft.r-craft.b),0.,1.);
    shot=shot*(1.-craft.a)+craft.rgb*mix(vec3(1.),vec3(.66,.47,.34),gold*smoothstep(1.4,2.8,grown));
  }
#ifdef FILM_DETAIL
  // The paper and flight have different sampling footprints. Resolve
  // the last trace of the print before the planes move far enough apart
  // to see two edges. The star always has its own uninterrupted exposure.
  if(filmDetail()>0. && inside<.035) {
    shot=mix(texture(telescopePrint,inPrint(q)).rgb,shot,smoothstep(0.,.035,inside));
  }
#endif
  shot=withStar(shot,v);
  if(inside<1.) shot=mix(onPaper(shot,inPrint(q))*warmth(lampAt(p)),shot,inside);
  color=vec4(shot,1.);
}`;
