// Hardware multisampling only shades each triangle once per pixel. Shade
// the Wanderer at twice the density along both axes, including its material
// and shadow lookups. The sky and optical effects stay at display density.
const resolve = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;
uniform highp sampler2D light;

void main() {
  vec2 pixel = 1./vec2(textureSize(frame,0));
  // Ignore the one-pixel guard around each tile, but include it in the
  // reconstruction filter so the join has exactly the same footprint.
  vec2 p = uv + (1.-2.*uv)*pixel;
  // Follow the actual screen footprint at both sampling rates.
  vec2 d = .5*fwidth(p)-.28*pixel;
  vec2 e = vec2(d.x,-d.y);
  color = .25*(texture(frame,p+d)+texture(frame,p-d)+texture(frame,p+e)+texture(frame,p-e));
  if (color.a == 0.) discard;
  // The berth and the debris in the jump pass still use the ship's depth.
  gl_FragDepth = texture(light,p).r;
}`;

export function shipSampling(gl, compile, underLoad) {
  const pass = compile(gl,resolve);
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const [maxWidth,maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const target = gl.createFramebuffer();
  const color = gl.createTexture(), depth = gl.createTexture();
  let columns, rows, bottom, ready;

  function attach(texture, slot, format, type, filter, attachment) {
    gl.activeTexture(slot);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texImage2D(gl.TEXTURE_2D,0,format,columns*2+2,rows*2+2,0,
      texture === color ? gl.RGBA : gl.DEPTH_COMPONENT,type,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,texture,0);
  }

  function resize(w,h) {
    // The four cameras frame the opaque ship between 13% and 67% from
    // the top. Include extra space for the masts and the jump's recoil.
    const height = Math.ceil(.64*h);
    if (!pass || w>maxWidth || h*2>maxHeight || Math.max(w+3,height*2+2)>maxSize) return false;
    if (columns === Math.ceil(w/2) && rows === height) return ready;
    columns = Math.ceil(w/2);
    rows = height;
    bottom = Math.floor(.27*h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    attach(color,gl.TEXTURE5,gl.RGBA8,gl.UNSIGNED_BYTE,gl.LINEAR,gl.COLOR_ATTACHMENT0);
    attach(depth,gl.TEXTURE6,gl.DEPTH_COMPONENT24,gl.UNSIGNED_INT,gl.NEAREST,gl.DEPTH_ATTACHMENT);
    ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return ready;
  }

  // Two tiles share one allocation. No history, readback
  // or reprojection is needed on a camera cut, pause or change of direction.
  return (program,vao,count) => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (!resize(w,h)) {
      gl.drawArrays(gl.TRIANGLES,0,count);
      return;
    }
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,color);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,depth);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    // Keep the extra vertical samples on the shallow angles of the deck
    // rails even under sustained load. One tile then holds the full width.
    const density = underLoad() || w*2 > maxWidth ? 1 : 2;
    const span = density === 1 ? w : columns;
    for (let x=0; x<w; x+=span) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      gl.viewport(1-density*x,1-2*bottom,density*w,2*h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES,0,count);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(x,bottom,span,rows);
      gl.bindVertexArray(null);
      gl.useProgram(pass.program);
      gl.uniform1i(pass.uniforms.frame,5);
      gl.uniform1i(pass.uniforms.light,6);
      gl.enable(gl.BLEND);
      gl.depthFunc(gl.ALWAYS);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.BLEND);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
    }
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.viewport(0,0,w,h);
  };
}
