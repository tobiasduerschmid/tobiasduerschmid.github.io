import { bindDetail, chartReader, detailReader } from './chart-reader.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { guideStar } from './discovery.mjs';
import { landmarks } from './night-chart.mjs';
import { noiseShader } from './night-noise.mjs';
import { pointsOfLight, pointStride } from './points-of-light.mjs';
import { starField } from './star-field.mjs';

// The chart holds the colours of the painted sky, one texel every 12 units
// and without a star. Everything finer is computed here.
const skyColour = `
${chartReader({ cell:12, start:4, last:'ivec2(140,46)' })}
// Along and across the galaxy, which climbs to the upper left.
vec2 galactic(vec2 q) { return mat2(.938,-.347,.347,.938)*q; }
float galaxy(vec3 rgb,vec2 q) {
  return smoothstep(.035,.16,rgb.r)*(1.-smoothstep(390.,455.,q.y));
}
// Torn sheets: each octave folds at its own zero, so edges keep splitting.
float torn(vec2 p) {
  float sum=0., weight=.5;
  for (int i=0;i<7;i++) {
    float fold=1.-abs(ripple(p));
    sum+=weight*fold*fold;
    p=mat2(1.6,1.2,-1.2,1.6)*p+9.1;
    weight*=.56;
  }
  return sum;
}
// How much of the starlight behind it the dust lets through, 1 on average.
vec3 dust(vec2 q) {
  vec2 s=galactic(q);
  vec2 warp=vec2(cloudy(s/83.,3),cloudy(s/71.+9.,3));
  float clouds=cloudy(s/vec2(31.,22.)+.5*warp,8);
  float lanes=cloudy(s/vec2(97.,34.)+.8*warp+31.,9);
  float threads=torn(s/vec2(74.,33.)+.7*warp+57.);
  float depth=.85*smoothstep(-.05,.42,lanes)+.8*smoothstep(.62,1.02,threads);
  float light=exp(1.15*clouds);
#ifdef FILM_DETAIL
  // Scattered light wraps the edges of each cold dust lane. Work
  // in chart space so the stars and their extinction stay registered.
  vec2 ridge=s/vec2(27.,8.)+.83*warp+lanes*.38;
  float folds=cloudy(ridge,4);
  float dustLine=smoothstep(.12,.63,folds+.51*lanes);
  depth+=.47*dustLine;
  light*=exp(.15*folds+.14*cloudy(2.6*ridge+threads,3)+.075);
#endif
  // Dust takes the blue first, so a thin edge looks amber.
  return 1.08*light*exp(-depth*vec3(.86,1.,1.1));
}`;

const skyShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
${noiseShader}
${skyColour}
${detailReader}
vec3 sky(vec2 q) {
  vec3 rgb=charted(q);
  float band=galaxy(rgb,q);
  if (band>0.) {
    // The air glows in front of the dust. Its colour is that of the empty
    // sky at the same height.
    vec3 night=min(rgb,charted(vec2(420.,q.y)));
    vec3 through=dust(q);
    rgb=night+(rgb-night)*mix(vec3(1.),through,.86*band);
    // The violet and blue between the bright clouds are easily lost.
    float grey=dot(rgb,vec3(.3,.5,.2));
    rgb=max(vec3(0.),mix(vec3(grey),rgb,1.+.24*band));
  }
  // Thin sheets of cloud in front of the last light, drawn out along the
  // horizon. The painting tells where they lie, small eddies fray them.
  if (q.y>430. && q.x<1000.) {
    float lit=dot(rgb,vec3(.2126,.7152,.0722));
    float glow=smoothstep(.05,.24,rgb.r-.5*rgb.b);
    vec2 fray=vec2(9.,.7)*vec2(cloudy(q/vec2(47.,3.),6),cloudy(q/vec2(39.,2.5)+19.,6));
    float streak=drawn(q+fray)/max(lit,.03);
    float wisp=cloudy(vec2(q.x/90.,q.y/3.1+.6*cloudy(q/vec2(120.,30.),3)),5);
    rgb*=1.+clamp(1.9*streak,-.65,.9)+.2*glow*wisp;
    // The last light lies in a thin hot line on the hills.
    float low=(q.y-527.+3.*wisp)/7.;
    rgb+=exp2(-low*low)*(1.-smoothstep(120.,640.,q.x))*vec3(.2,.115,.035);
  }
  return rgb;
}
void main() {
  vec3 sum=vec3(0.);
  for (int y=0;y<2;y++) for (int x=0;x<2;x++)
    sum+=sky(origin+unit*(gl_FragCoord.xy+.5*vec2(x,y)-.25));
  color=vec4(sum*.25+dither(gl_FragCoord.xy),0.);
}`;

// One quad for each star. LENS is the radius of a point in pixels, or of
// the disc that a point becomes when it is out of focus.
const starVertex = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec4 star;
layout(location=1) in float phase;
out vec2 offset;
flat out vec3 light;
flat out float beat;
uniform vec2 origin;
uniform vec2 unit;
uniform vec2 size;
uniform vec2 lens;
uniform float halo;
${noiseShader}
${skyColour}
void main() {
  vec3 behind=charted(star.xy);
  float band=galaxy(behind,star.xy);
  float power=star.z;
  // A cloud of stars is as patchy as the dust in front of it.
  if (phase<0.) power*=smoothstep(.012,.11,behind.r)*(1.-smoothstep(390.,455.,star.y))*min(1.7,.25+dust(star.xy).g)*smoothstep(.0,.24,behind.r+behind.b)*1.1;
  // A larger pixel holds the light of a star with room to spare.
  power*=min(1.,pow(.484/unit.x,.95));
  // Air near the horizon swallows the faint ones, and the last light all.
  power*=1.-.9*smoothstep(330.,520.,star.y);
  power*=1.-smoothstep(.02,.09,behind.r-.35*behind.b)*smoothstep(390.,430.,star.y);
  // No rival near the star that Sophia finds.
  float away=length(star.xy-vec2(${guideStar.join('.,')}.));
  power*=mix(.45,1.,smoothstep(60.,170.,away));
  light=power*mix(vec3(.72,.87,1.),vec3(1.,.86,.68),star.w);
  // Where the sky itself is bright, a star that flickers would take it along.
  beat=power>.16 && behind.b<.12 ? .1+.9*abs(phase) : 0.;
  float reach=lens.y>0. ? lens.y+1. : (halo>0. ? 9. : 3.6)*lens.x;
  offset=reach*(2.*vec2(gl_VertexID&1,gl_VertexID>>1)-1.);
  vec2 at=(star.xy-origin)/unit+offset;
  gl_Position=vec4(2.*at/size-1.,power>.004 ? 0. : 2.,1.);
}`;

