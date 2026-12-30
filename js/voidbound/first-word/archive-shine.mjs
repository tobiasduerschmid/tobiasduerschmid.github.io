// How the light of the archive falls on whatever is made of clip 4's materials: on the two, on the bronze, on the ground and the case.
//
//   - A shadow is sharp where its thing touches it and gets softer with every hand's breadth between them, because no light is a point: the star is a disc, and the glass of a lamp is as wide as an egg. So for each light a small picture tells how far away from it
//     whatever stands in it is, and from that comes how wide the border of the shadow is. One light leads each picture, and only its shadows are that soft. Those of the others are three.js's own.
//   - The clear floor and the place on the wall where the gold burns are no points either. Each of them lights what is before it from all its points at once. So this light comes from a side, goes softly round a shoulder, and falls off as one goes away.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const { ShaderChunk } = T;
/** At most so many lights with shadows: the star and the two lamps. And so many surfaces that shine, of four corners each: the window, the wall, or what their lamps light. */
const casting = 3, surfaces = 3;
const list = (many, make) => ({ value:Array.from({ length:many }, make) });
/** The uniforms of all these materials. Whoever draws a scene of his own beside the archive finds the lights out. */
const shared = { nearest:{ value:null }, reaching:{ value:null }, leads:{ value:0 }, emitters:list(casting, () => new T.Vector4(1, 2, 0, 1)), cornersOf:list(4*surfaces, () => new T.Vector3()), shineOf:list(surfaces, () => new T.Color(0)), growsOf:list(surfaces, () => new T.Vector3(0, 1, 1)), onPeople:{ value:new Array(surfaces).fill(1) }, starOnPeople:{ value:1 }, lampsOnPeople:{ value:1 } };

// --- Shadows ---------------------------------------------------------------------------------------------------------------------------------------
/** So many points wide are the small pictures, and those that tell how far a border can reach. */
const small = 1024, coarse = 128;
/** So many looks for what throws a shadow, and so many for how much light passes it. All are written out one after the other: on Apple's cards a loop would have every hidden place computed as well, which costs five times as much. */
const looks = 14, passes = 16, whole = number => number.toFixed(5), writtenOut = (many, line) => Array.from({ length:many }, (_, i) => line(i)).join('\n    ');
/** A place on a spiral, as `vec2(x,y)`: the I-th of all, so FAR from the middle. */
const onSpiral = (i, far) => `vec2(${whole(Math.cos(2.39996323*i)*far)},${whole(Math.sin(2.39996323*i)*far)})`;
/** EMITTER: the near and the far end of the light's shadow camera, the radius of what shines, and half the opening of its picture for each metre. */
const softShadow = `
  uniform highp sampler2DArray nearest, reaching; uniform vec4 emitters[${casting}]; uniform int leads;
  // How far from the light something stands at a place of its picture, if its border is wide enough to reach us from ASIDE, and that it does.
  vec2 before(vec2 at,float aside,float away,float z,vec4 e) {
    float d=texture(nearest,vec3(at,leads)).r, stands=e.y*e.x/(e.y-d*(e.y-e.x));
    return step(d,z)*step(aside,e.z*(away-stands)/stands+.004)*vec2(stands,1.);
  }
  /** How much of the leading light passes everything on its way to a PLACE, and how much this counts beside the sharp shadow. */
  vec2 passesTheLead(vec3 place,vec3 normal) {
    SpotLight one=spotLights[leads]; vec3 to=one.position-place;
    if (!receiveShadow || one.color==vec3(0.) || dot(to,normal)<=0. || dot(normalize(to),one.direction)<one.coneCos) return vec2(1.,0.);
    vec4 coord=leads==0?vSpotLightCoord[0]:leads==1?vSpotLightCoord[1]:vSpotLightCoord[2], e=emitters[leads]; float away=coord.w; vec3 c=coord.xyz/away; c.z+=spotLightShadows[leads].shadowBias;
    if (min(c.x,c.y)<0. || max(c.x,c.y)>1. || c.z>1.) return vec2(1.,0.);
    // Most places have nothing before them whose border could be wide here.
    float could=texture(reaching,vec3(c.xy,leads)).r, perMetre=.5/(away*e.w); if (e.z*(away-could)/could*perMetre<${whole(.8/small)}) return vec2(1.,0.);
    float turn=interleavedGradientNoise(gl_FragCoord.xy)*PI2; mat2 turned=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
    // How far away from the light is what stands before this place? We look straight towards the light first, and then around that way as far as the border of a shadow can be wide.
    float reach=min(e.z*(away-e.x)/e.x,.09); vec2 found=vec2(0.);
    ${writtenOut(looks, i => `found+=before(c.xy+turned*${onSpiral(i, i/(looks-1))}*reach*perMetre,reach*${whole(i/(looks-1))},away,c.z,e);`)}
    if (found.y<.5) return vec2(1.,0.);
    float stands=max(found.x/found.y,e.x), wide=e.z*max(away-stands,0.)/stands, lit=0.; mat2 disc_=turned*wide*perMetre;
    // Its own slanted surface must not count as something before it. What throws so wide a border is much farther away.
    c.z=min(c.z,e.y/(e.y-e.x)*(1.-e.x/(away-min(wide*2.,.5*(away-stands)))));
    ${writtenOut(passes, i => `lit+=step(c.z,texture(nearest,vec3(c.xy+disc_*${onSpiral(i, Math.sqrt((i+.5)/passes))},leads)).r);`)}
    return vec2(lit/${whole(passes)},smoothstep(.8,2.,wide*perMetre*${whole(small)}));
  }
  vec2 ledSoft;
  float asSoft(int light,float sharp) { return (light==0?STAR_ON_THEM:LAMPS_ON_THEM)*(light==leads?mix(sharp,ledSoft.x,ledSoft.y):sharp); }`;
