// A macro lens. What lies in a plate of glass has no surface, so a picture that is blurred afterwards from its depths cannot show it: points must open into discs one by one, and what stands behind the
// glass must be seen through it, bent and out of focus. This lens therefore takes its picture in steps, and gives the finished light to the lens of the film.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film } from './light-fineness.mjs';
import { build } from './light-prepare.mjs';
import { circleOfConfusion } from './glass-optics.mjs';

const flat = 'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }';
const target = (options = {}) => new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, ...options });
const ofPicture = (fragmentShader, uniforms, more) => new T.ShaderMaterial({ vertexShader:flat, fragmentShader, uniforms, depthTest:false, depthWrite:false, ...more });

const farAway = `
uniform sampler2D depth; uniform vec2 planes;
float metres(vec2 p) { float z=textureLod(depth,p,0.).r; return planes.x*planes.y/(planes.y-z*(planes.y-planes.x)); }`;

/** Lays the world under the glass, with its depth, so that what stands before a plate hides it. */
const underlay = `varying vec2 at; uniform sampler2D picture,depth; void main(){ gl_FragColor=vec4(textureLod(picture,at,0.).rgb,1.); gl_FragDepth=textureLod(depth,at,0.).r; }`;
/** The widest blur in the neighbourhood, for a small picture: things before the sharp distance spread over what is behind them. */
const widest = `varying vec2 at; uniform vec2 grain; uniform float most; ${farAway} ${circleOfConfusion}
void main(){ float r=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++) r=max(r,-confusion(metres(at+(vec2(x,y)-1.5)*2.*grain))); gl_FragColor=vec4(min(r,most)); }`;
const spread = `varying vec2 at; uniform sampler2D near; uniform vec2 grain; uniform float most;
void main(){ float r=0.; for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){ vec2 d=vec2(x,y)*most*.25; float n=textureLod(near,at+d*grain,0.).r; r=max(r,min(n,most)*step(length(d),n+most*.18)); } gl_FragColor=vec4(r); }`;
/** Every place gathers the light of those that spread over it. */
const gather = `
varying vec2 at; uniform sampler2D picture,near; uniform vec2 grain; uniform float most; ${farAway} ${circleOfConfusion}
uniform float many,fine,wallDistance;
uniform sampler2D behind,behindDepth;
void main(){
  bool wall=wallDistance>0. && textureLod(depth,at,0.).r>=textureLod(behindDepth,at,0.).r;
  float here=wall ? wallDistance : metres(at);
  float own=min(abs(confusion(here)),most), reach=max(own,fine > .5 ? textureLod(near,at,0.).r : 0.);
  vec4 light=vec4(textureLod(picture,at,0.));
  if (reach > .7) {
    float lod=max(0.,log2(reach*1.6/sqrt(many))), sum=1./max(1.,own*own); light*=sum;
    // Once inside the archive the wall has its own unobstructed image.
    // Behind a sharp print, gather from that image instead of filtering
    // across two different focal planes in a single mipmap.
    for (float i=0.;i<many;i++) {
      float r=reach*sqrt((i+.5)/many), a=i*2.39996323; vec2 p=at+r*vec2(cos(a),sin(a))*grain;
      float far=metres(p), wide=min(abs(confusion(far)),most);
      bool background=wall && (far>=focus || wide<own);
      if (background) wide=own;
      else if (far > here) wide=min(wide,max(own,.5));
      float w=smoothstep(r-1.-.12*reach,r+1.,wide)/max(1.,wide*wide);
      vec4 sampleLight=background ? textureLod(behind,p,lod) : textureLod(picture,p,lod);
      light+=w*min(sampleLight,vec4(60.)); sum+=w;
    }
    light/=sum;
  }
  gl_FragColor=light;
}`;
/** The points shine through the glass and nowhere else, unless the camera is WITHIN it. */
const finished = `varying vec2 at; uniform sampler2D picture,sparks; uniform float within;
void main(){ vec4 light=textureLod(picture,at,0.); gl_FragColor=vec4(light.rgb+textureLod(sparks,at,0.).rgb*max(within,1.-light.a),1.); gl_FragDepth=1.; }`;

/**
 * WORLD holds what is solid, PANES the glass and SPARKS the points in it: three scenes in the same metres. The film shows the scene that comes back; everything else happens when it is drawn.
 * BEFORE is called with the renderer ahead of every picture. Materials of glass and points share UNIFORMS, in which this lens writes what they need to know.
 */
