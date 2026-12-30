// Run the original vertex program without rasterisation. The captured XYZs
// are object-space positions. Cameras, lights and point-spread functions never
// enter the calculation, so the pose is equally useful from the reverse angle.
import { swimming } from '/js/pair-stroke.mjs';

// Reading a vertex attribute alone needs no browser or graphics context.
let gl;
export function components(attr,width=attr.itemSize) {
  if(attr.array instanceof Float32Array && attr.itemSize===width && !attr.isInterleavedBufferAttribute) return attr.array;
  const result=new Float32Array(attr.count*width);
  for(let i=0;i<attr.count;i++) {
    result[i*width]=attr.getX(i);
    if(width>1) result[i*width+1]=attr.getY(i);
    if(width>2) result[i*width+2]=attr.getZ(i);
    if(width>3) result[i*width+3]=attr.getW(i);
  }
  return result;
}

function compile(type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
  return shader;
}

function feedback({source,outputs,count,inputs={},setup}) {
  gl??=new OffscreenCanvas(1,1).getContext('webgl2');
  const vs=compile(gl.VERTEX_SHADER,source), fs=compile(gl.FRAGMENT_SHADER,'out vec4 result;void main(){result=vec4(0.);}');
  const program=gl.createProgram(), arrays=[], returns=[];
  gl.attachShader(program,vs);
  gl.attachShader(program,fs);
  gl.transformFeedbackVaryings(program,Object.keys(outputs),gl.SEPARATE_ATTRIBS);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  for(const [name,[size,values]] of Object.entries(inputs)){
    const index=gl.getAttribLocation(program,name);
    if(index<0)continue;
    const b=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(index); gl.vertexAttribPointer(index,size,gl.FLOAT,false,0,0);
    arrays.push(b);
  }
  const finish=setup(name=>gl.getUniformLocation(program,name));
  const transform=gl.createTransformFeedback();
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,transform);
  Object.values(outputs).forEach((size,i)=>{
    const b=gl.createBuffer(), values=new Float32Array(count*size);
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,b);
    gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,values.byteLength,gl.DYNAMIC_READ);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,i,b); returns.push([b,values]);
  });
  gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS);
  gl.drawArrays(gl.POINTS,0,count); gl.endTransformFeedback();
  gl.disable(gl.RASTERIZER_DISCARD);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
  for(const [b,values] of returns){
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,b);
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,values);
    gl.deleteBuffer(b);
  }
  if(gl.getError()!==gl.NO_ERROR) throw Error('Geometry transfer failed');
  gl.deleteTransformFeedback(transform); gl.deleteVertexArray(vao);
  arrays.forEach(b=>gl.deleteBuffer(b));
  gl.deleteProgram(program); gl.deleteShader(vs); gl.deleteShader(fs);
  finish?.();
  return Object.fromEntries(Object.keys(outputs).map((name,i)=>[name,returns[i][1]]));
}

export function swimmer(object,uniforms,index=0,stroke=swimming) {
  const attrs=object.geometry.attributes, group=object.isInstancedMesh;
  const inputs={};
  for(const [name,n] of [['position',3],['normal',3],['bones',4],['held',4]]) inputs[name]=[n,components(attrs[name],n)];
  const prefix=object.material.defines?.BRACED_WRISTS?'#define BRACED_WRISTS\n':'';
  const source=prefix+'#define attribute in\nin vec3 position, normal; out vec3 posed, facing;\n'+stroke+
    'void main(){pose(position,normal,posed,facing);gl_Position=vec4(posed,1.);}';
  const {posed,facing}=feedback({source,outputs:{posed:3,facing:3},inputs,count:attrs.position.count,setup(location){
    for(const field of ['swim','build','nicks','laid','cradle']){
      const value=attrs[field+'Of'];
      if(!uniforms[field]&&!value)continue;
      const data=group&&value?Array.from(value.array.slice(4*index,4*index+4)):uniforms[field].value.toArray();
      if(data.length===2)gl.uniform2fv(location(field),data);
      else gl.uniform4fv(location(field),data);
    }
    if(uniforms.child)gl.uniform1f(location('child'),uniforms.child.value);
    gl.uniformMatrix4fv(location('bonesOf[0]'),false,uniforms.bonesOf.value.flatMap(item=>item.elements));
    const tex=gl.createTexture(), image=uniforms.strokes.value.image;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,image.width,image.height,0,gl.RGBA,gl.FLOAT,image.data);
    gl.uniform1i(location('strokes'),0);
    return ()=>gl.deleteTexture(tex);
  }});
  if(!posed.every(Number.isFinite)||!posed.some(v=>Math.abs(v)>.7))throw Error('Invalid swimmer pose');
  return {position:posed,normal:facing};
}

/** Use the identical star indices and galactic coordinates as the live model. */
export function galaxy(object) {
  const {vertexShader,uniforms}=object.material;
  const main=vertexShader.slice(0,vertexShader.indexOf('    float apparent='))
    .replace('vec4 v=modelViewMatrix*vec4(p,1.);','')
    .replace(/float depth=-v.z[^;]*;/,'').replace(/vec3 eye=\(inverse[^;]*;/,'')
    .replace('uint(gl_InstanceID)*8192u','0u');
  return feedback({count:8192*Math.min(32,object.geometry.instanceCount),outputs:{centres:3,power:3,sizes:1},
    source:'out vec3 centres,power;out float sizes;\n'+main+
      'centres=p;sizes=radius;power=tint*lit*(.34+2.6*brilliant);gl_Position=vec4(p,1.);}',
    setup(location){gl.uniform1f(location('epoch'),uniforms.epoch.value);}
  });
}