const starFragment = `#version 300 es
precision highp float;
in vec2 offset;
flat in vec3 light;
flat in float beat;
out vec4 color;
uniform vec2 lens;
uniform float halo;
void main() {
  float r=length(offset);
  float shape=lens.y>0. ? .55*smoothstep(lens.y+.7,lens.y-.7,r) : exp2(-r*r/(lens.x*lens.x));
  // The brightest burn to white in the middle and tint the air around them.
  float around=halo*(exp2(-r*r/(9.*lens.x*lens.x))+.3*exp2(-r*r/(36.*lens.x*lens.x)));
#ifdef FILM_DETAIL
  if (lens.y==0.) {
    // A narrow point and a much fainter aureole share the exposure of
    // the old disc. A defocused reverse shot keeps its original bokeh.
    float d=r*r/(lens.x*lens.x);
    shape=1.38*exp2(-1.88*d)+.095*exp2(-.4*d);
    around*=1.07;
  }
#endif
  vec3 core=mix(light,vec3(max(light.r,max(light.g,light.b))),step(.0001,halo)*.6);
  color=vec4(core*shape+light*light*around,r<2.2*lens.x ? beat : 0.);
}`;

// A few stars lead the eye, all well below the one that Sophia finds. The
// brightest have a wider core and a halo, the
// next ones are a little larger and lighter, the rest are points.
const leaders=40, seconds=200;

function stars(compact) {
  const area=[0,0,1672,540];
  const field=starField({seed:814,count:compact ? 9000 : 15000,area,faintest:.055,brightest:1,slope:1.35});
  // A negative phase marks the stars that belong to the galaxy.
  const cloud=starField({seed:2791,count:compact ? 40000 : 120000,area:[480,0,1672,450],faintest:.03,brightest:.3,slope:2.1});
  for (let i=pointStride-1;i<cloud.length;i+=pointStride) cloud[i]=-1;
  const near=landmarks.flatMap(([x,y,light,warmth],i)=>[x,y,
    i<leaders ? .85+.2*light : Math.min(1.1,(.3+1.5*light**1.2)*(i<leaders+seconds ? 1.6 : 1)),warmth,(i*.618)%1]);
  const all=new Float32Array(near.length+field.length+cloud.length);
  all.set(near);
  all.set(field,near.length);
  all.set(cloud,near.length+field.length);
  return all;
}

export function skyPainter(gl,compile,compact) {
  const fine=hasFilmDetail(gl) && !compact;
  const background=compile(gl,skyShader), points=compile(gl,starFragment,starVertex);
  const field=pointsOfLight(gl,stars(compact));
  return {
    background,
    bind(textures) { bindDetail(gl,background,textures); },
    details(plate) {
      plate.aim(points);
      const lens=gl.getUniformLocation(points.program,'lens'), halo=gl.getUniformLocation(points.program,'halo');
      const blur=plate.blur ?? 0;
      gl.blendEquationSeparate(gl.FUNC_ADD,gl.MAX);
      gl.blendFunc(gl.ONE,gl.ONE);
      // Only a large screen has the pixels to show more than one size.
      const radius=large=>Math.max(1.3,large*plate.size[0]/3456);
      gl.uniform1f(halo,0);
      // Preserve the star's energy when a supersampled master is
      // reduced to 4K. Otherwise the faint ones vanish at four samples.
      gl.uniform2f(lens,fine && !blur ? radius(1.16) : 1.3,blur);
      field.draw(leaders+seconds);
      gl.uniform2f(lens,radius(1.7),blur);
      field.draw(leaders,seconds);
      gl.uniform2f(lens,radius(2.1),blur);
      gl.uniform1f(halo,blur ? 0 : .09);
      field.draw(0,leaders);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE,gl.ZERO);
    },
  };
}