const oldShadow = 'getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] )', beforeLights = 'IncidentLight directLight;';
if (!ShaderChunk.lights_fragment_begin.includes(oldShadow) || !ShaderChunk.lights_fragment_begin.includes(beforeLights)) throw new Error('three.js draws its shadows in another way than archive-shine.mjs knows');

// --- The beam of a lamp ----------------------------------------------------------------------------------------------------------------------------
/** A lamp has a bright core in a wide weak spill, not an even disc. The star is so narrow a light that it stays even. */
const evenBeam = 'return smoothstep( coneCosine, penumbraCosine, angleCosine );', realBeam = `if (coneCosine>.995) ${evenBeam}
	float off_=clamp((1.-angleCosine)/(1.-coneCosine),0.,1.); return .80*exp(-9.*off_)+.20*exp(-2.6*off_)*(1.-smoothstep(.62,1.,off_));`, { lights_pars_begin } = ShaderChunk;
if (!lights_pars_begin.includes(evenBeam)) throw new Error('three.js forms the beam of a lamp in another way than archive-shine.mjs knows');

// --- Surfaces that shine ---------------------------------------------------------------------------------------------------------------------------
// The light of a surface is the sum over its edges (Lambert 1760). Its length says how much of the sky the surface covers, and its direction from where the light comes on the whole. Below the horizon of a place it is taken as that of a ball (Heitz 2017).
const fromSurfaces = `
  uniform vec3 cornersOf[${4*surfaces}], shineOf[${surfaces}], growsOf[${surfaces}]; uniform float onPeople[${surfaces}];
  vec3 edgeOf(vec3 a,vec3 b) { float x=dot(a,b), y=abs(x), v=(.8543985+(.4965155+.0145206*y)*y)/(3.4175940+(4.1616724+y)*y); return cross(a,b)*(x>0.?v:.5*inversesqrt(max(1.-x*x,1e-7))-v); }
  void shineOn(int n,vec3 p,vec3 normal,vec3 view,PhysicalMaterial stuff,inout ReflectedLight light) {
    vec3 shine=shineOf[n]; if (max(shine.r,max(shine.g,shine.b))<1e-4) return;
    vec3 a=cornersOf[4*n]-p, b=cornersOf[4*n+1]-p, c=cornersOf[4*n+2]-p, d=cornersOf[4*n+3]-p;
    if (dot(cross(b-a,d-a),a)<0.) return;
    shine*=mix(1.,growsOf[n].z,smoothstep(growsOf[n].x,growsOf[n].y,.25*length(a+b+c+d)));
    a=normalize(a); b=normalize(b); c=normalize(c); d=normalize(d);
    vec3 whole=edgeOf(a,b)+edgeOf(b,c)+edgeOf(c,d)+edgeOf(d,a); float covers=length(whole), leans=dot(whole,normal), here=max((covers*covers+leans)/(covers+1.),0.);
    vec3 way=whole/max(covers,1e-5); shine*=OWN_SHADE(p,way,covers)*ON_THEM(n);
    light.directDiffuse+=shine*stuff.diffuseColor*here; PhysicalMaterial wide=stuff; wide.roughness=min(1.,sqrt(stuff.roughness*stuff.roughness+covers*.6));
    light.directSpecular+=GLEAM_ON_THEM*shine*PI*covers*saturate(dot(normal,way))*BRDF_GGX(way,view,normal,wide);
  }`;

