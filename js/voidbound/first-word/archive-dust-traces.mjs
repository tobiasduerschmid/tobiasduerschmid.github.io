// What her glove does with the dust on the clear floor. It is no drawing: when the archive is loaded, the graphics card pushes the dust about once, along the way that the glove really goes. What lies under the hand is shoved out before it; the nearer to an end
// of the hand, the more of it escapes sideways; and then it slides until no slope is steeper than such dust can hold. So the ridges, the heap at the end of a stroke and the crumbs that roll back follow by themselves when somebody changes the way of the hand.
//
// The strokes come one after the other. For each of them the card keeps how high the dust lies afterwards, and when each place changed. So any second of the film can be shown at once, forwards and backwards.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, pass } from '../other-astronomers/light-pass.mjs';

/** The part of the floor where this happens, in the x and z of three.js: its middle, how wide it is, and in how many places it is kept. */
export const field = { middle:[-.03, -.07], wide:[1.12, .70], places:[1280, 800] };
const real = v => Number(v).toFixed(5), pair = v => `vec2(${v.map(real).join(',')})`, [many, rows] = field.places, metre = many/field.wide[0];
/** Her hand as nine round rods, for a hand whose wrist and palm lie `span` apart: each from [ahead, aside] to [ahead, aside], aside towards the thumb, and how thick it is. The first three are the ball of the hand and its heel. */
export const span = .157, rods = [[.036, -.030, .118, -.030, .0240], [.036, 0, .120, 0, .0245], [.036, .030, .118, .030, .0240], [.116, .034, .203, .042, .0115], [.118, .011, .213, .014, .0118], [.116, -.013, .205, -.016, .0115], [.108, -.035, .184, -.045, .0105], [.050, .046, .120, .080, .0135], [.030, -.040, .108, -.040, .0190]];
/** Up to here over the floor the middle of the palm is so low that the glove lies flat on it, and the lowest that a glove lets the dust get: a film. In metres. */
const flat = .027, film = .00012;
/** No step of the hand is longer than this, and for so long after it has gone the dust still slides, in rounds. */
const stride = .0034, settling = 24;

/** What she has wiped before we come, for `pushDust`: strokes, each an arc around her elbow, none like another. She sets the hand down, presses, and lets go. */
export const firstStrokes = [
  [[.255, -.142, 9], [.225, -.128, 0], [.12, -.106, 0], [-.02, -.098, 0], [-.16, -.114, 0], [-.255, -.140, 0], [-.300, -.158, 9]],
  [[-.290, -.220, 9], [-.262, -.202, 0], [-.16, -.178, 0], [-.02, -.168, 0], [.11, -.178, 0], [.215, -.204, 0], [.262, -.224, 9]],
  [[.285, -.278, 9], [.255, -.266, 0], [.13, -.246, 0], [0, -.240, 0], [-.14, -.250, 0], [-.245, -.270, 0], [-.285, -.284, 10]],
  [[-.250, -.170, 9], [-.215, -.164, 0], [-.10, -.150, 0], [.04, -.146, 0], [.17, -.158, 0], [.250, -.176, 0], [.290, -.186, 9]],
];
/** The middle of what she wants to clear. She turns the hand a little, so that most of the dust goes away from there. */
const cleared = [-.02, -.10];

/** For shaders: chance by place, soft clouds of it, and how high the dust lies where nobody has been, in millimetres. */
export const untouched = `
  float chance(vec2 p) { p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float cloudy(vec2 p) { vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f); return mix(mix(chance(i),chance(i+vec2(1.,0.)),f.x),mix(chance(i+vec2(0.,1.)),chance(i+1.),f.x),f.y); }
  float untouched(vec2 p) { return 6.2+3.4*(cloudy(p*5.3+3.)-.5)+2.0*(cloudy(p*17.+9.)-.5)+.9*(cloudy(p*52.)-.5); }`;
const inField = `const vec2 middle_=${pair(field.middle)}, wide_=${pair(field.wide)}, places_=vec2(${many}.,${rows}.);
  vec2 placeOf(vec2 at) { return middle_+(at-.5)*wide_; }`;
