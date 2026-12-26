import { latticeNoise } from './orbit-noise.mjs';
import { craterShape } from './crater-shape.mjs';
import { beside, crestAt, down, mirrorWays, viewAt } from './library-telescope-places.mjs';
import { createPrograms } from './library-telescope-programs.mjs';
import { createPlates, placeOn, platesAt } from './library-telescope-plates.mjs';

// The library in the ship's telescope, as the film shows it, drawn live. What the place looks like stands in
// library-telescope-shaders.mjs, where it is and how the telescope moves in library-telescope-places.mjs.
//
// The telescope is at its limit. Its mirror is 6 m wide: at a million kilometres every point becomes a spot of some 110 m. The ship
// adds up many pictures, which takes grain away and gives back a part of the detail, but never all of it.
//
// Because of that blur a small picture is enough for everything but the grain: the plates are brought to the place that the telescope
// looks at and lit by the mirrors that have turned already, that is blurred, and only the last step has the size of the film.
const head = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 uv;
out vec4 color;`;
const layers = Math.ceil(mirrorWays.length/4);
const composeFragment = `${head}
precision highp sampler2DArray;
uniform sampler2D first;
uniform sampler2D second;
uniform sampler2DArray stack;
uniform mat3 onFirst;
uniform mat3 onSecond;
uniform float over;      // from the first plate to the second
uniform vec4 lit[${layers}]; // how far each mirror has turned
uniform bool risen;      // all of them have
uniform float gathered;  // how much of the starlight the telescope has collected by now
uniform float day;       // the star on the crater's outer rim
uniform float reach;     // the light is only where the ridge towards the mirrors stands lower than this
uniform float strong;    // and how strong it is there
uniform vec4 outline;    // where the middle of the crest stands, how many kilometres the picture is wide, and how much of the outline of before there is
${craterShape}
// Before the first light crater-moon.mjs shows the same crater from another side, so its rim runs a little differently. This takes a place in its outline to the one in ours.
vec2 inOutline(vec2 at) {
  const float low=${Math.sin(down).toFixed(6)}, flat_=${(1/Math.tan(down)).toFixed(6)};
  vec2 size=outline.z*vec2(1.,.5625), q=(at-outline.xy)*size*vec2(1.,-1./low);
  float a=atan(q.y,q.x), b=a-${beside.toFixed(6)}, wider=rimShift(b)-rimShift(a), higher=rimCrest(b)-rimCrest(a);
  q+=(wider*vec2(cos(a),sin(a))-vec2(0.,higher*flat_))*min(1.,length(q)/rimRadius)*outline.w;
  return outline.xy+q*vec2(1.,-low)/size;
}
vec2 here;
vec2 at(mat3 place) { vec3 p=place*vec3(here,1.); return p.xy/p.z; }
void main() {
  here=outline.w > 0. ? inOutline(uv) : uv;
  vec4 seen=texture(first,at(onFirst));
  if (over > 0.) seen=mix(seen,texture(second,at(onSecond)),over);
  vec3 line=vec3(0.);
  if (!risen) {
    float now=1e-6, whole=1e-6;
    vec2 q=at(onFirst);
    for (int i=0;i<${layers};i++) { vec4 share=texture(stack,vec3(q,float(i))); share*=share; now+=dot(share,lit[i]); whole+=dot(share,vec4(1.)); }
    seen.rgb*=now/whole;
  }
  if (reach < 1.) { float ridge=texture(stack,vec3(at(onFirst),${layers}.)).g; ridge*=ridge*.2; seen.rgb*=strong*smoothstep(reach+.016,reach-.016,ridge); }
  if (day > 0.) { float share=texture(stack,vec3(at(onFirst),${layers}.)).r; line=vec3(1.,.74,.42)/.783*day*share*share; }
  color=vec4(seen.rgb+line+seen.a*gathered*vec3(.0720,.1390,.3260),1.);
}`;

// The fourth value is the brightness blurred by more, with which the last step takes back a part of the blur.
const blurFragment = `${head}
uniform sampler2D scene;
uniform vec2 step_;
uniform float narrow; // the square of the blur in texels
uniform bool first;
vec4 lightAt(float i) {
  vec4 s=texture(scene,uv+i*step_);
  return first ? vec4(s.rgb,dot(s.rgb,vec3(.30,.59,.11))) : s;
}
void main() {
  float wide=3.*narrow;
  vec4 sum=lightAt(0.);
  vec2 whole=vec2(1.);
  int far=min(24,int(ceil(1.4*sqrt(wide))));
  // One look between two texels brings the middle of both.
  for (int i=0;i<far;i++) {
    float x=2.*float(i)+1.5;
    vec2 share=2.*exp(-x*x/(2.*vec2(narrow,wide)));
    sum+=share.xxxy*.5*(lightAt(x)+lightAt(-x));
    whole+=share;
  }
  color=sum/whole.xxxy;
}`;

const screenFragment = `${head}
uniform sampler2D scene;
uniform sampler2D glow;
uniform float exposed;   // the number of the exposure
uniform float cells;     // so many grains lie side by side
uniform float darkGrain; // the grain where there is no light
uniform float grainy;
uniform float opened;
uniform float golden;    // how deep the gold is. The first light would be redder than the later, though it comes from the same star
uniform float falls;     // how much darker the picture is towards its corners
uniform sampler2D before; // the crater by day, which the telescope showed before
uniform float rests;     // how much of that there still is
${latticeNoise}
// The small picture made large without its texels showing: four looks between texels, weighted as a smooth curve.
vec4 smoothly(sampler2D from,vec2 at) {
  vec2 size=vec2(textureSize(from,0)), p=at*size-.5, i=floor(p), t=p-i, u=1.-t;
  vec2 a=u*u*u/6., b=(4.-6.*t*t+3.*t*t*t)/6., d=t*t*t/6., c=1.-a-b-d, low=a+b, high=c+d;
  vec2 l=(i-.5+b/low)/size, h=(i+1.5+d/high)/size;
  return low.y*(low.x*texture(from,l)+high.x*texture(from,vec2(h.x,l.y)))+high.y*(low.x*texture(from,vec2(l.x,h.y))+high.x*texture(from,h));
}
// The noise of one exposure: every element of the sensor has its own, evenly in both ways. It belongs to the camera, so it stands still in the picture while the crater moves.
vec3 noiseOf(vec2 p,float n) {
  vec2 i=floor(p), w=smoothstep(0.,1.,p-i), here=i+37.*mod(n,97.);
  vec4 v=lattice(here)+lattice(here+vec2(9000.,900.))-1., s=vec4((1.-w.x)*(1.-w.y),w.x*(1.-w.y),(1.-w.x)*w.y,w.x*w.y); float even=inversesqrt(dot(s,s));
  return vec3(dot(v,s),dot(v.yzwx,s),dot(v.zwxy,s))*even;
}
void main() {
  vec4 both=smoothly(scene,uv);
  float plain=max(dot(both.rgb,vec3(.30,.59,.11)),1e-5);
  vec3 c=both.rgb*max(0.,plain+.22*(plain-both.a))/plain*opened;
  // The faint veil around what is bright comes from the telescope itself.
  c=mix(c,smoothly(glow,uv).rgb*opened,.14);
  // Every colour goes up its own soft shoulder, so bright gold turns to pale amber by itself.
  vec3 seen=1.-exp(-pow(c*2.75,vec3(1.18)));
  float shown_=dot(seen,vec3(.30,.59,.11));
  // Dark gold would be brown. Where the light gets weak it goes over to the gray of the stone.
  float warm=clamp((seen.r-seen.b)*3.,0.,1.);
  seen=mix(vec3(shown_),seen,mix(1.,mix(.55*golden/1.38,golden,smoothstep(.06,.46,shown_)),warm));
  // Each exposure has its own grain. One goes over into the next, so nothing flickers.
  vec2 sensor=(uv-.5)*vec2(1.,.5625)*cells+700.; float n=floor(exposed), over=1.5707963*smoothstep(0.,1.,exposed-n);
  // Fine noise, and a weaker coarse one that lies aslant in it, so no weave of rows and columns shows. A trace of it differs between the colours.
  vec2 coarse=mat2(.80,.60,-.60,.80)*sensor*.61+90.; vec3 noises=.86*(cos(over)*noiseOf(sensor*1.45,n)+sin(over)*noiseOf(sensor*1.45,n+1.))+.42*(cos(over)*noiseOf(coarse,n)+sin(over)*noiseOf(coarse,n+1.));
  vec3 day=rests > 0. ? smoothly(before,uv).rgb*rests : vec3(0.);
  vec3 noise=mix(vec3(noises.x),noises,.22)*grainy*(darkGrain+.050*sqrt(shown_+dot(day,vec3(.30,.59,.11))));
  vec2 off=(uv-vec2(.50,.50))*vec2(1.,.72);
  float corner=max(0.,1.-falls*dot(off,off));
  // That picture is as bright in its corners as in its middle.
  color=vec4(max(vec3(0.),seen*corner+day+noise*mix(corner,1.,rests)),1.);
}`;
/** The size of the small picture, and that of its veil. */
const smallSizes = [[800, 450], [240, 135]];

export function createLibraryTelescope(gl, compile, { small = false } = {}) {
  gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
  const shaders = createPrograms(gl, compile), place = createPlates(gl, shaders, small), programs = { compose:shaders.ask(composeFragment), blur:shaders.ask(blurFragment), screen:shaders.ask(screenFragment) }, spots = new Map(), targets = {}, lit = new Float32Array(4*layers);
  const spot = (pass, name) => { const known = spots.get(pass) ?? spots.set(pass, {}).get(pass); return known[name] ??= gl.getUniformLocation(pass.program, name); };
  const set = (pass, kind, name, ...values) => gl[`uniform${kind}`](spot(pass, name), ...values);
  function look(pass, unit, name, picture, kind = gl.TEXTURE_2D) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(kind, picture);
    set(pass, '1i', name, unit);
  }
  function target([width, height]) {
    const picture = gl.createTexture(), framebuffer = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of ['S', 'T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_WRAP_'+side], gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { picture, framebuffer, width, height };
  }
  const jobs = [
    ...shaders.jobs(),
    () => { const [plain, veil] = smallSizes; Object.assign(targets, { plain:target(plain), across:target(plain), seen:target(plain), veilAcross:target(veil), veil:target(veil) }); },
    ...place.jobs,
  ];
  function compose({ eye, wide, closer, lit:turned, reach, strong, outline, gathered, dayOutside }, [crestX, crestY]) {
    const pass = programs.compose, { first, second, over } = platesAt(closer), [one, two] = [first, second].map(i => place.plates[i]), wideView = first === 0;
    lit.set(turned);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.plain.framebuffer);
    gl.viewport(0, 0, targets.plain.width, targets.plain.height);
    gl.useProgram(pass.program);
    set(pass, 'Matrix3fv', 'onFirst', false, placeOn(one, eye, wide));
    set(pass, 'Matrix3fv', 'onSecond', false, placeOn(two, eye, wide));
    set(pass, '1f', 'over', over);
    set(pass, '4fv', 'lit', lit);
    set(pass, '1i', 'risen', !wideView || turned.every(l => l === 1) ? 1 : 0);
    set(pass, '1f', 'gathered', gathered);
    set(pass, '1f', 'day', wideView ? dayOutside : 0);
    set(pass, '1f', 'reach', reach);
    set(pass, '1f', 'strong', strong);
    set(pass, '4f', 'outline', crestX/1600, 1-crestY/900, wide, outline);
    look(pass, 0, 'first', one.picture);
    look(pass, 1, 'second', two.picture);
    look(pass, 2, 'stack', place.stack, gl.TEXTURE_2D_ARRAY);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Blurs FROM into TO by way of ACROSS. NARROW is the square of the blur, in texels of TO. */
  function blur(from, across, to, narrow, fresh) {
    const pass = programs.blur;
    gl.useProgram(pass.program);
    set(pass, '1f', 'narrow', narrow);
    for (const [source, goal, x, y] of [[from, across, 1/to.width, 0], [across, to, 0, 1/to.height]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, goal.framebuffer);
      gl.viewport(0, 0, goal.width, goal.height);
      set(pass, '2f', 'step_', x, y);
      set(pass, '1i', 'first', fresh && source === from ? 1 : 0);
      look(pass, 0, 'scene', source.picture);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  /** The picture at a second of the film. BEFORE: the crater by day in the same view, as long as `rests` of `viewAt` is more than 0. */
  function draw(time, textures, { before } = {}) {
    const film = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const view = viewAt(time), { screen } = programs, blurred = view.blurred*targets.plain.width/2560, cells = Math.min(1150, .8*width);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    compose(view, crestAt(time).at);
    // Making it large later blurs by a third of a texel, bringing it here did by a quarter.
    blur(targets.plain, targets.across, targets.seen, blurred*blurred-.58, true);
    blur(targets.seen, targets.veilAcross, targets.veil, .080*7**2, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, film);
    gl.viewport(0, 0, width, height);
    gl.useProgram(screen.program);
    set(screen, '1f', 'exposed', time*2.5);
    set(screen, '1f', 'cells', cells);
    // Many grains in one pixel leave less of it.
    for (const [name, value] of [['darkGrain', view.darkGrain], ['grainy', view.grainy*cells/1150], ['opened', view.opened], ['golden', view.golden], ['falls', 2.1-.9*view.closer], ['rests', before ? view.rests : 0]]) set(screen, '1f', name, value);
    look(screen, 0, 'scene', targets.seen.picture);
    look(screen, 1, 'glow', targets.veil.picture);
    look(screen, 2, 'before', before ?? targets.veil.picture);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }
  return {
    pictures:[],
    advance() {
      if (jobs.length && jobs[0]() !== 'again') jobs.shift();
      return !jobs.length;
    },
    draw,
    release() {
      place.release();
      for (const { picture, framebuffer } of Object.values(targets)) { gl.deleteTexture(picture); gl.deleteFramebuffer(framebuffer); }
      shaders.release();
    },
  };
}
