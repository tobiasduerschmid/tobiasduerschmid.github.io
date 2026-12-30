// What the painter of the glass archive draws on, and with: values that go to a program by their names, sheets for shadows, a layer with smooth edges that can lie over other pictures, and a surface on the graphics card.
import { numbersOfAVertex } from './glass-suit-surface.mjs';

/** use(pass, values) binds a program and gives it numbers and vectors by name, and also MATRICES, TEXTURES, LISTS of vectors of three, QUADS of four, and the WHOLE of a figure. */
export function createPens(gl) {
  const places = new WeakMap();
  const where = (program, name) => {
    if (!places.has(program)) places.set(program, new Map());
    const known = places.get(program);
    if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
    return known.get(name);
  };
  return function use({ program }, { matrices = {}, textures = {}, lists = {}, quads = {}, whole = {}, ...numbers }) {
    gl.useProgram(program);
    for (const [name, value] of Object.entries(numbers)) {
      const list = Array.isArray(value) ? value : [value];
      gl[`uniform${list.length}f`](where(program, name), ...list);
    }
    for (const [name, value] of Object.entries(matrices)) gl.uniformMatrix3fv(where(program, name), false, value);
    for (const [name, value] of Object.entries(lists)) gl.uniform3fv(where(program, name), value);
    for (const [name, value] of Object.entries(quads)) gl.uniform4fv(where(program, name), value);
    for (const [name, [kind, value]] of Object.entries(whole)) kind === 'bones' ? gl.uniformMatrix4x3fv(where(program, name), false, value) : gl.uniform3fv(where(program, name), value);
    Object.entries(textures).forEach(([name, texture], unit) => {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(where(program, name), unit);
    });
    gl.activeTexture(gl.TEXTURE0);
  };
}

/** A sheet for shadows, of a FORMAT, that other passes read as a texture. */
export function shadowSheet(gl, format, size, attachment) {
  const image = gl.createTexture(), buffer = gl.createFramebuffer(), deep = attachment === gl.DEPTH_ATTACHMENT;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texStorage2D(gl.TEXTURE_2D, deep ? 1 : 1+Math.log2(size), format, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, deep ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  if (deep) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, image, 0);
  if (deep) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return {
    image,
    paint(run) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.viewport(0, 0, size, size);
      run();
      if (deep) return;
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    release() {
      gl.deleteTexture(image);
      gl.deleteFramebuffer(buffer);
    },
  };
}

const layShader = `#version 300 es
precision highp float;
uniform sampler2D layer;
out vec4 color;
void main() { color=texelFetch(layer,ivec2(gl_FragCoord.xy),0); }`, layVertex = `#version 300 es
void main() { gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0.,1.); }`;
/** A picture with smooth edges and with alpha. Its colours are already multiplied with it. It is made anew when the picture changes its size. */
export function createLayer(gl, compile) {
  const pass = compile(gl, layShader, layVertex);
  let made;
  function make(width, height) {
    forget();
    // In a very fine picture two are enough for a smooth edge.
    const samples = Math.min(width > 2500 ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES)), part = format => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      return buffer;
    };
    made = { width, height, image:gl.createTexture(), sampled:gl.createFramebuffer(), together:gl.createFramebuffer(), colour:part(gl.RGBA8), depth:part(gl.DEPTH_COMPONENT24) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.sampled);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, made.colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, made.depth);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, made.image);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.together);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.image, 0);
  }
  function forget() {
    if (!made) return;
    for (const buffer of [made.colour, made.depth]) gl.deleteRenderbuffer(buffer);
    for (const buffer of [made.sampled, made.together]) gl.deleteFramebuffer(buffer);
    gl.deleteTexture(made.image);
    made = undefined;
  }
  return {
    /** RUN draws on it, and only in the BOX [x, y, wide, high] if there is one: what lies outside of it is left as it was. Answers with it as a texture. */
    paint(width, height, run, box = [0, 0, width, height]) {
      if (made?.width !== width || made.height !== height) make(width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, made.sampled);
      gl.viewport(0, 0, width, height);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(...box);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.clearColor(0, 0, 0, 1);
      run();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, made.sampled);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, made.together);
      const [x, y, wide, high] = box;
      gl.blitFramebuffer(x, y, x+wide, y+high, x, y, x+wide, y+high, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.SCISSOR_TEST);
      // Nobody reads the samples again.
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      return made.image;
    },
    /** Lays such a texture over the picture, which has the same size, in the same BOX. */
    lay(texture, box) {
      gl.useProgram(pass.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (box) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(...box);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ZERO);
    },
    release() {
      forget();
      gl.deleteProgram(pass.program);
    },
  };
}

/** Hands a surface of a figure to the graphics card. */
export function uploadFigure(gl, { vertices, weaves }) {
  const sheet = gl.createVertexArray(), buffers = [gl.createBuffer(), gl.createBuffer()], begins = weaves.map((_, k) => weaves.slice(0, k).reduce((sum, list) => sum+list.length, 0)), all = new Uint32Array(begins.at(-1)+weaves.at(-1).length);
  weaves.forEach((list, k) => all.set(list, begins[k]));
  gl.bindVertexArray(sheet);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const [i, [from, many]] of [[0, 3], [3, 3], [6, 4], [10, 3]].entries()) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, many, gl.FLOAT, false, 4*numbersOfAVertex, 4*from);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    /** FINE is 0 for near, 1 for a few steps away, and 2 for a shadow or a mirror. */
    draw(fine = 0) {
      gl.bindVertexArray(sheet);
      gl.drawElements(gl.TRIANGLES, weaves[fine].length, gl.UNSIGNED_INT, 4*begins[fine]);
      gl.bindVertexArray(null);
    },
    release() {
      gl.deleteVertexArray(sheet);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
    },
  };
}

/** Hands a thing of several PARTS to the graphics card, whose vertices have so MANY numbers for each input. */
export function uploadParts(gl, { vertices, indices, parts }, many, numbers) {
  const sheet = gl.createVertexArray(), buffers = [gl.createBuffer(), gl.createBuffer()], places = new Map();
  gl.bindVertexArray(sheet);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  let from = 0;
  for (const [i, wide] of many.entries()) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, wide, gl.FLOAT, false, 4*numbers, 4*from);
    from += wide;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const placeOf = program => { if (!places.has(program)) places.set(program, gl.getUniformLocation(program, 'stands')); return places.get(program); };
  return {
    /** Draws one PART where it STANDS, with a program that is in use. */
    draw({ program }, part, stands) {
      gl.uniformMatrix4x3fv(placeOf(program), false, stands);
      gl.bindVertexArray(sheet);
      gl.drawElements(gl.TRIANGLES, parts[part][1], gl.UNSIGNED_INT, 4*parts[part][0]);
      gl.bindVertexArray(null);
    },
    release() {
      gl.deleteVertexArray(sheet);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
    },
  };
}