/** For shaders: how low the hand is over a PLACE, in millimetres. */
const hand = `uniform vec4 from_[${rods.length}], to_[${rods.length}];
  float under(vec2 p) {
    // Cloth is not smooth and presses nowhere evenly. What is uneven goes along with the hand, so it leaves fine lines behind it.
    vec2 ahead=normalize(to_[1].xz-from_[1].xz), own=p-from_[1].xz; own=vec2(dot(own,ahead),dot(own,vec2(-ahead.y,ahead.x))); float low=99.;
    for (int i=0;i<${rods.length};i++) { vec2 a=from_[i].xz, ab=to_[i].xz-a; float t=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.), r=from_[i].w, d=length(p-a-ab*t); if (d < r) low=min(low,1000.*(mix(from_[i].y,to_[i].y,t)-sqrt(r*r-d*d))); }
    return max(low,${real(1000*film)}+.9*pow(cloudy(own*vec2(330.,60.)),11.));
  }`;

/** What was under the hand comes out before it: every fourth place throws what it and its neighbours have too much. */
function createShove() {
  const most = 240*240, paper = new T.BufferGeometry(), uniforms = { state:{ value:null }, from_:{ value:rods.map(() => new T.Vector4()) }, to_:{ value:rods.map(() => new T.Vector4()) }, way:{ value:new T.Vector3() }, box:{ value:new T.Vector4() }, turn:{ value:0 } };
  paper.setAttribute('position', new T.BufferAttribute(new Float32Array(3*most), 3));
  const material = new T.ShaderMaterial({
    uniforms, glslVersion:T.GLSL3, transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader:`uniform sampler2D state; uniform vec3 way; uniform vec4 box; uniform float turn; flat out float much; ${untouched} ${inField} ${hand}
      void main() {
        int wide=int(box.z)/2; ivec2 p=ivec2(box.xy)+2*ivec2(gl_VertexID%wide,gl_VertexID/wide); much=0.; gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=3.;
        for (int j=0;j<2;j++) for (int i=0;i<2;i++) { ivec2 q=p+ivec2(i,j); much+=max(0.,texelFetch(state,q,0).r-under(placeOf((vec2(q)+.5)/places_))); }
        if (much < .002) return;
        // Before the hand it goes a little farther than the hand itself, and beside its ends it slips away.
        vec2 at=placeOf((vec2(p)+1.)/places_), aside=vec2(-way.y,way.x), middle=.5*(from_[1].xz+to_[4].xz); float u=dot(at-middle,aside)/.086, away=smoothstep(-.03,.05,dot(aside*sign(u),middle-vec2(${cleared.map(real).join(',')}))+.02), a=chance(vec2(p)+turn), b=chance(vec2(p.yx)+turn+7.);
        // A little of it flies ahead in low bows, because there is no air that would stop it, and comes down as a breath of dust. The single grains in it are those of archive-dust-grains.mjs.
        float c=chance(vec2(p)*.7+turn*3.), flies=step(.90,chance(vec2(p.yx)*1.3+turn*5.))*(.012+.17*c*c*c); aside*=1.+9.*flies; if (flies > 0.) much=min(much,.14); at+=way.xy*(way.z+.0008+.0050*a+flies)+aside*(sign(u)*min(1.4,pow(abs(u),1.7))*way.z*mix(.22,1.45,away)+(1.-away)*sign(u)*-.35*way.z*abs(u)+(.0030+.9*flies)*(b-.5)); gl_Position=vec4((floor(((at-middle_)/wide_+.5)*places_)+.5)/places_*2.-1.,0.,1.);
      }`,
    fragmentShader:'flat in float much; out vec4 more; void main() { ivec2 k=abs(ivec2(gl_PointCoord*3.)-1); more=vec4(much*(k.x==0?.5:.25)*(k.y==0?.5:.25),0.,0.,1.); }',
  });
  const points = Object.assign(new T.Points(paper, material), { frustumCulled:false }), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return { uniforms, draw(renderer, target, count) { paper.setDrawRange(0, Math.min(most, count)); renderer.setRenderTarget(target); renderer.clear(); renderer.render(points, eye); }, dispose() { paper.dispose(); material.dispose(); } };
}
/** The hand sets down on what is left under it, and what was thrown lands. The four numbers of a place: how high the dust lies, how much it has changed times when, how much it has changed, and where across the hand the place was when the hand passed. */
const setDown = () => pass(`uniform sampler2D state, thrown; uniform vec3 way; uniform float time; in vec2 at; out vec4 now; ${untouched} ${inField} ${hand}
  void main() {
    ivec2 p=ivec2(gl_FragCoord.xy); vec4 was=texelFetch(state,p,0); vec2 place=placeOf(at); float low=under(place), high=min(was.r,low)+texelFetch(thrown,p,0).r, changed=abs(high-was.r);
    now=vec4(high,was.g+changed*time,was.b+changed,low < was.r ? dot(place-from_[1].xz,vec2(-way.y,way.x)) : was.a);
  }`, { state:null, thrown:null, way:null, time:0, from_:null, to_:null });
