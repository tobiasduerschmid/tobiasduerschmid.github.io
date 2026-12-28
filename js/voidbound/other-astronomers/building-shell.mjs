// The shell of the star while it is being built. It is the finished shell of star.mjs, drawn by the same painter. This adds to the painter's
// shaders how much of the shell is there already.
//
//   const shell = await risingShell({ renderer });
//   shell.paint(seconds, { eye, look, focal, …all that createCathedral().draw takes…, …the state of the building… });
//   scene.add(shell.sheet);      lays the picture behind everything in a Three.js scene, as light
//
// ...grownTo(.47) gives the state for one number between 0 and 1. In detail:
// The state of the building. Without it the shell is complete.
//   built     [x, y, z, front]     the way from the star to where the building began, and how far it has come: 0 is there, 1 on the far side
//   later     [girders, mirrors]   how much later than the great arches these come
//   fill      [x, y, z, front]     the mirror at a place p is drawn out while the front passes dot(p, xyz)
//   filled    [frame, width]       only this frame is filled in that way, or with -1 all of them. WIDTH: how far the front reaches at one moment
//   once      'name'               paints only the first of all pictures with this name, for small computers: the star is so far away that it hardly moves
//   sparks    1                    how bright the lights of the builders are along the growing ends
import { film } from './light-fineness.mjs';
import { nextPicture as breath } from './light-prepare.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createCathedral } from '../cathedral.mjs';
import { parts, ribWays, rows } from '../cathedral-shape.mjs';
import { compile } from '../shader-program.mjs';
import { filmCurve } from './light-curve.mjs';
import { onBareCard } from './heavens.mjs';
import { sparkLights } from './building-sparks.mjs';

const eachFrame = rows*rows;

/** How much later than the first one each of the great circles is built. */
const lead = [.12, -.20, .02, .10, -.06, .07];
/** How long ago the building reached a place, and 9 where nothing is being built. */
export const reached = `
  uniform vec4 built; uniform vec2 later;
  float since(vec3 p, float after) {
    if (dot(built.xyz,built.xyz) < .5) return 9.;
    // Not one even circle: here they are ahead, and there behind.
    float uneven = .035*sin(p.x*5.1+2.*p.y)*sin(p.z*4.3-p.x+1.)+.012*sin(p.y*23.+p.x*17.)*sin(p.z*19.);
    return built.w-acos(clamp(dot(normalize(p),built.xyz),-1.,1.))/3.14159265-after-uneven;
  }
  // Six great circles carry the shell. One runs ahead of the others, far round the star. UP is a way that lies in the plane of the circle.
  float leads(vec3 up) {
    float first = .12;
    ${ribWays.map((way, i) => `if (abs(dot(up,vec3(${way.map(x => x.toFixed(6)).join(',')}))) < .01) first = min(first,${lead[i].toFixed(3)});`).join(' ')}
    return first;
  }`;

const must = (text, from, to) => { if (!text.includes(from)) throw Error('The painter of the shell has changed: ' + from); return text.replace(from, to); };
const afterHead = (text, more) => must(text, 'precision highp int;\n', 'precision highp int;\n' + more + '\n');

