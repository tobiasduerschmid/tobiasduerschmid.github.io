// Read deformed vertices directly from a production shader. A whole
// instanced school shares one draw and one readback, with no colour pass.
import {components} from '../sets/pose.mjs';

let gl;
const programs=new Map();

function shader(type,body) {
  const code=gl.createShader(type);
  gl.shaderSource(code,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+body);
  gl.compileShader(code);
  if(!gl.getShaderParameter(code,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(code));
  return code;
}

function program(source){
  if(programs.has(source))return programs.get(source);
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,source));
  gl.attachShader(p,shader(gl.FRAGMENT_SHADER,'out vec4 c; void main(){c=vec4(0.);}'));
  gl.transformFeedbackVaryings(p,['place'],gl.SEPARATE_ATTRIBS);
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  programs.set(source,p);
  return p;
}

export function feedback(geometry,source,attributes=['position']){
  gl??=new OffscreenCanvas(1,1).getContext('webgl2');
  if(!gl)throw Error('WebGL 2 is required to evaluate film poses');
  const p=program(source),a=geometry.attributes,n=a.position.count;
  const location=name=>gl.getUniformLocation(p,name);
  const va=gl.createVertexArray();
  gl.bindVertexArray(va);
  function bind(name,instanced=false){
    const index=gl.getAttribLocation(p,name),buffer=gl.createBuffer();
    if(index<0)throw Error('Missing pose input '+name);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    if(!instanced)gl.bufferData(gl.ARRAY_BUFFER,components(a[name]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,a[name].itemSize,gl.FLOAT,false,0,0);
    if(instanced)gl.vertexAttribDivisor(index,1);
    return buffer;
  }
  for(const name of attributes)bind(name);
  const buffer=gl.createBuffer();
  let capacity=0;
  function use(){
    gl.useProgram(p);
    gl.bindVertexArray(va);
  }
  function read(count){
    if(capacity<count){
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,buffer);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,n*12*count,gl.DYNAMIC_READ);
      capacity=count;
    }
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArraysInstanced(gl.POINTS,0,n,count);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    const out=new Float32Array(n*3*count);
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('Pose feedback failed');
    return out;
  }
  const active=name=>gl.getAttribLocation(p,name)>=0;
  return {gl,location,active,bind,use,read};
}
