import { soft } from '../cold-plates-cameras.mjs';
import { ends, said, shot } from './first-word-times.mjs';
import { real, vector } from './glass-measures.mjs';
import { smoothly } from './glass-curves.mjs';
import { writing } from './glass-writing.mjs';
import { mixed } from './glass-vectors.mjs';
import { viewFrom } from '../orbit-camera.mjs';

// The door of the archive: a thick pane of glass in the clear floor, seen from below. It has no handle. Its key is the drawing in the manual (reading-manual.mjs): light that comes in at one angle bends in the glass, goes
// down through seven layers of digits, and meets one mark. Then light runs around the frame, twelve digits wake, and the pane sinks and slides aside.
// Metres, as in glass-measures.mjs. This is drawn over the picture that glass-archive.mjs has painted, and what stands behind the pane is that picture, bent.

const degrees = Math.PI/180;
/** The pane, from its lower left corner before us to the upper right one behind. Its layers as in the drawing: how deep the first one lies, and how far they are apart, as shares of its thickness. The mark lies in the fifth. */
const pane = { from:[-.66, -.30, -.24], to:[.62, 0, .28] }, thick = pane.to[1]-pane.from[1], layers = { many:7, first:.107, apart:.133, marked:4 };
/** The angle of the key: outside, and as glass bends it. */
const key = 52*degrees, bent = angle => Math.asin(Math.sin(angle)/1.5);
const depthOf = layer => thick*(layers.first+layers.apart*layer);
/** Where the light has to come in, and the mark that it meets then. Her lamp is on the right, so the light goes to the left. */
const enters = [.105, 0, .044], mark = [enters[0]-Math.tan(bent(key))*depthOf(layers.marked), -depthOf(layers.marked), enters[2]];
/** How wide the bars of the bronze frame are, and how far they stand out before the pane. */
const bar = .040, out = .030;
/** So wide are the digits in the pane. They stand in three rows, one behind the other, on each side of the way that the light takes. */
const pitch = .046;
/** What the two people over it have to know. */
export const doorPlaces = { mark, enters };
export const doorSlab = { pane, thick, layers, pitch, depthOf };

let times;
/** The seconds of the film on which everything hangs. */
export function doorTimes() {
  const { from, to } = shot('17c-the-door');
  const tilts = ends('meets the mark')+.23, meets = tilts+.94;
  return times ??= {
    from, to, sees:said('There’s a door'), knows:said('The manual is'), tilts, meets,
    wakes:meets+.06, still:meets+.77, sinks:meets+.75, slides:meets+1.18, glares:to-.77,
  };
}

