// What hangs in the water of the ship: fine flakes, and bubbles. Flakes shine where the star reaches them, in gold before the window, in blue near us, and go dark in the shadow of a wing.
// Bubbles grow on the pane, which the star has warmed, and rise towards us, because the ship is pulled away from the star. Who is close to the lens gets soft, as in js/light-blur.mjs, whose
// blur does not know them.
//
//   const drift = createDrift({ sun, starWay });                   scene.add(drift.root)
//   drift.update({ seconds, camera, size, fineness, shines });     after the camera has its place
import * as T from '/three/three.module.js';
import { film } from '/js/light-fineness.mjs';
import { bubbles, motes, school } from './whirl-scene.mjs';

/** mulberry32: always the same numbers. */
function lots(seed) { let a = seed; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }

const light = /* glsl */`
  uniform highp sampler2DShadow shade; uniform mat4 toShade; uniform float shaded, seconds, high, shines; uniform vec3 toStar, lens; uniform vec4 box;
  // How much of the star's light comes to the place P: five looks into its map of shadows, spread as wide as a shadow gets soft.
  float comes(vec3 p) {
    if (shaded<.5) return 1.;
    vec3 q=(toShade*vec4(p,1.)).xyz; if (max(abs(q.x-.5),abs(q.y-.5))>.49) return 0.;
    q.z-=.004; const float w=.013;
    return .2*(textureLod(shade,q,0.)+textureLod(shade,q+vec3(w,.4*w,0.),0.)+textureLod(shade,q+vec3(-.4*w,w,0.),0.)+textureLod(shade,q+vec3(-w,-.4*w,0.),0.)+textureLod(shade,q+vec3(.4*w,-w,0.),0.));
  }
  // The disc into which the lens spreads a point at so many METRES, in pixels.
  float blur(float metres) { return min(abs(lens.y*(1.-lens.x/max(metres,.02))),lens.z)*high; }`;
const num = x => Number(x).toFixed(5);

const flakes = {
  vertexShader:light + /* glsl */`
    attribute vec4 own; varying vec4 glow; varying float soft_;
    void main(){
      // HOME: radius, height, angle. The whirl takes the water along where they swim, less towards the wall and in the still eye.
      float r=position.x, along=smoothstep(2.2,4.4,r)*(1.-.6*smoothstep(6.,9.5,r)), a=position.z+${num(school.speed*.62)}*along*seconds;
      vec3 p=vec3(r*cos(a),position.y,r*sin(a))+.16*vec3(sin(.23*seconds+own.x*41.),sin(.19*seconds+own.y*37.),sin(.27*seconds+own.z*29.));
      // Near ones stay round the lens: the same small cloud again and again, so that a few always pass close by.
      if (box.w>0.) p=box.xyz+(fract((position-box.xyz)/box.w+.5)-.5)*box.w;
      vec4 seen=viewMatrix*vec4(p,1.); float far=length(seen.xyz); gl_Position=projectionMatrix*seen;
      float wide=mix(${num(motes.size[0])},${num(motes.size[1])},own.w*own.w*own.w), px=wide*projectionMatrix[1][1]*.5*high/far, spread=blur(-seen.z), size=sqrt(max(px*px,.45)+spread*spread);
      // Flakes throw the light on, almost straight ahead: bright beside the star, dim at the side.
      float towards=max(dot(normalize(p-cameraPosition),toStar),0.), ahead=.10+.5*pow(towards,5.)+2.2*pow(towards,40.);
      vec3 colour=vec3(1.,.50,.15)*(.35+1.4*exp(-.16*max(p.y,0.)))+vec3(.05,.30,1.)*smoothstep(3.,18.,p.y);
      // A turning flake glitters.
      float turns=.55+.45*sin(seconds*(.7+1.9*own.y)+own.x*50.);
      glow=vec4(colour*(comes(p)*shines*ahead*turns*px*px/(size*size)*smoothstep(.12,.45,far)*smoothstep(-.2,.6,p.y)*step(length(p.xz),9.8)),1.);
      soft_=clamp(spread/2.5,0.,1.); gl_PointSize=2.*size+2.;
      if (max(glow.r,glow.b)<.0008||seen.z>-.05) gl_Position=vec4(2.,2.,2.,1.);
    }`,
  fragmentShader:/* glsl */`
    varying vec4 glow; varying float soft_;
    void main(){ vec2 q=2.*gl_PointCoord-1.; float r=length(q); gl_FragColor=vec4(glow.rgb*mix(exp(-3.2*r*r)*1.6,(1.-smoothstep(.72,1.,r))*(.8+.35*smoothstep(.4,.85,r)),soft_),1.); }`,
};