/**
 * The two stand near us, and our eyes look at them: some lights count more or less on them than on the hall, see `surfacesAt`. The hall does not take that. On their rings and buckles such a light would leave hard bright points, so these gleam less. Suits and helmets are known by the light that their lamps throw back on them.
 */
const onThem = shader => { const person = shader.includes('uniform vec3 thrownBack') || shader.includes(', thrownBack;'); return `#define ON_THEM(n) ${person ? 'onPeople[n]' : '1.'}\n#define STAR_ON_THEM ${person ? 'starOnPeople' : '1.'}\n#define LAMPS_ON_THEM ${person ? 'lampsOnPeople' : '1.'}\n#define GLEAM_ON_THEM ${person ? '.35' : '1.'}\nuniform float starOnPeople, lampsOnPeople;`; };
/** Surfaces throw no shadow. A material that knows what stands around it may say in a function `float ownShade(vec3 at,vec3 way,float covers)` how much of such a light gets to a place. */
const ownShade = shader => `#define OWN_SHADE(at,way,covers) ${shader.includes('float ownShade(') ? 'ownShade(at,way,covers)' : '1.'}`;

const taught = new WeakSet();
/**
 * So many pictures of its own a material may name. A shader reads sixteen in all, and the soft shadows need two. The cast bronze of the hall names the most, fourteen, and reads ten of them, so with the shadows and three.js's own table it has exactly sixteen.
 * Whoever names more keeps three.js's shadows.
 */