export function macroLens({ world, panes, sparks, camera, before = () => {} }) {
  const solid = target({ samples:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter }), sharp = target({ samples:2, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const small = target(), wide = target(), soft = target(), lights = target();
  for (const one of [solid, sharp]) one.depthTexture = new T.DepthTexture(16, 9, T.FloatType);
  const uniforms = {
    opening:{ value:.01 }, focus:{ value:.2 }, pixels:{ value:1000 }, most:{ value:40 }, many:{ value:46 }, fine:{ value:2 }, planes:{ value:new T.Vector2() }, grain:{ value:new T.Vector2() }, screen:{ value:new T.Vector2() },
    behind:{ value:solid.texture }, behindDepth:{ value:solid.depthTexture }, toScreen:{ value:new T.Matrix4() }, within:{ value:0 }, wallDistance:{ value:0 },
  };
  const pick = (...names) => Object.fromEntries(names.map(name => [name, uniforms[name]])), focusing = pick('opening', 'focus', 'pixels', 'most', 'planes', 'grain');
  const lay = ofPicture(underlay, { picture:{ value:solid.texture }, depth:{ value:solid.depthTexture } }, { depthTest:true, depthWrite:true, depthFunc:T.AlwaysDepth });
  const steps = {
    widest:ofPicture(widest, { ...focusing, depth:{ value:sharp.depthTexture } }),
    spread:ofPicture(spread, { ...focusing, near:{ value:small.texture } }),
    gather:ofPicture(gather, { ...focusing, ...pick('behind', 'behindDepth', 'wallDistance'), depth:{ value:sharp.depthTexture }, picture:{ value:sharp.texture }, near:{ value:wide.texture }, many:uniforms.many, fine:uniforms.fine }),
  };
  const sheet = new T.PlaneGeometry(2, 2), still = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), easel = new T.Mesh(sheet), stage = new T.Scene(), scene = new T.Scene();
  easel.frustumCulled = false;
  stage.add(easel);
  const under = new T.Mesh(sheet, lay);
  under.frustumCulled = false;
  under.renderOrder = -1000;
  panes.add(under);
  const print = new T.Mesh(sheet, ofPicture(finished, { picture:{ value:soft.texture }, sparks:{ value:lights.texture }, within:uniforms.within }, { depthWrite:true, depthTest:true, depthFunc:T.AlwaysDepth }));
  print.frustumCulled = false;
  scene.add(print);

  /** How finely this computer can draw (frame.fineness): 2 as well as possible, 0 for a small one. Fewer samples, fewer places in a disc, and materials read `fine` for their rays. */
  function fineness(level = 2) {
    if (uniforms.fine.value === level) return;
    uniforms.fine.value = level;
    uniforms.many.value = [18, 30, 46][level];
    for (const one of [solid, sharp]) { one.dispose(); one.samples = [0, 2, one === solid ? 4 : 2][level]; }
  }
  function resize(width, height) {
    if (solid.width === width && solid.height === height) return;
    for (const one of [solid, sharp, soft, lights]) one.setSize(width, height);
    for (const one of [small, wide]) one.setSize(Math.max(1, width >> 3), Math.max(1, height >> 3));
  }
  function measure(width, height) {
    uniforms.grain.value.set(1/width, 1/height);
    uniforms.screen.value.set(width, height);
    uniforms.planes.value.set(camera.near, camera.far);
    uniforms.most.value = height*.042;
    uniforms.pixels.value = height/2/Math.tan(camera.fov*Math.PI/360);
    uniforms.focus.value = camera.userData.focus;
    uniforms.opening.value = camera.userData.opening ?? .01;
    camera.updateMatrixWorld();
    uniforms.toScreen.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }
  const black = new T.Color(0), clear = new T.Color();
  print.onBeforeRender = renderer => {
    const film = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), size = film ? [film.width, film.height] : renderer.getDrawingBufferSize(new T.Vector2()).toArray();
    renderer.getClearColor(clear);
    renderer.setClearColor(black, 0);
    // A small computer draws this inner picture a little smaller than the film. Most of it is out of focus anyway.
    const inner = size.map(v => Math.round(v*[.75, .85, 1][uniforms.fine.value]));
    resize(...inner);
    measure(...inner);
    const draw = (into, what, from) => { renderer.setRenderTarget(into); renderer.render(what, from); };
    const step = (into, material) => { easel.material = material; draw(into, stage, still); };
    before(renderer);
    draw(solid, world, camera);
    draw(sharp, panes, camera);
    // Only what stands before the sharp distance spreads over its neighbours; a small computer does without.
    if (uniforms.fine.value) { step(small, steps.widest); step(wide, steps.spread); }
    step(soft, steps.gather);
    draw(lights, sparks, camera);
    renderer.setRenderTarget(film);
    renderer.setClearColor(clear, alpha);
  };
  function dispose() {
    for (const one of [solid, sharp, small, wide, soft, lights, sheet, lay, print.material, ...Object.values(steps)]) one.dispose();
  }
  // Its own steps, each on a sheet, only to have their programs built in advance.
  const own = new T.Scene();
  for (const material of [...Object.values(steps), print.material]) { const page = new T.Mesh(sheet, material); page.frustumCulled = false; own.add(page); }
  return { scene, inner:[world, panes, sparks, own], uniforms, fineness, dispose };
}

/**
 * Draws a few pictures of a set in advance, tiny and for nobody, so that the card has translated every program and taken every texture before the film needs them. FRAMES are the moments, and REST lets the film go on
 * between two of them.
 */
export async function rehearse(set, frames, { renderer, rest = async () => {} }) {
  const tiny = new T.WebGLRenderTarget(64, 36, { type:T.HalfFloatType }), been = new Set();
  // Only in the fineness that this computer will draw.
  for (const frame of frames.map(one => ({ ...one, fineness:film.fineness }))) {
    await rest();
    set.update(frame);
    // First every inner scene in small portions, programs built beside the film. Then the picture as a whole has nothing left to wait for.
    for (const scene of set.inner ?? []) await build(renderer, scene, set.camera, tiny, rest, been, () => set.update(frame));
    const before = renderer.getRenderTarget();
    set.update(frame);
    renderer.setRenderTarget(tiny);
    renderer.render(set.scene, set.camera);
    renderer.setRenderTarget(before);
  }
  tiny.dispose();
}
