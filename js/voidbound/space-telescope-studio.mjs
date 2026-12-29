import { earth, eye, projection, plateProjection } from './telescope-pose.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { exposure, fill } from './space-telescope-light.mjs';
import { vertexSize } from './space-telescope-shape.mjs';
import { printLabels } from './space-telescope-labels.mjs';
import { surfaceVertex, surfaceFragment, depthVertex, depthFragment, reliefShader, developShader } from './space-telescope-materials.mjs';

// Photographs the space telescope. All work comes in small steps, because
// the film keeps running while the picture is made.
const chunk=4*2**20;

function target(gl,image,attachment) {
  const frame=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,image,0);
  return frame;
}
function shadowMap(gl,size) {
  const image=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for (const [name,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
    [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D,name,value);
  const frame=target(gl,image,gl.DEPTH_ATTACHMENT);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  return {image,frame,size};
}
function picture(gl,width,height,format,wrap=gl.CLAMP_TO_EDGE) {
  const image=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(width)),format,width,height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
  return {image,frame:target(gl,image,gl.COLOR_ATTACHMENT0)};
}

/** A telescope of one triangle without extent. */
export const blankTelescope=()=>({vertices:new Uint8Array(3*vertexSize),indices:new Uint32Array([0,1,2])});

export function telescopeStudio(gl,compile,{compact}) {
  const camera=hasFilmDetail(gl) ? plateProjection : projection;
  const linear=Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  // Averages of eight-bit pictures lose detail after a few of them.
  const exposures=!linear ? 8 : compact ? 16 : 48;
  const surface=compile(gl,surfaceFragment(linear),surfaceVertex), depth=compile(gl,depthFragment,depthVertex);
  const relief=compile(gl,reliefShader), develop=compile(gl,developShader(linear));
  const fade=compile(gl,depthFragment);
  let set, taken=0;

  const place=({program,uniforms},name)=>uniforms[name] ??= gl.getUniformLocation(program,name);
  function attach(pass,textures) {
    Object.entries(textures).forEach(([name,image],i)=>{
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,image);
      gl.uniform1i(place(pass,name),i);
    });
    gl.activeTexture(gl.TEXTURE0);
  }
  function crumple() {
    const size=1024, {image,frame}=picture(gl,size,size,gl.RGBA8,gl.REPEAT);
    gl.viewport(0,0,size,size);
    gl.useProgram(relief.program);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.deleteFramebuffer(frame);
    return image;
  }
  function labels() {
    const image=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,image);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,printLabels());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return image;
  }
  function leave() {
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  }

  function *send(kind,data) {
    const buffer=gl.createBuffer();
    set.buffers.push(buffer);
    gl.bindVertexArray(set.model);
    gl.bindBuffer(kind,buffer);
    gl.bufferData(kind,data.byteLength,gl.STATIC_DRAW);
    const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
    for (let at=0;at<bytes.length;at+=chunk) {
      gl.bindVertexArray(set.model);
      gl.bindBuffer(kind,buffer);
      gl.bufferSubData(kind,at,bytes,at,Math.min(chunk,bytes.length-at));
      leave();
      yield;
    }
    gl.bindVertexArray(set.model);
    gl.bindBuffer(kind,buffer);
  }
  /** Builds the set, one step at a time. */
  function *prepare({vertices,indices},width=Math.min(4096,gl.drawingBufferWidth)) {
    release();
    const height=Math.floor(width*9/16);
    set={width,height,buffers:[],model:gl.createVertexArray(),corners:indices.length,textures:{}};
    yield* send(gl.ARRAY_BUFFER,vertices);
    [[3,gl.FLOAT,false,0],[4,gl.INT_2_10_10_10_REV,true,12],[2,gl.FLOAT,false,16],[1,gl.UNSIGNED_BYTE,false,24]].forEach(([size,type,scaled,offset],i)=>{
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,type,scaled,vertexSize,offset);
    });
    yield* send(gl.ELEMENT_ARRAY_BUFFER,indices);
    set.textures.relief=crumple();
    leave();
    yield;
    set.textures.labels=labels();
    leave();
    yield;
    // One texel of the Sun's map covers about one pixel of the picture.
    set.sun=shadowMap(gl,width);
    set.sky=shadowMap(gl,Math.min(width,compact ? 1024 : 1536));
    set.film=picture(gl,width,height,linear ? gl.RGBA16F : gl.RGBA8);
    set.depths=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,set.depths);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,set.depths);
    set.print=picture(gl,width,height,gl.RGBA8);
    leave();
    yield;
  }

  const drawModel=()=>gl.drawElements(gl.TRIANGLES,set.corners,gl.UNSIGNED_INT,0);
  function drawDepth(frame,width,height,view,shift) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.viewport(0,0,width,height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.program);
    gl.uniformMatrix4fv(place(depth,'projection'),false,view);
    gl.uniform2f(place(depth,'shift'),...shift);
    gl.colorMask(false,false,false,false);
    drawModel();
    gl.colorMask(true,true,true,true);
  }
  // Every exposure weighs the same: the film keeps the mean of all so far.
  function dimFilm(share) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,set.film.frame);
    gl.viewport(0,0,set.width,set.height);
    gl.disable(gl.DEPTH_TEST);
    gl.blendColor(0,0,0,1-share);
    gl.blendFunc(gl.ZERO,gl.CONSTANT_ALPHA);
    gl.useProgram(fade.program);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.enable(gl.DEPTH_TEST);
  }
  /** Adds one exposure. `basalt` is the film's stone texture; it soils the metal. */
  function expose(basalt) {
    const {width,height,sun,sky,film}=set, light=exposure(taken++,exposures), share=1/taken;
    const shift=[2*light.offset[0]/width,2*light.offset[1]/height];
    gl.bindVertexArray(set.model);
    gl.enable(gl.DEPTH_TEST);
    // Push the casters away from the light, more so on steep slopes.
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6,2);
    drawDepth(sun.frame,sun.size,sun.size,light.sunView,[0,0]);
    drawDepth(sky.frame,sky.size,sky.size,light.skyView,[0,0]);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    drawDepth(film.frame,width,height,camera,shift);
    gl.enable(gl.BLEND);
    dimFilm(share);
    gl.useProgram(surface.program);
    attach(surface,{...set.textures,basalt,sunMap:sun.image,skyMap:sky.image});
    for (const [name,view] of Object.entries({projection:camera,sunView:light.sunView,skyView:light.skyView})) {
      gl.uniformMatrix4fv(place(surface,name),false,view);
    }
    for (const [name,value] of Object.entries({eye,earth,fill,sun:light.sun,sky:light.sky})) gl.uniform3f(place(surface,name),...value);
    gl.uniform2f(place(surface,'shift'),...shift);
    gl.uniform1f(place(surface,'share'),share);
    gl.depthFunc(gl.EQUAL);
    drawModel();
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.disable(gl.DEPTH_TEST);
    leave();
  }
  /** The picture so far, with transparency. Later prints reuse its texture. */
  function print(presence=1) {
    const {width,height,film}=set;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,film.image);
    if (linear) gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER,set.print.frame);
    gl.viewport(0,0,width,height);
    gl.useProgram(develop.program);
    attach(develop,{exposure:film.image});
    gl.uniform1f(place(develop,'presence'),presence);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindTexture(gl.TEXTURE_2D,set.print.image);
    gl.generateMipmap(gl.TEXTURE_2D);
    leave();
    set.shown=true;
    return set.print.image;
  }
  /** Drivers finish a program at its first use. One stamp-sized picture of nothing does that in advance. */
  function rehearse(basalt) {
    for (const step of prepare(blankTelescope(),64)) void step;
    expose(basalt);
    print();
    set.shown=false;
    release();
  }
  // The set holds several times the memory of the finished picture.
  function release() {
    taken=0;
    if (!set) return;
    const {textures,sun,sky,film,print:sheet,shown}=set;
    // Whoever received the picture owns it now.
    for (const image of [...Object.values(textures),sun?.image,sky?.image,film?.image,!shown && sheet?.image]) gl.deleteTexture(image || null);
    for (const part of [sun,sky,film,sheet]) gl.deleteFramebuffer(part?.frame ?? null);
    gl.deleteRenderbuffer(set.depths ?? null);
    set.buffers.forEach(buffer=>gl.deleteBuffer(buffer));
    gl.deleteVertexArray(set.model);
    set=undefined;
  }
  return {
    rehearse, prepare, expose, print, release,
    /** The share of the exposures that are on the film. */
    get progress() { return taken/exposures; },
  };
}
