// The cosmic web out of the particles of tools/models/cosmos_web.py. They are gathered on a sheet of their own, as astronomers do it:
// first how much matter lies behind each point of the picture and how hot it is, and only then a colour for that.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { fetchAsset } from './model-stream.mjs';
import { film, opticsSize } from './light-fineness.mjs';

const loading = new Map();
async function particles() {
  const [about, bytes] = await Promise.all([
    fetch((fileRoot + 'models/cosmos-web.json')).then(answer => answer.json()),
    fetchAsset((fileRoot + 'models/cosmos-web.bin')).then(answer => answer.arrayBuffer()),
  ]);
  // A small computer takes every second particle, and each of them stands for twice as much matter.
  const every = film.fineness ? 1 : 2, count = Math.floor(about.count/every), thinned = whole => every === 1 ? whole : Uint32Array.from({ length:count }, (_, i) => whole[i*every]);
  const places = about.places.map(offset => new T.BufferAttribute(thinned(new Uint32Array(bytes, offset, about.count)), 1));
  // Three.js hands them to the card as whole numbers, with all their bits.
  for (const place of places) place.gpuType = T.IntType;
  const dense = new T.BufferAttribute(new Uint8Array(thinned(new Uint32Array(bytes, about.densities[0], about.count)).buffer, every === 1 ? about.densities[0] : 0, count*4), 4);
  /** Each particle is drawn COPIES times, a little apart, so that a few of them make a fine mist. */
  const shape = copies => {
    const it = new T.InstancedBufferGeometry();
    places.forEach((place, i) => it.setAttribute('at' + i, place));
    it.setAttribute('dense', dense);
    // Three.js counts the points by this one.
    it.setAttribute('position', dense);
    it.boundingSphere = new T.Sphere(new T.Vector3(), 1.1);
    it.instanceCount = copies;
    return it;
  };
  // Sample a stored epoch directly. Keep the same even particle IDs when
  // playback changes quality, including the location of each dense knot.
  function parcels(epoch, transform, limit) {
    const data = places[epoch].array, point = new T.Vector3(), seeds = [];
    for (let i=0; i<count && seeds.length<3*limit; i+=2/every) {
      if (dense.getW(i)<80) continue;
      const bits = data[i];
      point.set(bits&1023, (bits>>>10)&1023, (bits>>>20)&1023)
        .multiplyScalar(1/511.5).subScalar(1).multiplyScalar(about.reach).applyMatrix4(transform);
      const distance = point.length();
      if (distance>.35 && distance<2.4) seeds.push(point.x,point.y,point.z);
    }
    return { growth:about.keys[epoch], seeds:new Float32Array(seeds) };
  }
  return { ...about, count, far:about.far*Math.cbrt(every), shape, parcels };
}
const once = () => loading.get('web') ?? loading.set('web', particles()).get('web');

