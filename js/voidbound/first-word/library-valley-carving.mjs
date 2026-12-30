// What is carved in the monoliths, as shapes for shaders. A carving is given by two distances in kilometres on the stone: X is how far a place lies inside of what stands out, and Y how far inside of a
// line that is cut in. Outside both are less than 0. Kept like this a carving stays sharp however near one comes, and from far away its lines can be as wide as a pixel, so that they neither
// shimmer nor get lost.

/** The signs by name, with the number under which signShape draws them. Those after the light have no meaning that anybody has found out. */
export const signNumbers = {
  big:1, little:2, back:3, unread:4, light:5, water:14, ringed:17, hidden:20, five:23, around:26,
  smallest:31, joined:33, six:37, wave:41, corner:43, turning:47, grows:53, bends:59, moves:61, hangs:67,
};
/** The twelve digits stand after them: a dot with a hand that points to one of twelve hours. Nought points up. */
export const digits = Array.from({ length:12 }, (_, hour) => 100+hour);

const f = x => x.toFixed(4);
/**
 * Six fingers, as the builders of clip 4 have them: four long ones, and on either side a short thumb that stands closer to the wrist. Each has a knuckle at which it bends a little towards the others. A finger is given by
 * where it begins, seen from the palm, its direction, its length, and how far it bends.
 */
const fingers = [[-.016, -.052, -1.13, .165, .30], [.030, -.033, -.64, .240, .12], [.046, -.011, -.21, .276, .04], [.046, .012, .21, .280, -.04], [.030, .034, .65, .250, -.12], [-.016, .053, 1.12, .172, -.30]].map(([x, y, a, long, bends]) => {
  const from = ([x, y], angle, r) => [x+r*Math.cos(angle), y+r*Math.sin(angle)], root = [x, y], knuckle = from(root, a, .5*long);
  return [root, knuckle, from(knuckle, a+bends, .5*long)].map(([x, y]) => `vec2(${f(x)},${f(y)})`);
});

/** The smallest parts, of which everything else is made. A loop in a shader makes what is hidden behind a surface as dear as what one sees, so fingers and rays are written out. */
export const strokes = `
float bar(vec2 p,vec2 a,vec2 b) { vec2 d=b-a, e=p-a; return length(e-d*clamp(dot(e,d)/dot(d,d),0.,1.)); }
vec2 turnedTo(vec2 p,float heading) { float c=cos(heading), s=sin(heading); return vec2(p.x*c+p.y*s,-p.x*s+p.y*c); }
// How far inside of a limb from A to B, which is as thick as R.x at its beginning and as R.y at its end.
float limb(vec2 p,vec2 a,vec2 b,vec2 r) { vec2 d=b-a, e=p-a; float h=clamp(dot(e,d)/dot(d,d),0.,1.); return mix(r.x,r.y,h)-length(e-d*h); }
// How far inside of an oval with the half axes R.
float oval(vec2 q,vec2 r) { vec2 s=q/r; float l=max(1e-4,length(s)); return (1.-l)*l/max(1e-4,length(s/r)); }
// Two shapes that grow into each other over a width K.
float grown(float a,float b,float k) { float h=max(k-abs(a-b),0.); return max(a,b)+h*h/(4.*k); }`;

