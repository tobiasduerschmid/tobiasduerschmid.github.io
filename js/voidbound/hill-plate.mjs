import { wideFocal } from './discovery.mjs';
import { airShader } from './night-air.mjs';

// A part of her that keeps its form: painted once, as fine as the film needs
// it, and only moved and lit from then on. Each plate has two pictures. PAINT
// draws into both at once and gets the texels per pixel of the painting.
export function createPlate(gl, [left,top,width,height], paint) {
  let density = 0, images = [], framebuffer;

  function picture(w, h) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(Math.max(w,h)))+1,gl.RGBA8,w,h);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
  }

  return {
    box:[left,top,width,height],
    // The two pictures for a film of so many texels per pixel of the painting.
    at(needed) {
      if (Math.abs(needed/density-1) < .08) return images;
      images.forEach(image => gl.deleteTexture(image));
      density = needed;
      const w = Math.ceil(width*density), h = Math.ceil(height*density);
      gl.activeTexture(gl.TEXTURE0);
      images = [picture(w,h),picture(w,h)];
      framebuffer ??= gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      images.forEach((image,i) => gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,image,0));
      gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
      gl.viewport(0,0,w,h);
      gl.disable(gl.DEPTH_TEST);
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      paint(density);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      for (const image of images) {
        gl.bindTexture(gl.TEXTURE_2D,image);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      return images;
    },
  };
}

// The camera of the painting, for what is painted from its place.
export const paintedCamera = `${airShader}
const vec2 centre=vec2(836.,470.5);
float focal(bool near) { return ${wideFocal}.; }`;

// Where a place of the painting lies in the pictures of a plate, and in the
// clip space of its framebuffer. Up is up in both.
export const plateShader = ([left,top,width,height]) => `
vec2 plateUV(vec2 q) { return vec2(q.x-${left.toFixed(1)},${(top+height).toFixed(1)}-q.y)/vec2(${width.toFixed(1)},${height.toFixed(1)}); }
vec2 onPlate(vec2 uv) { return vec2(${left.toFixed(1)},${(top+height).toFixed(1)})+uv*vec2(${width.toFixed(1)},-${height.toFixed(1)}); }
`;
