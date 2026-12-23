import { filmAir, setAir } from './night-air.mjs';
import { lightingBuffer } from './retina.mjs';
import { memoryShader, skyEnd } from './discovery.mjs';
import { aimAt } from './ridge-aim.mjs';
import { ridgeSet } from './ridge-set.mjs';
import { surfaceVertex, surfaceFragment, firFragment, lanternFragment } from './night-materials.mjs';

// The ridge is full of things narrower than a pixel: grass, wire, rolled
// brass. Four samples a pixel catch each of them or miss it, and that
// changes from frame to frame. Look at the same moment again, a fraction of
// a pixel aside, and average. A small picture needs one look more and can
// afford it.
function looksPerFrame(width) {
  if (width<=1280) return [[-.18,-.06],[.06,-.18],[.12,.24]];
  return [[-.06,-.18],[.06,.18]];
}

// A machine that is late or weak looks once. With one look the load drops
// and the frames arrive in time again, so asking anew each frame would
// switch back and forth. Once is therefore final until the shot is cut.
export function ridgeLooks() {
  let once=false;
  return {
    next(width,scale,constrained) {
      once ||= constrained || scale<1;
      return once ? [[0,0]] : looksPerFrame(width);
    },
    cut() { once=false; },
  };
}

export function exposeRidge(lens,looks,draw) {
  draw(looks[0],false);
  looks.slice(1).forEach((aside,i)=>lens.insert(1/(i+2),()=>draw(aside,true)));
}

export function uploadMesh(gl,{vertices,indices}) {
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  for (let i=0;i<3;i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return vao;
}

export function beginShot(gl,pass,story,seconds,phase,textures,names,aside=[0,0],air=filmAir(story)) {
  gl.useProgram(pass.program);
  setAir(gl,pass,air);
  const u=pass.uniforms;
  gl.uniform1f(u.story ??= gl.getUniformLocation(pass.program,'story'),story);
  gl.uniform1f(u.time,seconds);
  gl.uniform1f(u.phase,phase);
  // From pixels to clip units, which run from -1 to 1.
  gl.uniform2f(u.aside ??= gl.getUniformLocation(pass.program,'aside'),2*aside[0]/gl.drawingBufferWidth,2*aside[1]/gl.drawingBufferHeight);
  if (phase) gl.uniform2f(u.aim ??= gl.getUniformLocation(pass.program,'aim'),...aimAt(story,seconds));
  names.forEach((name,i)=>{
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,textures.get(name));
    const sampler=name.replace(/^far(.)/,(_,first)=>first.toLowerCase());
    const slot=i===0 && u.plate ? u.plate : (u[name] ??= gl.getUniformLocation(pass.program,sampler));
    gl.uniform1i(slot,i);
  });
}

const focusSize=[752,423];
// The shader calls them sky and land, whichever lens is on the camera.
const plates=phase=>phase ? ['farSky','farLand'] : ['sky','land'];

function instrumentCamera(gl,compile,mesh) {
  const surface=compile(gl,surfaceFragment,surfaceVertex), firs=compile(gl,firFragment,surfaceVertex);
  const lantern=compile(gl,lanternFragment,surfaceVertex);
  const vao=uploadMesh(gl,mesh);
  const {closeCount,firStart,lampStart}=mesh, end=mesh.indices.length;
  const draw=(from,to)=>gl.drawElements(gl.TRIANGLES,to-from,gl.UNSIGNED_INT,4*from);
  return (story,seconds,phase,textures,aside,air)=>{
    beginShot(gl,surface,story,seconds,phase,textures,['worn','basalt','clouds','ridge',...plates(phase)],aside,air);
    const film=surface.uniforms.film ??= gl.getUniformLocation(surface.program,'film');
    gl.uniform2f(film,...(phase ? focusSize : [gl.drawingBufferWidth,gl.drawingBufferHeight]));
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    draw(0,phase===1 ? closeCount : firStart);
    if (!phase) {
      beginShot(gl,lantern,story,seconds,phase,textures,['alloy','basalt'],aside,air);
      gl.enable(gl.CULL_FACE);
      draw(lampStart,end);
      gl.disable(gl.CULL_FACE);
      beginShot(gl,firs,story,seconds,phase,textures,['alloy','basalt','clouds','ridge'],aside,air);
      const fringe=firs.uniforms.fringe ??= gl.getUniformLocation(firs.program,'fringe');
      gl.uniform1f(fringe,0);
      draw(firStart,lampStart);
      // The soft edges leave no depth, or they would cut into each other.
      gl.uniform1f(fringe,1);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
      draw(firStart,lampStart);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ZERO);
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  };
}

// Only distant scenery seen through the close lens goes through this pass.
// The entire wide shot and the actor go directly to the main framebuffer.
const defocus = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;
void main() {
  vec2 pitch = 5.2/vec2(1672.,941.);
  vec3 sum=vec3(0.);
  vec2 offset=vec2(1.,0.);
  for (int i=0;i<15;i++) {
    vec3 s=texture(frame,uv+pitch*offset*sqrt(float(i)/14.)).rgb;
    sum+=s*s;
    offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
  }
  color=vec4(sqrt(sum/15.),1.);
}`;

function focusPlane(gl,compile) {
  const blur=compile(gl,defocus);
  const target=lightingBuffer(gl);
  target.begin(...focusSize);
  const depth=gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,...focusSize);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  return {
    pass:blur,
    begin() { target.begin(...focusSize); },
    resolve() {
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.useProgram(blur.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,target.image);
      gl.uniform1i(blur.uniforms.frame,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
  };
}

export function landscapeCamera(gl,compile,compact) {
  const sky=compile(gl,memoryShader);
  const ridge=ridgeSet(compact);
  const set=instrumentCamera(gl,compile,ridge);
  const focus=focusPlane(gl,compile);

  // The sky is the same in every look, but the last look left trees and their
  // soft edges in front of it. Below the skyline the next look covers all.
  function behindLastLook() {
    gl.enable(gl.SCISSOR_TEST);
    const skyline=Math.floor(gl.drawingBufferHeight*(1-skyEnd/941));
    gl.scissor(0,skyline,gl.drawingBufferWidth,gl.drawingBufferHeight-skyline);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.SCISSOR_TEST);
  }

  function draw(story,seconds,count,phase,textures,aside,again=false,air=filmAir(story)) {
    if (phase) focus.begin();
    beginShot(gl,sky,story,seconds,phase,textures,plates(phase),[0,0],air);
    gl.uniform1f(sky.uniforms.count ??= gl.getUniformLocation(sky.program,'count'),count);
    if (again) behindLastLook();
    else gl.drawArrays(gl.TRIANGLES,0,3);
    set(story,seconds,phase,textures,aside,air);
    if (phase) focus.resolve();
  }
  // What only the close lens uses.
  draw.later=[focus.pass];
  return draw;
}
