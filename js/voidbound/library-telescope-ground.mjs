import { craterShape, lampWay, starWay } from './crater-shape.mjs';
import { bulkNoise, latticeNoise } from './orbit-noise.mjs';
import { waitForCard } from './card-pace.mjs';

// The ground of the archive's crater, painted once into maps, for the ship's telescope: it sees all of it from one side.
// Of every part there are three: the height, the surface (slope, frost, tone) and the light (what the ground
// leaves of the lamp and of the star, and how open a place lies to the sky). Kilometres, as in crater-shape.mjs.
const plan = [
  { name:'Far', from:[-190,-190], to:[190,190], size:[1024,1024] },
  { name:'Main', from:[-52,-52], to:[52,52], size:[2048,2048] },
];
/** Half the width of the small map that holds the light which the ground throws back. */
const throwPart = 48;

const vec3 = v => `vec3(${v.map(x => x.toFixed(6)).join(',')})`;
const head = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec4 part;
uniform vec2 size;
${latticeNoise}
${bulkNoise}
${craterShape}
const vec3 lampWay=${vec3(lampWay)}, starWay=${vec3(starWay)};`;

const heightShader = `${head}
float crests(vec3 p,int octaves,float fine) {
  float sum=0., weight=.5, keep=1.;
  for (int i=0;i<octaves;i++) {
    float crest=1.-abs(lump(p));
    crest*=crest;
    sum+=weight*crest*keep*smoothstep(1.,.35,fine);
    keep=clamp(1.6*crest,0.,1.);
    p=mat3(0.,1.6,1.2,-1.6,.72,-.96,-1.2,-.96,1.28)*p+11.7;
    fine*=2.;
    weight*=.5;
  }
  return sum;
}
// Small craters: bowls with a raised lip, one to a cell, worn to different degrees.
float bowls(vec2 q,float cell,float seed,float fine) {
  vec2 p=q/cell, i=floor(p);
  float sum=0.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec2 c=i+vec2(x,y);
    vec4 h=lattice(c+seed*vec2(71.,37.));
    if (h.z > .72) continue;
    float wide=.10+.32*h.w*h.w, fresh=.25+.75*fract(h.z*13.7);
    vec2 off=p-c-.2-.6*h.xy;
    float turned=atan(off.y,off.x);
    float r=length(off)/wide*(1.+.05*sin(2.*turned+40.*h.x)+.03*sin(5.*turned+30.*h.y));
    if (r > 2.4) continue;
    float deep=.34*wide*cell*fresh*smoothstep(1.,.3,fine/(wide*cell));
    sum+=deep*(r < 1. ? 1.2*(pow(r,2.2)-1.)+.2 : .2*exp(-(r-1.)*2.8)*smoothstep(2.4,1.7,r));
  }
  return sum;
}
void main() {
  vec2 q=mix(part.xy,part.zw,gl_FragCoord.xy/size);
  float fine=(part.z-part.x)/size.x, r=length(q), a=atan(q.y,q.x);
  vec2 way=q/max(r,.001);
  float shift=rimShift(a), edge=rimRadius+shift, low=bowlRise, top=craterDeep+rimCrest(a);
  float h=craterGround(q);
  if (r > 32.4) {
    float t=(r-footRadius)/(edge-footRadius);
    vec2 bend=q+1.6*vec2(lump(vec3(q*.15,41.)),lump(vec3(q*.15,51.)))+.5*vec2(lump(vec3(q*.55,43.)),lump(vec3(q*.55,53.)));
    vec2 bentWay=normalize(bend);
    float rough=smoothstep(.0,.16,t)*smoothstep(1.7,.95,t), scarp=0.;
    if (t > 0. && t < 1.3) {
      // The wall has slid down in great steps: a steep face, then a bench as wide as a town, each in arcs of its own.
      float bays=lump(vec3(way*4.2,1.7));
      bays=sqrt(bays*bays+.010)-.30;
      float bent=t-.26*bays*smoothstep(0.,.35,t)*smoothstep(1.35,.95,t)+.05*lump(vec3(q*.17,2.))+.022*lumps(vec3(q*.6,2.),5,.6*fine);
      float drift=1.5*lump(vec3(way*4.6,8.))+1.15*lump(vec3(q*.12,4.))+.35*lump(vec3(q*.37,14.)), steps=3.0;
      float s=clamp(bent,0.,1.)*steps+drift, part=fract(s), stair=floor(s)+.16*part+.84*smoothstep(.40,.96,part);
      scarp=smoothstep(.50,.62,part)*smoothstep(1.,.90,part);
      float held=(.06+.74*smoothstep(-.35,.30,lump(vec3(q*.13,17.))+.55*lump(vec3(q*.33,5.))))*smoothstep(.01,.10,t)*smoothstep(1.02,.90,t);
      float u=clamp(clamp(bent,0.,1.)+held*(stair-s)/steps,0.,1.);
      h=mix(h,low+(top-low)*u*u*(1.9-.9*u),smoothstep(1.25,1.02,t));
    }
    // Rubble lies everywhere, and only a trace of ribs on the steep faces.
    float ribs=crests(vec3(bentWay*17.,.22*r+3.),7,17.*fine/r);
    h+=rough*(.10*(ribs-.42)+.30*lumps(vec3(q*.45,9.),10,.45*fine)+.17*(crests(vec3(q*1.5,19.),8,1.5*fine)-.42));
    // Teeth stand on the crest.
    float near=(r-edge)/(r < edge ? 1.1 : 2.4), teeth=crests(vec3(q*.30,6.),9,.30*fine);
    h+=exp(-near*near)*(1.35*(teeth-.46)+.5*lump(vec3(way*7.,12.)));
    // Blocks that fell from the wall lie at its foot.
    float foot=smoothstep(32.8,33.6,r)*smoothstep(38.,34.,r);
    h+=foot*(.14*crests(vec3(q*1.1,21.),6,1.1*fine)+.05*lumps(vec3(q*3.1,2.),6,3.1*fine));
    float outside=smoothstep(1.02,1.35,t);
    h+=outside*(.9*lumps(vec3(q*.055,31.),5,.055*fine)+.16*lumps(vec3(q*.42,3.),7,.42*fine));
    h+=outside*(bowls(q+5.,15.,2.,fine)+bowls(q+9.,6.3,3.,fine)+bowls(q,2.7,4.,fine)+bowls(q+3.,1.15,5.,fine));
    // It has been hit for as long as the moon is old.
    h+=smoothstep(.10,.24,t)*(1.-outside)*(1.1*bowls(q+1.,4.3,6.,fine)+1.1*bowls(q+2.,1.9,7.,fine)+bowls(q+6.,.8,8.,fine));
  }
  // Half a float is too coarse for a height, so it goes into two: steps of a quarter, and the rest.
  float steps_=floor(h*4.)*.25;
  color=vec4(steps_,h-steps_,0.,1.);
}`;

const readHeight = `
uniform sampler2D farHeight;
uniform sampler2D mainHeight;
${plan.map(({ name, from, to }) => `const vec4 part${name}=vec4(${[...from, ...to].map(v => v.toFixed(1)).join(',')});`).join('\n')}
vec2 inPart(vec2 q,vec4 p) { return (q-p.xy)/(p.zw-p.xy); }
float insidePart(vec2 at) { vec2 e=min(at,1.-at); return clamp(min(e.x,e.y)*24.,0.,1.); }
float heightAt(vec2 q) {
  vec2 at=inPart(q,partMain);
  float inside=insidePart(at), h=0.;
  if (inside < 1.) { vec2 far=textureLod(farHeight,inPart(q,partFar),0.).rg; h=far.x+far.y; }
  if (inside > 0.) { vec2 main_=textureLod(mainHeight,at,0.).rg; h=mix(h,main_.x+main_.y,inside); }
  return h;
}`;

// X and Y the slope as a normal's x and z, Z frost, W the tone of the rock.
const surfaceShader = `${head}
${readHeight}
void main() {
  vec2 q=mix(part.xy,part.zw,gl_FragCoord.xy/size);
  float e=(part.z-part.x)/size.x, r=length(q), a=atan(q.y,q.x), h=heightAt(q);
  vec2 slope=vec2(heightAt(q+vec2(e,0.))-heightAt(q-vec2(e,0.)),heightAt(q+vec2(0.,e))-heightAt(q-vec2(0.,e)))/(2.*e);
  vec3 up=normalize(vec3(-slope.x,1.,-slope.y));
  float edge=rimRadius+rimShift(a), t=(r-footRadius)/(edge-footRadius);
  float d=5.*e+.12, hollow=(heightAt(q+vec2(d,0.))+heightAt(q-vec2(d,0.))+heightAt(q+vec2(0.,d))+heightAt(q-vec2(0.,d)))*.25-h;
  float patches=lumps(vec3(q*.35,5.),8,.35*e), small=lumps(vec3(q*2.3,15.),7,2.3*e);
  // On the floor it lies thin and uneven, on the wall where it is not too steep and in the gullies.
  float floor_=.66+.42*patches+.22*small;
  // On the wall it has stayed on the benches and in the bowls.
  float wall=(.16+.42*smoothstep(.62,.96,up.y+.10*small+.5*clamp(hollow/d,-.3,.4)))*smoothstep(1.06,.80,t+.20*patches)*(1.+.4*patches+.3*small);
  float frost=mix(floor_,wall,smoothstep(-.02,.10,t))*step(t,1.05);
  float tone=.5+.30*lumps(vec3(q*.16,25.),6,.16*e)+.22*small+.9*clamp(-hollow/d,-.2,.3);
  color=vec4(.5+.5*up.xz,clamp(frost,0.,1.),clamp(tone,0.,1.));
}`;

// X what the ground leaves of the lamp, Y of the star, Z how open the place lies.
const lightShader = `${head}
${readHeight}
// What comes closest to the line of sight decides, so the edge of a shadow is as soft as it is in truth.
float open(vec3 x,vec3 way,float wide,float fine,float reach) {
  float go=1.5*fine, clear=1.;
  for (int i=0;i<170;i++) {
    vec3 p=x+way*go;
    if (go > reach || p.y > 11.5) break;
    clear=min(clear,(p.y-heightAt(p.xz))/go);
    if (clear < -wide) return 0.;
    go+=max(fine,go*.045);
  }
  return smoothstep(-wide,wide,clear);
}
void main() {
  vec2 q=mix(part.xy,part.zw,gl_FragCoord.xy/size);
  float fine=(part.z-part.x)/size.x, h=heightAt(q);
  vec3 x=vec3(q.x,h+.25*fine,q.y);
  float sky=0.;
  for (int i=0;i<12;i++) {
    float a=(float(i)+.5)*.5235988, high=0.;
    vec2 d=vec2(cos(a),sin(a));
    float go=2.*fine;
    for (int j=0;j<14;j++) { high=max(high,(heightAt(q+d*go)-h)/go); go*=1.55; }
    sky+=1./(1.+high*high);
  }
  color=vec4(open(x,lampWay,.045,fine,60.),open(x,starWay,.0055,fine,150.),sky/12.,1.);
}`;

// What the ground throws back of the lamp's light: its slope and how much.
const throwShader = `${head}
${readHeight}
uniform sampler2D surface;
uniform sampler2D light;
void main() {
  vec2 q=mix(part.xy,part.zw,gl_FragCoord.xy/size), at=inPart(q,partMain);
  vec4 s=textureLod(surface,at,3.);
  vec2 slope=2.*s.xy-1.;
  vec3 up=vec3(slope.x,sqrt(max(.01,1.-dot(slope,slope))),slope.y);
  float r=length(q), edge=rimRadius+rimShift(atan(q.y,q.x));
  // The stones and their shadows take a part of it.
  color=vec4(up,mix(.10,.62,s.z)*max(0.,dot(up,lampWay))*textureLod(light,at,3.).x*smoothstep(edge+.5,edge-.8,r)*(r < 32. ? .62 : 1.));
}`;
// Where it arrives after one bounce: from where, and how much.
const gatherShader = `${head}
${readHeight}
uniform sampler2D thrown;
void main() {
  const int n=48;
  vec2 q=mix(part.xy,part.zw,gl_FragCoord.xy/size);
  vec3 x=vec3(q.x,heightAt(q)+.15,q.y), sum=vec3(0.);
  float cell=(part.z-part.x)/float(n);
  for (int j=0;j<n;j++) for (int i=0;i<n;i++) {
    vec2 at=(vec2(i,j)+.5)/float(n), k=mix(part.xy,part.zw,at);
    vec4 from=textureLod(thrown,at,1.5);
    if (from.a < .001) continue;
    vec3 d=vec3(k.x,heightAt(k),k.y)-x;
    float far=dot(d,d)+.5*cell*cell;
    d/=sqrt(far);
    sum+=d*(from.a*max(0.,-dot(d,normalize(from.xyz)))*cell*cell/(3.14159265*far));
  }
  color=vec4(sum,1.);
}`;

/** For shaders that look at the finished maps. */
export const groundLook = `
${readHeight}
uniform sampler2D surfaceMain;
uniform sampler2D lightMain;
uniform sampler2D bounced;
vec3 thrownBack(vec2 q) { return textureLod(bounced,.5+.5*q/${throwPart.toFixed(1)},0.).xyz; }`;
/** The names of the samplers, which are those of the pictures in `maps` too. */
export const groundSamplers = ['farHeight', 'mainHeight', 'surfaceMain', 'lightMain', 'bounced'];

/** The jobs that paint the ground, small enough that none holds up the film. `maps` fills up as they run. */
export function groundJobs(gl, programs, small) {
  const framebuffer = gl.createFramebuffer(), maps = {}, passes = Object.fromEntries(Object.entries({ height:heightShader, surface:surfaceShader, light:lightShader, throw:throwShader, gather:gatherShader }).map(([name, shader]) => [name, programs.ask(shader)])), scale = small ? .5 : 1;
  const image = (size, format, levels) => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texStorage2D(gl.TEXTURE_2D, levels ? Math.floor(Math.log2(Math.max(...size)))+1 : 1, format, ...size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const side of ['S', 'T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_WRAP_'+side], gl.CLAMP_TO_EDGE);
    return made;
  };
  function paint(name, target, size, part, reads, from, rows, floats) {
    const pass = passes[name], place = n => gl.getUniformLocation(pass.program, n);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, ...size);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(pass.program);
    gl.uniform4f(place('part'), ...part);
    gl.uniform2f(place('size'), ...size);
    reads.forEach((sampler, unit) => {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, maps[sampler]);
      gl.uniform1i(place(sampler), unit);
    });
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, from, size[0], rows);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    waitForCard(gl, floats);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const mipmaps = name => () => { gl.bindTexture(gl.TEXTURE_2D, maps[name]); gl.generateMipmap(gl.TEXTURE_2D); };
  const heights = ['farHeight', 'mainHeight'], jobs = [];
  function plate(name, key, size, part, format, levels, rows, reads = heights) {
    jobs.push(() => { maps[name] = image(size, format, levels); });
    for (let y = 0; y < size[1]; y += rows) jobs.push(() => paint(key, maps[name], size, part, reads, y, rows, format !== gl.RGBA8));
    if (levels) jobs.push(mipmaps(name));
  }
  const sized = plan.map(p => ({ ...p, size:p.size.map(s => s*scale), part:[...p.from, ...p.to] }));
  sized.forEach(({ size, part }, i) => plate(heights[i], 'height', size, part, gl.RG16F, false, 64, []));
  const [, { size, part }] = sized;
  plate('surfaceMain', 'surface', size, part, gl.RGBA8, true, 64);
  plate('lightMain', 'light', size.map(s => s/2), part, gl.RGBA8, true, 32);
  const around = [-throwPart, -throwPart, throwPart, throwPart];
  jobs.push(() => { maps.surface = maps.surfaceMain; maps.light = maps.lightMain; });
  plate('thrown', 'throw', [256, 256], around, gl.RGBA16F, true, 256, [...heights, 'surface', 'light']);
  plate('bounced', 'gather', [128, 128], around, gl.RGBA16F, false, 8, [...heights, 'thrown']);
  jobs.push(() => {
    gl.deleteTexture(maps.thrown);
    for (const name of ['thrown', 'surface', 'light']) delete maps[name];
    gl.deleteFramebuffer(framebuffer);
  });
  return { jobs, maps };
}