const spheres = {
  vertexShader:light + /* glsl */`
    attribute vec4 own; varying vec4 glow; varying float soft_, fine; varying vec2 starSide;
    void main(){
      // A thread begins at a place of the pane. Its bubbles follow each other in small groups, sway, and spread the farther they come.
      float rises=${num(bubbles.speed)}*(.75+.7*own.w), whole=26., y=mod(position.y*whole+rises*seconds,whole), sway=1.9*y+own.z*7.;
      vec3 p=vec3(position.x*cos(position.z),y,position.x*sin(position.z)); p.xz+=(.02+.035*y)*vec2(sin(own.x*40.),cos(own.x*40.))*own.y+.035*vec2(sin(sway),cos(sway))*smoothstep(0.,1.5,y);
      vec4 seen=viewMatrix*vec4(p,1.); float far=length(seen.xyz); gl_Position=projectionMatrix*seen;
      float wide=mix(${num(bubbles.size[0])},${num(bubbles.size[1])},own.w*own.w)*(.55+.45*smoothstep(0.,2.,y)), px=wide*projectionMatrix[1][1]*.5*high/far, spread=blur(-seen.z), size=sqrt(max(px*px,.5)+spread*spread);
      vec4 star=projectionMatrix*vec4(mat3(viewMatrix)*toStar,0.); starSide=normalize((star.xy/max(star.w,.01)-gl_Position.xy/gl_Position.w)*vec2(1.7778,1.)+1e-5);
      glow=vec4((vec3(1.,.55,.19)*1.5+vec3(.02,.05,.12)*smoothstep(4.,16.,y))*(.15+.85*comes(p))*shines,px*px/(size*size)*smoothstep(.15,.5,far)*smoothstep(0.,.25,y)*smoothstep(26.,23.,y));
      soft_=clamp(spread/max(px,.5)*.8,0.,1.); fine=smoothstep(1.2,3.5,px); gl_PointSize=2.*size+2.;
      if (seen.z>-.08) gl_Position=vec4(2.,2.,2.,1.);
    }`,
  fragmentShader:/* glsl */`
    varying vec4 glow; varying float soft_, fine; varying vec2 starSide;
    void main(){
      vec2 q=2.*gl_PointCoord-1.; q.y=-q.y; float r=length(q); vec2 n=q/max(r,1e-3); float side=dot(n,starSide);
      // Air in water: its rim throws everything back, so there the star runs round it as a bright arc. Inside stands a second, smaller one on the other side, and one looks through the middle.
      float rim=smoothstep(.80,.91,r)*(1.-smoothstep(.95,1.,r)), arc=rim*pow(.5+.5*side,5.)*3.2, inner=exp(-pow((r-.52)/.10,2.))*pow(max(.5-.5*side,0.),14.)*1.6, dark=smoothstep(.60,.86,r)*(1.-smoothstep(.97,1.,r))*.55;
      float dot_=exp(-3.2*r*r)*.55, disc_=(1.-smoothstep(.8,1.,r))*(.5+.5*smoothstep(.3,.9,r))*.5;
      vec3 seen=mix(glow.rgb*mix(dot_,arc+inner+.05*rim,fine),glow.rgb*disc_,soft_)*glow.a;
      gl_FragColor=vec4(seen,dark*fine*(1.-soft_)*glow.a);
    }`,
};

export function createDrift({ sun, starWay }) {
  const root = new T.Group(), shared = { shade:{ value:null }, toShade:{ value:sun.shadow.matrix }, shaded:{ value:0 }, seconds:{ value:0 }, high:{ value:1080 }, shines:{ value:1 }, toStar:{ value:starWay }, lens:{ value:new T.Vector3() } };
  function cloud(count, seed, home, { vertexShader, fragmentShader }, blending, box = new T.Vector4()) {
    const lot = lots(seed), places = [], own = [], shape = new T.BufferGeometry();
    for (let i = 0; i < count; i++) { places.push(...home(lot, i)); own.push(lot(), lot(), lot(), lot()); }
    shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
    shape.setAttribute('own', new T.Float32BufferAttribute(own, 4));
    const points = new T.Points(shape, new T.ShaderMaterial({ uniforms:{ ...shared, box:{ value:box } }, vertexShader, fragmentShader, transparent:true, depthWrite:false, ...blending }));
    points.frustumCulled = false;
    points.renderOrder = 5;
    // The map of shadows is there as soon as the scene is being drawn.
    points.onBeforeRender = () => { shared.shade.value = sun.shadow.map?.depthTexture ?? null; shared.shaded.value = +!!shared.shade.value; };
    root.add(points);
    return { points, count, box };
  }
  const adds = { blending:T.AdditiveBlending }, lies = { blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, premultipliedAlpha:true };
  const whole = cloud(film.ultra ? 3*motes.count : motes.count, motes.seed, lot => [9.6*Math.sqrt(lot()), 28*lot(), 2*Math.PI*lot()], flakes, adds);
  const near = cloud(film.ultra ? 2*motes.near : motes.near, motes.seed + 1, lot => [6*lot(), 6*lot(), 6*lot()], flakes, adds, new T.Vector4(0, 0, 0, 6));
  const threads = lots(bubbles.seed), begin = bubbles.threads.map(([r, a]) => [r, a, threads()]);
  const rising = cloud(bubbles.count, bubbles.seed + 1, (lot, i) => { const [r, a, late] = begin[i % begin.length], group = Math.floor(i/begin.length/4); return [r, (late + group*.618 + .035*lot()) % 1, a]; }, spheres, lies);
  function update({ seconds, camera, size, fineness = 2, shines = 1 }) {
    const { focus = 10, aperture = 0 } = camera.userData, share = film.ultra ? 1 : [.3, .6, 1][fineness];
    shared.seconds.value = seconds;
    shared.high.value = size.y;
    shared.shines.value = shines;
    shared.lens.value.set(focus, aperture*.0375/focus**.75, .036);
    near.box.set(camera.position.x, camera.position.y, camera.position.z, 6);
    for (const one of [whole, near]) one.points.geometry.setDrawRange(0, Math.floor(one.count*share));
    rising.points.geometry.setDrawRange(0, rising.count);
  }
  return { root, update };
}
