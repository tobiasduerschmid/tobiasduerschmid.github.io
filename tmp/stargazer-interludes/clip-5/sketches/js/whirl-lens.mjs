// js/lens.mjs of clip 4 with two changes: the light that hangs in the water comes from whirl-air.mjs, which knows how the star shines through the window of a ship,
// and that small picture may have any size (the recording takes it at half the size of the film instead of a quarter).
// The last step of every picture: from the light of a scene to the picture on the screen.
//
// What a scene can say in scene.userData.look. It may change from picture to picture as a function of the film's time.
//   exposure  1    light is developed as it is: a grey card (.18) comes out as middle grey, 1 is nearly white, a lamp is 3 to 30
//   shade     1    darkness in corners and under things that lie on something. 0: none
//   reach     .8   how far apart, in metres, two surfaces can still darken each other
//   haze      1    light that hangs in the water or the air: the sun's beams with the shadows in them. 0: none. In water 1, elsewhere 0 unless you say so
//   density   .05  how thick that water or air is, for every metre. The sea sets its own
//   lampHaze  1    the soft light round each PointLight that hangs in the same water or air
//   bloom     1    light that very bright things (more than 1 after exposure) spread inside the lens. 0: none
//   vignette  1    darker corners of the picture
//   clarity   0    recover colour in veiled midtones, keeping black and bright light anchored
//   vibrance  0    bring coloured midtones forward without clipping highlights
//   warmth    1    cool shade, warm light. 0: colours exactly as they are
//   grain     1    fine grain of the film in the middle tones
//   hues      0    how colour passes the film curve. 0: every colour has a curve of its own, which makes dim things more colourful than they are and
//                  bright ones paler. 1: one curve for the brightness of a point; its colour stays, and only bright light still turns golden and pale
//   matte     0    1: hair in focus has marked its share of every point in the alpha of the picture (film-hair-matte.mjs), and all other things leave 1 there
// Every frame says in frame.fineness how much this computer can do: 2, 1 or 0. At 0 the lens leaves out the darkness in corners and paints beams
// without shadows. ?fine=0 in the address asks for one of them.
// The sun of a scene is scene.userData.sun (a DirectionalLight or SpotLight with a shadow map); underWater() sets it.
// The camera says what is sharp: camera.userData.focus in metres, camera.userData.aperture (0: everything is sharp, 1: an ordinary
// cinema lens wide open at that distance, up to 3 for things close by). Give both in every picture: view() of set.mjs sets the focus only,
// and the aperture goes back to 0 before each update.
import * as T from '/three/three.module.js';
import { gentle } from '/js/voidbound/gentle-light.mjs';
import { air, lampLimit } from './whirl-air.mjs';
import { bloom } from './light-bloom.mjs';
import { behind, blur, disc, lensOf } from './film-depth-of-field.mjs';
import { corners, darkened } from './light-corners.mjs';
import { filmCurve } from './light-curve.mjs';
import { gentleLight } from './light-gentle.mjs';
import { mirrors } from './light-mirrors.mjs';
import { film as whole, fineness } from './light-fineness.mjs';
import { canvas, pass, recoverLight, still } from './light-pass.mjs';
import { rests, warm } from './light-prepare.mjs';
import { water } from './water-optics.mjs';

export { filmCurve };

const usual = { exposure:1, shade:1, reach:.8, haze:0, density:.05, lampHaze:1, bloom:1, vignette:1, warmth:1, clarity:0, vibrance:0, grain:1, hues:0, matte:0 };

// Light of the screen to its numbers, with the grain of the film and without steps in the dark.
const numbers = `
  ${still}
  vec4 numbers(vec3 c,float gain,float grain,float moment) {
    c*=gain;
    vec3 s=mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
    if (grain<=0.) return vec4(s,1.);
    float t=dot(s,vec3(.3,.6,.1)), a=still(gl_FragCoord.xy+moment*vec2(5.588,3.137)), b=still(gl_FragCoord.yx*1.37+moment*vec2(2.117,7.31));
    return vec4(s+(a+b-1.)*(grain*.030*sqrt(max(t,0.))*(1.-t)+1./255.),1.);
  }`;