// A growing end is first a lattice of thin wire. The metal closes on it a little later, and is still hot there.
// The two arches from the near rose have their own construction front.
// Match their local axes so all levels of detail extrude the same metal.
const archUp = index => 'vec3(' + parts.arch[index].place.slice(6,9).map(x => x.toFixed(8)).join(',') + ')';
const boneCorners = text => must(must(must(afterHead(text, reached + '\nuniform vec2 bridge; out float age; out float apron;'),
  'float least = .5*thinnest', `
  // Hubs come with their girders; they are the parts that are smallest.
  bool isGirder = length(x_) < .9 || (length(at-vec3(0.,1.,0.)) < .02 && bow.y == 0. && length(off) == 0. && at.y < 1.0088); 
  age = since(middle,isGirder ? later.x+.03*sin(dot(start,vec3(61.,43.,29.))) : leads(y_));
  apron = 0.;
  if (bridge.x > -.5 && !isGirder && at.y > 1.0) {
    float branch = dot(y_,${archUp(22)}) > .99999 ? 1. : dot(y_,${archUp(23)}) > .99999 ? -1. : 0.;
    if (branch != 0.) {
      apron = 1.;
      age = max(-.06, branch*atan(at.x,at.y) - (branch > 0. ? bridge.x : bridge.y));
    }
  }
  bool wire = code%4 == 0; grown *= wire ? smoothstep(-.012,.004,age) : mix(.16,1.,smoothstep(.006,.030,age))*step(-.012,age);
  float least = .5*thinnest`),
  'covers = min(1.,', 'covers = age < -.03 ? 0. : min(1.,'),
  'gl_Position = put(place);', 'gl_Position = age < -.10 ? vec4(2.,2.,2.,1.) : put(place);');
const boneSurface = text => must(afterHead(text, 'in float age; in float apron;'),
  'color = vec4(packed(rgb),max(covers,alone));', `
  if(apron > .5 && age < -.004) discard;
  float fresh = age < 1. ? exp(-max(0.,age)*95.) : 0.;
  rgb += apron * (vec3(4.5,.68,.032)*exp(-max(0.,age)*19.) + vec3(8.,5.,2.2)*fresh);
  rgb += fresh*(vec3(1.5,.42,.07)*(.25+.75*hash(floor(onBar.xy*vec2(700.,3.))))+vec3(.30,.085,.012));
  color = vec4(packed(rgb),max(covers,alone)*smoothstep(-.012,-.006,age));`);

// A new mirror is a sail as thin as breath. Its tip is drawn out from the rail; it trembles, and then it is tight.
const mirrorCorners = text => must(afterHead(text, reached + `
  uniform vec4 fill; uniform vec2 filled; flat out float drawn;`),
  'float turn = grid.w == 0', `
  drawn = 1.;
  if (grid.w == 0) {
    drawn = smoothstep(0.,.02,since(middle,later.y));
    float number = float((gl_InstanceID+first)/${eachFrame});
    if (filled.y > 0. && (filled.x < 0. || number == filled.x)) drawn = clamp((fill.w-dot(middle,fill.xyz)+.10*filled.y*(own-.5))/filled.y,0.,1.);
    if (drawn <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float out_1 = min(1.,drawn*2.); a = mix(.5*(b+c),a,out_1*out_1*(3.-2.*out_1));
  }
  float turn = grid.w == 0`);
const mirrorSurface = text => must(afterHead(text, 'flat in float drawn;'),
  'vec3 g = normalize(', `
  if (drawn < 1.) {
    float slack = pow(1.-drawn,1.5)*.34; vec2 on = vec2(bary.y-bary.z,bary.x);
    float t = seconds*2.1+mine.x*40.;
    n = normalize(n+slack*(along*cos(on.x*9.+on.y*4.+t)+cross(normal,along)*(sin(on.y*13.-on.x*5.-1.3*t)+.5*sin(on.x*21.+t))));
  }
  vec3 g = normalize(`);

const lampCorners = text => must(afterHead(text, reached),
  'gl_Position = dot(cutAway', 'gl_Position = since(own.xyz,.11) < .0 || dot(cutAway');

function growing(gl, source, vertices) {
  if (vertices?.includes('uniform vec3 grows;')) {
    const surface = source.includes('void clad(');
    return compile(gl, surface ? boneSurface(source) : source, surface ? boneCorners(vertices) : vertices);
  }
  if (vertices?.includes('uniform ivec4 grid;')) return compile(gl, mirrorSurface(source), mirrorCorners(vertices));
  if (vertices?.includes('strong = own.w*')) return compile(gl, source, lampCorners(vertices));
  return compile(gl, source, vertices);
}