// The solved motion has its own clock. Let the two settle while they listen.
// Her recoil starts when the seal actually parts. The camera, breathing and
// speech run at their original speed. The transitions preserve velocity.
export function doorGestureAt(time) {
  const { knows, tilts, meets, sinks, to } = doorTimes();
  if (time <= knows) return time;
  const pause = 350.88, recoil = 354.88;
  if (time < tilts) {
    const t = (time-knows)/(tilts-knows);
    const settle = 1-Math.exp(-7*t);
    const drift = pause-knows-(tilts-knows)/7*(1-Math.exp(-7));
    return knows+(tilts-knows)*settle/7+drift*soft(t, 0, 1);
  }
  if (time < meets) return pause+(353.99-pause)*soft(time, tilts, meets);
  if (time < sinks) return 353.99+(recoil-353.99)*soft(time, meets, sinks);
  return recoil+(357.48-recoil)*soft(time, sinks, to+.16);
}
/** How far the light has run around the frame, 0 to 1. */
const runsAt = time => { const { wakes, still } = doorTimes(); return soft(time, wakes, still-.10); };
/** Where on this way the lower and the upper bosses lie, and so when each hook turns away: as soon as the light has gone through its boss. */
const bosses = [.40, .60], turning = .25;
let opened;
function hooksAt(time) {
  const { wakes, still } = doorTimes();
  opened ??= bosses.map(share => { let t = wakes; while (runsAt(t)*1.08 < share && t < still) t += .01; return t+.10; });
  // They turn a little too far and come back, as something heavy on a spring does.
  return opened.map(from => { const t = (time-from)/turning; return t <= 0 ? 0 : t >= 2 ? 1 : 1-Math.exp(-4.2*t)*(Math.cos(5.2*t)+.8*Math.sin(5.2*t)); });
}
/** Half a ton of glass: for a moment the old seal holds it, then it comes off with a jerk, sinks out of its bed, and lands on its rollers, which one sees by a small shudder. Then it goes aside, slowly at first. */
function movedAt(time) {
  const { sinks, slides } = doorTimes();
  const sunk = .07*soft(time, sinks, sinks+.065)+.93*soft(time, sinks+.09, slides);
  const since = time-slides, shudder = since > 0 ? .0012*Math.exp(-since/.07)*Math.cos(since*67) : 0;
  const t = Math.max(0, since), aside = t < .39 ? 2.8*t*t : 2.8*.39*(2*t-.39);
  return [-aside, -.115*sunk+shudder, 0];
}
// A searching motion dies away as Kite starts speaking. Keep the beam
// vertical until she has heard the entire instruction, then find the key
// with one deliberate movement, with no spline anticipation or overshoot.
let searching;
function tiltAt(time) {
  const { from, knows, tilts, meets } = doorTimes();
  const rests = knows-.16;
  searching ??= smoothly([[from-1, 26, .20], [from+1.6, 14, .14],
    [from+2.82, 22, .19], [rests, 10, .106]], ['first', 'last']);
  if (time < rests) return searching(time);
  const finds = soft(time, tilts, meets);
  return [10+42*finds, .106*(1-finds)];
}
/** Where the front glass of her lamp is while she looks for the key, and where it points, as the lamps of glass-visit.mjs. */
export function doorLamp(time) {
  const [angle, aside] = tiltAt(time), way = [Math.sin(angle*degrees), Math.cos(angle*degrees)], far = .415;
  return { at:[enters[0]+aside+way[0]*far, way[1]*far, enters[2]], aim:[-way[0], -way[1], 0] };
}
// Drift up to the mark during Kite's explanation. The first movement
// of her lamp can then play in full. Rise with the light as the seal
// breaks so that the glass, the gap and the two kneeling figures stay
// in the same shot.
function closeToGlass(time) {
  const { tilts, sinks, to } = doorTimes();
  return soft(time, tilts-3.96, tilts-.06)*(1-soft(time, sinks-.31, to+.16));
}
export function doorCamera(time) {
  const { from, to, tilts, sinks } = doorTimes();
  const share = (time-from)/(to-from), around = (-18+17*share)*degrees, far = 1.07;
  const u = (time-tilts+.13)/(sinks-tilts+.15), close = closeToGlass(time);
  const eye = mixed([far*Math.sin(around), -.45+.03*share, .05-far*Math.cos(around)], [-.18+.08*u, -.187, -.85], close);
  const aim = mixed([-.030+.03*share, .155, .05], [.089-.097*u, -.184, .035], close);
  return viewFrom(eye, aim, { focal:940+210*close });
}
export function doorFocus(time) {
  const { sinks, slides, knows } = doorTimes();
  const glass = soft(time, knows-.7, knows+.7)*(1-soft(time, sinks+.35, slides+.6));
  const wide = 1-closeToGlass(time);
  return [.773+wide*(.847-.74*glass), .088+wide*(.332-.22*glass)];
}
/** How strongly the mark glimmers by itself, 0 to 1. It begins when Kite has said what the key is, breathes, and gets stronger the nearer the light in its layer comes. So whoever watches knows before her where the light has to go. */
function callsAt(time) {
  const { tilts, meets } = doorTimes(), [angle, aside] = tiltAt(time), off = enters[0]+aside-Math.tan(bent(angle*degrees))*depthOf(layers.marked)-mark[0];
  return soft(time, tilts, tilts+.48)*(.30+.06*Math.sin(time*3.1)+.64*Math.exp(-((off/.075)**2)))*(1-soft(time, meets-.1, meets+.2));
}
/** What the painter has to know about a second of the film. */
export function doorAt(time, camera) {
  const { from, sees, wakes, still, sinks, glares, to, meets } = doorTimes(), [angle, aside] = tiltAt(time), inside = bent(angle*degrees);
  return {
    camera,
    // The thread of light: where it comes in, and how far it goes aside for each metre into the glass.
    enters:[enters[0]+aside, 0, enters[2]], goes:-Math.tan(inside), shines:soft(time, from+.4, sees+1.2)*(1-soft(time, sinks, sinks+.29)),
    met:soft(time, meets-.025, meets+.045), calls:callsAt(time), runs:runsAt(time), hooks:hooksAt(time), wave:1.7*soft(time, meets, still+.30), wake:Math.max(0, (time-wakes-.08)/(still-wakes-.12)),
    // The light of the lock rises to them through the opening, and the gas with it, see archive-door-gas.mjs.
    moved:movedAt(time), lock:Math.min(1, Math.max(0, (time-glares)/(to-glares)))**2, glare:soft(time, glares+.25, to-.02)**2.6,
    lampAt:doorLamp(time).at,
  };
}

