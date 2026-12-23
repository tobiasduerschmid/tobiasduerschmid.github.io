import { limitOf } from '../face-engine/card.mjs';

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
  const maxSize = limitOf(gl,gl.MAX_TEXTURE_SIZE);
  const [maxWidth,maxHeight] = limitOf(gl,gl.MAX_VIEWPORT_DIMS);
  const tiles = [];
  let columns, rows, bottom;

  function attach(texture, slot, format, type, filter, attachment, width, height) {
    gl.activeTexture(slot);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texImage2D(gl.TEXTURE_2D,0,format,width,height,0,
      attachment === gl.COLOR_ATTACHMENT0 ? gl.RGBA : gl.DEPTH_COMPONENT,type,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,texture,0);
  }

  function allocate({target,color,depth}, width = columns*2+2, height = rows*2+2) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    attach(color,gl.TEXTURE5,gl.RGBA8,gl.UNSIGNED_BYTE,gl.LINEAR,gl.COLOR_ATTACHMENT0,width,height);
    attach(depth,gl.TEXTURE6,gl.DEPTH_COMPONENT24,gl.UNSIGNED_INT,gl.NEAREST,gl.DEPTH_ATTACHMENT,width,height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }

  const emptyTile = () => ({ target:gl.createFramebuffer(), color:gl.createTexture(), depth:gl.createTexture() });
  function discard({ target,color,depth }) {
    gl.deleteFramebuffer(target);
    gl.deleteTexture(color);
    gl.deleteTexture(depth);
  }

  // Whether the card can draw into such a tile. The answer waits for all that
  // it still has to do, so ask now, with a tiny one, and not in the film.
  function probe() {
    const tile = emptyTile();
    allocate(tile,2,2);
    gl.bindFramebuffer(gl.FRAMEBUFFER,tile.target);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    discard(tile);
    return complete;
  }
  const possible = probe();

  // Under load one tile is enough. Do not hold memory for a second before it
  // is needed.
  function resize(w,h,count) {
    // The four cameras frame the opaque ship between 13% and 67% from
    // the top. Include extra space for the masts and the jump's recoil.
    const height = Math.ceil(.64*h);
    if (!pass || !possible || w>maxWidth || h*2>maxHeight || Math.max(w+3,height*2+2)>maxSize) return false;
    if (columns !== Math.ceil(w/2) || rows !== height) {
      columns = Math.ceil(w/2);
      rows = height;
      bottom = Math.floor(.27*h);
      tiles.forEach(tile => allocate(tile));
    }
    while (tiles.length < count) {
      const tile = emptyTile();
      tiles.push(tile);
      allocate(tile);
    }
    return true;
  }

  function show({color,depth}) {
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,color);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,depth);
  }

  let density, exposed;

  /**
   * Draws the ship with PROGRAM off screen. To leave an open picture and come
   * back to it makes the card store and reload all of its samples, so expose
   * her before the picture is begun. No history, readback or reprojection is
   * needed on a camera cut, pause or change of direction.
   */
  function expose(program,vao,count) {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    // Keep the extra vertical samples on the shallow angles of the deck
    // rails even under sustained load. One tile then holds the full width.
    density = underLoad() || w*2 > maxWidth ? 1 : 2;
    exposed = resize(w,h,density);
    if (!exposed) return;
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    tiles.slice(0,density).forEach(({target},i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      gl.viewport(1-density*i*columns,1-2*bottom,density*w,2*h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES,0,count);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.viewport(0,0,w,h);
  }

  /** Puts the exposed ship into the picture. False if this card has no room for her. */
  function place() {
    if (!exposed) return false;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const span = density === 1 ? w : columns;
    gl.bindVertexArray(null);
    gl.useProgram(pass.program);
    gl.uniform1i(pass.uniforms.frame,5);
    gl.uniform1i(pass.uniforms.light,6);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    gl.depthFunc(gl.ALWAYS);
    tiles.slice(0,density).forEach((tile,i) => {
      show(tile);
      gl.viewport(i*span,bottom,span,rows);
      gl.drawArrays(gl.TRIANGLES,0,3);
    });
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.viewport(0,0,w,h);
    return true;
  }
  /** Gives back the memory between the shots that show her. */
  function release() {
    tiles.splice(0).forEach(discard);
    exposed = false;
  }
  return { expose, place, release };
}
