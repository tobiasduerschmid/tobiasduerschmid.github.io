// For people whom flashing light makes ill. With "Reduce flicker" on, no part of the picture may change its brightness faster than a quarter of the
// whole range in a second. The picture keeps its forms and its colours; only what is quick in its light is taken away.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, pass } from './light-pass.mjs';

const wide = 32, high = 18, pace = .25;

// How bright the finished picture is: first of the two sides of a dissolve together, then of ever larger squares.
const brightness = `
  in vec2 at; out vec4 bright; uniform sampler2D now,before; uniform float incoming,gain; uniform vec2 grain;
  float seen(vec2 p) {
    vec3 c=texture(now,p).rgb; c*=c;
    if (incoming<1.) { vec3 b=texture(before,p).rgb; c=mix(b*b,c,incoming); }
    return dot(c,vec3(.2126,.7152,.0722))*gain;
  }
  void main(){ float sum=0.; for (int y=0;y<4;y++) for (int x=0;x<4;x++) sum+=seen(at+(vec2(x,y)-1.5)*.25*grain); bright=vec4(sum/16.,0.,0.,1.); }`;
const smaller = `
  in vec2 at; out vec4 bright; uniform sampler2D from; uniform vec2 grain;
  void main(){ float sum=0.; for (int y=0;y<4;y++) for (int x=0;x<4;x++) sum+=texture(from,at+(vec2(x,y)-1.5)*.25*grain).r; bright=vec4(sum/16.,0.,0.,1.); }`;

// Red: the brightness that is shown. Green: by how much the picture is made brighter or darker for that.
const follow = `
  in vec2 at; out vec4 shown; uniform sampler2D present,last; uniform float step_,anew;
  void main(){
    float is=texture(present,at).r, was=texture(last,at).r, wanted=anew>.5?is:was+clamp(is-was,-step_,step_);
    float by=clamp((wanted+.002)/(is+.002),.35,1.5);
    shown=vec4((is+.002)*by-.002,by,0.,1.);
  }`;

export function gentleLight() {
  const first = canvas({ format:T.RedFormat }), second = canvas({ format:T.RedFormat }), present = canvas({ format:T.RedFormat }), kept = [canvas(), canvas()];
  first.setSize(480, 270); second.setSize(128, 72); present.setSize(wide, high);
  for (const target of kept) target.setSize(wide, high);
  const grainOf = target => new T.Vector2(1/target.width, 1/target.height);
  const looking = pass(brightness, { now:null, before:null, incoming:1, gain:1, grain:grainOf(first) }), shrinking = pass(smaller, { from:null, grain:null });
  const following = pass(follow, { present:present.texture, last:null, step_:0, anew:1 });
  let at, set;
  return {
    get history() { return kept[0]; },
    /** The picture of brightness changes for this moment of the film. PLACE is the set on the screen: with another one everything begins anew. */
    draw(renderer, time, place, dissolves, sides) {
      looking.draw(renderer, first, sides);
      shrinking.draw(renderer, second, { from:first.texture, grain:grainOf(second) });
      shrinking.draw(renderer, present, { from:second.texture, grain:grainOf(present) });
      const passed = time - at, anew = !(passed >= 0 && passed < .5) || place !== set && !dissolves;
      kept.reverse();
      following.draw(renderer, kept[0], { last:kept[1].texture, step_:pace*passed || 0, anew:+anew });
      at = time; set = place;
      return kept[0].texture;
    },
    dispose() { for (const thing of [first, second, present, ...kept, looking, shrinking, following]) thing.dispose(); },
  };
}
