import { guideStar } from './discovery.mjs';
import { landmarks } from './night-chart.mjs';
import { noiseShader } from './night-noise.mjs';
import { starField, starStride } from './star-field.mjs';

// The chart holds the colours of the painted sky, one texel every 12 units
// and without a star. Everything finer is computed here.
export const chartShader = `
uniform sampler2D chart;
vec3 chartTexel(ivec2 at) {
  vec3 c=texelFetch(chart,ivec2(at.x,textureSize(chart,0).y-1-at.y),0).rgb;
  return c*c;
}`;

const skyColour = `
${chartShader}
vec4 cubic(float t) {
  return .5*vec4(t*(t*(2.-t)-1.),t*t*(3.*t-5.)+2.,t*(t*(4.-3.*t)+1.),t*t*(t-1.));
}
vec3 charted(vec2 q) {
  vec2 p=(q+vec2(4.,0.))/12.;
  ivec2 i=ivec2(floor(p));
  vec4 u=cubic(fract(p.x)), v=cubic(fract(p.y));
  vec3 sum=vec3(0.);
  for (int y=0;y<4;y++) for (int x=0;x<4;x++) {
    ivec2 at=clamp(i+ivec2(x,y)-1,ivec2(0),ivec2(140,46));
    sum+=u[x]*v[y]*chartTexel(at);
  }
  return max(sum,0.);
}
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
  // Thin sheets of cloud in front of the last light.
  float glow=smoothstep(.05,.24,rgb.r-.5*rgb.b)*smoothstep(440.,480.,q.y);
  if (glow>0.) {
    float lift=1.3*cloudy(vec2(q.x/120.,q.y/60.)+5.,3);
    float sheet=cloudy(vec2(q.x/118.,q.y/11.+lift)+vec2(3.,8.),4);
    rgb*=1.+glow*(.2*sheet-.2*smoothstep(.02,.5,sheet)+.03);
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
  // Air near the horizon swallows the faint ones.
  power*=1.-.9*smoothstep(330.,520.,star.y);
  // No rival near the star that Sophia finds.
  float away=length(star.xy-vec2(${guideStar.join('.,')}.));
  power*=mix(.45,1.,smoothstep(60.,170.,away));
  light=power*mix(vec3(.72,.87,1.),vec3(1.,.86,.68),star.w);
  beat=star.z>.16 ? .1+.9*abs(phase) : 0.;
  float reach=lens.y>0. ? lens.y+1. : 3.6*lens.x;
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
void main() {
  float r=length(offset);
  float shape=lens.y>0. ? .55*smoothstep(lens.y+.7,lens.y-.7,r) : exp2(-r*r/(lens.x*lens.x));
  color=vec4(light*shape,r<2.2*lens.x ? beat : 0.);
}`;

function stars(compact) {
  const area=[0,0,1672,540];
  const field=starField({seed:814,count:compact ? 9000 : 15000,area,faintest:.055,brightest:1,slope:1.35});
  // A negative phase marks the stars that belong to the galaxy.
  const cloud=starField({seed:2791,count:compact ? 40000 : 120000,area:[480,0,1672,450],faintest:.03,brightest:.3,slope:2.1});
  for (let i=starStride-1;i<cloud.length;i+=starStride) cloud[i]=-1;
  const near=landmarks.flatMap(([x,y,light,warmth],i)=>[x,y,.3+1.5*light**1.2,warmth,(i*.618)%1]);
  return Float32Array.from([...near,...field,...cloud]);
}

export function skyPainter(gl,compile,compact) {
  const background=compile(gl,skyShader), points=compile(gl,starFragment,starVertex);
  const instances=stars(compact);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,instances,gl.STATIC_DRAW);
  for (const [i,size,at] of [[0,4,0],[1,1,16]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,size,gl.FLOAT,false,4*starStride,at);
    gl.vertexAttribDivisor(i,1);
  }
  gl.bindVertexArray(null);
  return {
    background,
    details(plate) {
      plate.aim(points);
      gl.uniform2f(gl.getUniformLocation(points.program,'lens'),1.3,plate.blur ?? 0);
      gl.bindVertexArray(vao);
      gl.enable(gl.BLEND);
      gl.blendEquationSeparate(gl.FUNC_ADD,gl.MAX);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,instances.length/starStride);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE,gl.ZERO);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
  };
}