const gather = (moments, reach) => `
  in uint ${moments.map((_, i) => 'at'+i).join(', ')};
  in vec4 dense;
  vec4 opened(uint bits,float thick){return vec4(vec3(uvec3(bits,bits>>10u,bits>>20u)&1023u)/511.5-1.,thick);}
  uniform float growth, pixels, coarse, ignite, wideMist, share, amount, hollow;
  uniform vec2 slice;
  out vec4 matter;
  const float moment[${moments.length}]=float[](${moments.map(m => m.toFixed(3)).join(',')});
  void main(){
    // The way of each particle is a smooth curve through the places where the calculation has left it.
    vec4 p[${moments.length}]=vec4[](${moments.map((_, i) => `opened(at${i},dense[${i}])`).join(',')});
    int i=0;
    ${moments.slice(1, -1).map((_, i) => `if(growth>moment[${i+1}]) i=${i+1};`).join('\n    ')}
    float h=moment[i+1]-moment[i], s=clamp((growth-moment[i])/h,0.,1.);
    vec4 a=p[i], b=p[i+1], straight=(b-a)/h;
    vec4 into=i==0?straight:mix(straight,(b-p[i-1])/(moment[i+1]-moment[i-1]),.8);
    vec4 out_=i+2<${moments.length}?mix(straight,(p[i+2]-a)/(moment[i+2]-moment[i]),.8):straight;
    float t=1.-s;
    vec4 place=(1.+2.*s)*t*t*a+s*t*t*h*into+s*s*(3.-2.*s)*b-s*s*t*h*out_;
    vec3 q=place.xyz*${reach.toFixed(2)};
    vec3 chance=fract(float(gl_VertexID*4+gl_InstanceID)*vec3(.7548776,.5698403,.3183099)+float(gl_InstanceID)*.37);
    // How many times denser than the mean it is here, as a power of two.
    float thick=(mix(a.w,b.w,s)-48.)/32.;
    if(gl_InstanceID>0) q+=(chance-.5)*wideMist*1.15*exp2(-thick/3.);
    vec4 eye=modelViewMatrix*vec4(q,1.);
    float z=-eye.z;
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    matter=vec4(0.);
    if(z<=0.) return;
    // A particle stands for all the matter around it, so it is as wide as the room that belongs to it.
    float scale=length(modelMatrix[0].xyz), own=wideMist*scale*exp2(-thick/3.)*pixels/z;
    // Mist that has not gathered yet is drawn with wide soft strokes, or one would see its grains.
    own*=1.+1.7*(1.-smoothstep(.10,.34,growth));
    float kept=(1.-smoothstep(.965,1.,length(q)))*smoothstep(.05,.34,z/scale);
    // Where the galaxy has grown, its gas is used up.
    kept*=mix(1.,smoothstep(.16,.52,length(q)),hollow);
    // What lies far before or behind the slice that we look at is dimmer, or the net would hide itself.
    float off=(z-slice.x)/slice.y;
    kept*=.10+.90*exp(-off*off);
    if(kept<=0.) return;
    // Stars have their own exposure. A star forming must not replace its
    // parent parcel with a point or pop in as it crosses a density threshold.
    if(coarse<0.){
      float lot=fract(float(gl_VertexID*4+gl_InstanceID)*.61803);
      float flux=ignite*smoothstep(4.2,5.,thick);
      if(lot>=.30||flux<=0.) return;
      // They stand a little apart from each other, as the stars of a young cluster do.
      vec3 apart=chance-.5;
      eye.xyz+=mat3(modelViewMatrix)*apart*.020;
      gl_PointSize=2.6;
      gl_Position=projectionMatrix*eye;
      matter.a=kept*flux*(.05+1.3*pow(lot/.30,7.));
      return;
    }
    // Crossfade between resolutions in projected pixels. The one-texel
    // border covers a different area in each pass, so compensate its flux.
    float low=smoothstep(6.,13.,own);
    kept*=coarse>.5?low:1.-low;
    if(kept<=0.) return;
    float wide=clamp(own,1.7,${opticsSize(46,92)}.);
    float pitch=coarse>.5?${opticsSize(4,2)}.:1.;
    gl_PointSize=wide/pitch+1.;
    gl_Position=projectionMatrix*eye;
    float footprint=max(own,wide)*(wide+pitch)/(wide+1.);
    float much=kept*pow(scale*pixels/z/footprint,2.)*share*amount;
    float heat=smoothstep(2.5,9.5,thick);
    matter=vec4(much,much*heat,much*exp2(min(thick,9.)*.46),0.);
  }`;

const spread = `
  in vec4 matter;
  out vec4 color;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r2=dot(p,p);
    color=matter*max(0.,1.-r2)*max(0.,1.-r2);
  }`;

/** The gathered matter as light. */
const webLight = `
  uniform sampler2D fine, wide;
  uniform float brightness, fire, ember, retreat;
  // Deep blue where there is a little matter, gold where there is much, and a warm white in the hearts of the knots. Each grows out
  // of the one before without a border, over a thousandfold of density.
  vec3 tones(float u){
    vec3 blue=vec3(.010,.125,.360)*pow(u,1.4)*1.9/(1.+2.*u*u);
    float gold=u*u; gold*=gold*sqrt(u);
    return blue*exp(-9.*gold)+vec3(1.35,.60,.050)*gold*4.6+vec3(2.6,1.85,.70)*gold*gold*5.;
  }
  vec4 webAt(vec2 at){
    vec4 m=texture(fine,at)+texture(wide,at);
    float u=log(1.+.9*m.z*fire)/log(330.);
    // Only the dense gold knots compete with the retreating spiral.
    vec3 rgb=tones(u)*(1.-.34*retreat*smoothstep(.48,.88,u));
    // The mist still glows a little from the beginning of the world, and warmest where it is densest. Then it cools.
    float gathered=m.z/(m.x*1.05+.02);
    float breath=smoothstep(.95,1.75,gathered)*smoothstep(.1,1.,m.x);
    rgb=rgb*(1.+2.*ember)*(1.-min(.85,3.*ember)*breath)+ember*vec3(1.25,.55,.055)*breath*1.5;
    rgb+=vec3(1.,.86,.66)*(1.-exp(-m.w*3.))*3.2;
    return vec4(rgb*brightness,1.);
  }`;

/**
 * One universe for each number in MOST, each in a ball of radius 1. They share the particles, but each has a growth of its own. The number says how often
 * a particle is drawn at most: 3, or 1 for a mist in which nothing ever happens. `clouds` are their objects, which the caller
 * places in the world, and `uniforms` their settings: growth 0 to 1, slice [distance, half depth] of what is seen best, amount, ignite and hollow.
 */