/** One round of sliding between places that are so FAR from each other. Such dust sticks together, here more and there less, so its slopes are uneven. Whatever one place gives, another one gets. */
const slide = () => pass(`uniform sampler2D state; uniform float far, time; in vec2 at; out vec4 now; ${untouched} ${inField}
  void main() {
    ivec2 p=ivec2(gl_FragCoord.xy), last=ivec2(places_)-1; vec4 was=texelFetch(state,p,0); float gets=0.; vec2 place=placeOf(at);
    for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
      if (i == 0 && j == 0) continue;
      vec2 step_=vec2(i,j)*far; float other=texelFetch(state,clamp(p+ivec2(step_),ivec2(0),last),0).r, falls=other-was.r; vec2 between=place+.5*step_/${real(metre)};
      float holds=(.44+.62*pow(cloudy(between*230.),3.)+.30*cloudy(between*61.)+.22*cloudy(between*21.))*length(step_)*${real(1000/metre)}; gets+=sign(falls)*max(0.,abs(falls)-holds);
    }
    // Where hardly any dust is left it does not flow; the last grains lie where they are.
    float high=max(0.,was.r+gets*.085), changed=abs(high-was.r); now=vec4(high,was.g+changed*time,was.b+changed,was.a);
  }`, { state:null, far:1, time:0 });

/** The hand on a wrist W with its palm at P, both in three.js: its rods as [from, to]. LIFTED is how far the fingers are over the floor. */
function rodsOf(w, p) {
  const long = Math.hypot(...p.map((v, i) => v-w[i])), scale = long/span, ahead = p.map((v, i) => (v-w[i])/long), level = Math.hypot(ahead[0], ahead[2]), aside = [-ahead[2]/level, ahead[0]/level], lifted = Math.max(0, p[1]-flat);
  const at = (a, b, r, finger) => { const far = a*scale, x = w[0]+ahead[0]*far+aside[0]*b*scale, z = w[2]+ahead[2]*far+aside[1]*b*scale; return new T.Vector4(x, finger ? lifted+r : Math.max(lifted+r, w[1]+ahead[1]*far), z, r); };
  return rods.map(([a, b, c, d, r], n) => { const finger = n > 2 && n < 8; return [at(a, b, r, finger), at(c, d, r, finger || n < 3)]; });
}

/** All that the graphics card needs for `pushDust`, by name, each a pass of light-pass.mjs. They are made before anybody draws with them, so that their programs can be built beside each other, see archive-programs.mjs. */
export function preparePushing() {
  const begin = pass(`in vec2 at; out vec4 now; ${untouched} ${inField} void main() { now=vec4(untouched(placeOf(at)),0.,0.,-1.); }`, {}), forget = pass('uniform sampler2D state; out vec4 now; void main() { vec4 was=texelFetch(state,ivec2(gl_FragCoord.xy),0); now=vec4(was.r,0.,0.,was.a); }', { state:null });
  const keep = pass('uniform sampler2D state, last; uniform float again; out vec4 now; void main() { ivec2 p=ivec2(gl_FragCoord.xy); vec4 was=texelFetch(state,p,0); now=vec4(was.r,was.b > .02 ? was.g/was.b : -9.,was.a,min(1.,was.b/6.+again*texelFetch(last,p,0).a)); }', { state:null, last:null, again:0 });
  return { shove:createShove(), down:setDown(), slides:slide(), begin, forget, keep };
}
/**
 * Pushes the dust about. TOOLS are what `preparePushing` has made, and they are used up. HANDAT(time) gives wrist and palm as { w, p }. FIRST are strokes that she has made before we come: each the places of the middle of her hand, [x, z, how far the fingers are over the floor in millimetres]. PARTS are the seconds that part the strokes that we see. Answers with { kept, parts, dispose },
 * where `kept` has one picture more than there are strokes: how high the dust lies, when the place changed, where across the hand it was, and how much it has been turned over.
 */
