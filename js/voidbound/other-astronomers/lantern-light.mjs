// The light in the room of the lantern. It never moves, so Blender has followed it beforehand (tools/models/lantern_light.py): one picture holds how much of the
// lamps (red), of the great glass (green) and of the water outside (blue) reaches every place. Here each of the three gets its colour and strength.
// What the metal mirrors comes from the same three, painted once from the middle of the room.
import { fileRoot } from './file-root.mjs';
import { opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';

const glsl = `
  uniform sampler2D lightPicture; uniform vec3 lightMost; uniform mat3 sources; uniform float fine;
  varying vec2 vLight; varying vec3 vPlace, vFacing; varying vec4 vMask;
  // From this place the round room looks different than from its middle, where it was painted.
  vec3 seenFrom(vec3 d) {
    float b=dot(vPlace,d), c=dot(vPlace,vPlace)-56.;
    return vPlace+d*(-b+sqrt(max(b*b-c,.01)));
  }
  // Strong light is gold, but what is left of it after a long way through the water is blue.
  vec3 carried(vec3 a) { vec3 c=sources*a; float l=dot(c,vec3(.3,.6,.1)); return mix(l*vec3(.30,.85,2.0),c,smoothstep(.004,.10,l)); }
  vec3 mirrored(vec3 d,float rough) { return textureCubeUV(envMap,seenFrom(d),rough).rgb; }
`;

const lighting = (baked, takes) => `
  vec3 geometryPosition=-vViewPosition, geometryNormal=normal, geometryViewDir=normalize(vViewPosition), geometryClearcoatNormal=vec3(0.);
  {
    vec3 plain=normalize(vFacing)*(gl_FrontFacing?1.:-1.), towards=transformDirectionByInverseViewMatrix(normal,viewMatrix);
    vec3 open=mirrored(plain,1.)+.0004;
    ${baked ? `vec3 arrives=texture2D(lightPicture,vLight).rgb; arrives*=arrives*lightMost;
    // On the right the lamps are turned down, so that the sea can give the metal there its cool light.
    arrives.r*=mix(1.,.38,smoothstep(-.5,4.,vPlace.x));` : `vec3 arrives=open*${takes.toFixed(2)};`}
    // The relief of the surface turns it to or from the light. How much, one can read from the surroundings.
    vec3 falls=arrives;
    if (fine>.5) falls*=clamp((mirrored(towards,1.)+.0004)/open,.25,2.6);
    reflectedLight.indirectDiffuse+=carried(falls)*material.diffuseContribution;
    vec3 back=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,normal),viewMatrix);
    vec3 shine=mirrored(back,material.roughness)*clamp(arrives/open*1.25,0.,1.4);
    RE_IndirectSpecular(carried(shine),vec3(0.),vec3(0.),geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  }`;

/** Puts MATERIAL into the light of the room. What is not BAKED gets the mean light of the room, as much of it as TAKES says. SKIN is GLSL that may change diffuseColor, roughnessFactor, metalnessFactor and totalEmissiveRadiance. */
export function inRoom(material, light, { baked = true, takes = .7, skin = '', uniforms = {} } = {}) {
  const before = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'lantern ' + baked + takes + skin;
  material.envMap = light.mirror;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, light.uniforms, uniforms);
    shader.vertexShader = 'attribute vec2 uv1; attribute vec4 mask; varying vec2 vLight; varying vec3 vPlace, vFacing; varying vec4 vMask;\n' + shader.vertexShader.replace('#include <fog_vertex>', `
      #include <fog_vertex>
      vLight=uv1; vMask=mask; vec4 stands=vec4(transformed,1.); vec3 faces=objectNormal;
      #ifdef USE_INSTANCING
        stands=instanceMatrix*stands; faces=mat3(instanceMatrix)*faces;
      #endif
      vPlace=(modelMatrix*stands).xyz; vFacing=mat3(modelMatrix)*faces;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + glsl + Object.keys(uniforms).map(name => `uniform sampler2D ${name};`).join(' '))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n{' + skin + '}')
      .replace('#include <lights_fragment_begin>', lighting(baked, takes)).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '');
  };
  return material;
}

/** Multiplies the three sources of a painted surrounding with their colours, so that materials that know nothing of this room can use it, too. */
function tinter(renderer, mirror, uniforms) {
  const { width, height } = mirror.image, target = new T.WebGLRenderTarget(width, height, { type:T.HalfFloatType, depthBuffer:false, magFilter:T.LinearFilter, minFilter:T.LinearFilter });
  Object.assign(target.texture, { mapping:mirror.mapping, generateMipmaps:false, name:'the room of the lantern' });
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms:{ mirror:{ value:mirror }, sources:uniforms.sources }, depthTest:false, depthWrite:false,
    vertexShader:'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 at; uniform sampler2D mirror; uniform mat3 sources; void main(){gl_FragColor=vec4(sources*texture2D(mirror,at).rgb,1.);}',
  }));
  const eye = new T.Camera(), last = new T.Matrix3().multiplyScalar(0);
  return { target, draw() {
    if (last.equals(uniforms.sources.value)) return;
    last.copy(uniforms.sources.value);
    const drawing = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(sheet, eye); renderer.setRenderTarget(drawing);
  }, dispose() { target.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); } };
}

/** The room as its three sources see it: red the lamps, green the great glass, blue the water. */
function painted(renderer, pieces, uniforms, eye) {
  const scene = new T.Scene(), made = [];
  scene.background = new T.Color(0, 0, .5);
  for (const { mesh, own = [0, 0, 0], tone = .2 } of pieces) {
    const dull = new T.ShaderMaterial({ side:T.DoubleSide, uniforms:{ ...uniforms, own:{ value:new T.Vector3(...own) }, tone:{ value:mesh.geometry.attributes.uv1 ? tone : 0 } },
      vertexShader:'attribute vec2 uv1; varying vec2 v; void main(){v=uv1;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform sampler2D lightPicture; uniform vec3 lightMost,own; uniform float tone; varying vec2 v; void main(){vec3 l=texture2D(lightPicture,v).rgb; gl_FragColor=vec4(own+l*l*lightMost*tone,1.);}' });
    const copy = new T.Mesh(mesh.geometry, dull);
    mesh.updateWorldMatrix(true, false); copy.matrixAutoUpdate = false; copy.matrix.copy(mesh.matrixWorld); scene.add(copy); made.push(dull);
  }
  const painter = new T.PMREMGenerator(renderer), result = painter.fromScene(scene, 0, .05, 40, { size:opticsSize(256,512), position:eye });
  painter.dispose(); made.forEach(material => material.dispose());
  return result;
}

export async function roomLight() {
  const [map, { most }] = await Promise.all([picture('lantern-glow'), fetch((fileRoot + 'textures/lantern-glow.json')).then(answer => answer.json())]);
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping; map.anisotropy = 4;
  const uniforms = { lightPicture:{ value:map }, lightMost:{ value:new T.Vector3(...most) }, sources:{ value:new T.Matrix3() }, fine:{ value:1 } };
  let tint, original;
  const light = {
    uniforms, mirror:null,
    /** PIECES: { mesh, own:[lamps, glass, water] that it sends out itself, tone } */
    paint(renderer, pieces, eye = new T.Vector3(0, 0, .6)) {
      original = painted(renderer, pieces, uniforms, eye); light.mirror = original.texture; tint = tinter(renderer, original.texture, uniforms); return tint.target.texture;
    },
    /** Colours of the lamps, of the great glass and of the water outside, for the picture that comes next. */
    set(lamps, glass, water) { uniforms.sources.value.set(lamps.r, glass.r, water.r, lamps.g, glass.g, water.g, lamps.b, glass.b, water.b); tint?.draw(); },
    dispose() { original?.dispose(); tint?.dispose(); },
  };
  return light;
}
