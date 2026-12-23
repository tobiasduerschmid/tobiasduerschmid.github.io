import { noiseShader } from './night-noise.mjs';
import { paintedPlates } from './painted-plates.mjs';

// The nebula that fills the sky in space, 2079 x 756 units. The chart holds
// its colours, one texel every 2 units and without a star. The torn edges,
// threads of gas and the haze of faint stars are computed here. The shots
// add their own bright stars.
const extent=[2079,756], cell=2;

const nebulaShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
uniform sampler2D chart;
${noiseShader}
vec4 cubic(float t) {
  return .5*vec4(t*(t*(2.-t)-1.),t*t*(3.*t-5.)+2.,t*(t*(4.-3.*t)+1.),t*t*(t-1.));
}
vec3 charted(vec2 q) {
  vec2 p=q/${cell}.;
  ivec2 i=ivec2(floor(p)), last=textureSize(chart,0)-1;
  vec2 f=fract(p);
  vec4 u=cubic(f.x), v=cubic(f.y);
  vec3 sum=vec3(0.);
  for (int y=0;y<4;y++) for (int x=0;x<4;x++) {
    ivec2 at=clamp(i+ivec2(x,y)-1,ivec2(0),last);
    vec3 c=texelFetch(chart,ivec2(at.x,last.y-at.y),0).rgb;
    sum+=u[x]*v[y]*c*c;
  }
  return max(sum,0.);
}
float brightness(vec3 rgb) { return dot(rgb,vec3(.3,.5,.2)); }
vec3 nebula(vec2 q) {
  vec2 eddy=vec2(cloudy(q/67.,7),cloudy(q/61.+23.,7));
  // Move the colours along small eddies, and the edge of a cloud tears at
  // sizes that the chart cannot hold.
  vec2 torn=vec2(cloudy(q/8.+eddy,7),cloudy(q/7.3+eddy.yx+41.,7));
  vec2 at=q+2.6*torn;
  vec3 rgb=charted(at);
  float light=brightness(rgb), around=0.;
  for (int i=0;i<6;i++) {
    float a=1.0472*float(i);
    around+=brightness(charted(at+3.4*vec2(cos(a),sin(a))))/6.;
  }
  // Draw each edge as fine as the screen allows.
  rgb*=1.+clamp(1.7*(light-around)/(around+.02),-.4,.5);
  float gas=smoothstep(.012,.09,around);
  float billow=cloudy(q/23.+1.1*eddy.yx,9), wisp=exp2(-15.*abs(ripple(q/17.+1.9*eddy)));
  rgb*=mix(1.,exp(.62*billow)*(.96+.16*wisp),gas);
  // Far more stars than the eye can separate, denser in the bright gas.
  vec2 tile=q/3.1;
  vec2 h=chance(ivec2(floor(tile))+911), g=chance(ivec2(floor(tile))+5077);
  vec2 d=(fract(tile)-.2-.6*h)*3.1/unit;
  float power=pow(g.x,9.)*(.05+1.*light);
  rgb+=power*exp2(-dot(d,d)/1.5)*mix(vec3(.66,.83,1.),vec3(1.,.84,.68),g.y);
  return rgb;
}
void main() {
  // The rows of a texture run upwards.
  vec2 q=origin+vec2(gl_FragCoord.x,-gl_FragCoord.y)*unit;
  color=vec4(nebula(q)+dither(gl_FragCoord.xy),1.);
}`;

export function deepSpace(gl,compile,compact) {
  const painter={ background:compile(gl,nebulaShader) };
  return paintedPlates(gl,'space',width=>{
    // One texel for each pixel in the windows of the bridge.
    const size=[Math.round(width*1.0875),Math.round(width*.3944)];
    return [{ name:'nebula', painter, size, corner:[0,extent[1]], unit:[extent[0]/size[0],extent[1]/size[1]] }];
  },compact ? 1.2e5 : 3e5);
}