const vertex = `#version 300 es
void main() { gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0.,1.); }`;
const layer = n => `
  {
    float t=(${real(-depthOf(n))}-p.y)/way.y;
    if (t > 0. && t < leaves) {
      vec2 q=p.xz+way.xz*t, c=enters.xz+vec2(goes*${real(depthOf(n))},0.); float foot=pixel*(far_+t), near_=length((q-c)*vec2(1.,.8)), beside=abs(q.y-enters.z);
      // Each layer is calm and nearly dark. Only where the light crosses it its digits are lit, and in the one with the mark they are always a little clearer.
      vec2 cell=(q-vec2(${real((n*37%11)*.0043)},enters.z))/${real(pitch)}+vec2(0.,.5), at_=floor(cell); uint own=mixedUp(uvec2(uint(at_.x+64.),uint(at_.y+8.)+${n*16}u));
      float digit=digitAt((fract(cell)-.5)*1.12,int(own%12u),vec2(foot,foot/max(.10,abs(way.y)))*${real(1.12/pitch)})*step(abs(at_.y),1.5)*step(.10,float((own>>8)&255u)/255.);
      float shy=.45+.55*float((own>>16)&255u)/255., lit=${n === layers.marked ? '.060' : '.030'}*(.25+.75*over)+shines*(1.15*exp(-near_*near_/.0024)+.17*exp(-near_/.060))+${n === layers.marked ? '.10' : '.018'}*runs*(1.-.8*moves);
      sum+=digit*shy*lit*vec3(.84,.96,1.)+shines*passed(${real(depthOf(n))})*(2.2*exp(-dot(q-c,q-c)/.000016)+.16*exp(-length(q-c)/.009))*vec3(.93,.98,1.);
      ${n === layers.marked ? `// A round piece of nacre in a thin ring of bronze. Where the light meets it, it burns, and the rest of it shows its colours.
      vec2 m=q-${vector([mark[0], mark[2]])}; float r=length(m), disc=smoothstep(.0205,.0190,r), sheen=cloudy(m*vec2(150.,230.)+3.)+.55*cloudy(m*410.), ring=smoothstep(.0028,.0012,abs(r-.0232)); vec3 nacre=mix(vec3(.52,.86,.84),vec3(1.,.74,.80),smoothstep(.45,1.05,sheen));
      sum+=ring*vec3(.150,.086,.036)*(.5+over+5.*met)+disc*nacre*(.10+.22*over+1.05*met*(.55+.45*sheen))+met*(1.-moves)*(3.4*exp(-r*r/.000040)+.50*exp(-r/.012)+.10*exp(-r/.060))*vec3(1.,.95,.87);` : ''}
    }
  }`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform mat3 look;       // right, up and ahead
