import { reductionTaps } from './sampling.mjs';

// The earlier films combine several independently drawn layers. Filter
// the full-size composite in linear light, after the layer transforms but
// before video compression. An sRGB texture decodes each tap individually.
export function resolveGrid({ width,height,samples,shutter }) {
  const factor = Math.sqrt(samples);
  const taps = reductionTaps(factor);
  const image = Object.assign(document.createElement('canvas'),{width,height});
  const gl = image.getContext('webgl2',{alpha:false,depth:false,antialias:false,preserveDrawingBuffer:true});
  if (!gl || width*factor > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw Error('This sample grid exceeds the GPU texture size. Lower --samples or --width.');
  const program = gl.createProgram();
  function compile(type,source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  compile(gl.VERTEX_SHADER,`#version 300 es
    void main(){
      vec2 corner=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(corner,0.,1.);
    }`);
  compile(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform highp sampler2D film;
    uniform bool resolved;
    uniform float weight;
    out vec4 pixel;
    const int count=${taps.length};
    const vec2 taps[count]=vec2[](
      ${taps.map(({offset,weight})=>'vec2('+offset.toFixed(9)+','+weight.toFixed(12)+')').join(',\n      ')}
    );
    void main(){
      vec3 sum=vec3(0.);
      if (resolved) {
        sum=texelFetch(film,ivec2(gl_FragCoord.xy),0).rgb;
      } else {
        vec2 centre=gl_FragCoord.xy*${factor}.;
        vec2 stepUV=1./vec2(textureSize(film,0));
        for(int j=0;j<count;j++) for(int i=0;i<count;i++){
          vec2 uv=(centre+vec2(taps[i].x,taps[j].x))*stepUV;
          sum+=textureLod(film,uv,0.).rgb*(taps[i].y*taps[j].y);
        }
      }
      if (weight>0.) { pixel=vec4(sum,1.)*weight; return; }
      vec3 c=sum;
      pixel=vec4(mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c)),1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const resolved = gl.getUniformLocation(program,'resolved'), weight = gl.getUniformLocation(program,'weight');
  function storage(format,scale) {
    const surface = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,surface);
    gl.texStorage2D(gl.TEXTURE_2D,1,format,width*scale,height*scale);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return surface;
  }
  const plate = storage(gl.SRGB8_ALPHA8,factor);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  let target,sum;
  if (shutter) {
    gl.getExtension('EXT_color_buffer_float');
    sum = storage(gl.RGBA16F,1);
    target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,sum,0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('A floating-point target is required for the shutter.');
    gl.blendFunc(gl.ONE,gl.ONE);
  }
  function draw(full,index=0,count=1) {
    if (gl.isContextLost()) throw Error('Lost the supersampling target');
    gl.bindTexture(gl.TEXTURE_2D,plate);
    gl.bindFramebuffer(gl.FRAMEBUFFER,count>1 ? target : null);
    gl.uniform1i(resolved,0);
    gl.uniform1f(weight,count>1 ? 1/count : 0);
    if (index) gl.enable(gl.BLEND);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,full);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if (count===1 || index!==count-1) return;
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,sum);
    gl.uniform1i(resolved,1);
    gl.uniform1f(weight,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function dispose() {
    if (target) { gl.deleteFramebuffer(target); gl.deleteTexture(sum); }
    gl.deleteTexture(plate);
    gl.deleteProgram(program);
  }
  return {image,draw,dispose};
}
