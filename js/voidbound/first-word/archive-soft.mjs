// What is out of focus in the pictures of the archive. It takes the place of light-blur.mjs in clip 4's lens, and differs from it in what one sees at the edges:
//
//   - Every material writes beside its light how soft it will be, see `tellsHowSoft`. The card averages that at an edge as it averages the light, so for each point one knows which share of it is in front and which behind, and an edge between something sharp and
//     something soft is as smooth as any other.
//   - Where little is soft, up to a few points of the picture, it is gathered at full size. So cloth that is a little out of focus keeps its threads, and the outline of something near gets as soft as the thing itself.
//   - A point of light becomes a disc with the form of the aperture: nine blades with rounded edges, and towards the corners of the picture the tube of the lens cuts a piece of it off.
//
// Near and far are gathered apart: what is sharp never bleeds into the blur behind it, and what is near and soft lies over what is sharp.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { throughVisor } from './archive-visor-interior.mjs';
import { takesLight } from './archive-shine.mjs';
import { darkened } from '../other-astronomers/light-corners.mjs';
import { canvas, pass, recoverLight, still } from '../other-astronomers/light-pass.mjs';

/** Radius of the disc as a part of the height of the picture: x the distance of focus, y the strength, z the largest radius. Below 0: nearer than the focus. */
export const disc = `
  float disc(float metres,vec3 lens) { return clamp(lens.y*(1.-lens.x/max(metres,.001)),-lens.z,lens.z); }`;

// --- What the materials say --------------------------------------------------------------------------------------------------------------------
/** The number beside the light: 4 for what is sharp, 1.5 more for what is as soft as can be and far, and 1.5 less for what is near. Whoever says nothing leaves a 1 there, and then its distance has to do. */
const told = { sharp:4, most:1.5, from:2 };
const lensNow = { value:new T.Vector3(1, 0, .036) }, rangeNow = { value:new T.Vector2(.03, 420) }, known = new WeakSet();
const firstEye = { value:new T.Matrix4() }, lastEye = { value:new T.Matrix4() }, inMotion = { value:false };
const opaque = ({ transparent, blending }) => !transparent && (blending === T.NormalBlending || blending === T.NoBlending);
/** The factors for the light of a material that lies over others, as three.js has them. */
function factorsOf({ blending, blendSrc, blendDst, premultipliedAlpha }) {
  if (blending === T.CustomBlending) return [blendSrc, blendDst];
  if (blending === T.MultiplyBlending) return [T.ZeroFactor, T.SrcColorFactor];
  return [premultipliedAlpha ? T.OneFactor : T.SrcAlphaFactor, blending === T.AdditiveBlending ? T.OneFactor : T.OneMinusSrcAlphaFactor];
}
/** Lets a material end with a line of its own, LAST, in which its light is ready. */
function endsWith(material, last) {
  const own = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${last} ${key()}`;
  material.onBeforeCompile = (shader, renderer) => {
    own?.call(material, shader, renderer);
    Object.assign(shader.uniforms, { lensNow, rangeNow });
    if (material.userData.shelf) Object.assign(shader.uniforms, { firstEye, lastEye, inMotion });
    shader.fragmentShader = shader.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void drawn_()')+`
      uniform vec3 lensNow; uniform vec2 rangeNow;
      ${material.userData.shelf ? 'uniform mat4 firstEye, lastEye; uniform bool inMotion;' : ''}
      ${disc}
      void main() {
        drawn_();
        ${last}
      }`;
  };
  material.needsUpdate = true;
}
// A row of bright spines can travel by a whole slot between frames.
// Ease the brightest glints and widen their discs with projected travel,
// in fractions of picture height. Neither the gloves nor the lifted plates
// use this material. A sharply defocused foreground keeps its own radius.
const shelfMotion = `
  if (inMotion) {
    vec4 a=firstEye*vec4(vPlace,1.), b=lastEye*vec4(vPlace,1.);
    vec2 travel=(a.xy/max(a.w,.001)-b.xy/max(b.w,.001))*vec2(8./9.,.5);
    float run=length(travel), spread=min(.0022,.32*run);
    float shine=max(0.,dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722)));
    gl_FragColor.rgb*=1.-.65*shine/(.18+shine)*smoothstep(0.,.002,run);
    radius=mix(radius,max(radius,spread),smoothstep(-.003,0.,radius));
  }`;

// Most surfaces use the depth buffer. A surface behind clear glass can
// supply the distance to the glass instead, as a GLSL expression.
function tells({ userData:{ shelf, metres = 'rangeNow.x*rangeNow.y/(rangeNow.y-gl_FragCoord.z*(rangeNow.y-rangeNow.x))' } }) {
  return `float radius=disc(${metres},lensNow);
    ${shelf ? shelfMotion : ''}
    gl_FragColor.a=${told.sharp.toFixed(1)}+${told.most.toFixed(1)}*radius/lensNow.z;`;
}
/**
 * Has a MATERIAL say how soft it will be. What lies over others, as glass and light do, leaves what they have said. Only a light that is added to them and has a place of its own, because it writes its distance, says it for itself. It may stop to do so at any
 * time, so that is asked anew for every picture.
 */
function tellsHowSoft(material) {
  const first = !known.has(material);
  known.add(material);
  if (first && opaque(material)) endsWith(material, tells(material));
  else if (first) {
    const [blendSrc, blendDst] = factorsOf(material), added = blendDst === T.OneFactor;
    if (added) endsWith(material, `${blendSrc === T.SrcAlphaFactor ? 'gl_FragColor.rgb*=gl_FragColor.a; ' : ''}${tells(material)}`);
    Object.assign(material, { blending:T.CustomBlending, blendSrc:added ? T.OneFactor : blendSrc, blendDst, blendEquationAlpha:T.AddEquation, needsUpdate:true });
    material.userData.addsLight = added;
  }
  if (material.blending !== T.CustomBlending) return;
  const itself = material.userData.addsLight && material.depthWrite;
  material.blendSrcAlpha = itself ? T.OneFactor : T.ZeroFactor;
  material.blendDstAlpha = itself ? T.ZeroFactor : T.OneFactor;
}

/**
 * Glass needs alpha for transmission. A second, colourless pass writes
 * the same defocus value as an opaque object at the surface of the pane.
 * Never clear a covered sample's radius to zero. At a partly covered edge
 * multisampling would average the zero with a valid radius and turn a
 * sliver of a distant plate into a very large foreground blur.
 *
 * Share one material between all panes of a set. Front faces write depth
 * after the reflections and the seven layers of lettering, before dust.
 */
export function glassFocus() {
  const focus = new T.ShaderMaterial({
    vertexShader:`void main() {
      vec4 p=modelMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
    fragmentShader:'void main() { gl_FragColor=vec4(0.,0.,0.,1.); }',
    transparent:true, blending:T.AdditiveBlending, depthWrite:true,
  });
  return {
    on(pane) {
      const surface = new T.Mesh(pane.geometry, focus);
      surface.renderOrder = 8.5;
      pane.add(surface);
    },
    dispose() { focus.dispose(); },
  };
}