const room = 14;
const picturesOf = (material, uniforms) => ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'lightMap'].filter(name => material[name]).length+Object.entries(uniforms).filter(([name, one]) => !(name in material) && one?.value?.isTexture).length;
/** Lets a MATERIAL of three.js's standard kind take the light in this way. Others are left as they are. */
export function takesLight(material) {
  if (!material.isMeshStandardMaterial || taught.has(material)) return;
  taught.add(material);
  const own = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => 'soft light '+key();
  material.onBeforeCompile = (shader, renderer) => {
    own?.call(material, shader, renderer);
    // What the hall is made of far away has a short list of lights of its own, and says so. It takes the surfaces, but no soft shadows.
    const afar = shader.fragmentShader.includes('// SHINING SURFACES FROM AFAR'), soft = !afar && picturesOf(material, shader.uniforms) <= room;
    Object.assign(shader.uniforms, shared);
    const whom = onThem(shader.fragmentShader);
    // Suits and bronze bring three.js's lines about the lights along in a form of their own, so they are looked for and not only their name.
    const lights = '#include <lights_fragment_begin>', pars = '#include <shadowmap_pars_fragment>', has = afar || shader.fragmentShader.includes(lights) || shader.fragmentShader.includes(oldShadow);
    shader.fragmentShader = shader.fragmentShader
      .replace(lights, ShaderChunk.lights_fragment_begin)
      .replace('#include <lights_pars_begin>', lights_pars_begin.replace(evenBeam, realBeam))
      .replace(oldShadow, soft ? `\n#if NUM_SPOT_LIGHT_SHADOWS == ${casting}\nasSoft( UNROLLED_LOOP_INDEX, ${oldShadow} )\n#else\n${oldShadow}\n#endif\n` : oldShadow)
      .replace(beforeLights, soft ? `\n#if NUM_SPOT_LIGHT_SHADOWS == ${casting}\nledSoft = passesTheLead( geometryPosition, geometryNormal );\n#endif\n${beforeLights}` : beforeLights)
      .replace(pars, soft ? `${pars}\n#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS == ${casting}\n${whom}\n${softShadow}\n#endif` : pars)
      .replace(/void\s+main\s*\(/, `${has ? `${soft ? '#ifndef ON_THEM\n'+whom+'\n#endif' : whom}\n${ownShade(shader.fragmentShader)}\n${fromSurfaces}` : ''}\nvoid main(`)
      .replace('#include <lights_fragment_end>', `${has ? Array.from({ length:surfaces }, (_, n) => `shineOn(${n},geometryPosition,geometryNormal,geometryViewDir,material,reflectedLight);`).join('\n') : ''}\n#include <lights_fragment_end>`);
  };
  material.needsUpdate = true;
}

/** From all points of a shadow's picture that lie in one of the small one that which is nearest to the light. */
const nearestOf = `
  out vec4 nearest; uniform highp sampler2D shadow;
  void main() {
    ivec2 whole=textureSize(shadow,0), from=ivec2(gl_FragCoord.xy)*whole/${small}, to=max((ivec2(gl_FragCoord.xy)+1)*whole/${small},from+1); float near=1.;
    for (int y=from.y;y<to.y;y++) for (int x=from.x;x<to.x;x++) near=min(near,texelFetch(shadow,ivec2(x,y),0).r);
    nearest=vec4(near,0.,0.,1.);
  }`;
/**
 * A coarse picture for each light: which is the nearest thing whose border could be wide enough to reach a place there? First the nearest of every square, in metres, and then it goes as far to the sides, and after that up and down, as its border can.
 */
const squares = `
  out vec4 nearestHere; uniform highp sampler2DArray from; uniform int layer; uniform vec4 emitter;
  void main() {
    ivec2 p=ivec2(gl_FragCoord.xy)*${small/coarse}; float near=1.;
    for (int i=0;i<${(small/coarse)**2};i++) near=min(near,texelFetch(from,ivec3(p+ivec2(i%${small/coarse},i/${small/coarse}),layer),0).r);
    nearestHere=vec4(emitter.y*emitter.x/(emitter.y-near*(emitter.y-emitter.x)),0.,0.,1.);
  }`, goesTo = `
  out vec4 nearestHere; uniform highp sampler2DArray from; uniform int layer; uniform vec4 emitter; uniform ivec2 along;
  void main() {
    ivec2 p=ivec2(gl_FragCoord.xy); float near=emitter.y;
    for (int i=-24;i<=24;i++) { float at=texelFetch(from,ivec3(clamp(p+i*along,ivec2(0),ivec2(${coarse-1})),layer),0).r; if (abs(float(i))<=1.5+${coarse}.*.5*emitter.z/emitter.w*(1./at-1./emitter.y)) near=min(near,at); }
    nearestHere=vec4(near,0.,0.,1.);
  }`;
const paper = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
/** LIGHTS are the lights with shadows, in the order in which they are in the scene, each with the RADIUS in metres of what shines in it. */
export function createShine(renderer, lights) {
  const layers = size => new T.WebGLArrayRenderTarget(size, size, casting, { type:T.FloatType, format:T.RedFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter, depthBuffer:false }), nearest = layers(small), [reaching, between] = [layers(coarse), layers(coarse)];
  const painter = (fragmentShader, inputs) => Object.assign(new T.Mesh(paper, new T.ShaderMaterial({ uniforms:Object.fromEntries(Object.entries(inputs).map(([name, value]) => [name, { value }])), vertexShader:'void main() { gl_Position=vec4(position.xy,0.,1.); }', fragmentShader, glslVersion:T.GLSL3, depthTest:false, depthWrite:false, blending:T.NoBlending })), { frustumCulled:false });
  const asked = { from:null, layer:0, emitter:null }, smaller = painter(nearestOf, { shadow:null }), nearestSquare = painter(squares, asked), spread = painter(goesTo, { ...asked, along:null });
  shared.nearest.value = nearest.texture;
  shared.reaching.value = reaching.texture;
  const sideways = new T.Vector2(1, 0), upAndDown = new T.Vector2(0, 1), { shadowMap } = renderer, drawShadows = shadowMap.render;
  // three.js draws the shadows at the beginning of a picture, before it clears it. Their small pictures have to be made right after that: once anything of the large one is there, the card would have to carry all of it away and back.
  shadowMap.render = function render(shining, ...others) {
    const draws = shadowMap.enabled && (shadowMap.autoUpdate || shadowMap.needsUpdate) && shining.includes(lights[0].light);
    drawShadows.call(shadowMap, shining, ...others);
    if (draws) makeSmaller();
  };
  function makeSmaller() {
    const gl = renderer.getContext(), before = renderer.getRenderTarget();
    lights.forEach(({ light, radius }, n) => {
      const { shadow } = light, picture = shadow.map?.depthTexture;
      shared.emitters.value[n].set(shadow.camera.near, shadow.camera.far, radius, Math.tan(shadow.camera.fov*Math.PI/360));
      if (!picture || !(light.intensity > 0)) return;
      // The card compares with this picture whenever one asks it something. To see its numbers themselves one has to switch that off, and the smoothing with it.
      const asNumbers = numbers => {
        renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(picture).__webglTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, numbers ? gl.NONE : gl.COMPARE_REF_TO_TEXTURE);
        for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, numbers ? gl.NEAREST : gl.LINEAR);
      };
      const paint = (what, into, inputs) => {
        for (const [name, value] of Object.entries(inputs)) what.material.uniforms[name].value = value;
        renderer.setRenderTarget(into, n);
        renderer.render(what, eye);
      };
      asNumbers(true);
      paint(smaller, nearest, { shadow:picture });
      asNumbers(false);
      const same = { layer:n, emitter:shared.emitters.value[n] };
      paint(nearestSquare, reaching, { ...same, from:nearest.texture });
      paint(spread, between, { ...same, from:reaching.texture, along:sideways });
      paint(spread, reaching, { ...same, from:between.texture, along:upAndDown });
    });
    renderer.setRenderTarget(before);
  }
  return {
    /** Which surfaces shine: each { corners, colour, grows } with its corners in three.js, against the clock for whoever stands before it, and from which distance to which, in metres, our eyes find so many times as much in its light, and ONPEOPLE how many times as much of it the two get; which of the lights LEADS, by its number; and how much of the STAR and of the LAMPS the two get. To be called when the CAMERA stands where it will be. */
    show(shining, leads, { star, lamps }, camera) {
      shared.leads.value = leads;
      shared.starOnPeople.value = star;
      shared.lampsOnPeople.value = lamps;
      for (let n = shining.length; n < surfaces; n++) shared.shineOf.value[n].set(0);
      shining.forEach(({ corners, colour, grows = [0, 1, 1], onPeople = 1 }, n) => {
        shared.onPeople.value[n] = onPeople;
        corners.forEach((corner, i) => shared.cornersOf.value[4*n+i].copy(corner).applyMatrix4(camera.matrixWorldInverse));
        shared.shineOf.value[n].copy(colour);
        shared.growsOf.value[n].set(...grows);
      });
    },
    dispose() {
      shadowMap.render = drawShadows;
      for (const thing of [nearest, reaching, between, ...[smaller, nearestSquare, spread].map(({ material }) => material)]) thing.dispose();
    },
  };
}
