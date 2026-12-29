import { filmDetail } from './film-detail.mjs';
import { region } from './holo-camera.mjs';
import { holoConsole } from './holo-console.mjs';

// How the room and the light of the hologram become one picture.

const places = `
const vec2 plate = vec2(${region.plate.map(v => v.toFixed(1)).join()});
const vec4 part = vec4(${[region.left, region.top, region.wide, region.high].map(v => v.toFixed(1)).join()});
// The matte of the window counts over the whole plate.
vec2 onPlate(vec2 p) { return vec2(part.x+p.x*part.z,plate.y-part.y-part.w+p.y*part.w)/plate; }
`;

const smoothly = `
// Enlarged pictures show no pixels and no diamonds: four looks weighted like sixteen.
vec4 smoothly(sampler2D image, vec2 p, float lod) {
  vec2 size = vec2(textureSize(image,int(lod))), q = p*size-.5, i = floor(q), f = q-i;
  vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = 2./3.-.5*f*f*(2.-f), w3 = f*f*f/6., w2 = 1.-w0-w1-w3;
  vec2 g0 = w0+w1, g1 = w2+w3, a = (i-.5+w1/g0)/size, b = (i+1.5+w3/g1)/size;
  return g0.y*(g0.x*textureLod(image,a,lod)+g1.x*textureLod(image,vec2(b.x,a.y),lod))
       + g1.y*(g0.x*textureLod(image,vec2(a.x,b.y),lod)+g1.x*textureLod(image,b,lod));
}
`;

/** What stands outside the window, times the matte: so its smaller sizes know nothing of the frame. */
export const backdropLook = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D room;
uniform sampler2D glass;
${places}
void main() {
  float open = smoothstep(.75,1.,texture(glass,onPlate(uv)).a);
  color = vec4(texture(room,uv).rgb*open,open);
}`;

/**
 * The soft light around the hologram, in a small picture: the glow of its lines, what it sheds on the
 * console, and its second image in the glass of the window.
 */
export const hazeLook = `#version 300 es
precision highp float;
in vec2 uv;
layout(location=0) out vec4 glow;
layout(location=1) out vec4 shed;
layout(location=2) out vec4 ghost;
uniform sampler2D light;
uniform vec2 middle;  // of the hologram on the film
${smoothly}
void main() {
  // The size in which the whole picture is 54 pixels wide, and finer ones.
  float far = max(log2(float(textureSize(light,0).x)/54.),0.);
  glow = .055*smoothly(light,uv,max(far-3.6,0.))+.16*smoothly(light,uv,max(far-2.,0.))+.15*smoothly(light,uv,far);
  // It comes from above and spreads widely.
  shed = .6*smoothly(light,uv+vec2(0.,.10),far)+.4*smoothly(light,uv+vec2(0.,.26),far);
  vec2 film = vec2(uv.x*16./9.,1.-uv.y), there = (film-middle)/1.22+middle+vec2(.035,-.045);
  ghost = .040*smoothly(light,vec2(there.x*9./16.,1.-there.y),max(far-2.6,0.));
}`;

export const developLook = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D light;
uniform sampler2D glow;
uniform sampler2D shed;
uniform sampler2D ghost;
uniform sampler2D room;
uniform sampler2D outside;
uniform sampler2D glass;
uniform mat3 toConsole;
uniform mat3 toWindow;
uniform vec2 ship;    // on the film
uniform vec2 lamp;    // of the projector
uniform vec2 middle;  // of the hologram on the film
uniform vec4 mood;    // the light of the hologram, the hush, the gold of the ship, the seconds
uniform float height;
${places}
${smoothly}float brightest(vec3 c) { return max(c.r,max(c.g,c.b)); }
vec3 linear(vec3 c) { return c*c; }
${filmDetail}${holoConsole}

void main() {
  vec2 film = vec2(uv.x*16./9.,1.-uv.y);
  vec3 a = toConsole*vec3(film,1.), b = toWindow*vec3(film,1.);
  vec2 console = a.xy/a.z, window = b.xy/b.z;
  float open = smoothstep(.35,.65,texture(glass,onPlate(console)).a);

  // The night outside, out of focus. A second image of the hologram floats in the glass.
  vec3 back = vec3(0.);
  if (open > 0.) {
    vec4 night = smoothly(outside,window,.6+2.2*mood.y);
    // Where the frame stood in the way, the wide surroundings fill the gap.
    if (night.a < .99) {
      vec4 wide = smoothly(outside,window,6.);
      night.rgb += (1.-night.a)*wide.rgb/max(wide.a,.05);
    }
    back = linear(night.rgb)*mix(.52,.085,mood.y);
    back += mood.x*texture(ghost,uv).rgb;
    back *= open;
  }
  if (open < 1.) {
    // The console, in the light of the hologram.
    vec3 metal = linear(smoothly(room,console,0.).rgb);
    // A lamp is bright by itself and hardly changes.
    float white = brightest(metal), skin = sqrt(white)/(1.+3.5*white);
    vec3 relit = metal*mix(.48,.11,mood.y)+texture(shed,uv).rgb*(1.5*skin*skin+.75*metal/max(white,.02)*skin)+vec3(.9,.45,.14)*mood.z*skin*.10*exp(-2.2*distance(film,ship));
#ifdef FILM_DETAIL
    if (filmDetail() > 0.) relit = desk(relit,metal,console,film);
#endif
    back = mix(relit,back,open);
  }
  back *= 1.-.45*smoothstep(.35,1.05,distance(film,vec2(.80,.42)));

  // The hologram. Its colours part a little towards its edge.
  vec2 apart = (uv-vec2(middle.x*9./16.,1.-middle.y))*.0010;
  vec3 sharp = vec3(textureLod(light,uv-apart,0.).r,textureLod(light,uv,0.).g,textureLod(light,uv+apart,0.).b);
  // The grain of the projector: rows of light, never finer than the screen can show.
  float rows = max(3.,floor(height/480.)), row = .5+.5*cos(6.2831853*gl_FragCoord.y/rows);
  sharp *= 1.06-.17*row*smoothstep(700.,1000.,height);
  sharp *= 1.+.018*sin(film.y*9.-mood.w*3.1)+.012*sin(mood.w*37.);
  vec3 beams = sharp+smoothly(glow,uv,0.).rgb;
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    beams += projector(console,back);
  } else {
#endif
  // The lens of the projector: a flat ring in the edge of the console, and a glow.
  vec2 aside = (film-lamp)*vec2(1.,2.6);
  float d = length(aside), px = 2.6/height;
  if (d < .12) beams += mood.x*(vec3(.12,.62,.74)*(.9*smoothstep(1.3*px,0.,abs(d-.0135))+.5*smoothstep(px,0.,abs(d-.019))+.20*exp(-d/.016))+vec3(.6,.95,1.)*1.1*exp(-d*d/.00003));
#ifdef FILM_DETAIL
  }
#endif
  // Where light is strong it turns white.
  beams += .10*max(brightest(beams)-1.,0.);
  vec3 whole = back*(1.-.35*min(brightest(sharp),1.))+beams;
  whole = 1.-exp(-1.18*whole);
  float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  color = vec4(sqrt(whole)+grain/255.,1.);
}`;