/** Has everything that one sees in a SCENE take the light as archive-shine.mjs lets it fall, and say how soft it is. To be called whenever the scene has been set for a picture, because its things may have got other materials. */
export const learn = scene => scene.traverseVisible(teach);
/** The same for one THING of the scene. */
export function teach({ material }) {
  for (const one of Array.isArray(material) ? material : [material]) if (one) {
    takesLight(one);
    tellsHowSoft(one);
  }
}
/** Tells them the LENS, as above, before the scene is drawn, and gives the empty space behind them its colour, scene.userData.behind, and its number. */
const helmets = new WeakMap();
export function tell(renderer, scene, camera, lens) {
  helmets.set(renderer, camera.userData.visor);
  lensNow.value.copy(lens);
  rangeNow.value.set(camera.near, camera.far);
  inMotion.value = !!camera.userData.sweep;
  if (inMotion.value) {
    firstEye.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    lastEye.value.copy(camera.userData.sweep);
  }
  renderer.setClearColor(scene.userData.behind, told.sharp+told.most*Math.min(1, lens.y/lens.z));
}

// --- The passes ----------------------------------------------------------------------------------------------------------------------------------
// The whole picture with its dark corners and the light in the gas, and beside it how soft each point is: the radius of its disc in points, below 0 for what is near.
const finish = `
  in vec2 at; out vec4 light;
  uniform sampler2D picture,corners_,air_; uniform highp sampler2D depth; uniform vec2 range,size; uniform vec3 lens; uniform float shade,watery,haze,exposure;
  ${disc}
  ${darkened}
  ${recoverLight}
  void main(){
    vec4 here=texelFetch(picture,ivec2(gl_FragCoord.xy),0); float d=texelFetch(depth,ivec2(gl_FragCoord.xy),0).r, z=range.x*range.y/(range.y-d*(range.y-range.x));
    vec3 c=recoverLight(picture,ivec2(gl_FragCoord.xy),here.rgb);
    // Dark corners and gas are smaller pictures. Of the points around, those count that are as far away as this one.
    if (shade>0.) {
      vec2 cell=gl_FragCoord.xy*.5-.5, base=floor(cell), f=cell-base; float sum=0., all=1e-5;
      for (int i=0;i<4;i++) {
        vec2 o=vec2(i&1,i>>1), s=mix(1.-f,f,o); vec2 v=texelFetch(corners_,clamp(ivec2(base+o),ivec2(0),ivec2(size*.5)-1),0).rg;
        float w=(s.x*s.y+.01)*(exp(-abs(v.g-z)/(.008*z+.003))+.0005); sum+=v.r*w; all+=w;
      }
      c*=darkened(sum/all,c,z,shade,watery,exposure);
    }
    if (haze>0.) {
      vec2 cell=at*size*.25-.5, base=floor(cell), f=cell-base; vec3 sum=vec3(0.); float all=1e-5;
      for (int i=0;i<4;i++) {
        vec2 o=vec2(i&1,i>>1), s=mix(1.-f,f,o); vec4 v=texelFetch(air_,clamp(ivec2(base+o),ivec2(0),ivec2(size*.25)-1),0);
        float w=(s.x*s.y+.01)*(exp(-abs(v.a-z)/(.06*z+.02))+.0005); sum+=v.rgb*w; all+=w;
      }
      c+=sum/all;
    }
    light=vec4(c,(here.a>${told.from.toFixed(1)}?(here.a-${told.sharp.toFixed(1)})/${told.most.toFixed(1)}*lens.z:disc(z,lens))*size.y);
  }`;

