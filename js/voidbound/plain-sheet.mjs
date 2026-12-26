// A sheet with one sample in every pixel, for a pass that fills the whole picture and has no edges. On a sheet with four
// samples such a pass can take several times as long, for the same picture.
const layShader = `#version 300 es
precision highp float;
out vec4 color;
uniform sampler2D drawn;
void main() { color = texelFetch(drawn,ivec2(gl_FragCoord.xy),0); }`;
// Painters keep their textures on the units before this one.
const unit = 15;

export function createPlainSheet(gl, compile) {
  const pass = compile(gl, layShader);
  let made;

  function frame() {
    const { drawingBufferWidth:width, drawingBufferHeight:height } = gl;
    if (made?.width === width && made.height === height) return made.buffer;
    release();
    made = { width, height, buffer:gl.createFramebuffer(), image:gl.createTexture() };
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D, made.image);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    const before = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.image, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, before);
    return made.buffer;
  }
  /** Hands the sheet to another PASS, as its picture NAME, if need be ON another unit. */
  function show({ program, uniforms }, name, on = unit) {
    gl.activeTexture(gl.TEXTURE0+on);
    gl.bindTexture(gl.TEXTURE_2D, made.image);
    gl.uniform1i(uniforms[name] ??= gl.getUniformLocation(program, name), on);
    gl.activeTexture(gl.TEXTURE0);
  }
  /** Lays the sheet over the whole target that is bound, as DEEP as it says: 0 is nearest and 1 farthest. */
  function lay(deep = 0) {
    gl.depthRange(deep, deep);
    gl.useProgram(pass.program);
    show(pass, 'drawn');
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.depthRange(0, 1);
  }
  /** RUN paints on the sheet, for `lay` to use later. */
  function paint(run) {
    const buffer = frame(), target = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    run();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  }
  /** RUN fills the sheet, which then lies on the target that was bound before. */
  function fill(run) {
    paint(run);
    lay();
  }
  /** Gives its memory back. The next picture makes it anew. */
  function release() {
    if (!made) return;
    gl.deleteFramebuffer(made.buffer);
    gl.deleteTexture(made.image);
    made = undefined;
  }
  return { frame, paint, show, lay, fill, release };
}
