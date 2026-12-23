import {throughCamera} from './camera.mjs';
import {retouchPainting} from './retouch.mjs';
import {PAINTING} from './shaders.mjs';
import {createTexture, programsReady} from './webgl.mjs';

/** How a cover-fitted painting maps to clip space for a canvas of this size. */
export function coverView(width, height, [focusX, focusY] = [.5, .5]) {
  const scale = Math.max(width / PAINTING[0], height / PAINTING[1]);
  const left = (width - PAINTING[0] * scale) * focusX;
  const top = (height - PAINTING[1] * scale) * focusY;
  return [2 * scale / width, -2 * scale / height, 2 * left / width - 1, 1 - 2 * top / height];
}

/** One WebGL picture: the painting, a scene's own images and `data`, and the code that moves them. */
export function createStage(canvas, painting, sceneModule, images, data = {}) {
  // Only a scene that draws solids needs smoothed polygon edges. On a huge canvas they cost more than they show.
  const antialias = Boolean(sceneModule.antialias) && canvas.width * canvas.height < 9e6;
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias, depth: false, stencil: false,
    // Without a real graphics processor the picture would stutter. The caller then keeps the still.
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) throw new Error('This browser cannot draw a living painting.');
  const names = Object.keys(sceneModule.images);
  const textures = names.map((name, i) => createTexture(gl, images[i], sceneModule.images[name]));
  let paintingTexture = createPainting(painting);

  /** The painting as every scene sees it: with its mistakes corrected, where a scene brings corrections. */
  function createPainting(image) {
    const {retouch} = sceneModule;
    return createTexture(gl, image, {mipmaps: true, touchUp: retouch && (texture =>
      retouchPainting(gl, texture, {width: image.naturalWidth ?? image.width, height: image.naturalHeight ?? image.height}, textures[names.indexOf('retouch')], retouch))});
  }

  /** Give a program the painting, the scene's images, the time, and the view. */
  function bind({uniforms}, frame, time) {
    gl.uniform4fv(uniforms.uView, frame.view);
    if (uniforms.uPixel) gl.uniform1f(uniforms.uPixel, frame.pixel);
    if (uniforms.uTime) gl.uniform1f(uniforms.uTime, time);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, paintingTexture);
    if (uniforms.uPainting) gl.uniform1i(uniforms.uPainting, 0);
    names.forEach((name, i) => {
      const uniform = uniforms[`u${name[0].toUpperCase()}${name.slice(1)}`];
      if (!uniform) return;
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.uniform1i(uniform, 1 + i);
    });
  }

  const scene = sceneModule.createScene(gl, {bind, data});
  return {
    gl,
    /** Settles once the first frame can be drawn without a stall. */
    ready: () => programsReady(gl),
    /** `pose` is where the camera stands, if the picture has to draw its move. `story` is the time that people act by. */
    draw(time, focus, pose, story = time) {
      const {width, height} = canvas;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      const still = coverView(width, height, focus);
      const view = pose ? throughCamera(still, pose, canvas.clientWidth, canvas.clientHeight) : still;
      scene.draw(time, {view, width, height, story, pixel: 2 / (view[0] * width)});
    },
    /** A larger copy of the same painting arrived. */
    usePainting(image) {
      gl.deleteTexture(paintingTexture);
      paintingTexture = createPainting(image);
    },
    release() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