// Half the size, for large discs. What is near leads, then what is far, and only what is as soft as that gives its light, so nothing sharp gets into the blur.
const halve = `
  in vec2 at; out vec4 light; uniform sampler2D whole;
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy)*2; vec4 four[4]; float low=1e3, high=-1e3;
    for (int i=0;i<4;i++) { four[i]=texelFetch(whole,p+ivec2(i&1,i>>1),0); low=min(low,four[i].a); high=max(high,four[i].a); }
    float leads=low<-1.?low:high; vec3 sum=vec3(0.); float all=0.;
    for (int i=0;i<4;i++) { vec4 c=four[i]; float w=exp(-abs(c.a-leads)*1.5)/(1.+.25*max(c.r,max(c.g,c.b))); sum+=c.rgb*w; all+=w; }
    light=vec4(sum/max(all,1e-6),leads*.5);
  }`;

// The largest near disc in the neighbourhood says how far one has to look for light that lies over this place: first the largest in every eight by eight points, then the largest of the cells around, as far as a disc can reach.
const largest = `
  in vec2 at; out vec4 most; uniform sampler2D halved;
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy)*8, end=textureSize(halved,0)-1; float near=0.;
    for (int i=0;i<16;i++) near=max(near,-texelFetch(halved,min(p+ivec2(i&3,i>>2)*2+1,end),0).a);
    most=vec4(near,0.,0.,1.);
  }`;
const spread = `
  in vec2 at; out vec4 most; uniform sampler2D cells;
  void main(){
    vec2 cell=1./vec2(textureSize(cells,0)); float near=0.;
    for (int y=-3;y<=3;y++) for (int x=-3;x<=3;x++) {
      float r=texture(cells,at+vec2(x,y)*cell).r;
      if (r>(length(vec2(x,y))-1.5)*8.) near=max(near,r);
    }
    most=vec4(near,0.,0.,1.);
  }`;

/** The form of the aperture: nine blades that are a little round, and near the corners of the picture less of it, because one looks at it from the side. */
const aperture = `
  float blades(float angle) { const float side=6.2831853/9.; return mix(1.,cos(side*.5)/cos(mod(angle+.35,side)-side*.5),.75); }
  float open(vec2 way,vec2 at) { vec2 q=way+(at-.5)*vec2(1.78,1.)*.62; return clamp((1.04-length(q)*.92)*9.,0.,1.); }`;
