import { waitForCard } from '../card-pace.mjs';
import { lampWay } from '../crater-shape.mjs';
import { head } from './library-valley-light.mjs';
import { readAs } from './library-valley-passes.mjs';
import { latticeNoise } from '../orbit-noise.mjs';

// What the ground is made of, painted once into three pictures that go on where they end: the floor of the crater, which is dust with craters of all sizes and ages, one in the other, with stones and the tracks
// of some that have rolled; the rubble that lies on the slopes; and the broken rock that stands out of them. For each the painter first makes the height of every point. From that it works out how the ground
// leans, how open it is, and on the floor also the shadow that every rim and every stone throws in the light of the plates, which always comes from the same side.

const sizes = small => small ? { dust:1024, scree:512, crag:512 } : { dust:2048, scree:1024, crag:1024 };
const noise = `
${latticeNoise}
vec4 cellAt(vec2 i,float period,float seed) { return lattice(mod(i,period)+seed); }
float smooth_(vec2 p,float period,float seed) { vec2 i=floor(p), u=fract(p); u=u*u*u*(u*(u*6.-15.)+10.); return mix(mix(cellAt(i,period,seed).x,cellAt(i+vec2(1.,0.),period,seed).x,u.x),mix(cellAt(i+vec2(0.,1.),period,seed).x,cellAt(i+1.,period,seed).x,u.x),u.y); }
float layered(vec2 u,float period,float seed,int octaves) { float sum=0., weight=.5; for (int i=0;i<octaves;i++) { sum+=weight*smooth_(u*period,period,seed+37.*float(i)); period*=2.; weight*=.5; } return sum; }
// Stones that lie on the ground, in cells of which so many go over the picture, in a SHARE of them. Each is what some flat cuts have left of a lump. X how high the highest one reaches here over the ground, Y a number of its own.
vec2 stones(vec2 u,float period,float seed,float share,float flat_) {
  vec2 p=u*period, c=floor(p), best=vec2(0.);
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec2 i=c+vec2(x,y); vec4 h=cellAt(i,period,seed), g=cellAt(i,period,seed+17.); if (h.z > share) continue;
    float r=.13+.36*h.w*h.w; vec2 d=(p-i-.5-(h.xy-.5)*(1.-1.5*r))/r; if (dot(d,d) > 2.4) continue;
    float a=6.2832*g.x, high=.62+.30*g.y;
    for (int k=0;k<6;k++) { float b=a+(float(k)+.55*fract(g.z*float(7+5*k)))*1.0472, steep=.75+1.9*fract(g.w*float(11+7*k)); high=min(high,steep*(.80+.28*fract(g.y*float(5+3*k))-dot(d,vec2(cos(b),sin(b))))); }
    high=min(high,.50+.35*g.z+dot(d,g.zw-.5)*.55);
    if (high > 0.) { high*=r/period*flat_; if (high > best.x) best=vec2(high,g.x); }
  }
  return best;
}`;
// For each kind of ground: X how high it lies, in parts of the picture's width, Y how pale it is.
const heights = {
  dust:`
// A stone has rolled from A to B, in small leaps, and lies there now. It has left a furrow with a low bank on both sides.
float track(vec2 u,vec2 a,vec2 b,float wide) {
  vec2 d=u-a; d-=floor(d-(b-a)*.5+.5); vec2 way=b-a; float long_=length(way); way/=long_;
  float along=dot(d,way), off=dot(d,vec2(-way.y,way.x))+.0035*sin(along*31.+a.x*40.)+.0012*sin(along*117.); if (along < 0. || along > long_ || abs(off) > 5.*wide) return 0.;
  float leaps=.55+.45*sin(along/wide*.42+3.*sin(along*23.)), x=off/wide;
  return wide*smoothstep(0.,.08,along)*(-.34*leaps*exp(-x*x*1.6)+.13*exp(-(abs(x)-1.7)*(abs(x)-1.7)*2.5));
}
vec2 groundAt(vec2 u) {
  float high=.0075*layered(u,3.,3.,4)+.0040*layered(u,13.,43.,7), pale=0., thrown=0.; vec2 bent=u+.0030*vec2(layered(u,17.,71.,4),layered(u,17.,171.,4));
  for (int k=0;k<9;k++) {
    float n=float(k), period=floor(3.*pow(1.74,n)+.5), share=k < 2 ? .42 : k < 5 ? .50 : .58; vec2 p=(bent+.137*n)*period, c=floor(p);
    for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
      vec2 i=c+vec2(x,y); vec4 h=cellAt(i,period,101.+61.*n), g=cellAt(i,period,1101.+61.*n); if (h.z > share) continue;
      float r=.055+.33*h.w*h.w*h.w, age=g.x; vec2 off=(p-i-.28-.44*h.xy)*vec2(1.,1.+.16*(g.y-.5)); float a=atan(off.y,off.x), d=length(off)/r*(1.+.045*sin(2.*a+20.*h.x)+.030*sin(5.*a+9.*h.y)+.020*sin(11.*a+33.*g.z));
      if (d > 4.) continue;
      // Young ones are deep, with a sharp rim and pale rays. Most are old: the dust of all that came later has filled them, until only a shallow bowl is left.
      float young=smoothstep(.86,.985,age), old=1.-smoothstep(.15,.90,age), deep=r/period*mix(mix(.17,.035,old),.40,young), rim=mix(mix(.20,.05,old),.24,young), falls=mix(1.5,3.4,young);
      float bowl=d < 1. ? -(1.+rim)*(1.-pow(d,mix(2.1,2.7,young)))+rim : rim*exp(-(d-1.)*falls)*smoothstep(4.,2.4,d);
      high+=deep*mix(bowl,-(1.-smoothstep(0.,1.35,d)),old*.8);
      float rays=exp(-(d-1.)*.9)*(.45+.55*smoothstep(-.2,.9,sin(a*7.+30.*h.x)+.7*sin(a*17.+50.*g.w)))*smoothstep(4.,2.6,d); pale+=young*(d < 1. ? .75-.25*d : rays); thrown+=young*smoothstep(3.6,1.1,d)*smoothstep(.75,1.05,d);
    }
  }
  high+=track(u,vec2(.11,.23),vec2(.52,.31),.0042)+track(u,vec2(.83,.62),vec2(.55,.93),.0030)+track(u,vec2(.31,.74),vec2(.45,.55),.0022)+track(u,vec2(.70,.12),vec2(1.02,.21),.0025);
  // Stones lie in swarms, and most of them around young craters.
  float swarm=smoothstep(.50,.66,layered(u,5.,611.,5)), much=min(1.,.25+.75*swarm+thrown); vec2 best=vec2(0.), one;
  one=stones(u+.57,117.,621.,.24*much+.02,1.); if (one.x > best.x) best=one;
  one=stones(u+.13,251.,681.,.42*much+.03,1.); if (one.x > best.x) best=one;
  one=stones(u+.77,487.,741.,.55*much+.05,.9); if (one.x > best.x) best=one;
  float tone=.36+.30*(layered(u+.3,4.,911.,6)-.47)+.30*min(pale,1.5)+.10*(layered(u,190.,951.,2)-.37);
  if (best.x > 0.) { high+=.72*best.x; tone=.42+.34*best.y; }
  return vec2(high,tone);
}`,
  scree:`
vec2 groundAt(vec2 u) {
  float high=.010*layered(u,4.,3.,6), tone=.44+.5*(layered(u,5.,91.,6)-.47); vec2 best=vec2(0.), one;
  float swarm=smoothstep(.36,.62,layered(u,4.,611.,4));
  one=stones(u,9.,511.,.16*swarm,.8); if (one.x > best.x) best=one;
  one=stones(u+.31,19.,561.,.10+.35*swarm,.8); if (one.x > best.x) best=one;
  one=stones(u+.57,41.,621.,.20+.40*swarm,.8); if (one.x > best.x) best=one;
  one=stones(u+.13,83.,681.,.30+.40*swarm,.8); if (one.x > best.x) best=one;
  one=stones(u+.77,167.,741.,.70,.8); if (one.x > best.x) best=one;
  if (best.x > 0.) { high+=.8*best.x; tone=.36+.40*best.y; }
  return vec2(high,tone);
}`,
  crag:`
// Rock breaks along flat faces. Each piece of an uneven net leans its own way and stands out a little more or less than its neighbours. PERIOD says how many go over the picture, across and upwards.
vec2 broken(vec2 u,vec2 period,float seed) {
  vec2 p=u*period, c=floor(p), near=vec2(0.); float one=9.; vec4 mine=vec4(0.);
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) { vec2 i=c+vec2(x,y); vec4 h=lattice(mod(i,period)+seed); vec2 d=p-i-.12-.76*h.xy; float far=max(abs(d.x+.30*d.y),abs(d.y+.15*d.x)); if (far < one) { one=far; mine=h; near=d; } }
  float a=6.2832*mine.z; return vec2((dot(near,vec2(cos(a),sin(a)))*(.20+.60*mine.w)+.70*mine.x)/period.x,mine.w);
}
float sharp(float x) { return 1.-abs(2.*x-1.); }
// The upper side of the picture lies uphill. Ribs run down it, and hard layers cross them.
vec2 groundAt(vec2 u) {
  vec2 bent=u+.040*vec2(layered(u,3.,11.,6),layered(u,3.,211.,6))+.008*vec2(layered(u,29.,311.,4),layered(u,29.,411.,4));
  float high=.060*layered(u,3.,3.,7), tone=.40+.50*(layered(u,4.,91.,7)-.47);
  // Ribs of several sizes.
  high+=.034*sharp(layered(vec2(bent.x,bent.y*.5),8.,23.,5));
  vec2 a=broken(bent,vec2(6.,4.),51.), b=broken(bent+.21,vec2(15.,8.),151.), c=broken(bent+.47,vec2(34.,19.),251.), d=broken(bent+.63,vec2(73.,47.),351.), e=broken(bent+.83,vec2(151.,113.),451.);
  high+=.30*a.x+.42*b.x+.46*c.x+.50*d.x+.44*e.x;
  // Ledges: each hangs over a little, and breaks off after a while.
  float layer=u.y*17.+2.2*layered(u,5.,611.,4)+.6*b.y, sill=fract(layer), hard=smoothstep(.40,.62,layered(u+.07*floor(layer),6.,711.,3)); high+=.0070*hard*(smoothstep(.0,.72,sill)-smoothstep(.80,.92,sill));
  tone+=.14*(b.y-.5)+.16*(c.y-.5)+.14*(d.y-.5);
  return vec2(high,tone);
}`,
};
const heightShader = kind => `${head}
out vec4 color;
uniform float side;
${noise}
${heights[kind]}
void main() { color=vec4(groundAt(gl_FragCoord.xy/side),0.,1.); }`;

