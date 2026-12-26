// A sheet with four samples in every pixel, for painters that draw the edges of solid things. The scenery itself has one,
// because most painters fill it as a whole, and four would take many cards twice as long for the same picture.
import { createPlainSheet } from './plain-sheet.mjs';

export function createSampledSheet(gl, compile) {
  const plain = createPlainSheet(gl, compile), samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  let made;

  function make(width, height) {
    release();
    const part = format => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      return buffer;
    };
    made = { width, height, sampled:gl.createFramebuffer(), colour:part(gl.RGBA8), depth:part(gl.DEPTH_COMPONENT24) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.sampled);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, made.colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, made.depth);
  }

  /** RUN draws a whole picture on the sheet, which then lies on the canvas, or in its lower left corner if it shall only be WIDE pixels wide. */
  function fill(run, wide) {
    const all = gl.drawingBufferWidth;
    if (!wide || wide >= all) return onSheet(run);
    // The painters ask the canvas how large it is. For so long it gives the size of the picture.
    for (const [name, value] of [['drawingBufferWidth', wide], ['drawingBufferHeight', Math.round(wide*gl.drawingBufferHeight/all)]]) Object.defineProperty(gl, name, { value, configurable:true });
    try { onSheet(run); } finally { delete gl.drawingBufferWidth; delete gl.drawingBufferHeight; }
  }
  function onSheet(run) {
    const { drawingBufferWidth:width, drawingBufferHeight:height } = gl;
    if (made?.width !== width || made.height !== height) make(width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.sampled);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    run();
    for (const ability of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST]) gl.disable(ability);
    const together = plain.frame();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, made.sampled);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, together);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // Nobody reads the samples again.
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.bindVertexArray(null);
    plain.lay();
  }

  /** Gives its memory back. The next picture makes it anew. */
  function release() {
    plain.release();
    if (!made) return;
    for (const buffer of [made.colour, made.depth]) gl.deleteRenderbuffer(buffer);
    gl.deleteFramebuffer(made.sampled);
    made = undefined;
  }
  return { fill, release };
}