const gather = `
  in vec2 at; layout(location=0) out vec4 far; layout(location=1) out vec4 near;
  uniform sampler2D halved,most; uniform vec2 grain;
  ${still}
  ${aperture}
  void main(){
    vec4 here=texture(halved,at);
    float own=max(here.a,0.), over=texture(most,at).r, reach=max(own,over);
    if (reach<.6) { far=vec4(here.rgb,1.); near=vec4(0.); return; }
    float turn=6.2831853*still(gl_FragCoord.xy);
    vec3 back=here.rgb*.35, front=vec3(0.), beside=vec3(0.); float backs=.35, fronts=0., besides=1e-4, all=0.;
    for (int i=0;i<TAPS;i++) {
      float x=sqrt((float(i)+.5)/float(TAPS)), r=x*reach, a=float(i)*2.3999632+turn; vec2 way=vec2(cos(a),sin(a)), p=at+way*r*blades(a)*grain, edge=min(p,1.-p)/grain;
      // A point counts only for the part of it that lies inside of the picture, or a bright one would light a whole disc in the moment in which it touches the border.
      float valid=clamp(.5+min(edge.x,edge.y),0.,1.); all+=valid;
      vec4 c=textureLod(halved,p,0.);
      // A point behind the focus gives light here when its own disc reaches so far, and never farther than ours, so that edges stay whole.
      float w=valid*clamp(min(c.a,own+1.)-r+1.,0.,1.)*open(-way*r/max(c.a,1.),at); back+=c.rgb*w; backs+=w;
      // A small disc spreads its light over less room and counts for more where it does.
      float f=valid*clamp(-c.a-r+1.,0.,1.)*clamp(-c.a-.3,0.,1.); f*=min(12.,reach*reach/max(c.a*c.a,1.)); front+=c.rgb*f; fronts+=f;
      float b=valid*clamp(1.+c.a+.3,0.,1.); beside+=c.rgb*b; besides+=b;
    }
    far=vec4(back/backs,1.);
    // At the edge of a near thing half of the disc is covered. There it hides what is behind it, and from there outwards it fades.
    float cover=clamp(fronts/max(all,1.)*2.,0.,1.), inside=smoothstep(.6,1.6,-here.a); vec3 ours=front/max(fronts,1e-4);
    // A thing thinner than its own disc lets one see what is beside it instead of a sharp core.
    float alpha=max(cover,inside);
    near=vec4(mix(ours,mix(besides>.5?beside/besides:ours,ours,cover),inside)*alpha,alpha);
  }`;
const settle = `
  in vec2 at; layout(location=0) out vec4 far; layout(location=1) out vec4 near; uniform sampler2D a,b,halved,most; uniform vec2 grain;
  void both(vec2 offset) { vec2 p=at+offset*grain; far+=textureLod(a,p,0.); near+=textureLod(b,p,0.); }
  void main(){
    // The gaps between the points of a large disc are wider, so it is smoothed wider.
    far=vec4(0.); near=vec4(0.);
    if (max(abs(texture(halved,at).a),texture(most,at).r)>9.) { for (int i=0;i<9;i++) both(vec2(i%3-1,i/3-1)*(4./3.)); far/=9.; near/=9.; }
    else { for (int i=0;i<4;i++) both(vec2(i&1,i>>1)-.5); far*=.25; near*=.25; }
  }`;

// All of it at full size. Small discs are gathered here, large ones come from above, and at an edge what is in front and what is behind are put together by their shares.
const join = `
  in vec2 at; out vec4 light; uniform sampler2D whole,far,near,most; uniform vec2 size;
  ${still}
  const float small=3.5, large=6.;
  vec4 here; float turn;
  vec2 tap(int i) { float a=float(i)*2.3999632+turn; return sqrt((float(i)+.5)/11.)*vec2(cos(a),sin(a)); }
  /** What stands behind the focus as one sees it through a disc of R points. Only what is itself so soft gives light, or something sharp in front of it would glow. */
  vec3 behind(float r,vec3 sharp) {
    if (r<.7) return sharp;
    vec3 wide=texture(far,at).rgb; if (r>=large) return wide;
    vec3 sum=sharp*.5; float all=.5;
    for (int i=0;i<11;i++) { vec2 o=tap(i)*r; vec4 c=textureLod(whole,at+o/size,0.); float w=clamp(c.a-length(o)+1.,0.,1.)*clamp(c.a*2.-r+.6,0.,1.); sum+=c.rgb*w; all+=w; }
    return mix(mix(sharp,sum/all,smoothstep(.7,1.3,r)),wide,smoothstep(small,large,r));
  }
  /** What is near and soft and lies over this point, with its share. OVER is how far one has to look for it. */
  vec4 before(float over) {
    vec4 wide=texture(near,at); if (over>=large) return wide;
    vec3 sum=vec3(0.); float cover=0.;
    for (int i=0;i<11;i++) { vec2 o=tap(i)*over; vec4 c=textureLod(whole,at+o/size,0.); float r=-c.a, w=clamp(r-length(o)+1.,0.,1.)*clamp(r*2.-.6,0.,1.)*over*over/(11.*max(r*r,1.)); sum+=c.rgb*w; cover+=w; }
    vec4 fine=cover>1e-3?vec4(sum/cover,1.)*min(cover,1.):vec4(0.);
    return mix(fine,wide,smoothstep(small,large,over));
  }
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy), end=ivec2(size)-1; here=texelFetch(whole,p,0); turn=6.2831853*still(gl_FragCoord.xy);
    float front=here.a, back=here.a, over=texture(most,at).r*2.; vec4 beside[8];
    for (int i=0;i<8;i++) { int k=i<4?i:i+1; beside[i]=texelFetch(whole,clamp(p+ivec2(k%3-1,k/3-1),ivec2(0),end),0); front=min(front,beside[i].a); back=max(back,beside[i].a); }
    if (max(back,over)<.6) { light=vec4(here.rgb,1.); return; }
    vec3 c;
    if (back-front>.9 && back>.7) {
      // An edge: how much of this point is behind, and how that would look if it were sharp.
      float share=clamp((here.a-front)/(back-front),0.,1.), all=1e-4; vec3 sum=here.rgb*1e-4;
      for (int i=0;i<8;i++) { float w=smoothstep(.7,.95,(beside[i].a-front)/(back-front)); sum+=beside[i].rgb*w; all+=w; }
      vec3 sharp=sum/all;
      c=front>.7?mix(behind(front,here.rgb),behind(back,sharp),share):max(here.rgb+share*(behind(back,sharp)-sharp),vec3(0.));
    } else c=behind(here.a,here.rgb);
    if (over>.6) { vec4 n=before(over); c=c*(1.-n.a)+n.rgb; }
    light=vec4(c,1.);
  }`;

