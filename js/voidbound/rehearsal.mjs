// Many drivers finish a program only when it draws for the first time, which can
// take a second for a long one. Here each draws a triangle that nobody sees.

const atOnce = 3;

function sheet(gl, samples) {
  const target = gl.createFramebuffer(), parts = [];
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  for (const [format, attachment] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
    const part = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, part);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, 4, 4);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, part);
    parts.push(part);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { target, release() { gl.deleteFramebuffer(target); parts.forEach(part => gl.deleteRenderbuffer(part)); } };
}

// Two kinds of picture must not lie in the same unit, or the card draws nothing.
// Answers how to put the units back.
function separateSamplers(gl, program) {
  const kinds = new Map([[gl.SAMPLER_2D, 0]]), before = [];
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name, type } = gl.getActiveUniform(program, i);
    if (![gl.SAMPLER_2D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_CUBE, gl.SAMPLER_3D].includes(type)) continue;
    if (!kinds.has(type)) kinds.set(type, 8+kinds.size);
    const place = gl.getUniformLocation(program, name);
    before.push([place, gl.getUniform(program, place)]);
    gl.uniform1i(place, kinds.get(type));
  }
  return () => before.forEach(([place, unit]) => gl.uniform1i(place, unit));
}

/** Lets each of the `programs` draw once, off screen and in the picture's own format. `next` waits between them and answers whether to go on. */
export async function rehearse(gl, programs, next) {
  const sheets = [0, gl.getParameter(gl.SAMPLES)].map(samples => sheet(gl, samples));
  const empty = gl.createVertexArray();
  try {
    let turn = 0;
    for (const program of programs) {
      if (turn++%atOnce === 0 && !await next()) return;
      gl.useProgram(program);
      gl.bindVertexArray(empty);
      const restore = separateSamplers(gl, program);
      gl.viewport(0, 0, 4, 4);
      for (const { target } of sheets) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
      restore();
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }
  } finally {
    sheets.forEach(({ release }) => release());
    gl.deleteVertexArray(empty);
  }
}