const develop = `
  in vec2 at; out vec4 screen;
  uniform sampler2D picture,distances,corners_,air_,far,near,bloom_; uniform highp sampler2D depth;
  uniform vec2 range,size; uniform vec3 lens; uniform float flat_,matte,exposure,shade,watery,haze,blurred,flare,vignette,warmth,clarity,vibrance,hues,gain,grain,moment;
  ${numbers}
  ${disc}
  ${darkened}
  ${filmCurve}
  ${recoverLight}
  ${behind}
  void main(){
    vec3 shaded=vec3(1.), hanging=vec3(0.);
    float d=texture(depth,at).r, z=flat_>.5?mix(range.x,range.y,d):range.x*range.y/(range.y-d*(range.y-range.x));
    vec3 c=recoverLight(picture,ivec2(at*size),texture(picture,at).rgb);
    // The smaller pictures are read where they belong to the same thing, so that nothing glows or darkens past an edge.
    vec2 cell=at*size*.5-.5, base=floor(cell), f=cell-base; float open=0., all=1e-5;
    if (shade>0.) {
      for (int i=0;i<4;i++) {
        vec2 o=vec2(i&1,i>>1), s=mix(1.-f,f,o); vec2 v=texelFetch(corners_,clamp(ivec2(base+o),ivec2(0),ivec2(size*.5)-1),0).rg;
        float w=(s.x*s.y+.02)*exp(-abs(v.g-z)/(.02*z+.004)); open+=v.r*w; all+=w;
      }
      if (all>.0001) { shaded=vec3(darkened(open/all,c,z,shade,watery,exposure)); c*=shaded; }
    }
    if (haze>0.) {
      ivec2 grain_=textureSize(air_,0); cell=at*vec2(grain_)-.5; base=floor(cell); f=cell-base; vec3 sum=vec3(0.); all=1e-5;
      for (int i=0;i<4;i++) {
        vec2 o=vec2(i&1,i>>1), s=mix(1.-f,f,o); vec4 v=texelFetch(air_,clamp(ivec2(base+o),ivec2(0),grain_-1),0);
        float w=(s.x*s.y+.01)*(exp(-abs(v.a-z)/(.06*z+.02))+.0005); sum+=v.rgb*w; all+=w;
      }
      hanging=sum/all; c+=hanging;
    }
    if (blurred>.5) {
      float r=disc(z,lens)*size.y; vec4 n=texture(near,at);
      c=behind(c,r,ivec2(at*size),shaded,hanging); vec3 over=c*(1.-n.a)+n.rgb;
      c=n.a>.02?mix(over,n.rgb/n.a,smoothstep(.7,2.2,-r)):over;
    }
    c=c*exposure+texture(bloom_,at).rgb*flare;
    vec2 p=(at-.5)*vec2(1.7778,1.); c*=mix(1.,1./pow(1.+.42*dot(p,p),2.),vignette);
    float tone=dot(c,vec3(.2126,.7152,.0722)), lit=smoothstep(.03,.9,tone);
    c*=mix(vec3(1.),mix(vec3(.955,1.,1.05),vec3(1.03,1.,.965),lit),warmth);
    if(clarity>0.){
      // Grade each point in linear light. A change of framing cannot pump the exposure.
      float body=smoothstep(.012,.14,tone)*(1.-smoothstep(.26,1.2,tone));
      float peak=max(c.r,max(c.g,c.b)), low=min(c.r,min(c.g,c.b));
      float pale=1.-smoothstep(.24,.88,(peak-low)/max(peak,.001));
      c+=(c-vec3(tone))*(clarity*.32*pale*body);
      c*=1.+clarity*.24*body;
    }
    if (hues>0.) {
      vec3 light=max(c,vec3(0.)), weigh=vec3(.2126,.7152,.0722);
      float y=max(dot(light,weigh),1e-6), shown=dot(developed(vec3(y)),weigh);
      c=mix(developed(c),min(light*(shown/y),vec3(1.)),hues*(1.-.6*smoothstep(.13,.42,shown)));
    } else c=developed(c);
    if(vibrance>0.){
      // Work in perceptual values after the shoulder. Each channel rolls
      // towards its own gamut boundary. Neutral stars and deep blacks stay put.
      vec3 v=sqrt(c);
      float y=dot(v,vec3(.235,.672,.093));
      float chroma=max(v.r,max(v.g,v.b))-min(v.r,min(v.g,v.b));
      float amount=vibrance*smoothstep(.018,.15,y)*(1.-smoothstep(.72,1.,y));
      vec3 push=(v-y)*(.39-.27*smoothstep(.18,.65,chroma))+.046*chroma;
      vec3 room=mix(v,1.-v,step(vec3(0.),push));
      v+=amount*push*room/(room+abs(push)+.022);
      c=v*v;
    }
    #ifdef DIRECT
      screen=numbers(c,gain,grain,moment);
    #else
      // Kept as square roots, which leaves the dark tones their fine steps.
      c=sqrt(c); screen=vec4(c,dot(c,vec3(.3,.59,.11)));
    #endif
  }`;

