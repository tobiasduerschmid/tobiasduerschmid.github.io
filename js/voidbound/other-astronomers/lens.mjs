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
//   warmth    1    cool shade, warm light. 0: colours exactly as they are
//   grain     1    fine grain of the film in the middle tones
// Every frame says in frame.fineness how much this computer can do: 2, 1 or 0. At 0 the lens leaves out the darkness in corners and paints beams
// without shadows. ?fine=0 in the address asks for one of them.
// The sun of a scene is scene.userData.sun (a DirectionalLight or SpotLight with a shadow map); underWater() sets it.
// The camera says what is sharp: camera.userData.focus in metres, camera.userData.aperture (0: everything is sharp, 1: an ordinary
// cinema lens wide open at that distance, up to 3 for things close by). Give both in every picture: view() of set.mjs sets the focus only,
// and the aperture goes back to 0 before each update.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { gentle } from '../gentle-light.mjs';
import { air, mostLamps } from './light-air.mjs';
import { bloom } from './light-bloom.mjs';
import { blur, disc } from './light-blur.mjs';
import { corners, darkened } from './light-corners.mjs';
import { filmCurve } from './light-curve.mjs';
import { gentleLight } from './light-gentle.mjs';
import { mirrors } from './light-mirrors.mjs';
import { film as whole, fineness } from './light-fineness.mjs';
import { canvas, pass, still } from './light-pass.mjs';
import { rests, warm } from './light-prepare.mjs';
import { water } from './water-optics.mjs';

export { filmCurve };

