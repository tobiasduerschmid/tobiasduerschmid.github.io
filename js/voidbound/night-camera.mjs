import { lightingBuffer } from './retina.mjs';
import { memoryShader } from './discovery.mjs';
import { observatory } from './optical-instruments.mjs';
import { ridgeSet } from './ridge-set.mjs';
import { surfaceVertex, surfaceFragment } from './night-materials.mjs';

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

export function beginShot(gl,pass,story,seconds,phase,textures,names) {
  gl.useProgram(pass.program);
  const u=pass.uniforms;
  gl.uniform1f(u.story ??= gl.getUniformLocation(pass.program,'story'),story);
  gl.uniform1f(u.time,seconds);
  gl.uniform1f(u.phase,phase);
  names.forEach((name,i)=>{
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,textures.get(name));
    const slot=i===0 && u.plate ? u.plate : (u[name] ??= gl.getUniformLocation(pass.program,name));
    gl.uniform1i(slot,i);
  });
}

function instrumentCamera(gl,compile,mesh) {
  const surface=compile(gl,surfaceFragment,surfaceVertex);
  const vao=uploadMesh(gl,mesh);
  const count=mesh.indices.length, closeCount=mesh.closeCount;
  return (story,seconds,phase,textures)=>{
    beginShot(gl,surface,story,seconds,phase,textures,phase===2 ? ['alloy','basalt','clouds'] : ['alloy','basalt','clouds','ridge']);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,phase===1 ? closeCount : count,gl.UNSIGNED_INT,0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  };
}

export function astronomyCamera(gl,compile) {
  const render=instrumentCamera(gl,compile,observatory());
  // A fixed exposure for the small print beside Sophia's photographs.
  return textures=>render(.58,0,2,textures);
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
  target.begin(752,423);
  const depth=gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,752,423);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  return {
    begin() { target.begin(752,423); },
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
  const set=instrumentCamera(gl,compile,ridgeSet(compact));
  const focus=focusPlane(gl,compile);
  return (story,seconds,phase,textures) => {
    if (phase) focus.begin();
    beginShot(gl,sky,story,seconds,phase,textures,['ridge','clouds']);
    gl.drawArrays(gl.TRIANGLES,0,3);
    set(story,seconds,phase,textures);
    if (phase) focus.resolve();
  };
}
