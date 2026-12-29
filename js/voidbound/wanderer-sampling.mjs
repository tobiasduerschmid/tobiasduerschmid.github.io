import { limitOf } from '../face-engine/card.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { contactBorder, hullContact } from './wanderer-contact.mjs';

// Hardware multisampling only shades each triangle once per pixel. Shade
// the Wanderer at twice the density along both axes, including its material
// and shadow lookups. The sky and optical effects stay at display density.
const resolve = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;
uniform highp sampler2D light;
${hullContact}

void main() {
  vec2 pixel = 1./vec2(textureSize(frame,0));
  // Ignore the guard around each tile, but include it in the
  // reconstruction filter so the join has exactly the same footprint.
#ifdef FILM_DETAIL
  const float border = ${contactBorder}.;
#else
  const float border = 1.;
#endif
  vec2 p = uv + (1.-2.*uv)*border*pixel;
  // Follow the actual screen footprint at both sampling rates.
  vec2 d = .5*fwidth(p)-.28*pixel;
  vec2 e = vec2(d.x,-d.y);
  color = .25*(texture(frame,p+d)+texture(frame,p-d)+texture(frame,p+e)+texture(frame,p-e));
  if (color.a == 0.) discard;
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) color.rgb = contactShade(color,light,frame,p);
#endif
  // The berth and the debris in the jump pass still use the ship's depth.
  gl_FragDepth = texture(light,p).r;
}`;

// Far away a whole deck is finer than a pixel, and four samples would only flicker. She
// is small there, so her part of the picture gets many samples: the mean of a block of
// DENSE by DENSE. Each look between four of them takes their mean.
const resolveSmall = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;
uniform highp sampler2D light;
uniform ivec2 size;
uniform int dense;
${hullContact}

void main() {
  ivec2 corner = ivec2(uv*vec2(size))*dense;
  vec2 texel = 1./vec2(textureSize(frame,0));
  color = vec4(0.);
  if (dense == 2) {
    // So few samples want a filter that reaches a little beyond the pixel.
    vec2 middle = vec2(corner)+1.;
    for (int i=0;i<4;i++) color += .25*textureLod(frame,(middle+.72*vec2(i%2*2-1,i/2*2-1))*texel,0.);
  } else {
    int looks = dense/2;
    for (int y=0;y<looks;y++) for (int x=0;x<looks;x++) color += textureLod(frame,(vec2(corner+2*ivec2(x,y))+1.)*texel,0.);
    color /= float(looks*looks);
  }
  if (color.a == 0.) discard;
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) color.rgb = contactShade(color,light,frame,(vec2(corner)+.5*float(dense))*texel);
#endif
  gl_FragDepth = min(texelFetch(light,corner+dense/4,0).r,texelFetch(light,corner+3*dense/4,0).r);
}`;
// The most samples that such a part may take, and in a picture that is about her.
const affordable = 16e6, worthIt = 34e6;

