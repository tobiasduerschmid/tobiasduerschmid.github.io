import { head } from './library-valley-light.mjs';
import { readAs } from './library-valley-passes.mjs';
import { latticeNoise } from '../../orbit-noise.mjs';

// The surface of old stone, painted once into a picture that goes on where it ends: what the builders' tools have left, cracks, places where a thin plate has come off, and the small pits of everything that
// has hit it in a very long time. There is no air here, so nothing else has worn it. Every monolith looks at another part of it, in three sizes, so no two have a crack or a stain in common.

const size = 1024;
const skinShader = `${head}
out vec4 color;
${latticeNoise}
vec4 cellAt(vec2 i,float period,float seed) { return lattice(mod(i,period)+seed); }
float smooth_(vec2 p,float period,float seed) {
  vec2 i=floor(p), u=fract(p);
  u=u*u*u*(u*(u*6.-15.)+10.);
  return mix(mix(cellAt(i,period,seed).x,cellAt(i+vec2(1.,0.),period,seed).x,u.x),mix(cellAt(i+vec2(0.,1.),period,seed).x,cellAt(i+1.,period,seed).x,u.x),u.y);
}
float layered(vec2 u,float period,float seed,int octaves) {
  float sum=0., weight=.5;
  for (int i=0;i<octaves;i++) { sum+=weight*smooth_(u*period,period,seed+37.*float(i)); period*=2.; weight*=.5; }
  return sum;
}
// How far U lies from the nearest border between cells of uneven shape.
float border(vec2 u,float period,float seed) {
  vec2 p=u*period, c=floor(p);
  float one=9., two=9.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) { vec2 i=c+vec2(x,y); float d=length(i+.15+.7*cellAt(i,period,seed).xy-p); if (d < one) { two=one; one=d; } else two=min(two,d); }
  return .5*(two-one)/period;
}
// X how high the surface lies, in parts of the picture's width, Y how much it is hurt there, Z its tone.
vec3 surfaceAt(vec2 u) {
  vec2 bent=u+.050*vec2(layered(u,4.,11.,4),layered(u,4.,211.,4))+.007*vec2(layered(u,23.,311.,3),layered(u,23.,411.,3));
  float high=.0052*layered(u,6.,3.,8), hurt=0.;
  // Plates that have come off, some of them twice.
  float plate=layered(bent,3.,31.,6), first=smoothstep(.560,.572,plate), second=smoothstep(.640,.650,plate), other=smoothstep(.605,.612,layered(bent+.37,7.,531.,5));
  high-=.0010*first+.0008*second+.0005*other-.0010*first*layered(u,40.,71.,4);
  hurt=max(hurt,.30*max(first*(1.-first),max(second*(1.-second),.6*other*(1.-other)))*4.);
  // Cracks. Only parts of the net of borders are open.
  float wide=smoothstep(.47,.60,layered(u,3.,57.,3)), narrow=smoothstep(.50,.62,layered(u,5.,157.,3));
  float crack=max(wide*smoothstep(.0013,.0003,border(bent,4.,91.)),.75*narrow*smoothstep(.0009,.0002,border(bent+.11,11.,191.)));
  high-=.0026*crack;
  hurt=max(hurt,crack);
  // Rows of tool marks, where nothing has come off.
  float row=dot(u,vec2(29.,86.))+.22*layered(u,9.,611.,2), marks=abs(fract(row)-.5)*2., left=smoothstep(.46,.60,layered(u,4.,711.,3))*(1.-first);
  high+=.00030*marks*marks*left;
  // Small pits.
  for (int k=0;k<2;k++) {
    float period=k == 0 ? 37. : 83.; vec2 p=u*period, i=floor(p); vec4 h=cellAt(i,period,811.+91.*float(k)); float r=.07+.15*h.w*h.w*h.w; vec2 off=p-i-.5-(h.xy-.5)*(1.-2.4*r); float d=length(off)/r;
    if (h.z < .13) { high-=(d < 1. ? .26*(1.-d*d) : -.10*exp(-(d-1.)*5.))*r/period; hurt=max(hurt,.30*smoothstep(1.,.6,d)); }
  }
  return vec3(high,hurt,layered(u+.21,3.,911.,7)+.10*(layered(u,60.,1011.,3)-.45));
}
void main() {
  const float e=${(1/size).toFixed(8)};
  vec2 u=gl_FragCoord.xy*e;
  vec3 here=surfaceAt(u);
  vec2 slope=vec2(surfaceAt(u+vec2(e,0.)).x-surfaceAt(u-vec2(e,0.)).x,surfaceAt(u+vec2(0.,e)).x-surfaceAt(u-vec2(0.,e)).x)/(2.*e);
  color=vec4(.5+.5*clamp(slope*1.1,-1.,1.),clamp(here.z,0.,1.),clamp(here.y,0.,1.));
}`;

/** The picture and the JOBS that paint it. */
export function createSkin(gl, store, programs, small) {
  const pass = programs.ask(skinShader), side = small ? size/2 : size, strips = 16, made = {};
  let framebuffer;
  const paint = strip => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, size, size);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, strip*size/strips, size, size/strips);
    gl.useProgram(pass.program);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  return {
    picture:() => made.skin,
    jobs:[
      () => {
        made.skin = store.texture();
        gl.bindTexture(gl.TEXTURE_2D, made.skin);
        gl.texStorage2D(gl.TEXTURE_2D, 1+Math.log2(size), gl.RGBA8, size, size);
        readAs(gl, gl.TEXTURE_2D, { small:gl.LINEAR_MIPMAP_LINEAR, beyond:gl.REPEAT, slanted:side < size ? 2 : 8 });
        framebuffer = store.framebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.skin, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      ...Array.from({ length:strips }, (_, strip) => () => paint(strip)),
      () => { gl.bindTexture(gl.TEXTURE_2D, made.skin); gl.generateMipmap(gl.TEXTURE_2D); },
    ],
  };
}

/** For shaders that look at it. */
export const skinLook = `
uniform sampler2D stoneSkin;
// The surface at a place AT of a face, in kilometres. It comes OFTEN times in a kilometre, and SEED says which part of the picture a monolith sees, and how that is turned.
// X and Y are how it leans, Z its tone, and W how much it is hurt.
vec4 skinAt(vec2 at,float often,vec4 seed,vec2 ax,vec2 ay) {
  vec2 way=vec2(seed.x < .5 ? -1. : 1.,seed.y < .5 ? -1. : 1.), u=at*often*way, x=ax*often*way, y=ay*often*way;
  bool aside=seed.z < .5;
  vec4 c=aside ? textureGrad(stoneSkin,u.yx+seed.zw*7.,x.yx,y.yx) : textureGrad(stoneSkin,u+seed.zw*7.,x,y);
  vec2 lean=(c.xy*2.-1.)*.909;
  return vec4((aside ? lean.yx : lean)*way,c.zw);
}`;