/** The builders, as Tobias has approved them. Seen from above each has a long body, a tail and two wide wings, and out of the front edge of each wing grows an arm with a hand of six long fingers. */
export const swimmerShape = `
// A hand. Q from its palm, which is small and round, X the way the arm points. Its fingers are long and slender, with a soft swelling at the joint and round tips, and only between their roots stands a little skin.
float hand(vec2 q) {
  float r=length(q), turn=atan(q.y,q.x), between=abs(fract((turn+1.08)/.43)-.5)*2.;
  float d=grown(.074-length(q),.040-length(q-vec2(-.066,0.)),.05), skin=abs(turn) < .90 ? min(.0035,.092+.040*between*between-r) : -1.;
${fingers.map(([root, knuckle, tip]) => `  d=grown(d,max(limb(q,${root},${knuckle},vec2(.0235,.0258)),limb(q,${knuckle},${tip},vec2(.0258,.0195))),.012);`).join('\n')}
  return max(d,skin);
}
// P from its middle and in its own length, X where it swims to. Lines are cut along the rays of its wings and around its body. ARMS says how far these are stretched out, and at 0 they lie under the
// wings. TAIL is how much of its tail one sees.
// X is how far inside of all of her a place lies, Y how far inside of her body alone, and Z how far inside of a ray, and W how far inside of the wings alone.
vec4 builderAt(vec2 p,float beat,float arms,float tail_) {
  float a=abs(p.y), span=1.-.15*(.5+.5*cos(beat)), u=a/span, v=min(u,1.);
  float x=p.x/1.55-.17*u*u*sin(beat-1.1), lead=.46-1.02*pow(u,1.45), trail=-.46-.10*u+.27*sin(3.1416*v), chord=max(.001,lead-trail);
  float wing=u < 1. ? min(lead-x,x-trail)*.78 : -length(vec2(x+.56,a-span)), body=grown(oval(vec2(p.x-.03,p.y),vec2(1.02,.135)),oval(vec2(p.x-.795,a),vec2(.262,.122)),.07);
  // Behind the head a fin lies on each side, at rest: a low blade that points back and outwards.
  float fin=.38*oval(turnedTo(vec2(p.x-.668,a-.142),2.42),vec2(.130,.055));
  float t=clamp((-.806-p.x)/1.94,0.,1.), tail=p.x < -.7 ? min(mix(.049,.009,min(1.,t/max(.05,tail_)))-abs(p.y-.11*t*sin(7.*t-beat)),p.x+.80+1.94*tail_) : -1.;
  float k=(x-trail)/chord*7., near=abs(fract(k+.5)-.5)*chord*.155, ray=k > .6 && k < 6.4 ? min(.0125-near,(.88*span-a)*.4) : -1.;
  float outer=wing;
  if (arms > .02) {
    vec2 h=vec2(p.x,a), wrist=mix(vec2(.0,.46),vec2(.99,.50),arms);
    float reach=.30+.10*sin(beat-.6), arm=limb(h,vec2(.24,.27),wrist,vec2(.047,.032)), palm=hand(turnedTo(h-wrist-.075*vec2(cos(reach),sin(reach)),reach));
    outer=grown(grown(wing,arm,.16),palm,.012);
  }
  return vec4(max(grown(max(outer,fin),body,.012),tail),body,ray,wing);
}
// The same as it is cut into the stone: a line goes around her body, and the rays end before it.
vec2 swimmer(vec2 p,float beat,float arms,float tail_) {
  vec4 d=builderAt(p,beat,arms,tail_);
  return vec2(d.x,max(min(d.z,min((abs(p.y)-.16)*.4,-d.y-.012)),d.w > 0. ? .012-abs(d.y) : -1.));
}`;

