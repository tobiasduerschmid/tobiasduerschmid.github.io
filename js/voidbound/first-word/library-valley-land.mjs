import { craterShape, lampWay, starWay } from '../crater-shape.mjs';
import { waitForCard } from '../card-pace.mjs';
import { readAs } from './library-valley-passes.mjs';
import { bulkNoise, latticeNoise } from '../orbit-noise.mjs';

// The wall of the crater as a landscape, made once while everything loads. It lies in a map that goes around with the wall: to the right around the crater, up away from its middle. It comes about as a real
// one does. First the great forms, coarsely: spurs and bays, terraces that have slid down, slides with their tongues. Whatever lies too steep rolls down, again and again, until there are cones of rubble at the
// foot of every cliff. Then, finely, everything that comes down the steep parts wears chutes into them with sharp ridges in between, hard layers stand out as ledges, and once more what is loose rolls. At last
// the map learns where the light comes, how much of the sky each place sees, and which way the dust has run down.

/** The ring of the map, in kilometres from the middle, and how many points it has around and outwards: finely, and coarsely for the great forms. */
export const ring = { from:32.2, to:46.4 }, size = [8192, 896];
const coarseSize = [1536, 192], coarseRounds = 44, rounds = 16, vec = v => `vec3(${v.map(x => x.toFixed(6)).join(',')})`;
/** Where the light of all the ship's lamps comes from, see `shiner` in library-wide-shots.mjs: on the line on which one sees her, over the far half of the library. */
const lampsPlace = [-9.36, 11.44, -16.29];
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
vec2 placeAt(vec2 at) { float a=at.x/size.x*turn_, r=ringFrom+ringWide*at.y/size.y; return r*vec2(cos(a),sin(a)); }
float sharp(float x) { x=1.-abs(x); return x*x; }
float ridges(vec3 p,int octaves) { float sum=0., weight=.55, keep=1.; for (int i=0;i<octaves;i++) { float c=sharp(lump(p)); sum+=weight*c*keep; keep=clamp(1.7*c,0.,1.); p=mat3(0.,1.6,1.2,-1.6,.72,-.96,-1.2,-.96,1.28)*p+11.7; weight*=.5; } return sum; }`;
const reads = `
uniform sampler2D heights;
vec4 allNear(ivec2 at) { ivec2 s=textureSize(heights,0); return texelFetch(heights,ivec2((at.x+s.x)%s.x,clamp(at.y,0,s.y-1)),0); }
float heightNear(ivec2 at) { return allNear(at).x; }
// The height anywhere: in the ring from the map, and beyond it the plain form of the crater.
float heightAt(vec2 q) {
  float r=length(q); if (r < ringFrom+.03 || r > ringFrom+ringWide-.05) return craterGround(q);
  vec2 at=vec2(fract(atan(q.y,q.x)/turn_+1.),(r-ringFrom)/ringWide)*vec2(textureSize(heights,0))-.5; ivec2 i=ivec2(floor(at)); vec2 f=fract(at);
  return mix(mix(heightNear(i),heightNear(i+ivec2(1,0)),f.x),mix(heightNear(i+ivec2(0,1)),heightNear(i+1),f.x),f.y);
}`;

// X the height, Y how steep the place can stand without giving way, Z the height as it was before anything rolled.
const formShader = `${head}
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
  float bays=lump(vec3(way*3.3,1.7)), small=lump(vec3(way*8.7,5.3)), bent=t+inside*(.20*bays+.13*small+.13*(ridges(vec3(way*21.,.10*r),2)-.50));
  // Terraces: parts of the rim that have slid down, each with a cliff at its back.
  float drift=1.3*lump(vec3(way*4.4,8.1))+.6*lump(p*.13), s=clamp(bent,0.,1.2)*3.1+drift, f=fract(s), stair=floor(s)+.22*f+.78*smoothstep(.55,.88,f), held=(.12+.88*smoothstep(-.30,.30,lump(vec3(way*5.6,21.))+.5*lump(p*.21)))*inside;
  float u=clamp(bent+held*(stair-s)/3.1,0.,1.25), h=t < 1.12 ? low+(top-low)*(u < 1. ? u*u*(1.9-.9*u) : 1.-.6*(u-1.)*(u-1.)) : plain;
  h=mix(h,plain,smoothstep(.98,1.14,t));
  // Slides: a bay torn out of the crest, and below it a tongue of rubble.
  for (int i=0;i<7;i++) {
    vec4 n=lattice(vec2(float(i)*3.+4.,77.)); float x=(fract((a-turn_*(float(i)+.7*n.x)/7.)/turn_+.5)-.5)*turn_/(.050+.055*n.y), across=max(0.,1.-x*x);
    if (across <= 0.) continue;
    float torn=across*smoothstep(.45,.72,t)*smoothstep(1.03,.86,t), tongue=pow(across,.7)*smoothstep(-.06,.05,t)*smoothstep(.42,.12,t);
    h-=torn*(.55+.6*n.z); h+=tongue*(.30+.35*n.z+.16*ridges(p*.9+float(i)*9.,3));
  }
  h+=inside*(.30*lumps(p*.40,3,0.)+.55*(ridges(p*.34+17.,3)-.50));
  // The crest is broken into teeth.
  float d=(r-edge)/(r < edge ? .9 : 2.); h+=exp(-d*d)*(.95*(ridges(p*.36+40.,4)-.50)+.35*lump(vec3(way*9.,12.)));
  h+=smoothstep(.86,1.02,t)*smoothstep(1.7,1.3,t)*.34*(ridges(p*.80+7.,3)-.45);
  vec2 w=vec2(a*38.,r+plain*.8); h+=smoothstep(.0,.12,t)*hits(w,3.9,2.);
  // Rock stands steeply, rubble does not. The crest is rock.
  vec3 o=vec3(q.x,h*1.15,q.y); float rock=smoothstep(-.30,.10,lump(o*.33)+.55*lump(o*1.3)+.75*smoothstep(.72,.98,t))*smoothstep(2.1,3.6,h);
  h=mix(plain,h,smoothstep(32.25,32.9,r)*smoothstep(ringFrom+ringWide-.05,ringFrom+ringWide-.7,r));
  color=vec4(h,mix(.70,3.4,rock),h,1.);
}`;

// One round of rolling down. Whoever lies steeper over a neighbour than both can hold gives a part of the difference to it, so nothing gets lost.
const rollShader = `${head}
${reads}
void main() {
  ivec2 at=ivec2(gl_FragCoord.xy); vec4 here=allNear(at); float h=here.x, around=turn_*38./size.x, out_=ringWide/size.y, gives=0.;
  ${[[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, y]) => `{ vec2 one=allNear(at+ivec2(${x},${y})).xy; float d=one.x-h, far=length(vec2(${x}.*around,${y}.*out_)), much=abs(d)-.5*(here.y+one.y)*far; if (much > 0.) gives+=sign(d)*much; }`).join('\n  ')}
  color=vec4(at.y < 2 || at.y > int(size.y)-3 ? h : h+.105*gives,here.yzw);
}`;

// The fine forms, on the great ones that lie in HEIGHTS. X the height, Y how steep the place can stand.
const carveShader = `${head}
${reads}
// The great forms without a trace of the points of their map. X the height, Y how steep a place can stand, Z how much rubble has come to lie there.
vec3 smoothly(vec2 q) {
  vec2 at=vec2(fract(atan(q.y,q.x)/turn_+1.),(length(q)-ringFrom)/ringWide)*vec2(textureSize(heights,0))-.5; ivec2 i=ivec2(floor(at)); vec2 f=at-floor(at), g=1.-f;
  vec4 x=vec4(g.x*g.x*g.x,4.+3.*f.x*f.x*(f.x-2.),4.+3.*g.x*g.x*(g.x-2.),f.x*f.x*f.x)/6., y=vec4(g.y*g.y*g.y,4.+3.*f.y*f.y*(f.y-2.),4.+3.*g.y*g.y*(g.y-2.),f.y*f.y*f.y)/6.;
  vec3 sum=vec3(0.); for (int k=0;k<4;k++) for (int j=0;j<4;j++) { vec4 c=allNear(i+ivec2(j-1,k-1)); sum+=x[j]*y[k]*vec3(c.xy,c.x-c.z); }
  return sum;
}
// Stripes ACROSS which lies the unit vector SIDE. X and Y are the cosine and the sine of the place between two of them. Each cell has its own, and they melt into each other, so a stripe wanders, forks and ends.
vec2 stripes(vec2 p,vec2 side,float seed) {
  vec2 i=floor(p-.5), sum=vec2(0.);
  for (int y=-1;y<=2;y++) for (int x=-1;x<=2;x++) {
    vec2 c=i+vec2(x,y), d=p-c-.15-.7*lattice(c+seed).xy; float weight=max(0.,exp(-2.*dot(d,d))-.0111), a=dot(d,side)*turn_;
    sum+=weight*vec2(cos(a),sin(a));
  }
  return sum/max(1e-4,length(sum));
}
void main() {
  vec2 q=placeAt(gl_FragCoord.xy); const float e=.10;
  vec3 great=smoothly(q); float r=length(q), a=atan(q.y,q.x), t=(r-footRadius)/(rimRadius+rimShift(a)-footRadius), h=great.x;
  vec2 lean=vec2(smoothly(q+vec2(e,0.)).x-smoothly(q-vec2(e,0.)).x,smoothly(q+vec2(0.,e)).x-smoothly(q-vec2(0.,e)).x)/(2.*e);
  float steep=length(lean), cone=smoothstep(.02,.16,great.z), wall=smoothstep(32.5,33.4,r)*smoothstep(46.2,45.2,r), rocky=smoothstep(1.0,2.4,great.y)*(1.-cone);
  // What comes down wears chutes, and between two of them a sharp ridge is left. Small chutes run into the large ones, because each finds its way down over the forms that are there already.
  float wears=wall*smoothstep(.30,.95,steep)*mix(.10,1.,rocky), spacing=1.25, deep=.235, rib=0.;
  for (int k=0;k<4;k++) {
    vec2 side=normalize(vec2(-lean.y,lean.x)+1e-4), wander=.45*spacing*vec2(lump(vec3(q*.8/spacing,float(k)+3.)),lump(vec3(q*.8/spacing,float(k)+13.)));
    vec2 c=stripes((q+wander)/spacing,side,float(k)*31.+5.); float between=sqrt(max(0.,.5-.5*c.x)), here=smoothstep(-.7,.4,lump(vec3(q*.55/spacing,float(k)+23.))), much=wears*deep*here;
    h+=much*(1.-2.*pow(between,1.25)+.15); lean-=much*turn_/spacing*c.y*side*.8; rib+=(k < 3 ? .5 : .25)*here*c.x*smoothstep(.30,.95,steep);
    spacing*=.45; deep*=.50;
  }
  // The ribs between the chutes are bare rock, and in the chutes lies what is on its way down.
  rocky=clamp(rocky+wall*(1.-cone)*smoothstep(.2,1.2,rib)*.8-smoothstep(.0,-1.0,rib)*.6,0.,1.);
  // Hard layers stand out as ledges with a cliff in front, and the soft ones lie back under them. Cracks from top to bottom have broken every ledge into blocks, and each block has come away a little differently.
  vec3 p=vec3(q.x,1.15*h,q.y); vec2 along=vec2(a*38.,h);
  vec4 block=lattice(floor(vec2(along.x*3.1+1.3*lump(p*1.7),floor(h*1.6)))+77.), chip=lattice(floor(vec2(along.x*7.7+.9*lump(p*3.1),floor(h*4.3)))+177.);
  float layer=h*3.6+.8*lump(p*.31+60.)+.32*block.x+.20*chip.x, sill=fract(layer), hard=smoothstep(-.25,.20,lump(vec3(p.xz*.40,floor(layer)*3.7)));
  h+=wall*smoothstep(.40,.80,rocky)*smoothstep(.35,.80,steep)*hard*(.235*(smoothstep(.70,.84,sill)-sill)+.05*(block.y-.5)+.03*(chip.y-.5));
  // Broken rock, coarse and fine. Where rubble lies it is only a little uneven.
  h+=wall*smoothstep(0.,.5,steep+.25*rocky)*(mix(.14,1.,rocky)*.20*(ridges(p*1.1+7.,5)-.45)+mix(.40,1.,rocky)*.085*(ridges(p*3.9,4)-.45));
  h+=wall*(.012+.030*(1.-cone))*lumps(p*5.3,3,0.);
  // Blocks that have come to rest at the foot.
  float apron=smoothstep(32.6,33.1,r)*smoothstep(.30,.06,t); h+=apron*(.11*(ridges(p*2.1+3.,5)-.35)+.05*(ridges(p*7.3+5.,3)-.40)); rocky=max(rocky,apron*smoothstep(-.15,.35,lump(p*1.7+9.)+.6*lump(p*4.3))*.6);
  // Here and there a rock comes out of the rubble.
  rocky=max(rocky,wall*smoothstep(.36,.50,lump(p*1.3+70.)*.6+lump(p*4.7+80.)*.4)*smoothstep(.4,.6,steep));
  color=vec4(h,mix(.74,5.,rocky*smoothstep(.40,.8,steep)),0.,1.);
}`;

const rays = `
// How far a way in the direction WAY stays above the ground, as the smallest angle over it. Somebody who stands exactly at the border of a shadow gets 0, so a border that is worked out from this stays sharp however near one is.
float clearOf(vec3 x,vec3 way,float until,float fine) {
  float go=.035, clear=1.;
  for (int i=0;i<200;i++) { vec3 p=x+way*go; if (p.y > 11.5 || go > until) break; clear=min(clear,(p.y-heightAt(p.xz))/go); if (clear < -.06) break; go+=max(.020,go*.045); }
  return clamp(clear*fine+.5,0.,1.);
}`;
// X and Y how the ground leans, as a normal's x and z in the frame of the crater, Z how far the light of the plates passes over everything, W how much of the sky one sees.
const lightShader = `${head}
${reads}
${rays}
const vec3 lampWay=${vec(lampWay)};
void main() {
  ivec2 at=ivec2(gl_FragCoord.xy); vec2 q=placeAt(gl_FragCoord.xy), way=normalize(q); float r=length(q), h=heightNear(at);
  float out_=(heightNear(at+ivec2(0,1))-heightNear(at-ivec2(0,1)))/(2.*ringWide/size.y), around=(heightNear(at+ivec2(1,0))-heightNear(at-ivec2(1,0)))/(2.*turn_*r/size.x);
  vec2 slope=way*out_+vec2(-way.y,way.x)*around; vec3 up=normalize(vec3(-slope.x,1.,-slope.y));
  float sky=0.;
  for (int i=0;i<8;i++) { float a=(float(i)+.5)*.7853982, high=0., go=.04; vec2 d=vec2(cos(a),sin(a)); for (int j=0;j<10;j++) { high=max(high,(heightAt(q+d*go)-h)/go); go*=1.75; } sky+=1./(1.+high*high); }
  color=vec4(.5+.5*up.xz,clearOf(vec3(q.x,h+.004,q.y),lampWay,40.,8.),sky/8.);
}`;
// X how far the light of the star itself passes over everything, Y the same for the lamps of the ship, Z whether rubble lies there or rock comes out, W streaks where dust and rubble have run down.
const wearShader = `${head}
${reads}
${rays}
const vec3 starWay=${vec(starWay)}, ship=${vec(lampsPlace)};
void main() {
  vec2 q=placeAt(gl_FragCoord.xy); vec3 x=vec3(q.x,heightAt(q)+.004,q.y), towards=ship-x; float far=length(towards);
  // From here one goes up again and again to where the dust must have come from. What lies there gives its tone to everything below it.
  vec2 p=q; float sum=0., weight=0.;
  for (int i=0;i<34;i++) {
    vec2 up=vec2(heightAt(p+vec2(.05,0.))-heightAt(p-vec2(.05,0.)),heightAt(p+vec2(0.,.05))-heightAt(p-vec2(0.,.05)))/.1; float s=length(up), w=1.-float(i)/36.;
    if (s < .12) break;
    sum+=w*(lump(vec3(p*7.,3.))+.8*lump(vec3(p*17.,9.))); weight+=w; p+=up/s*.034;
  }
  color=vec4(clearOf(x,starWay,110.,20.),clearOf(x,towards/far,far-.5,8.),clamp((allNear(ivec2(gl_FragCoord.xy)).y-.74)/4.,0.,1.),clamp(.5+.9*sum/max(3.,weight),0.,1.));
}`;
// X and Y together are the height, in steps of a quarter and the rest, because half a float is too coarse for it.
const cornersShader = `${head}
${reads}
void main() { float h=heightAt(placeAt(gl_FragCoord.xy)), steps_=floor(h*4.)*.25; color=vec4(steps_,h-steps_,0.,1.); }`;

/** The maps of the wall, and the JOBS that make them, none longer than a few thousandths of a second. */
export function createLand(gl, store, programs, tell, small) {
  const passes = Object.fromEntries(Object.entries({ form:formShader, roll:rollShader, carve:carveShader, light:lightShader, wear:wearShader, corners:cornersShader }).map(([name, shader]) => [name, programs.ask(shader)]));
  const full = small ? size.map(v => v/2) : size, maps = {}, jobs = [];
  let coarse, fine, framebuffer;
  const target = (format, [w, h], levels = 1) => {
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
  /** Adds jobs that MAKE a map of a SIZE in so many strips. Each strip has to be a whole number of rows. */
  const strips = (count, [, high], make) => { const rows = high/count; for (let n = 0; n < count; n++) jobs.push(() => make(n*rows, rows)); };
  /** Adds jobs in which everything rolls down so many times. PAIR holds two maps that take turns, and the first one is read first. After an even number of rounds the result lies there again. */
  const rolls = (many, count, mapSize, pair) => { for (let round = 0; round < many; round++) strips(count, mapSize, (from, rows) => paint(passes.roll, pair()[1-round%2], mapSize, from, rows, pair()[round%2], true)); };
  const letGo = pair => { for (const one of pair) gl.deleteTexture(one); };

  jobs.push(() => { framebuffer = store.framebuffer(); coarse = [0, 1].map(() => target(gl.RGBA32F, coarseSize)); });
  strips(2, coarseSize, (from, rows) => paint(passes.form, coarse[0], coarseSize, from, rows, undefined, true));
  rolls(coarseRounds, 1, coarseSize, () => coarse);
  jobs.push(() => { fine = [0, 1].map(() => target(gl.RG32F, full)); });
  strips(56, full, (from, rows) => paint(passes.carve, fine[0], full, from, rows, coarse[0], true));
  jobs.push(() => letGo(coarse));
  rolls(rounds, 2, full, () => fine);
  for (const [name, count] of [['light', 56], ['wear', 56]]) {
    const map = { light:'wallLight', wear:'wallWear' }[name];
    jobs.push(() => { maps[map] = target(gl.RGBA8, full, 9); });
    strips(count, full, (from, rows) => paint(passes[name], maps[map], full, from, rows, fine[0]));
    jobs.push(() => { gl.bindTexture(gl.TEXTURE_2D, maps[map]); gl.generateMipmap(gl.TEXTURE_2D); });
  }
  // The mesh needs the heights only as finely as its own corners lie, so the large maps can go.
  const half = full.map(v => v/2);
  jobs.push(() => {
    maps.wallCoarse = target(gl.RGBA16F, half);
    readAs(gl, gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  });
  strips(4, half, (from, rows) => paint(passes.corners, maps.wallCoarse, half, from, rows, fine[0], true));
  jobs.push(() => letGo(fine));
  return { jobs, maps };
}

/** For shaders that look at the wall. AT is a place in its map: around, and outwards. */
export const landLook = `
uniform sampler2D wallLight;
const float ringFrom=${ring.from.toFixed(3)}, ringWide=${(ring.to-ring.from).toFixed(3)};
vec2 onRing(vec2 q) { return vec2(atan(q.y,q.x)/6.28318531,(length(q)-ringFrom)/ringWide); }
// How much light of the plates the rim leaves for a place Q on the floor, whose height is Y.
float overRim(vec2 q,float y) {
  const vec2 l=vec2(${(lampWay[0]/Math.hypot(lampWay[0], lampWay[2])).toFixed(6)},${(lampWay[2]/Math.hypot(lampWay[0], lampWay[2])).toFixed(6)}); float b=dot(q,l), far=-b+sqrt(max(0.,rimRadius*rimRadius-dot(q,q)+b*b)); vec2 e=q+l*far; float a=atan(e.y,e.x);
  return smoothstep(-.55,.55,y+far*${(lampWay[1]/Math.hypot(lampWay[0], lampWay[2])).toFixed(6)}-craterDeep-rimCrest(a)-.25*sin(a*23.)-.18*sin(a*57.+2.));
}
// From how far a light passes over everything, as the maps have it, to how much of it comes through. WIDE is how large the light looks, and SEEN how much the number changes from one pixel to the next.
float openTo(float clear,float wide,float seen) { float soft_=wide*4.+.7*seen; return smoothstep(.5-soft_,.5+soft_,clear); }`;