export async function pushDust(renderer, tools, { handAt, first, parts, rest }) {
  const { shove, down, slides, begin, forget, keep } = tools;
  const floats = { type:T.FloatType, minFilter:T.NearestFilter, magFilter:T.NearestFilter }, states = [canvas(floats), canvas(floats)], thrown = canvas({ minFilter:T.NearestFilter, magFilter:T.NearestFilter }), kept = [], clear = renderer.getClearColor(new T.Color()).clone(), alpha = renderer.getClearAlpha();
  for (const target of [...states, thrown]) target.setSize(many, rows);
  renderer.setClearColor(0, 0);
  let turn = 0;
  function within([x, y, wide, high], inside, draw, target) { target.scissor.set(x+inside, y+inside, wide-2*inside, high-2*inside); target.scissorTest = true; draw(); target.scissorTest = false; }
  /** The hand goes from one place to the next. Only what is near it can change. */
  function goes(from, to, time) {
    const pairs = rodsOf(to.w, to.p), dx = to.p[0]-from.p[0]+to.w[0]-from.w[0], dz = to.p[2]-from.p[2]+to.w[2]-from.w[2], far = Math.hypot(dx, dz)/2; if (far < 1e-6 || Math.min(...pairs.map(([a, b]) => Math.min(a.y, b.y)-a.w)) > .014) return;
    const way = new T.Vector3(dx/2/far, dz/2/far, far), xs = pairs.flat().map(v => v.x), zs = pairs.flat().map(v => v.z), px = (v, axis) => ((v-field.middle[axis])/field.wide[axis]+.5)*field.places[axis], room = .075*metre;
    const x0 = Math.max(0, 2*Math.floor((px(Math.min(...xs), 0)-room)/2)), y0 = Math.max(0, 2*Math.floor((px(Math.min(...zs), 1)-room)/2)), x1 = Math.min(many, 2*Math.ceil((px(Math.max(...xs), 0)+room)/2)), y1 = Math.min(rows, 2*Math.ceil((px(Math.max(...zs), 1)+room)/2)), box = [x0, y0, x1-x0, y1-y0];
    if (box[2] < 24 || box[3] < 24) return;
    const [a, b] = states, rodsNow = { from_:pairs.map(([v]) => v), to_:pairs.map(([, v]) => v) };
    for (const [name, value] of Object.entries({ state:a.texture, ...rodsNow, way, box:new T.Vector4(...box), turn:turn = (turn+.6180339)%97 })) shove.uniforms[name].value = value;
    shove.draw(renderer, thrown, box[2]/2*box[3]/2);
    within(box, 0, () => down.draw(renderer, b, { state:a.texture, thrown:thrown.texture, way, time, ...rodsNow }), b);
    within(box, 6, () => slides.draw(renderer, a, { state:b.texture, far:5, time }), a);
    within(box, 0, () => slides.draw(renderer, b, { state:a.texture, far:2, time }), b);
    within(box, 6, () => slides.draw(renderer, a, { state:b.texture, far:1, time }), a);
  }
  function settles(time) { for (let i = 0; i < settling; i++) { slides.draw(renderer, states[1], { state:states[0].texture, far:[9, 5, 3][i%3], time }); slides.draw(renderer, states[0], { state:states[1].texture, far:[6, 2, 1][i%3], time }); } }
  function keeps(again) {
    const target = canvas({ minFilter:T.LinearFilter, magFilter:T.LinearFilter }); target.setSize(many, rows); keep.draw(renderer, target, { state:states[0].texture, last:kept.at(-1)?.texture ?? thrown.texture, again });
    kept.push(target); forget.draw(renderer, states[1], { state:states[0].texture }); [states[0], states[1]] = [states[1], states[0]];
  }
  const between = (a, b, share) => ({ w:a.w.map((v, i) => v+(b.w[i]-v)*share), p:a.p.map((v, i) => v+(b.p[i]-v)*share) }), farOf = (a, b) => Math.max(Math.hypot(b.w[0]-a.w[0], b.w[2]-a.w[2]), Math.hypot(b.p[0]-a.p[0], b.p[2]-a.p[2]));
  async function follows(places) {
    let count = 0;
    for (let i = 1; i < places.length; i++) { const [from, to] = [places[i-1], places[i]], steps = Math.ceil(farOf(from, to)/stride); for (let k = 1; k <= steps; k++) { goes(between(from, to, (k-1)/steps), between(from, to, k/steps), from.time+(to.time-from.time)*k/steps); if (++count%24 === 0) { renderer.setRenderTarget(null); await rest(); } } }
  }
  begin.draw(renderer, states[0]);
  // The strokes before we come: the same hand, laid flat, as it is in the first moment that we see.
  const now = handAt(parts[0]), middle = [0, 2].map(i => (now.w[i]+now.p[i])/2);
  for (const stroke of first) { await follows(stroke.map(([x, z, over]) => ({ w:[now.w[0]+x-middle[0], now.w[1], now.w[2]+z-middle[1]], p:[now.p[0]+x-middle[0], flat+over/1000, now.p[2]+z-middle[1]], time:0 }))); settles(0); }
  keeps(0);
  for (let i = 1; i < parts.length; i++) {
    const places = []; for (let time = parts[i-1]; time < parts[i]+1e-6; time += 1/60) places.push({ ...handAt(time), time });
    await follows(places); settles(parts[i]); keeps(1);
  }
  renderer.setRenderTarget(null);
  renderer.setClearColor(clear, alpha);
  for (const thing of [...states, thrown, ...Object.values(tools)]) thing.dispose();
  return { kept, parts, dispose() { for (const target of kept) target.dispose(); } };
}

