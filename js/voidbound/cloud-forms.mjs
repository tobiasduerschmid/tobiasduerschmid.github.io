import { noiseShader } from './night-noise.mjs';
import { skyChart } from './sky-chart.mjs';

// The weather below the ship, painted once with its light and its shadows:
//   red    how much a cloud covers what lies below it
//   green  the light of the star on it, times the cover, 1 is 4/3
//   blue   the sea, from its depths by way of open water to the bloom
//   alpha  the shadow that the clouds cast on the sea
// All four are amounts of light, so a coarser level of the picture is what a coarser
// eye would see. Far clouds melt into haze and nothing glitters. The star stands on
// the horizon and never moves, therefore its light can be painted in.
const formsShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 unit;
uniform sampler2D clouds;
${noiseShader}
${skyChart}
mat2 turned(float a) { float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
// A texel of the chart on the ground.
float grain;
// The photograph of clouds, SCALE times to a unit, never finer than SOFT.
float photo(vec2 at,float scale,float soft) {
  return textureLod(clouds,at*scale,max(0.,log2(max(grain,soft)*scale*1254.))).r;
}
// What decides about the weather in a whole region, the same for a cloud and its shadow.
struct Region { vec2 bend; float side, fields, calm; };
Region regionOf(vec2 at) {
  Region here;
  here.bend=.42*vec2(cloudy(at*.31+3.7,3),cloudy(at*.31+41.3,3));
  here.side=smoothstep(-.16,.16,cloudy(at*.23+71.,3));
  here.fields=smoothstep(.0,.42,cloudy(at*.37+vec2(13.,57.),3));
  here.calm=smoothstep(-.06,.34,cloudy(at*.21+vec2(91.,7.),3));
  return here;
}
// How thick the clouds stand over a place. Two views of the photograph take turns, so
// that no front comes back, and a smaller one fills the clear air with cells and streets.
float thickness(vec2 at,Region here,float soft) {
  vec2 bent=at+here.bend;
  vec2 one=turned(.35)*bent*vec2(1.,.8)+.13, other=turned(-.5)*bent*vec2(-1.,.85)+1.77;
  float fronts=mix(photo(one,.17,soft),photo(other,.2,soft),here.side);
  // Where little stands around it a scrap of cloud dissolves. That leaves large systems and clear sea.
  float broad=mix(photo(one,.17,.13),photo(other,.2,.13),here.side);
  // Their middle is one closed body.
  fronts=(fronts+.42*smoothstep(.22,.55,broad))*smoothstep(.10,.33,broad);
  float fields=photo(turned(.12)*at*vec2(1.,.82)+.6*here.bend+.41,.62,soft);
  // Towards the horizon one looks through ever more of them. There only the fronts count.
  float away=length(at), few=.45+.55*smoothstep(9.,3.,away), near=smoothstep(4.6,1.6,away);
  // Near the ship the pictures are drawn out over many pixels, and a third one, finer
  // still, breaks their heaps up into single clouds.
  if (near>0.) {
    float heaps=photo(turned(-.9)*at*vec2(-1.,.9)-.8*here.bend+.23,1.35,soft);
    fronts+=near*.34*(heaps-.27)*smoothstep(.04,.35,fronts);
    fields=mix(fields,.3*fields+.9*heaps*smoothstep(.06,.5,fields+.2*heaps),near);
  }
  return max(0.,1.15*fronts*(1.-.45*here.calm)+.56*few*fields*here.fields*(1.-.6*fronts)-.06-.10*here.calm-.05*here.fields);
}
// The curls on the clouds near the ship, finer than the two pictures above hold them.
float curls(vec2 at,Region here) {
  float near=smoothstep(.0075,.003,grain);
  if (near==0.) return 0.;
  vec2 bent=turned(.8)*at+.35*here.bend;
  return near*(photo(bent,2.3,0.)-photo(bent,2.3,.012));
}
// Broad masses of water, and the bloom that its eddies draw out into threads.
float seaAt(vec2 at) {
  float mass=.5+.55*cloudy(at*.55+23.,4);
  vec2 eddy=vec2(cloudy(at*.8+7.,3),cloudy(at*.8+31.,3));
  vec2 drawn=at+.55*eddy;
  drawn+=.22*vec2(cloudy(drawn*2.1+3.,3),cloudy(drawn*2.1+53.,3));
  float fades=smoothstep(.03,.008,grain);
  float threads=1.-abs(cloudy(drawn*vec2(1.9,3.1)+11.,4)*2.4), finer=1.-abs(cloudy((drawn+.3*eddy)*vec2(4.7,7.9)+29.,3)*2.4);
  threads=mix(.35,max(0.,.65*threads*threads+.45*finer*finer*threads),fades);
  float bloom=smoothstep(.36,.80,mass)*(.25+.85*threads);
  return clamp(.52*smoothstep(.15,.95,mass)+.42*bloom,0.,1.);
}
void main() {
  vec2 chart=gl_FragCoord.xy*unit, at=groundAt(chart);
  vec2 side=groundAt(chart+vec2(unit.x,0.))-at, on=groundAt(chart+vec2(0.,.5*unit.y))-at;
  grain=sqrt(length(side)*2.*length(on));
  Region here=regionOf(at);
  float body=thickness(at,here,0.);
  body=max(0.,body+.26*curls(at,here)*smoothstep(.0,.16,body));
  // Seen from here the star stands low. What lies towards it shades a cloud, gently,
  // because the light also comes through and from the sky.
  float rough=max(.012,grain);
  float smoothed=thickness(at,here,rough), ahead=thickness(at+vec2(0.,1.7*rough),here,rough);
  float slope=(smoothed-ahead)/1.7, relief=body-thickness(at+vec2(0.,.45*rough),here,0.);
  float shade=0., thrown=0.;
  for (int i=0;i<12;i++) {
    float way=.014*pow(1.27,float(i));
    float above=thickness(at+vec2(0.,way),here,.011+.12*way);
    shade=max(shade,above-smoothed-1.1*way);
    thrown=max(thrown,(above-.9*way)*(1.-.045*float(i)));
  }
  float cover=1.-exp(-3.6*body*smoothstep(0.,.10,body));
  // Thick clouds are white, thin ones let the sea shine through and are greyer.
  float light=(.17+.70*smoothstep(-.1,1.15,body)+1.8*slope+.95*relief)*(1.-.66*smoothstep(.0,.40,shade));
  // Thin ice far above, drawn out by its own wind.
  vec2 aloft=turned(-.38)*at+.3*here.bend;
  float strand=.5+.6*cloudy(aloft*vec2(.7,4.6),2)+.35*cloudy(aloft*vec2(1.3,10.),3)*smoothstep(.03,.006,grain);
  float ice=.34*smoothstep(.05,.5,cloudy(aloft*vec2(.28,.42)+19.,3))*smoothstep(.2,1.,strand);
  float all=cover+(1.-cover)*ice;
  light=(clamp(light,0.,1.33)*cover*(1.-.4*ice)+.62*ice)*.75;
  color=vec4(all,light,seaAt(at),smoothstep(.02,.5,thrown));
  color+=vec4(dither(gl_FragCoord.xy));
}`;

export function formsPlate(gl,compile,compact) {
  const size=compact ? [2048,1024] : [4096,2048];
  const background=compile(gl,formsShader);
  function bind(textures) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,textures.get('clouds'));
    gl.uniform1i(gl.getUniformLocation(background.program,'clouds'),1);
    gl.activeTexture(gl.TEXTURE0);
  }
  return { name:'forms', painter:{ background, bind }, size, corner:[0,0], unit:size.map(texels => 1/texels), repeat:true };
}
