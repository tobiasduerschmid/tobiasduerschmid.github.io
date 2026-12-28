// The light that a lamp spreads inside a lens: six steps down and six up. Only what is brighter than white takes part.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, finiteLight, pass } from './light-pass.mjs';

const steps = 6;

const pick = `
  in vec2 at; out vec4 light; uniform sampler2D picture,far,near; uniform vec2 grain; uniform float blurred,exposure,near_by;
  ${finiteLight}
  vec3 seen(vec2 p) {
    vec4 h=texture(picture,p); if (blurred<.5) return h.rgb;
    vec4 n=texture(near,p);
    return mix(h.rgb,texture(far,p).rgb,smoothstep(.4,1.4,h.a))*(1.-n.a)+n.rgb;
  }
  void main(){
    vec3 sum=vec3(0.); float all=0.;
    for (int i=0;i<4;i++) {
      // A single non-finite sample would spread through six levels of
      // filtering. Renormalise the remaining light before reducing it.
      vec3 c=seen(at+(vec2(i&1,i>>1)-.5)*grain*near_by)*exposure;
      if(!finiteLight(c)) continue;
      c=clamp(c,vec3(0.),vec3(60.));
      float top=max(c.r,max(c.g,c.b)), over=max(top-.9,0.); over=over*over/(over+.8);
      c*=over/max(top,1e-4);
      float w=1./(1.+.12*top); sum+=c*w; all+=w;
    }
    light=vec4(sum/max(all,.000001),1.);
  }`;

const down = `
  in vec2 at; out vec4 light; uniform sampler2D from; uniform vec2 grain;
  vec3 c(float x,float y) { return textureLod(from,at+vec2(x,y)*grain,0.).rgb; }
  void main(){
    vec3 inner=c(-1.,-1.)+c(1.,-1.)+c(-1.,1.)+c(1.,1.), corners=c(-2.,-2.)+c(2.,-2.)+c(-2.,2.)+c(2.,2.), edges=c(0.,-2.)+c(0.,2.)+c(-2.,0.)+c(2.,0.);
    light=vec4(inner*.125+corners*.03125+edges*.0625+c(0.,0.)*.125,1.);
  }`;

const up = `
  in vec2 at; out vec4 light; uniform sampler2D from,beside; uniform vec2 grain; uniform float share;
  vec3 c(float x,float y) { return textureLod(from,at+vec2(x,y)*grain,0.).rgb; }
  void main(){
    vec3 wide=(c(-1.,-1.)+c(1.,-1.)+c(-1.,1.)+c(1.,1.)+2.*(c(0.,-1.)+c(0.,1.)+c(-1.,0.)+c(1.,0.))+4.*c(0.,0.))/16.;
    light=vec4(mix(texture(beside,at).rgb,wide,share),1.);
  }`;

export function bloom() {
  const downs = Array.from({ length:steps }, () => canvas()), ups = Array.from({ length:steps - 1 }, () => canvas());
  const picking = pass(pick, { picture:null, far:null, near:null, grain:null, blurred:0, exposure:1, near_by:1 });
  const sinking = pass(down, { from:null, grain:null }), rising = pass(up, { from:null, beside:null, grain:null, share:.6 });
  const grain = target => new T.Vector2(1/target.width, 1/target.height);
  return {
    texture:ups[0].texture,
    resize(width, height) { for (const set of [downs, ups]) set.forEach((target, i) => target.setSize(Math.max(2, width >> i + 2), Math.max(2, height >> i + 2))); },
    /** MANY steps down and up: fewer make the glow narrower and cheaper. */
    draw(renderer, many, values) {
      picking.draw(renderer, downs[0], { ...values, grain:grain(downs[0]) });
      for (let i = 1; i < many; i++) sinking.draw(renderer, downs[i], { from:downs[i - 1].texture, grain:grain(downs[i - 1]) });
      for (let i = many - 2; i >= 0; i--) {
        const wider = i === many - 2 ? downs[many - 1] : ups[i + 1];
        rising.draw(renderer, ups[i], { from:wider.texture, beside:downs[i].texture, grain:grain(wider) });
      }
    },
    dispose() { for (const thing of [...downs, ...ups, picking, sinking, rising]) thing.dispose(); },
  };
}