const usual = { exposure:1, shade:1, reach:.8, haze:0, density:.05, lampHaze:1, bloom:1, vignette:1, warmth:1, clarity:0, grain:1 };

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
  uniform vec2 range,size; uniform vec3 lens; uniform float flat_,exposure,shade,watery,haze,blurred,flare,vignette,warmth,clarity,gain,grain,moment;
  ${numbers}
  ${disc}
  ${darkened}
  ${filmCurve}
  void main(){
    float d=texture(depth,at).r, z=flat_>.5?mix(range.x,range.y,d):range.x*range.y/(range.y-d*(range.y-range.x));
    vec3 c=texture(picture,at).rgb;
    // The smaller pictures are read where they belong to the same thing, so that nothing glows or darkens past an edge.
    vec2 cell=at*size*.5-.5, base=floor(cell), f=cell-base; float open=0., all=1e-5;
    if (shade>0.) {
      for (int i=0;i<4;i++) {
        vec2 o=vec2(i&1,i>>1), s=mix(1.-f,f,o); vec2 v=texelFetch(corners_,clamp(ivec2(base+o),ivec2(0),ivec2(size*.5)-1),0).rg;
        float w=(s.x*s.y+.02)*exp(-abs(v.g-z)/(.02*z+.004)); open+=v.r*w; all+=w;
      }
      if (all>.0001) c*=darkened(open/all,c,z,shade,watery,exposure);
    }
    if (haze>0.) {
      cell=at*size*.25-.5; base=floor(cell); f=cell-base; vec3 sum=vec3(0.); all=1e-5;
      for (int i=0;i<4;i++) {
        vec2 o=vec2(i&1,i>>1), s=mix(1.-f,f,o); vec4 v=texelFetch(air_,clamp(ivec2(base+o),ivec2(0),ivec2(size*.25)-1),0);
        float w=(s.x*s.y+.01)*(exp(-abs(v.a-z)/(.06*z+.02))+.0005); sum+=v.rgb*w; all+=w;
      }
      c+=sum/all;
    }
    if (blurred>.5) {
      float r=disc(z,lens)*size.y; vec4 n=texture(near,at);
      c=mix(c,texture(far,at).rgb,smoothstep(.7,2.2,r)); vec3 over=c*(1.-n.a)+n.rgb;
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
    c=developed(c);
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
  float tone(sampler2D from,vec2 p) { return textureLod(from,p,0.).a; }
  vec3 even(sampler2D from) {
    vec2 dot_=1./vec2(textureSize(from,0));
    vec4 c=textureLod(from,at,0.);
    float n=textureOffset(from,at,ivec2(0,1)).a, s=textureOffset(from,at,ivec2(0,-1)).a, e=textureOffset(from,at,ivec2(1,0)).a, w=textureOffset(from,at,ivec2(-1,0)).a;
    float most=max(c.a,max(max(n,s),max(e,w))), least=min(c.a,min(min(n,s),min(e,w))), range=most-least;
    if (range<max(.022,most*.09)) return c.rgb;
    float ne=textureOffset(from,at,ivec2(1,1)).a, nw=textureOffset(from,at,ivec2(-1,1)).a, se=textureOffset(from,at,ivec2(1,-1)).a, sw=textureOffset(from,at,ivec2(-1,-1)).a;
    bool lying=abs(nw+sw-2.*w)+2.*abs(n+s-2.*c.a)+abs(ne+se-2.*e)>=abs(nw+ne-2.*n)+2.*abs(w+e-2.*c.a)+abs(sw+se-2.*s);
    float one=lying?s:w, two=lying?n:e, g1=one-c.a, g2=two-c.a; bool first=abs(g1)>=abs(g2);
    vec2 over=(lying?vec2(0.,dot_.y):vec2(dot_.x,0.))*(first?-1.:1.), along=lying?vec2(dot_.x,0.):vec2(0.,dot_.y);
    float middle=.5*((first?one:two)+c.a), steep=.25*max(abs(g1),abs(g2));
    vec2 q=at+over*.5, a=q-along, b=q+along; float da=tone(from,a)-middle, db=tone(from,b)-middle; bool enda=abs(da)>=steep, endb=abs(db)>=steep;
    for (int i=0;i<8&&!(enda&&endb);i++) {
      float far=i<3?1.5:3.;
      if (!enda) { a-=along*far; da=tone(from,a)-middle; enda=abs(da)>=steep; }
      if (!endb) { b+=along*far; db=tone(from,b)-middle; endb=abs(db)>=steep; }
    }
    float la=lying?at.x-a.x:at.y-a.y, lb=lying?b.x-at.x:b.y-at.y, shift=.5-min(la,lb)/(la+lb);
    if ((c.a-middle<0.)==((la<lb?da:db)<0.)) shift=0.;
    float round_=clamp(abs((2.*(n+s+e+w)+ne+nw+se+sw)/12.-c.a)/range,0.,1.); round_=round_*round_*(3.-2.*round_);
    return textureLod(from,at+over*max(shift,round_*round_*.6),0.).rgb;
  }
  void main(){
    vec3 c=even(now); c*=c;
    if (incoming<1.) { vec3 b=texture(before,at).rgb; c=mix(b*b,c,incoming); }
    if (calm>.5) {
      // Between the fields softly, without the corners that a straight way from one to the next would have.
      vec2 p=at*vec2(textureSize(calmer,0))-.5, i=floor(p), f=p-i; f=f*f*(3.-2.*f);
      c*=texture(calmer,(i+f+.5)/vec2(textureSize(calmer,0))).g;
    }
    screen=numbers(c,gain,grain,moment);
  }`;

export function lens(host){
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
  const now = canvas(), before = canvas(), dark = corners(), hanging = air(), soft = blur(), glow = bloom(), mirror = mirrors(renderer), fine = fineness(renderer);
  const seen = () => ({ picture:negative.texture, depth:negative.depthTexture, distances:dark.distances, corners_:dark.texture, air_:hanging.texture,
    far:soft.far, near:soft.near, bloom_:glow.texture, range:new T.Vector2(), size:new T.Vector2(), lens:new T.Vector3(),
    flat_:0, exposure:1, shade:0, watery:0, haze:0, blurred:0, flare:0, vignette:1, warmth:1, clarity:0, gain:1, grain:1, moment:0 });
  // The second one goes straight to the screen, in one step: for small computers, whenever nothing dissolves.
  const film = pass(develop, seen()), direct = pass(develop, seen(), { DIRECT:1 });
  const printer = pass(print, { now:now.texture, before:before.texture, calmer:null, calm:0, incoming:1, gain:1, grain:1, moment:0 });
  let limiter;

  whole.fineness = fine.level;
  let drawnAt;
  /** SHARE: at which part of the size of the screen the picture is made before it is printed. Scenes that are full of small things say it in set.share; beside their soft water nobody sees it. */
  function resize(share = 1){
    if (drawnAt !== fine.level) {
      drawnAt = whole.fineness = fine.level;
      for (const target of [negative, trial]) { target.dispose(); target.samples = fine.samples; }
    }
    const width = 16*Math.max(20, Math.round(fine.width(host.clientWidth*devicePixelRatio)/16)), height = width*9/16;
    if (renderer.domElement.width !== width) renderer.setSize(width, height, false);
    const wide = 16*Math.round(width*(fine.level === 2 ? share*fine.ease : 1)/16), high = wide*9/16;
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
    const { shadow } = sun, full = sun.userData.shadowSize ??= shadow.mapSize.x, size = Math.min(full, [1024, 1536, 8192][fine.level]);
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
    // Scenes that draw their shadows only once have to be asked for them again.
    shadow.needsUpdate = true;
  }

  /** Draws and develops one side of the film into TARGET, or with END, the last touches, straight to the screen. Steps that nobody would see are left out. */
  function expose(set, frame, target, end) {
    mirror.prepare(set, frame);
    // Everything is sharp unless the scene says otherwise in this very picture: nothing may be left over from the shot before.
    set.camera.userData.aperture = 0;
    set.update(frame);
    const { scene, camera } = set, own = scene.userData.look ?? {}, watery = scene.userData.water;
    const look = { ...usual, ...!scene.userData.sun && !own.shade && { shade:0 }, ...watery && { haze:1, density:watery.density }, ...own };
    if (fine.level === 0) look.shade = 0;
    fitShadow(scene.userData.sun);
    renderer.setRenderTarget(negative);
    renderer.clear();
    renderer.render(scene, camera);
    watery?.apply();
    const lensOfCamera = camera.projectionMatrix.elements, opening = new T.Vector2(1/lensOfCamera[0], 1/lensOfCamera[5]);
    const focus = Math.max(camera.userData.focus ?? 1, .02), strength = camera.userData.aperture*.0375/focus**.75;
    const disc_ = new T.Vector3(focus, strength, .036), blurred = strength*negative.height > .6 && !camera.isOrthographicCamera, hangs = hang(set, look);
    if (blurred || hangs || look.shade > 0) dark.measure(renderer, negative.depthTexture, camera);
    if (look.shade > 0) dark.draw(renderer, opening, look.reach, fine.level);
    if (hangs) hangs(opening);
    water.here = 0;
    const inCorners = { shade:look.shade, watery:watery ? .05 : 0, haze:+!!hangs, exposure:look.exposure };
    if (blurred) {
      soft.halve(renderer, { picture:negative.texture, distances:dark.distances, corners_:dark.texture, air_:hanging.texture, lens:disc_, ...inCorners });
      soft.draw(renderer, fine.level);
    }
    if (look.bloom > 0) glow.draw(renderer, fine.level ? 6 : 4, { picture:blurred ? soft.halved : negative.texture, near_by:blurred ? 1 : .5, far:soft.far, near:soft.near, blurred:+blurred, exposure:look.exposure });
    (end ? direct : film).draw(renderer, target, {
      range:new T.Vector2(camera.near, camera.far), size:new T.Vector2(negative.width, negative.height), lens:disc_, blurred:+blurred, flat_:+!!camera.isOrthographicCamera,
      ...inCorners, flare:look.bloom*.14, vignette:look.vignette, warmth:look.warmth, clarity:look.clarity, ...end && { ...end, grain:look.grain } });
    return look;
  }

  /** TIME is that of the film. The clock of a set, frame.time, may differ from it. */
  function project(set, frame, gain, outgoing, time = frame.time) {
    fine.note(frame.name, time);
    resize(typeof set.share === 'function' ? set.share(frame) : set.share);
    water.fine = frame.fineness = fine.level;
    if (outgoing) outgoing.frame.fineness = fine.level;
    renderer.info.reset();
    if (outgoing) expose(outgoing.set, outgoing.frame, before);
    const end = { gain, moment:Math.floor(time*24)%47 };
    const calm = gentle();
    if (fine.level === 0 && !outgoing && !calm) return void expose(set, frame, null, end);
    const { grain } = expose(set, frame, now);
    const incoming = outgoing?.mix ?? 1;
    if (calm) limiter ??= gentleLight();
    const calmer = calm ? limiter.draw(renderer, time, set, !!outgoing, { now:now.texture, before:before.texture, incoming, gain }) : null;
    printer.draw(renderer, null, { incoming, grain, calm:+calm, calmer, ...end });
  }

  /** Prepares SET for the moments in FRAMES without holding up the film. */
  async function ready(set, frames, rest = rests()) {
    if (!frames.length) return;
    if (drawnAt !== fine.level) resize();
    for (const frame of frames) frame.fineness = fine.level;
    for (const frame of frames) { mirror.paint(set, frame); await rest(); }
    mirror.prepare(set, frames[0]);
    set.scene.userData.water?.settle();
    fitShadow(set.scene.userData.sun);
    await warm(renderer, set, frames, trial, rest);
  }

  function dispose(){
    for (const thing of [negative, trial, now, before, dark, hanging, soft, glow, mirror, film, direct, printer, limiter, renderer]) thing?.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }
  return { project, warm:ready, forget:mirror.forget, dispose, renderer, get ease(){ return fine.ease; }, get fineness() { return fine.level; }, took:fine.took };
}