// From the developed picture to the screen: steps along edges are made even, a second picture dissolves into the first, grain and the last rounding.
const print = `
  in vec2 at; out vec4 screen; uniform sampler2D now,before,calmer; uniform float incoming,gain,grain,moment,calm;
  ${numbers}
  vec3 even(sampler2D from) {
    vec4 c=textureLod(from,at,0.);
    vec4 n=textureOffset(from,at,ivec2(0,1)), s=textureOffset(from,at,ivec2(0,-1));
    vec4 e=textureOffset(from,at,ivec2(1,0)), w=textureOffset(from,at,ivec2(-1,0));
    float high=max(c.a,max(max(n.a,s.a),max(e.a,w.a)));
    float low=min(c.a,min(min(n.a,s.a),min(e.a,w.a)));
    float range=high-low, quiet=max(.012,.043*high);
    if (range<=quiet) return c.rgb;
    // Follow the local edge, with continuous weights as it tilts or moves
    // by a fraction of a pixel. The symmetric pair is invariant to reversal.
    float ne=textureOffset(from,at,ivec2(1,1)).a, nw=textureOffset(from,at,ivec2(-1,1)).a;
    float se=textureOffset(from,at,ivec2(1,-1)).a, sw=textureOffset(from,at,ivec2(-1,-1)).a;
    vec2 slope=vec2(2.*(e.a-w.a)+ne+se-nw-sw,2.*(n.a-s.a)+ne+nw-se-sw);
    float power=dot(slope,slope);
    vec2 path=vec2(-slope.y,slope.x)*inversesqrt(power+.08*range*range)/vec2(textureSize(from,0));
    vec3 along=.5*(textureLod(from,at-.92*path,0.).rgb+textureLod(from,at+.92*path,0.).rgb);
    vec4 around=.25*(n+s+e+w);
    float crest=abs(c.a-around.a)/range;
    float detail=smoothstep(.22,.84,crest);
    vec3 edge=mix(c.rgb,along,.62*power/(power+range*range));
    vec3 stable=mix(edge,around.rgb,.094+.26*detail);
    return mix(c.rgb,stable,smoothstep(quiet,3.1*quiet,range));
  }
  void main(){
    // Running an edge search on an already reconstructed sample grid lets
    // a subpixel change switch the chosen direction from frame to frame.
    #ifdef RECONSTRUCTED
      vec3 c=texture(now,at).rgb;
    #else
      vec3 c=even(now);
    #endif
    c*=c;
    if (incoming<1.) { vec3 b=texture(before,at).rgb; c=mix(b*b,c,incoming); }
    if (calm>.5) {
      // Between the fields softly, without the corners that a straight way from one to the next would have.
      vec2 p=at*vec2(textureSize(calmer,0))-.5, i=floor(p), f=p-i; f=f*f*(3.-2.*f);
      c*=texture(calmer,(i+f+.5)/vec2(textureSize(calmer,0))).g;
    }
    screen=numbers(c,gain,grain,moment);
  }`;

