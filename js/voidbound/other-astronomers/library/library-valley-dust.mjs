import { head } from './library-valley-light.mjs';
import { readAs } from './library-valley-passes.mjs';
import { latticeNoise } from '../../orbit-noise.mjs';

// The dust on the floor of the crater, painted once into a picture that goes on where it ends: small craters of many ages, one in the other, and pebbles. Old ones are only shallow bowls, and young ones
// have a sharp rim with pale dust around it. The ground looks at it in several sizes, each turned another way, so that nobody finds it a second time.

const size = 1024;
const dustShader = `${head}
out vec4 color;
${latticeNoise}
vec4 cellAt(vec2 i,float period,float seed) { return lattice(mod(i,period)+seed); }
float smooth_(vec2 p,float period,float seed) { vec2 i=floor(p), u=fract(p); u=u*u*u*(u*(u*6.-15.)+10.); return mix(mix(cellAt(i,period,seed).x,cellAt(i+vec2(1.,0.),period,seed).x,u.x),mix(cellAt(i+vec2(0.,1.),period,seed).x,cellAt(i+1.,period,seed).x,u.x),u.y); }
float layered(vec2 u,float period,float seed,int octaves) { float sum=0., weight=.5; for (int i=0;i<octaves;i++) { sum+=weight*smooth_(u*period,period,seed+37.*float(i)); period*=2.; weight*=.5; } return sum; }
// X how high the ground lies, in parts of the picture's width, Y how pale it is, Z whether a pebble lies there.
vec3 groundAt(vec2 u) {
  float high=.0060*layered(u,5.,3.,8), pale=0., pebble=0.;
  for (int k=0;k<6;k++) {
    float n=float(k), period=floor(4.*pow(1.92,n)+.5), share=.62-.05*n; vec2 p=(u+.13*n)*period, c=floor(p);
    for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
      vec2 i=c+vec2(x,y); vec4 h=cellAt(i,period,101.+61.*n); if (h.z > share) continue;
      float r=.07+.30*h.w*h.w*h.w, young=pow(fract(h.z*41.7),4.); vec2 off=p-i-.2-.6*h.xy; float a=atan(off.y,off.x), d=length(off)/r*(1.+.05*sin(3.*a+20.*h.x)+.03*sin(7.*a+9.*h.y));
      if (d > 3.4) continue;
      float deep=.24*r/period*mix(.22,1.,young), rim=mix(1.6,4.5,young);
      high+=deep*(d < 1. ? 1.24*(pow(d,mix(2.,2.8,young))-1.)+.24 : .24*exp(-(d-1.)*rim)*smoothstep(3.4,2.2,d));
      pale+=young*(d < 1. ? .5*d : exp(-(d-1.)*1.5)*(.65+.35*sin(a*11.+30.*h.x))*smoothstep(3.4,2.4,d));
    }
  }
  for (int k=0;k<2;k++) {
    float period=k == 0 ? 61. : 131.; vec2 p=u*period, i=floor(p); vec4 h=cellAt(i,period,511.+77.*float(k)); if (h.z > .16) continue;
    float r=.10+.22*h.w*h.w, d=length((p-i-.5-(h.xy-.5)*.5)*vec2(1.,1.+.5*h.x))/r; if (d < 1.) { high+=.9*r/period*sqrt(1.-d*d); pebble=1.; }
  }
  return vec3(high,pale,pebble);
}
void main() {
  const float e=${(1/size).toFixed(8)};
  vec2 u=gl_FragCoord.xy*e; vec3 here=groundAt(u);
  vec2 slope=vec2(groundAt(u+vec2(e,0.)).x-groundAt(u-vec2(e,0.)).x,groundAt(u+vec2(0.,e)).x-groundAt(u-vec2(0.,e)).x)/(2.*e);
  color=vec4(.5+.5*clamp(slope*1.25,-1.,1.),clamp(.38*layered(u+.3,4.,911.,7)+.36*min(here.y,1.4),0.,1.),here.z);
}`;
export function createDust(gl, store, programs) {
  const pass = programs.ask(dustShader), strips = 32, made = {};
  let framebuffer;
  return {
    picture:() => made.dust,
    jobs:[
      () => {
        made.dust = store.texture();
        gl.bindTexture(gl.TEXTURE_2D, made.dust);
        gl.texStorage2D(gl.TEXTURE_2D, 1+Math.log2(size), gl.RGBA8, size, size);
        readAs(gl, gl.TEXTURE_2D, { small:gl.LINEAR_MIPMAP_LINEAR, beyond:gl.REPEAT, slanted:16 });
        framebuffer = store.framebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.dust, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      ...Array.from({ length:strips }, (_, strip) => () => {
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
      }),
      () => { gl.bindTexture(gl.TEXTURE_2D, made.dust); gl.generateMipmap(gl.TEXTURE_2D); },
    ],
  };
}