export function shipSampling(gl, compile, underLoad) {
  const pass = compile(gl,resolve);
  // Compiled when a camera first stands far from her.
  let small, closeUp, part;
  const maxSize = limitOf(gl,gl.MAX_TEXTURE_SIZE);
  const [maxWidth,maxHeight] = limitOf(gl,gl.MAX_VIEWPORT_DIMS);
  const border = hasFilmDetail(gl) ? contactBorder : 1;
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

  function allocate({target,color,depth}, width = columns*2+2*border, height = rows*2+2*border) {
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
  function resize(w,h,count,whole) {
    // The four cameras of the opening frame the opaque ship between 13% and 67%
    // from the top. Include extra space for the masts and the jump's recoil.
    const height = whole ? h : Math.ceil(.64*h);
    if (!pass || !possible || w>maxWidth || h*2>maxHeight || Math.max(w+1,height*2)+2*border>maxSize) return false;
    if (columns !== Math.ceil(w/2) || rows !== height) {
      columns = Math.ceil(w/2);
      rows = height;
      bottom = whole ? 0 : Math.floor(.27*h);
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

  /** Draws only PART of the picture, denser. False if that would be too much. */
  function exposePart(program, vao, count, { part:[left,bottom,right,top], crop, depthFirst, finest }) {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    // Whole pixels, and two more on each side for what her aerials add.
    const x = Math.max(0,Math.floor(.5*(left+1)*w)-2), y = Math.max(0,Math.floor(.5*(bottom+1)*h)-2);
    const width = Math.min(w,Math.ceil(.5*(right+1)*w)+2)-x, height = Math.min(h,Math.ceil(.5*(top+1)*h)+2)-y;
    if (width <= 0 || height <= 0) return false;
    // The usual two by two samples are always worth it: the rest of the picture then costs nothing.
    const most = finest ? worthIt : affordable;
    const dense = (underLoad() ? [4,2] : [8,4,2]).find(n => Math.max(width,height)*n <= Math.min(maxSize,maxWidth,maxHeight) && (n === 2 || width*height*n*n <= most));
    if (!dense || !possible || !(small ??= compile(gl,resolveSmall))) return false;
    // She grows and shrinks from picture to picture. Make room in large steps.
    const [wide,tall] = [width,height].map(size => 512*Math.ceil(size*dense/512));
    if (!closeUp || closeUp.wide < wide || closeUp.tall < tall) {
      closeUp ??= emptyTile();
      closeUp.wide = Math.max(wide,closeUp.wide ?? 0);
      closeUp.tall = Math.max(tall,closeUp.tall ?? 0);
      allocate(closeUp,closeUp.wide,closeUp.tall);
    }
    part = { x, y, width, height, dense };
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(vao);
    // The middle of the part and its size decide where the rest of the picture goes.
    const rest = [w/width,h/height,(w-2*x)/width-1,(h-2*y)/height-1];
    gl.bindFramebuffer(gl.FRAMEBUFFER,closeUp.target);
    gl.viewport(0,0,width*dense,height*dense);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // First only the depth. Then each sample works out its light once, for what is in front.
    gl.colorMask(false,false,false,false);
    depthFirst(rest);
    gl.drawArrays(gl.TRIANGLES,0,count);
    gl.colorMask(true,true,true,true);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(program);
    crop(rest);
    gl.drawArrays(gl.TRIANGLES,0,count);
    gl.depthFunc(gl.LESS);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.viewport(0,0,w,h);
    return true;
  }

  function placePart() {
    gl.useProgram(small.program);
    const place = name => small.uniforms[name] ??= gl.getUniformLocation(small.program,name);
    gl.uniform1i(place('frame'),5);
    gl.uniform1i(place('light'),6);
    gl.uniform2i(place('size'),part.width,part.height);
    gl.uniform1i(place('dense'),part.dense);
    show(closeUp);
    gl.viewport(part.x,part.y,part.width,part.height);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }

  let density, exposed;

  /**
   * Draws the ship with PROGRAM off screen. To leave an open picture and come
   * back to it makes the card store and reload all of its samples, so expose
   * her before the picture is begun. No history, readback or reprojection is
   * needed on a camera cut, pause or change of direction. WHOLE says that she
   * may stand anywhere in the picture. NEAR is the part that she fills, as `part`, with
   * `crop` to point the program at it, and `depthFirst` for a program that draws no colour. `finest` allows more samples.
   */
  function expose(program,vao,count,whole = false,near) {
    part = undefined;
    if (near && exposePart(program,vao,count,near)) return exposed = true;
    near?.crop([1,1,0,0]);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    // Keep the extra vertical samples on the shallow angles of the deck
    // rails even under sustained load. One tile then holds the full width.
    density = underLoad() || w*2 > maxWidth ? 1 : 2;
    exposed = resize(w,h,density,whole);
    if (!exposed) return;
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    tiles.slice(0,density).forEach(({target},i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      gl.viewport(border-density*i*columns,border-2*bottom,density*w,2*h);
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
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    gl.depthFunc(gl.ALWAYS);
    if (part) placePart();
    else {
      gl.useProgram(pass.program);
      gl.uniform1i(pass.uniforms.frame,5);
      gl.uniform1i(pass.uniforms.light,6);
      tiles.slice(0,density).forEach((tile,i) => {
        show(tile);
        gl.viewport(i*span,bottom,span,rows);
        gl.drawArrays(gl.TRIANGLES,0,3);
      });
    }
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.viewport(0,0,w,h);
    return true;
  }
  /** Gives back the memory between the shots that show her. */
  function release() {
    tiles.splice(0).forEach(discard);
    if (closeUp) discard(closeUp);
    closeUp = part = undefined;
    exposed = false;
  }
  return { expose, place, release };
}