const mix = (a, b, t) => a + (b - a)*t;
/**
 * The state of the shell when so much of it has GROWN: 0 is the bare star, .47 the great half skeleton, 1 the finished shell. First the great arches run out,
 * then girders and hubs close between them, and last the frames fill with mirrors. WHERE is the way from the star to the place at which it began.
 */
export function grownTo(grown, where = [-.9,.3,.3]) {
  if (grown >= 1) return {};
  const long = Math.hypot(...where);
  return { built:[...where.map(v => v/long), mix(-.25, 1.36, Math.max(0, grown))], later:[.08,.24], sparks:1.2, detail:1.3 };
}

/** Lays the finished picture of the shell over everything, as light that our lens turns back into that same picture. */
const lay = `
  in vec2 at;
  out vec4 color;
  uniform sampler2D picture;
  ${filmCurve}
  void main(){ color=vec4(undeveloped(pow(texture(picture,at).rgb,vec3(2.2))),0.); }`;

// The painter of the shell is dear to build. All scenes share one, and the last of them lets it go.
let painter, users = 0;
async function buildPainter(renderer) {
  const shell = onBareCard(renderer, gl => createCathedral(gl, growing));
  const goOn = () => onBareCard(renderer, () => { for (const until = performance.now()+6; performance.now() < until;) if (shell.advance()) return true; return false; });
  while (!goOn()) await breath();
  return { shell, sparks:onBareCard(renderer, gl => sparkLights(gl, parts)) };
}
function leavePainter(renderer) {
  if (--users) return;
  const last = painter;
  painter = undefined;
  last.then(({ shell, sparks }) => onBareCard(renderer, () => { sparks.release(); shell.release(); }), () => {});
}

export async function risingShell({ renderer }) {
  users++;
  const { shell, sparks } = await (painter ??= buildPainter(renderer));

  const picture = new T.WebGLRenderTarget(16, 9, { depthBuffer:false }), size = new T.Vector2();
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms:{ picture:{ value:picture.texture } }, depthTest:false, depthWrite:false, blending:T.NoBlending,
    vertexShader:'out vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader:lay,
  }));
  sheet.frustumCulled = false;
  sheet.renderOrder = -100;
  sheet.name = 'shell';

  let painted;
  function paint(seconds, { sparks:bright = 0, once, ...state }) {
    if (!sheet.visible) return;
    renderer.getDrawingBufferSize(size);
    // The painter is dear whatever it paints. Smaller computers let it work on a smaller picture, and thirty times in a second.
    const smaller = Math.min(1, [960, 1280, Infinity][film.fineness]/size.x);
    size.multiplyScalar(smaller).round();
    const key = once ? [once, size.x, size.y].join() : film.fineness < 2 && [Math.floor(seconds*30), size.x, size.y].join();
    if (key && key === painted) return;
    painted = key;
    if (picture.width !== size.x || picture.height !== size.y) picture.setSize(size.x, size.y);
    const whole = { bridge:[-1,-1], built:[0,0,0,0], later:[0,0], fill:[0,0,0,0], filled:[-1,0], ...state };
    if (bright > 0) whole.guest = { at:[0,0,0], reach:2, draw:view => sparks.draw(seconds, view, whole, bright, size) };
    onBareCard(renderer, () => {
      renderer.setRenderTarget(picture);
      // It asks the card how large the screen is. For this moment the picture is the screen.
      const card = renderer.getContext(), asIf = value => ({ value, configurable:true });
      Object.defineProperties(card, { drawingBufferWidth:asIf(size.x), drawingBufferHeight:asIf(size.y) });
      try { shell.draw(seconds, {}, whole); } finally { delete card.drawingBufferWidth; delete card.drawingBufferHeight; }
    });
  }
  return { paint, sheet, picture:picture.texture, dispose() { leavePainter(renderer); picture.dispose(); } };
}