/** The signs. They need the lattice of orbit-noise.mjs. */
export const signShapes = `
// How far P, from -1 to 1, lies from the line of a sign. 1 the big one, 2 the little one, 3 comes back, 4 the one that nobody can read, 5 light.
float signLine(vec2 p,int kind) {
  if (kind == 1 || kind == 2) {
    if (kind == 2) p=(p+vec2(0.,.30))*1.9;
    float arc=abs(length(p-vec2(0.,-.62))-1.);
    if (p.y < .05) arc=min(length(p-vec2(.74,.05)),length(p+vec2(.74,-.05)));
    float d=min(arc,bar(p,vec2(0.,.38),vec2(0.,-.70)));
    return kind == 2 ? d/1.9 : d;
  }
  if (kind == 3) {
    float d=min(bar(p,vec2(-.55,.42),vec2(.25,.42)),bar(p,vec2(-.42,-.42),vec2(.25,-.42)));
    if (p.x > .25) d=min(d,abs(length(p-vec2(.25,0.))-.42));
    return min(d,length(p-vec2(-.60,-.42))-.13);
  }
  if (kind == 4) {
    vec2 q=p+vec2(0.,.26); float a=atan(q.x,q.y), open=.62;
    float d=abs(a) > open ? abs(length(q)-.60) : length(vec2(abs(q.x),q.y)-.60*vec2(sin(open),cos(open)));
    return min(d,length(p-vec2(0.,.80))-.06);
  }
  float d=abs(length(p)-.36);
  // Eight rays: folded onto two of them, which stand at a right angle and halfway between.
  p=abs(p); vec2 aslant=vec2(p.x+p.y,abs(p.x-p.y))*.7071;
  return min(d,min(min(bar(p,vec2(.62,0.),vec2(.88,0.)),bar(p,vec2(0.,.62),vec2(0.,.88))),bar(aslant,vec2(.62,0.),vec2(.88,0.))));
}
float digit(vec2 p,int hour) { float a=float(hour)*.5236; return min(length(p)-.12,bar(p,vec2(0.),.78*vec2(sin(a),cos(a)))); }
// Those without a meaning are made of the same few strokes as the others.
float signShape(vec2 p,int id) {
  if (id >= 100) return digit(p,id-100);
  if (id < 6) return signLine(p,id);
  vec4 a=lattice(vec2(float(id)*7.,907.)), b=lattice(vec2(float(id)*13.,911.));
  float d=9.;
  p.x*=a.w < .5 ? -1. : 1.;
  if (a.x < .45) {
    float way=b.x < .5 ? 1. : -1.;
    vec2 q=p+vec2(0.,.30*way);
    d=q.y*way > 0. ? abs(length(q)-.52) : min(length(q-vec2(.52,0.)),length(q+vec2(.52,0.)));
  } else if (a.x < .75) d=bar(p,vec2(-.55,floor(b.x*3.)*.55-.55),vec2(.55,floor(b.y*3.)*.55-.55));
  else d=min(bar(p,vec2(-.5,-.6),vec2(0.,.55)),bar(p,vec2(0.,.55),vec2(.5,-.6)));
  float x=floor(a.y*3.)*.5-.5;
  d=min(d,bar(p,vec2(x,-.68),vec2(x,b.z < .5 ? .68 : .05)));
  if (b.w < .55) return min(d,length(p-vec2(floor(a.z*3.)*.6-.6,b.w < .28 ? .82 : -.82))-.10);
  return b.w < .8 ? min(d,bar(p,vec2(-.5,.0),vec2(.5,.0))) : d;
}`;

/** Two distances as two colours of a picture and back. Near an edge the steps are finest: a tenth of a metre. */
export const packing = `
const float finest=.012;
vec2 packed(vec2 d) { vec2 x=d/finest; return .5+.5*x/(1.+abs(x)); }
vec2 unpacked(vec2 c) { vec2 e=c*2.-1.; return finest*e/(1.-min(abs(e),vec2(.985))); }
// Lays ONE over what is carved already: lines that were cut before it end where it begins.
vec2 over(vec2 c,vec2 one) { return vec2(max(c.x,one.x),max(min(c.y,-one.x-.004),one.y)); }`;

/** What stands there at last: the form of the stone where a carving has the distances D. */
export const formOfCarving = `
const float carvedDeep=.0125; // so high is 1, in kilometres
// How high the stone stands. SOFT is about half of what a pixel covers, so no edge is sharper than the picture can show it. All edges have been worn a little.
float heightOf(vec2 d,float soft) {
  return smoothstep(-.0035-soft,.0065+soft,d.x)*(.46+.44*(1.-exp(-max(0.,d.x)/.021)))-.66*smoothstep(-.0020-soft,.0050+soft,d.y);
}
// From far away a line would be thinner than a pixel. It gets as wide as one then, and paler. FINE is what a pixel covers.
vec2 widened(vec2 d,float fine) { return d+clamp(.60*fine-.0035,0.,.03)*vec2(.5,1.); }`;
