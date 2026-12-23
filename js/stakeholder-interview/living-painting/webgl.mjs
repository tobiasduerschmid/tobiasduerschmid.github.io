const programs = new WeakMap();

/**
 * Start compiling one shader pair. The driver does that in the background where it can, so nothing waits here.
 * The first look at `uniforms` does wait, and throws if the shaders turn out wrong.
 */
export function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!programs.has(gl)) programs.set(gl, []);
  programs.get(gl).push(program);
  let uniforms;
  return {
    program,
    get uniforms() {
      uniforms ??= readUniforms(gl, program, shaders);
      return uniforms;
    },
  };
}

function readUniforms(gl, program, shaders) {
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  const problem = linked ? '' : [gl.getProgramInfoLog(program), ...shaders.map(shader => gl.getShaderInfoLog(shader))].join('\n');
  for (const shader of shaders) gl.deleteShader(shader);
  if (!linked) throw new Error(`A living painting shader did not link: ${problem}`);
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const {name} = gl.getActiveUniform(program, i);
    uniforms[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
  }
  return uniforms;
}

/** Settles once every program can be used without holding up the page. */
export async function programsReady(gl) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (!parallel) return;
  const waiting = () => programs.get(gl)?.some(program =>
    gl.isProgram(program) && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR));
  while (waiting()) await new Promise(resolve => { setTimeout(resolve, 8); });
}

/**
 * Upload an image. Mipmaps keep a painting crisp when it is shown smaller than it was painted.
 * `touchUp` may still draw into the full-size texture before the smaller copies are made.
 */
export function createTexture(gl, image, {mipmaps = false, repeat = false, maxLod, touchUp} = {}) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  if (touchUp) {
    touchUp(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mipmaps) {
    gl.generateMipmap(gl.TEXTURE_2D);
    // An atlas may only be reduced while its margins last.
    if (maxLod !== undefined) gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, maxLod);
    const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  return texture;
}

/** Vertex data in one interleaved buffer: `layout` lists the size of each attribute in order. */
export function createMesh(gl, layout, indices) {
  const array = gl.createVertexArray();
  const vertices = gl.createBuffer();
  const elements = gl.createBuffer();
  const stride = layout.reduce((sum, size) => sum + size, 0);
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  let offset = 0;
  layout.forEach((size, location) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4);
    offset += size;
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    stride,
    update(data) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    },
    draw(first = 0, count = indices.length) {
      gl.bindVertexArray(array);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, first * 2);
      gl.bindVertexArray(null);
    },
  };
}

/** The stage binds the painting and a scene's images below this texture unit. From here on units belong to the scene. */
export const OWN_UNIT = 14;

/**
 * An off-screen picture of one box of the painting (left, top, right, bottom), to draw into and read from later.
 * `draw(paint)` calls `paint(frame)` with this picture in place of the canvas; the frame fits `bind`, like the
 * stage's own. The caller restores the viewport for whatever comes next. A floating-point `format` throws where
 * the browser cannot draw one, so the visitor keeps the still.
 */
export function createPicture(gl, {box: [left, top, right, bottom], width, height, format = gl.RGBA8, mipmaps = false}) {
  if ([gl.R16F, gl.RG16F, gl.RGBA16F].includes(format)
      && !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
    throw new Error('This browser cannot draw into a floating-point picture.');
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, mipmaps ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1, format, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const [wide, high] = [right - left, bottom - top];
  // Rows run downwards here too, so `boxed(p, box)` finds the same place when the picture is read.
  const frame = {view: [2 / wide, 2 / high, -(right + left) / wide, -(bottom + top) / high], width, height, pixel: wide / width};
  return {
    texture,
    draw(paint) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.viewport(0, 0, width, height);
      paint(frame);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!mipmaps) return;
      gl.activeTexture(gl.TEXTURE0 + OWN_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
  };
}