uniform vec3 eye, lens;  // the middle of the picture and the focal length, in pixels
uniform sampler2D before; // the picture that has been painted so far
uniform vec3 enters, moved, lampAt;
uniform float goes, shines, met, runs, wake, glare;
${writing}
// The same for a pixel that covers more of a digit in one direction than in the other.
float digitAt(vec2 p,int hour,vec2 wide) {
  float a=float(hour)*.5236; vec2 hand=vec2(sin(a),cos(a)); float t=clamp(dot(p,hand),0.,.40), one=length(p)-.115, two=length(p-hand*t)-.040; vec2 n=normalize((one < two ? p : p-hand*t)+1e-5); float soft_=.55*length(n*wide)+.012;
  return smoothstep(soft_,-soft_,min(one,two));
}
float cloudy(vec2 p) { vec2 i=floor(p), u=p-i; u*=u*(3.-2.*u); vec4 h=vec4(mixedUp(uvec2(ivec2(i)+4096)),mixedUp(uvec2(ivec2(i)+ivec2(4097,4096))),mixedUp(uvec2(ivec2(i)+ivec2(4096,4097))),mixedUp(uvec2(ivec2(i)+4097)))/4294967296.; return mix(mix(h.x,h.y,u.x),mix(h.z,h.w,u.x),u.y); }
const vec3 low=${vector(pane.from)}, high=${vector(pane.to)}, bronze=vec3(.46,.27,.125);
vec2 onScreen(vec3 p) { vec3 d=(p-eye)*look; return (d.xy/max(d.z,.05)*lens.z+lens.xy)/vec2(textureSize(before,0)); }
vec3 fromScreen(vec3 seen) { return -log(1.-min(seen*seen,vec3(.985))); }
// Where a way that begins AT meets a box: how far it is to it and how far to where it leaves it, and the side on which it comes in.
vec2 box(vec3 at,vec3 way,vec3 a,vec3 b,out vec3 side) {
  vec3 one=(a-at)/way, two=(b-at)/way, near_=min(one,two), far_=max(one,two); float t=max(near_.x,max(near_.y,near_.z));
  side=-sign(way)*step(vec3(t),near_); return vec2(t,min(far_.x,min(far_.y,far_.z)));
}
// How much of the thread there is at a DEPTH: when it has met the mark it goes no farther.
float passed(float depth) { return step(depth,mix(9.,${real(depthOf(layers.marked)+.001)},met)); }
// How near two lines pass each other: the way of the eye from P, and the thread of light from A along B, of which only so much is there as LONG says. X is the distance, Y how far along the thread.
vec2 passes(vec3 p,vec3 way,vec3 a,vec3 b,float long_) {
  vec3 w=p-a; float k=dot(way,b), e=dot(way,w), f=dot(b,w), s=clamp((f-k*e)/max(1e-4,1.-k*k),0.,long_), t=max(0.,s*k-e);
  return vec2(length(w+way*t-b*s),s);
}
// The frame is bronze that has grown like a stalk, round, with a groove along its middle. ACROSS goes from -1 to 1 over it, ON is where along it we are in metres, ALONG how far the light has to run from the mark until here, from 0 to 1.
vec3 barAt(vec3 at,float across,float on,float along,bool upright) {
  // It is old: green in its hollows, and rubbed bright where hands have held it.
  float grain=cloudy(vec2(on*46.,across*2.2)), fine=cloudy(vec2(on*210.,across*7.)), old=smoothstep(.45,.85,.65*cloudy(vec2(on*13.,across*1.1+9.))+.35*grain), groove=smoothstep(.20,.07,abs(across));
  float leans=across*.92+.30*(grain-.5)*(1.-across*across)-1.1*across/.20*exp(-across*across/.018)*.55;
  vec3 n=normalize((upright ? vec3(leans,.10*(fine-.5),0.) : vec3(.10*(fine-.5),leans,0.))-vec3(0.,0.,sqrt(max(.04,1.-.86*across*across)))), to=lampAt-at, seen=normalize(eye-at); float far2=dot(to,to); to/=sqrt(far2);
  vec3 half_=normalize(to+seen), metal=mix(vec3(.95,.56,.26),vec3(.62,.46,.30),old); float lamp=max(0.,dot(n,to)), glint=pow(max(0.,dot(n,half_)),mix(90.,22.,old)), sky=pow(max(0.,dot(reflect(-seen,n),normalize(vec3(-.25,.93,.25)))),5.);
  vec3 light=metal*((.016+.050*lamp/max(.10,far2))*(.55+.6*fine)+glint*.30/max(.12,far2)*(.35+1.1*fine)*(1.-.7*old))+vec3(.020,.030,.055)*sky+mix(vec3(0.),vec3(.008,.017,.015),old);
  light*=1.-.80*groove;
  // The gleam runs along the groove: bright at its head, dying away behind it, and warm where it lies on the bronze.
  float behind=runs*1.10-along, head=step(.001,runs)*smoothstep(-.004,.012,behind)*exp(-max(0.,behind)/.075), stays=smoothstep(0.,.05,behind)*(.035+.075*fine*grain);
  return light+groove*(.55+.45*fine)*(head*vec3(2.6,2.25,1.7)+stays*vec3(1.,.74,.46))+metal*(head*.34+stays*.16)*exp(-abs(across)*1.6);
}
// How wide the bar is at a place ON it: it swells where a digit is set into it, and is never quite even.
float barWide(float on) { return ${real(bar)}*(.80+.22*cloudy(vec2(on*9.,3.))); }
void main() {
  vec2 uv=gl_FragCoord.xy/vec2(textureSize(before,0)); vec3 behind=texture(before,uv).rgb, way=normalize(look*vec3(gl_FragCoord.xy-lens.xy,lens.z)), at=eye-moved, side, sum=vec3(0.);
  float pixel=1./lens.z, moves=smoothstep(.02,.4,-moved.x); vec2 t=box(at,way,low,high,side); vec3 seen=behind;
  if (t.x > 0. && t.x < t.y) {
    float far_=t.x; vec3 p=at+way*far_, first=way; float cosine=max(0.,-dot(first,side)), mirrored=.04+.96*pow(1.-cosine,5.);
    way=refract(first,side,1./1.5); vec3 back_; float leaves=box(p-way*.0001,way,low,high,back_).y; vec3 q=p+way*leaves;
    // The light of her lamp fills the pane a little from above, more of it below the lamp.
    float over=exp(-abs(p.x+moved.x-lampAt.x+.10)*2.6);
    ${Array.from({ length:layers.many }, (_, n) => layer(n)).join('')}
    // The thread of light itself.
    vec3 thread=normalize(vec3(goes,-1.,0.)); vec2 d=passes(p,way,enters,thread,mix(${real(thick)},${real(depthOf(layers.marked))},met)*sqrt(1.+goes*goes));
    float fine=max(.0011,pixel*far_*.9);
    sum+=shines*(1.35*(.72+.56*cloudy(vec2(d.y*160.,2.)))*exp(-d.x*d.x/(fine*fine))+.085*exp(-d.x/.0045)+.022*exp(-d.x/.030))*vec3(.90,.97,1.);
    // Outside there is no gas, so one does not see the light there, only the spot where it goes into the glass.
    float above=-p.y/way.y; vec2 s=p.xz+way.xz*above-enters.xz; if (above > 0. && above < leaves+.02) sum+=shines*(3.2*exp(-dot(s,s)/.000055)+.40*exp(-length(s)/.012))*vec3(.95,.99,1.);
    // Behind the pane stands what was there before, seen through seven layers of glass and moved aside by it. Under its upper face, where one looks at it flat, the glass is a mirror instead, and the light in it stands there once more.
    vec3 out_=normalize(mix(way,first,.75)); vec2 to=onScreen(q+moved+out_*.55); float clear=smoothstep(0.,.03,to.x)*smoothstep(1.,.97,to.x)*smoothstep(1.,.96,to.y), mirrors=smoothstep(-.004,-.0005,q.y)*step(way.y,.74);
    vec2 d2_=passes(p,way,enters,vec3(thread.x,-thread.y,thread.z),.16); sum+=mirrors*shines*(.34*exp(-d2_.x*d2_.x/(fine*fine*2.))+.030*exp(-d2_.x/.006))*vec3(.86,.96,1.);
    // Thick glass is green, and the longer the way through it, the more.
    vec3 green=exp(-min(leaves,1.2)*vec3(1.05,.30,.46));
    seen=textureLod(before,clamp(to,.002,.998),1.6).rgb*(.86*clear)*(1.-mirrored)*(1.-.72*mirrors)*green; sum*=mix(vec3(1.),green,.5);
    // Its edges have been ground by hand and are a little chipped. They lead light from where the lamp stands, and the farther from there the less.
    vec3 e=min(abs(p-low),abs(high-p))+.0016*(cloudy(p.xy*vec2(95.,140.)+p.z*70.)-.5)+.0026*pow(cloudy(p.xz*37.+p.y*31.),6.); float edge=min(e.x+step(.5,abs(side.x)),min(e.y+step(.5,abs(side.y)),e.z+step(.5,abs(side.z))));
    float near2=length(p+moved-lampAt), leads=.18/(.05+near2*near2)*(.35+.9*cloudy(p.xz*19.+p.y*23.)), wide_=.0017+.0016*cloudy(p.xy*41.);
    sum+=vec3(.30,.62,.50)*(leads*(.27*exp(-edge/wide_)+.032*exp(-edge/.010)))+vec3(.012,.026,.022)*exp(-edge/.020);
    // Nobody has cleaned it for a long time: fine dust and some smears lie on it, and show where light grazes them.
    if (side.z < -.5) {
      vec2 s1=p.xy*310., cell1=floor(s1); uint h=mixedUp(uvec2(ivec2(cell1)+4096)); vec2 off1=fract(s1)-.25-.5*vec2(float(h&255u),float((h>>8)&255u))/255.; float mote=step(.80,float((h>>16)&255u)/255.)*smoothstep(.20+.9*pixel*far_*310.,.02,length(off1))*float((h>>24)&255u)/255.;
      float smear=smoothstep(.52,.85,cloudy(vec2(p.x*5.+p.y*9.,p.y*31.-p.x*7.)))*cloudy(vec2(p.x*60.+p.y*140.,p.y*22.));
      sum+=vec3(.80,.90,1.)*leads*(.105*mote+.020*smear+.0040)+mirrored*vec3(.010,.013,.022);
    }
  }
  // The frame stays where it is when the pane goes.
  vec3 a=low-vec3(0.,0.,${real(out)}), b=vec3(high.x,high.y,low.z), wide=normalize(look*vec3(gl_FragCoord.xy-lens.xy,lens.z)); float hit=(a.z-eye.z)/wide.z; vec3 f=eye+wide*hit;
  vec2 half_=.5*(b.xy-a.xy)+.5*${real(bar)}, m=f.xy-.5*(a.xy+b.xy), d2=abs(m)-half_; float long_=2.*half_.x, tall=2.*half_.y;
  // Its middle line goes around the pane with round corners.
  float round_=.055; vec2 k=d2+round_; float off=length(max(k,0.))+min(max(k.x,k.y),0.)-round_; bool upright=d2.x > d2.y, lower=!upright && m.y < 0.;
  float on=upright ? m.y+sign(m.x)*3. : m.x+sign(m.y)*5., u=m.x/long_*12.*1.045+6., n12=clamp(floor(u),0.,11.); vec2 cell=vec2(u-n12-.5,off*sign(lower ? -1. : 1.)*12./long_);
  // Where a digit is set into the lower bar, the bronze has grown around it.
  float set_=length(cell*vec2(1.,1.)), wideHere=.5*barWide(on)+(lower ? .0125*smoothstep(.42,.10,abs(cell.x)) : 0.), across=off/wideHere, soft2=smoothstep(1.,1.-2.6*pixel*hit/wideHere,abs(across));
  if (soft2 > 0.) {
    float mid=abs(m.x), along=(upright ? .5*long_+(m.y+half_.y) : lower ? mid : long_+tall-mid)/(long_+tall); vec3 light=barAt(f,across,on,along,upright);
    if (lower) {
      float oval_=smoothstep(.245,.215,set_), lip=smoothstep(.055,.0,abs(set_-.250)), up_=cell.y/max(set_,.02), digit=digitAt(cell*2.05,int(n12),24.6*pixel*hit/long_), after_=wake*13.-n12, on_=smoothstep(0.,.9,after_), flash=on_*exp(-max(0.,after_-.6)*.9), sheen=cloudy(f.xy*vec2(90.,140.)+n12*7.);
      // Nacre, in its own colours, pink and teal as one looks at it. It wakes, and then it stays softly lit.
      vec3 nacre=mix(vec3(.50,.86,.84),vec3(1.,.72,.78),smoothstep(.28,.72,sheen))*(.55+.75*cloudy(f.xy*vec2(420.,300.)));
      // The hollow in which it lies has a worn lip, dark above and bright below, because the light comes from over there.
      light=mix(light,vec3(.020,.0125,.0065)*(.5+1.1*cloudy(f.xy*260.))*(1.+1.2*max(0.,-up_))+light*.10,oval_)+lip*vec3(.085,.050,.024)*smoothstep(.2,-.9,up_)*(.5+cloudy(f.xy*180.));
      light+=digit*nacre*(.055+.33*on_+1.5*flash)+(.012*on_+.14*flash)*exp(-set_*set_*20.)*vec3(1.,.90,.78);
    }
    seen*=1.-soft2; sum=mix(sum,light,soft2);
  }
  vec3 all=1.-(1.-seen)*exp(-max(sum,0.)*1.5);
  // Her lamp has a soft light around it, as every lens makes it.
  { vec2 g=(uv-onScreen(lampAt))*vec2(1.,.5625); float r=length(g); all=1.-(1.-all)*exp(-(.20*exp(-r/.013)+.055*exp(-r/.060)+.05*exp(-abs(g.y)/.0016)*exp(-abs(g.x)/.11))*vec3(.90,.97,1.05)); }
  // At last it shines straight into it.
  if (glare > 0.) { vec2 g=(uv-onScreen(lampAt))*vec2(1.,.5625); float r=length(g), a_=atan(g.y,g.x); all=1.-(1.-all)*exp(-glare*(1.6*exp(-r/(.03+.55*glare))+.8*exp(-abs(g.y)/.010)*exp(-r/.35)+6.*glare*glare+.4*pow(.5+.5*sin(a_*9.+1.),12.)*exp(-r/.22))); }
  color=vec4(all,1.);
}`;

/** The painter of the door. STATE is what doorAt says, and `picture` the texture with everything that has been painted before. */
export function createDoor(gl, compile) {
  const pass = compile(gl, fragment, vertex);
  let empty, places;
  return {
    pictures:[],
    advance() {
      empty ??= gl.createVertexArray();
      places ??= Object.fromEntries(['look', 'eye', 'lens', 'before', 'enters', 'moved', 'lampAt', 'goes', 'shines', 'met', 'runs', 'wake', 'glare'].map(name => [name, gl.getUniformLocation(pass.program, name)]));
      return true;
    },
    draw(seconds, textures, { camera, picture, ...state }) {
      const { drawingBufferWidth:wide, drawingBufferHeight:high } = gl;
      gl.useProgram(pass.program);
      gl.bindVertexArray(empty);
      gl.uniformMatrix3fv(places.look, false, camera.look);
      gl.uniform3f(places.lens, wide/2, high/2, camera.focal*wide/1600);
      gl.uniform3fv(places.eye, camera.from);
      for (const name of ['enters', 'moved', 'lampAt']) gl.uniform3fv(places[name], state[name]);
      for (const name of ['goes', 'shines', 'met', 'runs', 'wake', 'glare']) gl.uniform1f(places[name], state[name]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.uniform1i(places.before, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
    release() {
      gl.deleteProgram(pass.program);
      if (empty) gl.deleteVertexArray(empty);
      empty = places = undefined;
    },
  };
}