// The reflection probe paints its tiny lamps with fresh, short-lived
// materials. Keep their shared program resident while the lens exists.
function probeLamp(renderer, target) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  const material = new T.MeshBasicMaterial(), lamp = new T.Mesh(new T.SphereGeometry(1, 3, 2), material);
  scene.add(lamp);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try {
    renderer.compile(scene, camera);
    scene.fog = new T.FogExp2();
    renderer.compile(scene, camera);
  } finally {
    renderer.setRenderTarget(before);
    lamp.geometry.dispose();
  }
  return material;
}

export function lens(host, capture, shots){
  const renderer = new T.WebGLRenderer({ powerPreference:'high-performance', preserveDrawingBuffer:true, antialias:false, depth:false, stencil:false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  renderer.info.autoReset = false;
  host.replaceChildren(renderer.domElement);
  const negative = canvas({ depthBuffer:true, samples:4 });
  negative.depthTexture = new T.DepthTexture(16, 9, T.FloatType);
  // The same, only small: what is drawn here is as ready for the film as if it had been in it.
  const trial = canvas({ depthBuffer:true, samples:4 });
  trial.depthTexture = new T.DepthTexture(64, 36, T.FloatType);
  trial.setSize(64, 36);
  const master = !!capture?.ultra;
  const probe = capture ? null : probeLamp(renderer, trial);
  const mostLamps = lampLimit(master);
  const now = canvas(), before = canvas(), dark = corners(master), hanging = air(master), soft = blur(master), glow = bloom(), mirror = mirrors(renderer), fine = fineness(renderer, capture, shots);
  const seen = () => ({ picture:negative.texture, depth:negative.depthTexture, distances:dark.distances, corners_:dark.texture, air_:hanging.texture,
    far:soft.far, near:soft.near, bloom_:glow.texture, range:new T.Vector2(), size:new T.Vector2(), lens:new T.Vector3(),
    flat_:0, matte:0, exposure:1, shade:0, watery:0, haze:0, blurred:0, flare:0, vignette:1, warmth:1, clarity:0, vibrance:0, hues:0, gain:1, grain:1, moment:0 });
  // The second one goes straight to the screen, in one step: for small computers, whenever nothing dissolves.
  const film = pass(develop, seen()), direct = pass(develop, seen(), { DIRECT:1 });
  const printer = pass(print, { now:now.texture, before:before.texture, calmer:null, calm:0, incoming:1, gain:1, grain:1, moment:0 },
    capture?.reconstructed ? { RECONSTRUCTED:1 } : {});
  let limiter;

  whole.fineness = fine.level;
  let drawnAt;
  /** SHARE: at which part of the size of the screen the picture is made before it is printed. Scenes that are full of small things say it in set.share; beside their soft water nobody sees it. */
  function resize(share = 1){
    if (drawnAt !== fine.level) {
      drawnAt = whole.fineness = fine.level;
      for (const target of [negative, trial]) { target.dispose(); target.samples = fine.samples; }
    }
    const width = capture?.width ?? 16*Math.max(20, Math.round(fine.width(host.clientWidth*devicePixelRatio)/16)), height = width*9/16;
    if (renderer.domElement.width !== width) renderer.setSize(width, height, false);
    const wide = 16*Math.round(width*(fine.level === 2 && !capture ? share : 1)/16), high = wide*9/16;
    if (negative.width === wide) return;
    for (const target of [negative, now, before]) target.setSize(wide, high);
    for (const part of [dark, hanging, soft, glow]) part.resize(wide, high);
  }

  function lampsOf(scene) {
    const found = [];
    scene.traverseVisible(light => {
      if (!light.isPointLight || !(light.intensity > 0) || light.userData.noHaze) return;
      const at = light.getWorldPosition(new T.Vector3());
      found.push({ at, light, near:light.intensity/(1 + at.distanceToSquared(eye)) });
    });
    return found.sort((a, b) => b.near - a.near).slice(0, mostLamps);
  }

  const eye = new T.Vector3(), lamps = Array.from({ length:mostLamps }, () => new T.Vector4()), lampLight = Array.from({ length:mostLamps }, () => new T.Vector3());
  /** Nothing where nothing hangs in the water or the air, otherwise what draws it. */
  function hang(set, look) {
    const { scene, camera } = set, sun = scene.userData.sun;
    camera.getWorldPosition(eye);
    const found = look.lampHaze > 0 ? lampsOf(scene) : [];
    if (!(look.haze > 0 && sun?.intensity > 0) && !found.length) return;
    return opening => {
      found.forEach(({ at, light }, i) => {
        lamps[i].set(at.x, at.y, at.z, light.userData.size ?? .12);
        lampLight[i].set(light.color.r, light.color.g, light.color.b).multiplyScalar(light.intensity);
      });
      const colour = sun ? sun.color.clone().multiplyScalar(sun.intensity) : new T.Color(0);
      const toSun = sun ? sun.getWorldPosition(new T.Vector3()).sub(sun.target.getWorldPosition(new T.Vector3())).normalize() : new T.Vector3(0, 1, 0);
      hanging.draw(renderer, sun, fine.level, { sun:colour, distances:dark.distances, eye, toSun, opening, toWorld:new T.Matrix3().setFromMatrix4(camera.matrixWorld),
        lamps, lampLight, lampCount:found.length, haze:sun ? look.haze : 0, thickness:look.density, reach:Math.min(camera.far, 90), lampHaze:look.lampHaze });
    };
  }

  /** Small computers get a smaller map of shadows. Its first size is kept, because the maker of the scene chose it. */
  function fitShadow(sun) {
    if (!sun?.castShadow) return;
    if (master) return capture.shadow(sun,renderer.capabilities.maxTextureSize);
    const { shadow } = sun, full = sun.userData.shadowSize ??= shadow.mapSize.x, size = Math.min(full, [1024, 1536, 8192][fine.level]);
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
    // Scenes that draw their shadows only once have to be asked for them again.
    shadow.needsUpdate = true;
  }

  // Use the same probe reference on warm-up, playback and direct seeks.
  // Only the probe borrows the other shot's clock and cues.
  function reflectionFrame(set, frame) {
    const shot = set.reflectionShot?.(frame, shots);
    return shot ? { ...shot, time:shot.from, seconds:0, progress:0, fineness:frame.fineness } : frame;
  }

  /** Draws and develops one side of the film into TARGET, or with END, the last touches, straight to the screen. Steps that nobody would see are left out. */
  function expose(set, frame, target, end) {
    // A single performance can cut between spaces with different water
    // levels. Attach each light probe only to the space in this frame.
    set.select?.(frame);
    mirror.prepare(set, reflectionFrame(set, frame));
    // Everything is sharp unless the scene says otherwise in this very picture: nothing may be left over from the shot before.
    set.camera.userData.aperture = 0;
    if (master) capture.begin();
    set.update(frame);
    const { scene, camera } = set, own = scene.userData.look ?? {}, watery = scene.userData.water;
    const look = { ...usual, ...!scene.userData.sun && !own.shade && { shade:0 }, ...watery && { haze:1, density:watery.density }, ...own };
    if (fine.level === 0) look.shade = 0;
    fitShadow(scene.userData.sun);
    // The recorder can integrate several real poses within a short shutter.
    // Only the recording process imports the sampling and ray-tracing programs.
    let picture = negative.texture;
    if (master) {
      picture = capture.expose(renderer,negative,set,frame);
    } else {
      renderer.setRenderTarget(negative);
      renderer.clear();
      renderer.render(scene, camera);
    }
    watery?.apply();
    const lensOfCamera = camera.projectionMatrix.elements, opening = new T.Vector2(1/lensOfCamera[0], 1/lensOfCamera[5]);
    const disc_ = lensOf(camera), blurred = disc_.y*negative.height > .6 && !camera.isOrthographicCamera, hangs = hang(set, look);
    if (blurred || hangs || look.shade > 0) dark.measure(renderer, negative.depthTexture, camera);
    if (look.shade > 0) dark.draw(renderer, opening, look.reach, fine.level);
    if (hangs) hangs(opening);
    water.here = 0;
    const inCorners = { shade:look.shade, watery:watery ? .05 : 0, haze:+!!hangs, exposure:look.exposure };
    if (blurred) {
      soft.halve(renderer, { depth:negative.depthTexture, range:new T.Vector2(camera.near, camera.far), flat_:+!!camera.isOrthographicCamera, matte:+!!look.matte, picture, distances:dark.distances, corners_:dark.texture, air_:hanging.texture, lens:disc_, ...inCorners });
      soft.draw(renderer, fine.level);
    }
    if (look.bloom > 0) glow.draw(renderer, fine.level ? 6 : 4, { picture:blurred ? soft.halved : picture, near_by:blurred ? 1 : .5, far:soft.far, near:soft.near, blurred:+blurred, exposure:look.exposure });
    (end ? direct : film).draw(renderer, target, {
      picture, range:new T.Vector2(camera.near, camera.far), size:new T.Vector2(negative.width, negative.height), lens:disc_, blurred:+blurred, flat_:+!!camera.isOrthographicCamera, matte:+!!look.matte,
      ...inCorners, flare:look.bloom*.14, vignette:look.vignette, warmth:look.warmth, clarity:look.clarity, vibrance:look.vibrance, hues:look.hues, ...end && { ...end, grain:look.grain } });
    return look;
  }

  /** TIME is that of the film. The clock of a set, frame.time, may differ from it. */
  function project(set, frame, gain, outgoing, time = frame.time) {
    fine.note(frame.name, time, host.clientWidth*devicePixelRatio);
    try { return draw(set, frame, gain, outgoing, time); }
    finally { fine.finish(time); }
  }
  function draw(set, frame, gain, outgoing, time) {
    resize(typeof set.share === 'function' ? set.share(frame) : set.share);
    water.fine = frame.fineness = fine.level;
    if (outgoing) outgoing.frame.fineness = fine.level;
    renderer.info.reset();
    if (outgoing) expose(outgoing.set, outgoing.frame, before);
    const end = { gain, moment:Math.floor(time*(capture?.fps ?? 24)+1e-7)%47 };
    const calm = gentle();
    if (fine.level === 0 && !outgoing && !calm) return void expose(set, frame, null, end);
    const { grain } = expose(set, frame, now);
    const incoming = outgoing?.mix ?? 1;
    if (calm) limiter ??= gentleLight();
    const calmer = calm ? limiter.draw(renderer, time, set, !!outgoing, { now:now.texture, before:before.texture, incoming, gain }) : null;
    printer.draw(renderer, null, { incoming, grain, calm:+calm, calmer, ...end });
  }

  /** Prepares SET for the moments in FRAMES without holding up the film. */
  async function ready(set, frames, rest = rests(), stop = () => false) {
    if (!frames.length) return;
    if (drawnAt !== fine.level) resize();
    for (const frame of frames) frame.fineness = fine.level;
    for (const frame of frames) {
      if (stop()) return;
      set.select?.(frame);
      mirror.paint(set, reflectionFrame(set, frame));
      await rest();
    }
    if (stop()) return;
    set.select?.(frames[0]);
    mirror.prepare(set, reflectionFrame(set, frames[0]));
    set.scene.userData.water?.settle();
    fitShadow(set.scene.userData.sun);
    await warm(renderer, set, frames, trial, rest, stop);
  }

  function dispose(){
    if (master) capture.dispose();
    fine.dispose();
    for (const thing of [probe, negative, trial, now, before, dark, hanging, soft, glow, mirror, film, direct, printer, limiter, renderer]) thing?.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }
  return { project, warm:ready, forget:mirror.forget, dispose, renderer,
    get lightHistory() { return limiter?.history; },
    get ease(){ return fine.ease; }, get fineness() { return fine.level; }, best:fine.best, took:fine.took };
}
