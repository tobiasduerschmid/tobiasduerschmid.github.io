// A hair-fine line of light over what another painter has just left on the canvas: a mirror seen from its edge, see dome-inside.mjs.
const vertex = `#version 300 es
precision highp float;
uniform vec2 a, b; uniform float reach; out vec2 off; flat out float long_;
void main() { vec2 way = normalize(b-a), side = vec2(-way.y,way.x), k = vec2(gl_VertexID&1,gl_VertexID>>1); long_ = length(b-a); off = vec2(mix(-reach,long_+reach,k.x),(k.y*2.-1.)*reach); gl_Position = vec4((a+way*off.x+side*off.y)/vec2(800.,450.),0.,1.); }`;
const fragment = `#version 300 es
precision highp float;
in vec2 off; flat in float long_; out vec4 color; uniform float strong, thin;
void main() { float past = max(0.,max(-off.x,off.x-long_)), d = length(vec2(past,off.y)), ends = smoothstep(0.,.12*long_,off.x)*smoothstep(0.,.12*long_,long_-off.x); color = vec4((vec3(1.,.93,.78)*exp(-pow(d/thin,2.))+vec3(1.,.62,.22)*(.34*exp(-d/3.)+.10*exp(-d/10.)))*strong*mix(.35,1.,ends),0.); }`;
export function createEdge(gl, compile) {
  const pass = compile(gl, fragment, vertex), place = name => pass.uniforms[name] ??= gl.getUniformLocation(pass.program, name);
  if (!pass) throw new Error('Edge unavailable');
  return {
    draw(seconds, textures, { edge }) {
      if (!edge) return;
      gl.useProgram(pass.program);
      gl.uniform2f(place('a'), ...edge.from);
      gl.uniform2f(place('b'), ...edge.to);
      gl.uniform1f(place('reach'), 40);
      gl.uniform1f(place('strong'), edge.strong);
      gl.uniform1f(place('thin'), Math.max(.9, 1000/gl.drawingBufferWidth));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ZERO);
    },
    release() { gl.deleteProgram(pass.program); },
  };
}