const flat_ = Math.hypot(lampWay[0], lampWay[2]);
// X and Y how it leans, as a normal's, Z its tone, darker where it is deep between other things. W is how much light of the plates comes past its rims and stones; for what does not lie flat it is how open a place is.
const lookShader = level => `${head}
out vec4 color;
uniform float side;
uniform sampler2D heights;
float at(vec2 p) { ivec2 s=textureSize(heights,0), i=ivec2(floor(p)); return texelFetch(heights,((i%s)+s)%s,0).x; }
float between(vec2 p) { p-=.5; vec2 f=fract(p); return mix(mix(at(p),at(p+vec2(1.,0.)),f.x),mix(at(p+vec2(0.,1.)),at(p+1.),f.x),f.y); }
void main() {
  vec2 p=gl_FragCoord.xy, look=texelFetch(heights,ivec2(p),0).xy; float h=look.x, texel=1./side;
  vec2 slope=vec2(at(p+vec2(1.,0.))-at(p-vec2(1.,0.)),at(p+vec2(0.,1.))-at(p-vec2(0.,1.)))*.5*side; vec3 n=normalize(vec3(-slope,1.));
  float open=0.; for (int i=0;i<8;i++) { float a=(float(i)+.5)*.7853982, high=0., go=1.5; vec2 d=vec2(cos(a),sin(a)); for (int j=0;j<7;j++) { high=max(high,(between(p+d*go)-h)/(go*texel)); go*=1.9; } open+=1./(1.+high*high); } open/=8.;
  ${level ? `const vec2 way=vec2(${(lampWay[0]/flat_).toFixed(6)},${(lampWay[2]/flat_).toFixed(6)}); float clear=1., go=1.2;
  for (int i=0;i<60;i++) { float over=h+go*texel*${(lampWay[1]/flat_).toFixed(6)}-between(p+way*go); clear=min(clear,over/(go*texel)); go+=max(1.,go*.06); }
  float last=smoothstep(-.035,.035,clear);` : 'float last=open;'}
  color=vec4(.5+.5*n.xy,clamp(look.y*mix(.55,1.05,open),0.,1.),last);
}`;