/** The passes in clip 4's form, for lens.mjs. */
export function blur() {
  const whole = canvas(), done = canvas(), halved = canvas(), cells = canvas({ format:T.RedFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter }), most = canvas({ format:T.RedFormat }), rough = canvas({ count:2 }), smooth = canvas({ count:2 });
  const inner = canvas();
  const passes = {
    visor:pass(throughVisor, { world:null, elapsed:0, turn:0, lift:0, returnTrip:0 }),
    finish:pass(finish, { picture:null, corners_:null, air_:null, depth:null, range:null, size:null, lens:null, shade:0, watery:0, haze:0, exposure:1 }), halve:pass(halve, { whole:whole.texture }),
    largest:pass(largest, { halved:halved.texture }), spread:pass(spread, { cells:cells.texture }),
    gather:[22, 32, 44].map(TAPS => pass(gather, { halved:halved.texture, most:most.texture, grain:null }, { TAPS })),
    settle:pass(settle, { a:rough.textures[0], b:rough.textures[1], halved:halved.texture, most:most.texture, grain:null }),
    join:pass(join, { whole:whole.texture, far:smooth.textures[0], near:smooth.textures[1], most:most.texture, size:null }),
  };
  function throughHelmet(renderer, world) {
    const visor = helmets.get(renderer);
    if (!visor) return world;
    passes.visor.draw(renderer, inner, { ...visor, world });
    return inner.texture;
  }
  const size = new T.Vector2(), grain = new T.Vector2();
  return {
    /** The current picture and signed blur radii, before the lens pass. */
    whole:whole.texture,
    /** All its passes, for every fineness. */
    passes:() => Object.values(passes).flat(),
    resize(width, height) {
      const w = width >> 1, h = height >> 1;
      for (const target of [whole, done, inner]) target.setSize(width, height);
      for (const target of [halved, rough, smooth]) target.setSize(w, h);
      for (const target of [cells, most]) target.setSize(Math.ceil(w/8), Math.ceil(h/8));
      size.set(width, height);
      grain.set(1/w, 1/h);
    },
    /** Answers the picture with its dark corners and the light of the gas, and, if anything is BLURRED, with all of that soft that is out of focus. */
    draw(renderer, level, blurred, values) {
      passes.finish.draw(renderer, whole, { ...values, size });
      if (!blurred) return throughHelmet(renderer, whole.texture);
      passes.halve.draw(renderer, halved);
      passes.largest.draw(renderer, cells);
      passes.spread.draw(renderer, most);
      passes.gather[level].draw(renderer, rough, { grain });
      passes.settle.draw(renderer, smooth, { grain });
      passes.join.draw(renderer, done, { size });
      return throughHelmet(renderer, done.texture);
    },
    dispose() { for (const thing of [whole, done, inner, halved, cells, most, rough, smooth, ...Object.values(passes).flat()]) thing.dispose(); },
  };
}