export async function createWeb({ most = [3], width = .021 } = {}) {
  const { shape, keys, reach, far, count:many, parcels } = await once();
  const alone = new T.Scene(), clouds = most.map(copies => {
    const cloud = new T.Points(shape(copies), new T.ShaderMaterial({
      glslVersion:T.GLSL3, vertexShader:gather(keys, reach), fragmentShader:spread,
      depthTest:false, depthWrite:false, transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
      uniforms:{ growth:{value:0}, pixels:{value:1}, coarse:{value:0}, ignite:{value:0}, wideMist:{value:width}, share:{value:1}, slice:{value:new T.Vector2(1,.4)}, amount:{value:1}, hollow:{value:0} },
    }));
    cloud.frustumCulled = false;
    alone.add(cloud);
    return cloud;
  }), uniforms = clouds.map(cloud => cloud.material.uniforms);
  const sheet = () => new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, depthBuffer:false, magFilter:T.LinearFilter, minFilter:T.LinearFilter });
  const fine = sheet(), wide = sheet(), size = new T.Vector2(), black = new T.Color(0);
  /** How finely the mist is drawn: 2, 1 or 0. */
  let finer = 1;
  function setFineness(fineness) {
    // The mist is soft: small computers gather it on a smaller sheet.
    finer = [.68, .85, 1][fineness];
    clouds.forEach(({ geometry }, i) => {
      geometry.instanceCount = Math.min(most[i], 1+fineness);
      // Of a mist in which nothing happens a slow computer draws only every third particle. They lie in the file in no order, so the first ones will do.
      const part = most[i] === 1 && fineness === 0 ? 1/3 : 1, copies = geometry.instanceCount*part;
      geometry.setDrawRange(0, Math.floor(many*part));
      uniforms[i].wideMist.value = width*far/1.26/Math.cbrt(copies)*.90;
      uniforms[i].share.value = 11.2/(many*copies);
    });
  }
  setFineness(2);
  return {
    setFineness, clouds, uniforms, fine:fine.texture, wide:wide.texture, parcels,
    /** The coarser sheet uses the same scale as the wide particle footprints. */
    gather(renderer, camera) {
      const target = renderer.getRenderTarget(), before = renderer.getClearAlpha(), colour = renderer.getClearColor(new T.Color());
      target ? size.set(target.width, target.height) : renderer.getDrawingBufferSize(size);
      const w = Math.round(size.x*finer), h = Math.round(size.y*finer);
      const scale = opticsSize(4,2);
      if (fine.width !== w || fine.height !== h) { fine.setSize(w, h); wide.setSize(Math.ceil(w/scale), Math.ceil(h/scale)); }
      const pixels = h*camera.projectionMatrix.elements[5];
      renderer.setClearColor(black, 0);
      for (const [onto, coarse] of [[fine, 0], [wide, 1]]) {
        for (const each of uniforms) { each.pixels.value = pixels; each.coarse.value = coarse; }
        renderer.setRenderTarget(onto);
        renderer.clear();
        renderer.render(alone, camera);
        if (!coarse && uniforms.some(each => each.ignite.value>0)) {
          const clear = renderer.autoClear;
          renderer.autoClear = false;
          for (const each of uniforms) each.coarse.value = -1;
          try { renderer.render(alone, camera); }
          finally { renderer.autoClear = clear; }
        }
      }
      renderer.setClearColor(colour, before);
      renderer.setRenderTarget(target);
    },
    dispose() { fine.dispose(); wide.dispose(); for (const { material, geometry } of clouds) { material.dispose(); geometry.dispose(); } },
  };
}

/** Project the gathered light onto the inside of each glass wall, or the whole frame in open space. */
export function webSheet(web, { fire = 1, additive = true, wall } = {}) {
  const material = new T.ShaderMaterial({
    glslVersion:T.GLSL3, transparent:additive, depthTest:!!wall, depthWrite:false, side:wall ? T.BackSide : T.FrontSide,
    ...additive ? { blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor } : {},
    uniforms:{ fine:{value:web.fine}, wide:{value:web.wide}, fire:{value:fire}, ember:{value:0}, brightness:{value:1}, retreat:{value:0} },
    vertexShader:`out vec4 clip; void main(){
      clip=${wall ? 'projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.)' : 'vec4(position.xy,0.,1.)'};
      gl_Position=clip;
    }`,
    fragmentShader:`in vec4 clip; out vec4 color; ${webLight} void main(){color=webAt(.5+.5*clip.xy/clip.w);}`,
  });
  // One draw keeps the particle gather shared. Opaque swimmers and bronze
  // fingers now occlude the light, even as the eye moves inside a globe.
  if (wall) {
    const shells = new T.InstancedMesh(wall, material, web.clouds.length);
    web.clouds.forEach((cloud, i) => shells.setMatrixAt(i, new T.Matrix4().makeTranslation(cloud.position)));
    return shells;
  }
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  sheet.frustumCulled = false;
  return sheet;
}
