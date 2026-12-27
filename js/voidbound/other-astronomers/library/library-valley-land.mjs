import { craterShape, lampWay, starWay } from '../../crater-shape.mjs';
import { waitForCard } from '../../card-pace.mjs';
import { readAs } from './library-valley-passes.mjs';
import { bulkNoise, latticeNoise } from '../../orbit-noise.mjs';

// The wall of the crater as a landscape, made once while everything loads. It lies in a map that goes around with the wall: to the right around the crater, up away from its middle. First come the great
// forms: spurs and bays, terraces that have slid down, slides with their tongues, gullies. All noise is taken in space, so nothing is stretched down the slope. Then whatever lies too steep rolls down,
// again and again, until there are screes under the cliffs. At last the map learns where the light of the plates and of the star comes, and how much of the sky each place sees.

/** The ring of the map, in kilometres from the middle, and how many points it has around and outwards. */
export const ring = { from:32.2, to:46.4 }, size = [6144, 640];
const middle = 38, rounds = 26, vec = v => `vec3(${v.map(x => x.toFixed(6)).join(',')})`;
const head = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 color;
uniform vec2 size;
${latticeNoise}
${bulkNoise}
${craterShape}
const float ringFrom=${ring.from.toFixed(3)}, ringWide=${(ring.to-ring.from).toFixed(3)}, turn_=6.28318531;
vec2 placeAt(vec2 at) { float a=at.x/size.x*turn_, r=ringFrom+ringWide*at.y/size.y; return r*vec2(cos(a),sin(a)); }`;
const reads = `
uniform sampler2D heights;
vec2 bothNear(ivec2 at) { ivec2 s=textureSize(heights,0); return texelFetch(heights,ivec2((at.x+s.x)%s.x,clamp(at.y,0,s.y-1)),0).xy; }
float heightNear(ivec2 at) { return bothNear(at).x; }
// The height anywhere: in the ring from the map, and beyond it the plain form of the crater.
float heightAt(vec2 q) {
  float r=length(q); if (r < ringFrom+.03 || r > ringFrom+ringWide-.05) return craterGround(q);
  vec2 at=vec2(fract(atan(q.y,q.x)/turn_+1.),(r-ringFrom)/ringWide)*vec2(textureSize(heights,0))-.5; ivec2 i=ivec2(floor(at)); vec2 f=fract(at);
  return mix(mix(heightNear(i),heightNear(i+ivec2(1,0)),f.x),mix(heightNear(i+ivec2(0,1)),heightNear(i+1),f.x),f.y);
}`;

const formShader = `${head}
float sharp(float x) { x=1.-abs(x); return x*x; }
// A gully is round at its bottom, or its middle would look like a line drawn with a pen.
float gully(float x) { return exp(-11.*x*x); }
float ridges(vec3 p,int octaves) { float sum=0., weight=.55, keep=1.; for (int i=0;i<octaves;i++) { float c=sharp(lump(p)); sum+=weight*c*keep; keep=clamp(1.7*c,0.,1.); p=mat3(0.,1.6,1.2,-1.6,.72,-.96,-1.2,-.96,1.28)*p+11.7; weight*=.5; } return sum; }
// Craters that have hit the wall itself, seen square to its slope. W is a place around and up along it.
float hits(vec2 w,float cell,float seed) {
  vec2 p=w/cell, i=floor(p); float sum=0.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec2 c=i+vec2(x,y); vec4 h=lattice(c+seed*vec2(71.,37.)); if (h.z > .30) continue;
    float wide=.10+.30*h.w*h.w, r=length(p-c-.25-.5*h.xy)/wide; if (r > 2.2) continue;
    sum+=.32*wide*cell*(.3+.7*fract(h.z*13.7))*(r < 1. ? 1.2*(r*r-1.)+.2 : .2*exp(-(r-1.)*3.)*smoothstep(2.2,1.6,r));
  }
  return sum;
}
void main() {
  vec2 q=placeAt(gl_FragCoord.xy); float r=length(q), a=atan(q.y,q.x), edge=rimRadius+rimShift(a), low=bowlRise, top=craterDeep+rimCrest(a), t=(r-footRadius)/(edge-footRadius);
  vec2 way=q/r; float plain=craterGround(q); vec3 p=vec3(q.x,1.15*plain,q.y);
  float inside=smoothstep(-.02,.10,t)*smoothstep(1.06,.92,t);
  // Spurs and bays.
  float bays=lump(vec3(way*3.3,1.7)), small=lump(vec3(way*8.7,5.3)), bent=t+inside*(.20*bays+.13*small+.10*(ridges(vec3(way*21.,.10*r),3)-.55)+.050*lumps(p*.30,4,0.));
  // Terraces: parts of the rim that have slid down, each with a cliff at its back.
  float drift=1.3*lump(vec3(way*4.4,8.1))+.6*lump(p*.13), s=clamp(bent,0.,1.2)*3.1+drift, f=fract(s), stair=floor(s)+.26*f+.74*smoothstep(.52,.90,f), held=(.10+.80*smoothstep(-.30,.35,lump(vec3(way*5.6,21.))+.5*lump(p*.21)))*inside;
  float u=clamp(bent+held*(stair-s)/3.1,0.,1.25), h=t < 1.12 ? low+(top-low)*(u < 1. ? u*u*(1.9-.9*u) : 1.-.6*(u-1.)*(u-1.)) : plain;
  h=mix(h,plain,smoothstep(.98,1.14,t));
  // Slides: a bay torn out of the crest, and below it a tongue of rubble.
  for (int i=0;i<7;i++) {
    vec4 n=lattice(vec2(float(i)*3.+4.,77.)); float x=(fract((a-turn_*(float(i)+.7*n.x)/7.)/turn_+.5)-.5)*turn_/(.050+.055*n.y), across=max(0.,1.-x*x);
    if (across <= 0.) continue;
    float torn=across*smoothstep(.45,.72,t)*smoothstep(1.03,.86,t), tongue=pow(across,.7)*smoothstep(-.06,.05,t)*smoothstep(.42,.12,t);
    h-=torn*(.55+.6*n.z); h+=tongue*(.30+.35*n.z+.16*ridges(p*.9+float(i)*9.,5));
  }
  // Gullies, where it is steep. They wander, and they begin and end.
  vec3 g=p*.62+.9*vec3(lump(p*.23+3.),0.,lump(p*.23+31.)); g.y*=.35;
  float steep=smoothstep(.22,.45,t)*smoothstep(1.02,.86,t); h-=steep*.62*gully(lump(g*1.25))*smoothstep(-.5,.2,lump(p*.17+50.)); h-=steep*.15*gully(lump(g*3.1+9.));
  // Hard layers stand out as ledges, soft ones lie back under them. A ledge goes some way, breaks off, and goes on higher up.
  float layer=h*2.7+.9*lump(p*.31+60.)+.35*lump(p*1.1), sill=fract(layer), hard=smoothstep(-.10,.25,lump(vec3(p.xz*.45,floor(layer)*3.7)));
  h+=inside*smoothstep(.10,.30,t)*hard*(.26*(smoothstep(.62,.80,sill)-sill)+.05);
  h+=inside*(.26*lumps(p*.55,3,0.)+.42*(ridges(p*.42+17.,4)-.50)+.24*(ridges(p*.95+7.,6)-.45)+.120*(ridges(p*3.7,5)-.45));
  // The crest is broken into teeth.
  float d=(r-edge)/(r < edge ? .9 : 2.); h+=exp(-d*d)*(.95*(ridges(p*.36+40.,6)-.50)+.35*lump(vec3(way*9.,12.)));
  h+=smoothstep(.86,1.02,t)*smoothstep(1.7,1.3,t)*(.34*(ridges(p*.80+7.,6)-.45)+.15*(ridges(p*3.1,5)-.45));
  // Rubble at the foot, and what has hit it.
  h+=smoothstep(-.08,.0,t)*smoothstep(.34,.08,t)*(.17*(ridges(p*1.6+3.,5)-.35)+.07*(ridges(p*6.3+5.,4)-.40));
  vec2 w=vec2(a*${middle.toFixed(1)},r+plain*.8); h+=smoothstep(.0,.12,t)*(hits(w,3.9,2.)+hits(w+1.7,1.7,3.)+hits(w+.4,.72,4.));
  // How steep a place can stand without giving way: rock a lot, rubble a little. The crest is rock.
  vec3 o=vec3(q.x,h*1.15,q.y); float rock=smoothstep(-.20,.26,lump(o*.33)+.55*lump(o*1.3)+.35*lump(o*3.1)+.55*smoothstep(.80,.98,t))*smoothstep(1.9,3.2,h);
  color=vec4(mix(plain,h,smoothstep(32.25,32.9,r)*smoothstep(ringFrom+ringWide-.05,ringFrom+ringWide-.7,r)),mix(.92,6.,rock),0.,1.);
}`;

// One round of rolling down. Whoever lies steeper over a neighbour than both can hold gives a part of the difference to it, so nothing gets lost.
const rollShader = `${head}
${reads}
void main() {
  ivec2 at=ivec2(gl_FragCoord.xy); vec2 here=bothNear(at); float h=here.x, around=turn_*38./size.x, out_=ringWide/size.y, gives=0.;
  ${[[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, y]) => `{ vec2 one=bothNear(at+ivec2(${x},${y})); float d=one.x-h, far=length(vec2(${x}.*around,${y}.*out_)), much=abs(d)-.5*(here.y+one.y)*far; if (much > 0.) gives+=sign(d)*much; }`).join('\n  ')}
  color=vec4(at.y < 2 || at.y > int(size.y)-3 ? h : h+.105*gives,here.y,0.,1.);
}`;

// X and Y how the ground leans, as a normal's x and z in the frame of the crater, Z how much light of the plates comes there, W how much of the sky one sees.
const lightShader = `${head}
${reads}
const vec3 lampWay=${vec(lampWay)};
float open(vec3 x,vec3 way,float wide) {
  float go=.035, clear=1.;
  for (int i=0;i<120;i++) { vec3 p=x+way*go; if (p.y > 11. || go > 40.) break; clear=min(clear,(p.y-heightAt(p.xz))/go); if (clear < -wide) return 0.; go+=max(.022,go*.05); }
  return smoothstep(-wide,wide,clear);
}
void main() {
  ivec2 at=ivec2(gl_FragCoord.xy); vec2 q=placeAt(gl_FragCoord.xy), way=normalize(q); float r=length(q), h=heightNear(at);
  float out_=(heightNear(at+ivec2(0,1))-heightNear(at-ivec2(0,1)))/(2.*ringWide/size.y), around=(heightNear(at+ivec2(1,0))-heightNear(at-ivec2(1,0)))/(2.*turn_*r/size.x);
  vec2 slope=way*out_+vec2(-way.y,way.x)*around; vec3 up=normalize(vec3(-slope.x,1.,-slope.y));
  float sky=0.;
  for (int i=0;i<8;i++) { float a=(float(i)+.5)*.7853982, high=0., go=.05; vec2 d=vec2(cos(a),sin(a)); for (int j=0;j<9;j++) { high=max(high,(heightAt(q+d*go)-h)/go); go*=1.8; } sky+=1./(1.+high*high); }
  color=vec4(.5+.5*up.xz,open(vec3(q.x,h+.012,q.y),lampWay,.030),sky/8.);
}`;
// X and Y together are the height, in steps of a quarter and the rest, because half a float is too coarse for it. Z is how much of the star itself reaches a place.
const starShader = `${head}
${reads}
const vec3 starWay=${vec(starWay)};
void main() {
  vec2 q=placeAt(gl_FragCoord.xy); vec3 x=vec3(q.x,heightAt(q)+.02,q.y); float go=.05, clear=1.;
  for (int i=0;i<150;i++) { vec3 p=x+starWay*go; if (go > 110.) break; clear=min(clear,(p.y-heightAt(p.xz))/go); if (clear < -.006) break; go+=max(.03,go*.045); }
  float h=x.y-.02, steps_=floor(h*4.)*.25;
  color=vec4(steps_,h-steps_,smoothstep(-.0045,.0045,clear),1.);
}`;

/** The maps of the wall, and the JOBS that make them, none longer than a few thousandths of a second. */
export function createLand(gl, store, programs, tell, small) {
  const passes = Object.fromEntries(Object.entries({ form:formShader, roll:rollShader, light:lightShader, star:starShader }).map(([name, shader]) => [name, programs.ask(shader)]));
  const [wide, high] = small ? size.map(v => v/2) : size, maps = {}, jobs = [];
  let two, framebuffer;
  const target = (format, w, h, levels = 1) => {
    const made = store.texture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    readAs(gl, gl.TEXTURE_2D, { small:levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST, large:levels > 1 ? gl.LINEAR : gl.NEAREST, slanted:levels > 1 ? 8 : 1 });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    return made;
  };
  function paint(pass, onto, [w, h], from, rows, heights, floats) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, onto, 0);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, from, w, rows);
    gl.useProgram(pass.program);
    tell.numbers(pass, { size:[w, h] });
    if (heights) tell.pictures(pass, { heights });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    waitForCard(gl, floats);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const strips = (count, make) => { const rows = high/count; for (let n = 0; n < count; n++) jobs.push(() => make(n*rows, rows)); };
  jobs.push(() => { framebuffer = store.framebuffer(); two = [0, 1].map(() => target(gl.RG32F, wide, high)); });
  strips(20, (from, rows) => paint(passes.form, two[0], [wide, high], from, rows, undefined, true));
  for (let round = 0; round < rounds; round++) strips(2, (from, rows) => paint(passes.roll, two[1-round%2], [wide, high], from, rows, two[round%2], true));
  jobs.push(() => { maps.wallLight = target(gl.RGBA8, wide, high, 9); });
  strips(40, (from, rows) => paint(passes.light, maps.wallLight, [wide, high], from, rows, two[rounds%2]));
  jobs.push(() => {
    gl.bindTexture(gl.TEXTURE_2D, maps.wallLight); gl.generateMipmap(gl.TEXTURE_2D);
    maps.wallCoarse = target(gl.RGBA16F, wide/2, high/2);
    readAs(gl, gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  });
  // The mesh needs the heights only as finely as its own corners lie, so the large maps can go.
  for (let n = 0; n < 8; n++) jobs.push(() => paint(passes.star, maps.wallCoarse, [wide/2, high/2], n*high/16, high/16, two[rounds%2], true));
  jobs.push(() => { for (const one of two) gl.deleteTexture(one); });
  return { jobs, maps };
}

/** For shaders that look at the wall. AT is a place in its map: around, and outwards. */
export const landLook = `
uniform sampler2D wallLight;
const float ringFrom=${ring.from.toFixed(3)}, ringWide=${(ring.to-ring.from).toFixed(3)};
uniform sampler2D wallCoarse;
vec2 onRing(vec2 q) { return vec2(atan(q.y,q.x)/6.28318531,(length(q)-ringFrom)/ringWide); }
// How much light of the plates the rim leaves for a place Q on the floor, whose height is Y.
float overRim(vec2 q,float y) {
  const vec2 l=vec2(${(lampWay[0]/Math.hypot(lampWay[0], lampWay[2])).toFixed(6)},${(lampWay[2]/Math.hypot(lampWay[0], lampWay[2])).toFixed(6)}); float b=dot(q,l), far=-b+sqrt(max(0.,rimRadius*rimRadius-dot(q,q)+b*b)); vec2 e=q+l*far; float a=atan(e.y,e.x);
  return smoothstep(-.55,.55,y+far*${(lampWay[1]/Math.hypot(lampWay[0], lampWay[2])).toFixed(6)}-craterDeep-rimCrest(a)-.25*sin(a*23.)-.18*sin(a*57.+2.));
}`;