// The heights of the floor once more, half as fine, for the ground right before a low camera: see library-valley-near.mjs.
const reliefShader = `${head}
out vec4 color;
uniform sampler2D heights;
void main() { ivec2 p=2*ivec2(gl_FragCoord.xy); color=vec4(.25*(texelFetch(heights,p,0).x+texelFetch(heights,p+ivec2(1,0),0).x+texelFetch(heights,p+ivec2(0,1),0).x+texelFetch(heights,p+1,0).x),0.,0.,1.); }`;

export function createDust(gl, store, programs, tell, small) {
  const sides = sizes(small), kinds = Object.keys(sides), passes = kinds.map(kind => [programs.ask(heightShader(kind)), programs.ask(lookShader(kind === 'dust'))]), made = {}, relief = programs.ask(reliefShader);
  let framebuffer;
  function paint([pass, onto, side], strip, strips, named, floats) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, onto, 0);
    gl.viewport(0, 0, side, side);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, strip*side/strips, side, side/strips);
    gl.useProgram(pass.program);
    tell.numbers(pass, { side });
    tell.pictures(pass, named);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    waitForCard(gl, floats);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Keeps the heights HIGH of a floor that has so many points along each SIDE. */
  function keepRelief(high, side) {
    made.relief = store.texture();
    gl.bindTexture(gl.TEXTURE_2D, made.relief);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(side), gl.R16F, side/2, side/2);
    readAs(gl, gl.TEXTURE_2D, { small:gl.LINEAR_MIPMAP_LINEAR, beyond:gl.REPEAT });
    paint([relief, made.relief, side/2], 0, 1, { heights:high }, true);
    gl.bindTexture(gl.TEXTURE_2D, made.relief);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** The jobs that make the picture of one KIND of ground. */
  function jobsFor(kind, [height, look]) {
    const side = sides[kind], strips = side/64;
    let high;
    return [
      () => {
        framebuffer ??= store.framebuffer();
        high = store.texture();
        gl.bindTexture(gl.TEXTURE_2D, high);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, side, side);
        readAs(gl, gl.TEXTURE_2D, { small:gl.NEAREST, large:gl.NEAREST });
        made[kind] = store.texture();
        gl.bindTexture(gl.TEXTURE_2D, made[kind]);
        gl.texStorage2D(gl.TEXTURE_2D, 1+Math.log2(side), gl.RGBA8, side, side);
        readAs(gl, gl.TEXTURE_2D, { small:gl.LINEAR_MIPMAP_LINEAR, beyond:gl.REPEAT, slanted:kind === 'dust' ? 16 : 8 });
      },
      ...Array.from({ length:strips }, (_, strip) => () => paint([height, high, side], strip, strips, {}, true)),
      ...Array.from({ length:strips }, (_, strip) => () => paint([look, made[kind], side], strip, strips, { heights:high })),
      ...kind === 'dust' ? [() => keepRelief(high, side)] : [],
      () => {
        gl.deleteTexture(high);
        gl.bindTexture(gl.TEXTURE_2D, made[kind]);
        gl.generateMipmap(gl.TEXTURE_2D);
      },
    ];
  }
  return { pictures:() => made, jobs:kinds.flatMap((kind, n) => jobsFor(kind, passes[n])) };
}
