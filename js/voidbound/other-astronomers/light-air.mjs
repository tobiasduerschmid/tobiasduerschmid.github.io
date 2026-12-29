// Light that hangs in water or air: the sun's rays through the shadow map of the scene, so that whatever stands in the light throws its shadow
// into the water, and the soft light round every lamp. A quarter of the size, then smoothed without crossing the edges of things.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, pass, still } from './light-pass.mjs';
import { optics, water } from './water-optics.mjs';

export const lampLimit = master => master ? 40 : 16;

const march = `
  precision highp sampler2DShadow;
  in vec2 at; out vec4 light;
  uniform sampler2D distances;
  uniform vec3 eye, sun, toSun; uniform mat3 toWorld; uniform vec2 opening;
  uniform vec4 lamps[LAMP_LIMIT]; uniform vec3 lampLight[LAMP_LIMIT]; uniform int lampCount;
  uniform float haze, thickness, reach, lampHaze;
  uniform mat4 toShadow;
  #ifdef SHADOWED
    uniform sampler2DShadow shadow;
  #endif
  ${optics}
  ${still}
  float open(vec3 p) {
    #ifdef SHADOWED
      vec4 q=toShadow*vec4(p,1.); q.xyz/=q.w;
      #ifdef CONE
        vec2 c=q.xy*2.-1.; float inside=q.w>0.?1.-smoothstep(.75,1.,dot(c,c)):0.;
        return inside<=0.?0.:inside*texture(shadow,vec3(q.xy,q.z-.0005));
      #else
        vec2 edge=1.-smoothstep(vec2(.47),vec2(.5),abs(q.xy-.5));
        return q.z>1.?1.:mix(1.,texture(shadow,vec3(q.xy,q.z-.0006)),edge.x*edge.y);
      #endif
    #else
      return 1.;
    #endif
  }
  void main(){
    float z=texture(distances,at).r;
    vec3 way=toWorld*vec3((at*2.-1.)*opening,-1.);
    float per=length(way); vec3 v=way/per;
    float metres=z*per, far=min(metres,reach);
    vec3 takes=water.here>.5?water.clear:vec3(thickness);
    // Beams carry the colour of the sun: on the short way to the eye they lose light, but hardly any of their gold.
    vec3 beamTakes=water.here>.5?mix(water.clear,water.clear.ggg,.8):takes;
    vec3 sum=vec3(0.);
    if (haze>0.) {
      // With few steps a wide scatter would be seen as a weave.
      float s=mix(.5,still(gl_FragCoord.xy),float(STEPS)<12.?.35:1.), before=0.;
      for (int i=0;i<STEPS;i++) {
        float x=(float(i)+1.)/float(STEPS), next=far*x*sqrt(x), t=mix(before,next,s);
        vec3 p=eye+v*t;
        float visibility=open(p);
        if (visibility!=0.) {
          vec3 part=exp(-beamTakes*t)*(next-before)*visibility;
          if (water.here>.5) {
            // Folds of the surface gather the sun into beams that keep their shape for a long way down.
            float beam=sunNet(p,.10);
            part*=sunLeft(p)*beam*beam;
          }
          sum+=part;
        }
        before=next;
      }
      float c=dot(v,toSun);
      // Water throws most light forwards, a little to every side.
      float ahead=.17+.22/pow(1.46-1.36*c,1.5);
      sum*=sun*haze*thickness*ahead*.018;
    }
    // Round a lamp the light of a whole way through the water has a closed form. A few metres from it the water is as dark as before.
    for (int i=0;i<lampCount;i++) {
      vec3 d=lamps[i].xyz-eye; float along=dot(d,v), h=sqrt(max(dot(d,d)-along*along,0.)+lamps[i].w*lamps[i].w);
      float round=(atan((metres-along)/h)+atan(along/h))/h;
      sum+=lampLight[i]*round*exp(-(water.here>.5?lampTakes():takes)*(max(along,0.)+h*.8))*(water.here>.5?exp(-.42*h):1.)*thickness*lampHaze*.034;
    }
    light=vec4(sum,z);
  }`;

const smooth_ = `
  in vec2 at; out vec4 light; uniform sampler2D rough; uniform vec2 along;
  void main(){
    vec4 here=texture(rough,at); vec3 sum=here.rgb; float all=1.;
    for (int i=-4;i<=4;i++) {
      if (i==0) continue;
      vec4 there=texture(rough,at+along*float(i));
      float w=exp(-float(i*i)*.11-abs(there.a-here.a)/(.03*here.a+.02));
      sum+=there.rgb*w; all+=w;
    }
    light=vec4(sum/all,here.a);
  }`;

export function air(master = false) {
  const mostLamps = lampLimit(master);
  const light = `#define LAMP_LIMIT ${mostLamps}\n${march}`;
  const inputs = () => ({ distances:null, eye:new T.Vector3(), sun:new T.Color(), toSun:new T.Vector3(0, 1, 0), toWorld:new T.Matrix3(), opening:new T.Vector2(),
    lamps:Array.from({ length:mostLamps }, () => new T.Vector4()), lampLight:Array.from({ length:mostLamps }, () => new T.Vector3()), lampCount:0,
    haze:0, thickness:.05, reach:60, lampHaze:1, toShadow:new T.Matrix4(), shadow:null, water });
  // By fineness: at 0 the beams are painted from a few depths, without the shadows in them.
  const steps = [9, 16, master ? 96 : 32], marches = steps.map((STEPS, level) => ({
    plain:pass(light, inputs(), { STEPS:Math.min(STEPS, master ? 64 : 20) }),
    shadowed:pass(light, inputs(), level ? { STEPS, SHADOWED:1 } : { STEPS }),
    cone:pass(light, inputs(), { STEPS:Math.max(STEPS, 10), SHADOWED:1, CONE:1 }),
  }));
  const even = pass(smooth_, { rough:null, along:new T.Vector2() });
  const first = canvas(), second = canvas();
  return {
    texture:first.texture,
    resize(width, height) { for (const target of [first, second]) target.setSize(width >> 2, height >> 2); },
    /** SOURCE is the light whose shadows hang in the air. */
    draw(renderer, source, level, values) {
      const shadow = source?.castShadow && source.shadow?.map?.depthTexture;
      const kind = !shadow ? 'plain' : source.isSpotLight ? 'cone' : 'shadowed';
      // Few steps are spent where beams are nearest and clearest.
      if (!level) values.reach = Math.min(values.reach, 32);
      marches[level][kind].draw(renderer, first, shadow && (level || kind === 'cone') ? { ...values, shadow, toShadow:source.shadow.matrix } : values);
      even.draw(renderer, second, { rough:first.texture, along:new T.Vector2(1/first.width, 0) });
      even.draw(renderer, first, { rough:second.texture, along:new T.Vector2(0, 1/first.height) });
    },
    dispose() { for (const thing of [first, second, even, ...marches.flatMap(Object.values)]) thing.dispose(); },
  };
}