/**
 * The dust as it lies at one moment, as a picture for everybody who draws it: how high it is in millimetres, how it climbs along x and along z, and, where it is still there, how much it has been turned over, or, where it is wiped away, 2 and more, how the
 * lines run that the hand has left. `shows(pushed)` takes what `pushDust` answers, `at(time, hand)` paints it, and PASSES are what it draws with; HAND is where her hand is then, with the heap that it shoves along.
 */
export function createMoment(renderer) {
  const now = canvas({ generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8 }), painter = pass(`
    uniform sampler2D before, after; uniform float time, heap; uniform vec4 edge; uniform vec2 way; in vec2 at; out vec4 now; ${untouched} ${inField}
    const vec2 one=1./places_;
    float high(vec2 q) {
      vec4 a=texture(before,q), b=texture(after,q); float h=mix(a.r,b.r,b.g > -5. ? smoothstep(-.035,.035,time-b.g) : 0.);
      // What the hand shoves along before it leans against it, highest in the middle, and moves with it. When the hand stops, what is left of it is in the picture of the end.
      if (heap > 0.) { vec2 p=placeOf(q), e=edge.zw-edge.xy; float t=dot(p-edge.xy,e)/dot(e,e), far=dot(p-edge.xy-e*t,way)*1000.; if (far > -3. && t > -.15 && t < 1.15) h+=max(0.,heap*(1.-pow(abs(2.*t-1.)/1.25,4.))*(.75+.5*cloudy(p*95.))-max(far,0.)*.62)*smoothstep(-3.,0.,far); }
      return h;
    }
    void main() {
      float h=high(at), right=high(at+vec2(one.x,0.)), left=high(at-vec2(one.x,0.)), down=high(at+vec2(0.,one.y)), up=high(at-vec2(0.,one.y)); vec4 a=texture(before,at), b=texture(after,at), last=b.g > -5. && time > b.g ? b : a;
      now=vec4(h,vec2(right-left,down-up)*${real(metre/2000)},h > .35 ? last.a : 2.+last.b+.3);
    }`, { before:null, after:null, time:0, heap:0, edge:new T.Vector4(), way:new T.Vector2(1, 0) });
  now.setSize(many, rows);
  let shown, pushed;
  return {
    texture:now.texture, passes:[painter],
    shows(dust) { pushed = dust; },
    at(time, { edge, way, heap }) {
      const { kept, parts } = pushed, clamped = Math.min(Math.max(time, parts[0]), parts.at(-1)+.2);
      if (shown === clamped) return;
      shown = clamped;
      const stroke = Math.max(1, Math.min(kept.length-1, parts.findLastIndex(part => clamped >= part)+1)), into = renderer.getRenderTarget();
      painter.draw(renderer, now, { before:kept[stroke-1].texture, after:kept[stroke].texture, time:clamped, heap, edge, way });
      renderer.setRenderTarget(into);
    },
    dispose() { now.dispose(); painter.dispose(); },
  };
}
