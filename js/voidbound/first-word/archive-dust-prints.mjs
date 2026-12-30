// Where the two have walked and knelt on the dust of the clear floor, as a picture of the whole floor that is painted once: how high the dust lies in millimetres, how it climbs along x and z, and how much it has been pressed or turned over. The soles have ribs
// across them, 34.5 millimetres from one to the next, as those of glass-suit-materials.mjs. Such dust keeps every edge.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { untouched } from './archive-dust-traces.mjs';
import { canvas, pass } from '../other-astronomers/light-pass.mjs';

/** So wide is the picture, in metres; its middle is that of the clear floor. */
export const floorWide = 6.2;
const pixels = 2048, steps = .54, real = v => Number(v).toFixed(5);
/** The ways on which they have come, hers and then his, as [x, z] in the archive, and where each has knelt down: knees, and the toes of the boots behind them. */
const ways = [[[1.75, 3.6], [1.22, 2.55], [.62, 1.72], [.10, 1.12]], [[.95, 3.9], [.12, 2.5], [-.42, 1.62], [-.72, 1.08]]], knees = [[-.11, .58, -.12], [-.92, .71, .5]], toes = [[-.13, .97, -.1], [-1.19, 1.02, .55]], stands = [[.37, .47, 2.75], [-.41, .81, -2.55]];

/** Their steps as [x, z of three.js, cosine and sine of where the toes point]. */
function stepsAlong(way) {
  const all = []; let left = .1, side = 1;
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i-1], way[i]], d = [b[0]-a[0], b[1]-a[1]], long = Math.hypot(...d), [dx, dz] = d.map(v => v/long);
    for (; left < long; left += steps*(.92+.16*((all.length*.618)%1))) { side = -side; const turned = .09*side+.10*Math.sin(7*all.length), [c, s] = [Math.cos(turned), Math.sin(turned)]; all.push(new T.Vector4(a[0]+dx*left-dz*.105*side, -(a[1]+dz*left+dx*.105*side), dx*c-dz*s, -(dx*s+dz*c))); }
    left -= long;
  }
  return all;
}
const pointing = ([x, z, turn]) => new T.Vector4(x, -z, Math.sin(turn), Math.cos(turn));

/** Prepares the painting as { passes, paint(renderer) }: the passes can be started before, see archive-programs.mjs, and `paint` draws it once and answers with { texture, dispose }. */
export function preparePrints() {
  const feet = [...ways.flatMap(stepsAlong), ...stands.map(pointing)], picture = canvas({ generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8 }), painter = pass(`
    uniform vec4 feet[${feet.length}], knees[${knees.length}], toes[${toes.length}]; in vec2 at; out vec4 now; vec2 vPlace; ${untouched}
    // Half as wide as the sole is at a place ALONG it, from the heel to the toes.
    float sole(float along) { return along < -.101 || along > .196 ? 0. : mix(mix(.050*sqrt(max(0.,1.-pow(abs((along+.050)/.052),2.))),mix(.049,.0555,smoothstep(-.02,.09,along)),smoothstep(-.062,-.035,along)),.0555*sqrt(max(0.,1.-pow(abs((along-.126)/.071),2.))),smoothstep(.115,.150,along)); }
    // H is how high the dust lies and Y how much it has been worked. A thing that is FAR outside or, below 0, inside, has pressed it down to LOW. At its edge it has come up.
    void pressed(inout float h,inout float worked,float far,float low) { float in_=(1.-smoothstep(-.0022,.0022,far)); h=mix(h+2.4*exp(-pow(abs((far-.005)/.0058),2.))*(.6+.8*cloudy(vPlace*70.)),min(h,low),in_); worked=max(worked,in_); }
    void main() {
      vec2 p=(at-.5)*${real(floorWide)}; vPlace=p; float h=untouched(p), worked=0.;
      for (int i=0;i<${feet.length};i++) { vec2 d=p-feet[i].xy, q=vec2(dot(d,feet[i].zw),dot(d,vec2(-feet[i].w,feet[i].z))); if (dot(d,d) > .07) continue; float wide=sole(q.x), rib=sin((q.x+.16*abs(q.y))*182.); pressed(h,worked,wide > 0. ? abs(q.y)-wide : max(-.101-q.x,q.x-.196)+.004,.75+2.9*(1.-smoothstep(-.55,-.15,rib))*(.8+.4*cloudy(p*120.))); }
      for (int i=0;i<${knees.length};i++) { vec2 d=p-knees[i].xy, q=vec2(dot(d,knees[i].zw),dot(d,vec2(-knees[i].w,knees[i].z))); pressed(h,worked,(length(q/vec2(.078,.060))-1.)*.060,.9+1.7*smoothstep(.2,.8,sin(q.x*140.))); }
      for (int i=0;i<${toes.length};i++) { vec2 d=p-toes[i].xy, q=vec2(dot(d,toes[i].zw),dot(d,vec2(-toes[i].w,toes[i].z))); pressed(h,worked,(length(q/vec2(.034,.050))-1.)*.034,.7); }
      now=vec4(h,0.,0.,worked);
    }`, { feet, knees:knees.map(pointing), toes:toes.map(pointing) });
  const heights = canvas({ minFilter:T.NearestFilter, magFilter:T.NearestFilter }), climbs = pass(`uniform sampler2D heights; out vec4 now; float high(ivec2 q) { return texelFetch(heights,clamp(q,ivec2(0),ivec2(${pixels-1})),0).r; }
    void main() { ivec2 p=ivec2(gl_FragCoord.xy); vec4 here=texelFetch(heights,p,0); now=vec4(here.r,vec2(high(p+ivec2(1,0))-high(p-ivec2(1,0)),high(p+ivec2(0,1))-high(p-ivec2(0,1)))*${real(pixels/floorWide/2000)},here.a); }`, { heights:heights.texture });
  return {
    passes:[painter, climbs],
    paint(renderer) {
      for (const target of [heights, picture]) target.setSize(pixels, pixels);
      painter.draw(renderer, heights);
      climbs.draw(renderer, picture);
      renderer.setRenderTarget(null);
      for (const thing of [painter, climbs, heights]) thing.dispose();
      return { texture:picture.texture, dispose() { picture.dispose(); } };
    },
  };
}
