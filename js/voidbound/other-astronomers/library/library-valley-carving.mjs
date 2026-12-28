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
/** Four fine fingers flanked by shorter thumbs sweeping in from the heel. */
const fingers = [[-1.25, .175, .48], [-.66, .245, .13], [-.23, .290, .04], [.20, .298, -.05], [.63, .262, -.13], [1.24, .185, -.48]].map(([a, long, bends],i) => {
  const thumb = i===0 || i===5;
  const from = ([x, y], angle, r) => [x+r*Math.cos(angle), y+r*Math.sin(angle)], root = from([thumb ? -.022 : 0, 0], a, .050), knuckle = from(root, a, .5*long);
  const points = [root, knuckle, from(knuckle, a+bends, .5*long)];
  return { points:points.map(([x, y]) => `vec2(${f(x)},${f(y)})`), thumb };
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
// A hand. Q from its palm, X the way the arm points. Between the fingers stands thin skin, as between the rays of the wings: it reaches a little less than halfway up, and hangs lower in the middle.
float hand(vec2 q) {
  float r=length(q), turn=atan(q.y,q.x), between=abs(fract((turn+1.08)/.43)-.5)*2.;
  float d=grown(.080-length(q*vec2(1.,.90)),.058-length(q-vec2(-.055,0.)),.05), skin=abs(turn) < 1.28 ? min(.0035,.125+.060*between*between-.072*smoothstep(.67,1.24,abs(turn))-r) : -1.;
${fingers.map(({points:[root, knuckle, tip],thumb}) => {
  const base = thumb ? '.0320,.0250' : '.0270,.0205', pad = thumb ? '.0270,.0130' : '.0235,.0085';
  return `  d=max(d,max(limb(q,${root},${knuckle},vec2(${base})),limb(q,${knuckle},${tip},vec2(${pad}))));`;
}).join('\n')}
  return max(d,skin);
}
// P from its middle and in its own length, X where it swims to. Lines are cut along the rays of its wings and around its body. ARMS says how far these are stretched out, and at 0 they lie under the
// wings. TAIL is how much of its tail one sees.
vec2 swimmer(vec2 p,float beat,float arms,float tail_) {
  float a=abs(p.y), span=1.-.15*(.5+.5*cos(beat)), u=a/span, v=min(u,1.);
  float x=p.x/1.55-.17*u*u*sin(beat-1.1), lead=.46-1.02*pow(u,1.45), trail=-.46-.10*u+.27*sin(3.1416*v), chord=max(.001,lead-trail);
  float wing=u < 1. ? min(lead-x,x-trail)*.78 : -length(vec2(x+.56,a-span)), body=oval(vec2(p.x-.03,p.y),vec2(1.02,.135));
  float t=clamp((-.806-p.x)/1.94,0.,1.), tail=p.x < -.7 ? min(mix(.049,.009,min(1.,t/max(.05,tail_)))-abs(p.y-.11*t*sin(7.*t-beat)),p.x+.80+1.94*tail_) : -1.;
  float k=(x-trail)/chord*7., near=abs(fract(k+.5)-.5)*chord*.155, ray=k > .6 && k < 6.4 ? min(.0125-near,min(min(a-.16,.88*span-a)*.4,-body-.012)) : -1.;
  float outer=wing, line=max(ray,wing > 0. ? .012-abs(body) : -1.);
  if (arms > .02) {
    vec2 h=vec2(p.x,a), wrist=mix(vec2(.0,.46),vec2(.99,.50),arms);
    float reach=.30+.10*sin(beat-.6), arm=.043-bar(h,vec2(.24,.27),wrist), palm=hand(turnedTo(h-wrist-.075*vec2(cos(reach),sin(reach)),reach));
    outer=max(grown(wing,arm,.16),palm);
  }
  return vec2(max(max(outer,body),tail),line);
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
