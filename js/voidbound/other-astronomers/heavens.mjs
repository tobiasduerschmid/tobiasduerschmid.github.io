// The night sky of our clips: the Milky Way of "Two Skies" with its more than a million stars, for any scene.
// The engine paints it once for each graphics card, and everybody who asks for it gets the same painting.
//
//   const sky = heavens({ renderer, turn, brightness });    an object for the scene, infinitely far away and drawn behind everything
//   await sky.ready;                                        with the RENDERER that every set factory is given, it is painted in small steps.
//                                                           Without a renderer the first picture that shows the sky waits for the painting.
//   sky.turn.setFromEuler(…); sky.brightness = .6;          both may change with the time of the film
//   sky.dispose();
//
// Without a turn, a camera that looks along -z sees the horizon of the approved picture in its middle, with the Milky Way rising out of it
// a little to the right. TURN is a quaternion that moves the whole sky. It is painted
// everywhere, but only 45 degrees to each side of that view, above and below, are free of repetitions: turn the sky so that the camera looks there.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { nextPicture as breath } from './light-prepare.mjs';
import { compile } from '../shader-program.mjs';
import { filmCurve } from './light-curve.mjs';
import { sharedHeavens, skyShader, wholeSkyShader } from '../two-skies-heavens.mjs';


/** Lets WORK use the bare card and then puts back what Three.js believes about it. */
export function onBareCard(renderer, work) {
  const target = renderer.getRenderTarget(), side = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
  renderer.resetState();
  try { return work(renderer.getContext()); }
  finally {
    renderer.resetState();
    renderer.setRenderTarget(target, side, level);
  }
}

/** The pictures of the painting as textures for Three.js, by the names that the engine's shaders use. */
function painting(renderer) {
  const maps = Object.fromEntries(['sky','dome','under'].map(name => [name, new T.ExternalTexture()]));
  const shared = onBareCard(renderer, gl => {
    const format = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA8;
    return sharedHeavens(gl, compile, format);
  });
  const steps = shared.paint();
  let done = false;
  return {
    maps,
    /** Goes on for so many milliseconds and says whether it is finished. */
    advance(patience) {
      if (done) return true;
      onBareCard(renderer, () => {
        for (const until = performance.now()+patience; !done && performance.now() < until;) done = steps.next().done;
      });
      if (done) hand();
      return done;
    },
    release: () => onBareCard(renderer, shared.release),
  };
  /** The engine gives its pictures to a pass by binding them. A pass that only listens learns which ones they are. */
  function hand() {
    onBareCard(renderer, gl => {
      const pass = { program:null, uniforms:{ sky:'sky', dome:'dome', under:'under', eyes:null, detail:null } }, bound = {};
      const { uniform1i, uniform1f } = gl;
      gl.uniform1i = name => { bound[name] = gl.getParameter(gl.TEXTURE_BINDING_2D); };
      gl.uniform1f = () => {};
      try { shared.give(pass, 1600, 1); }
      finally { gl.uniform1i = uniform1i; gl.uniform1f = uniform1f; }
      for (const [name, map] of Object.entries(maps)) map.sourceTexture = bound[name];
    });
  }
}

export function heavens({ renderer, turn = new T.Quaternion(), brightness = 1 } = {}) {
  const uniforms = {
    sky:{value:null}, dome:{value:null}, under:{value:null}, eyes:{value:1}, detail:{value:0}, behind:{value:3.34},
    gain:{value:brightness}, toSky:{value:new T.Matrix3()}, lens:{value:new T.Vector4()},
  };
  const material = new T.ShaderMaterial({
    uniforms, depthWrite:false, glslVersion:T.GLSL3,
    vertexShader:`
      uniform mat3 toSky;
      uniform vec4 lens;
      out vec3 way;
      void main(){
        way=toSky*vec3(position.xy*lens.xy+lens.zw,-1.);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      in vec3 way;
      out vec4 color;
      uniform float gain;
      ${skyShader}
      ${wholeSkyShader}
      ${filmCurve}
      // Clip 2 develops its light into the values of a screen. Here it has to be light again, which our own lens develops
      // later. Then the sky looks as it was approved.
      void main(){
        vec3 screen=1.-exp(-1.15*skyAll(normalize(way),-.45));
        screen=mix(screen,screen*screen*(3.-2.*screen),.35);
        color=vec4(gain*undeveloped(pow(screen,vec3(2.2))),1.);
      }`,
  });
  const triangle = new T.BufferGeometry();
  triangle.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const mesh = new T.Mesh(triangle, material), size = new T.Vector4();
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.name = 'heavens';
  mesh.turn = turn.clone();
  let paint, gone = false;
  const paintOn = card => paint ??= painting(card);
  // The engine's sky counts forwards along +z. Seen along -z, ours is the same picture and not its mirror image.
  const forwards = new T.Matrix4().makeScale(1,1,-1), way = new T.Matrix4(), turned = new T.Matrix4();
  mesh.onBeforeRender = (drawing, _, camera) => {
    paintOn(drawing).advance(Infinity);
    for (const name of ['sky','dome','under']) uniforms[name].value = paint.maps[name];
    const lens = camera.projectionMatrix.elements;
    uniforms.lens.value.set(1/lens[0], 1/lens[5], lens[8]/lens[0], lens[9]/lens[5]);
    turned.makeRotationFromQuaternion(mesh.turn).transpose();
    uniforms.toSky.value.setFromMatrix4(way.extractRotation(camera.matrixWorld).premultiply(turned).premultiply(forwards));
    drawing.getCurrentViewport(size);
    // 2354 texels of the painting make one radian.
    uniforms.detail.value = Math.log2(4096/1.64*2/lens[0]/size.z);
    uniforms.gain.value = mesh.brightness;
    material.uniformsNeedUpdate = true;
  };
  async function prepare() {
    // A sky can finish loading after Skip has released this film's WebGL context.
    const gl = renderer.getContext();
    while (!gone && !gl.isContextLost() && !paintOn(renderer).advance(5)) await breath();
  }
  return Object.assign(mesh, {
    brightness,
    ready: renderer ? prepare() : Promise.resolve(),
    dispose() {
      gone = true;
      paint?.release();
      paint = undefined;
      triangle.dispose();
      material.dispose();
    },
  });
}
